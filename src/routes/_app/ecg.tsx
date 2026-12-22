import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState, type DragEvent } from "react";
import { Activity, CheckCircle2, FileUp, Loader2, Play, Trash2, UploadCloud, XCircle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { ecgQuery } from "@/lib/data";
import { ECG_ALLOWED_EXT, validateEcgFile } from "@/lib/validation";
import { ecgFailureReason, parseEcgText, readEcgImageReport } from "@/lib/ecg";
import { requestEcgProcessing } from "@/lib/ecg.functions";
import { EcgTrace } from "@/components/app/EcgTrace";
import { EcgScores } from "@/components/app/EcgScores";
import { EmptyState, PageHeader, Panel } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/ecg")({
  head: () => appHead("ECG Analysis", "Upload and review your ECG recordings."),
  component: EcgPage,
});

type Preview = { kind: "trace"; points: number[] } | { kind: "image"; url: string } | { kind: "pdf"; url: string } | { kind: "none" };

/** Only numeric exports carry the samples the processing service can read. */
const NUMERIC_EXT = ["csv", "txt", "npy"];
function isNumericExport(name: string) {
  return NUMERIC_EXT.includes(name.split(".").pop()?.toLowerCase() ?? "");
}
const IMAGE_EXT = ["png", "jpg", "jpeg"];
function isReportImage(name: string) {
  return IMAGE_EXT.includes(name.split(".").pop()?.toLowerCase() ?? "");
}
const REFERENCE_ONLY_NOTE = "This file type is stored for reference only — upload a CSV or TXT export for signal analysis, or a PNG/JPEG report photo to read its printed measurements.";
const IMAGE_NOTE = "Photos can provide printed measurements and five pixel-based research scores for supported upright, calibrated 3×4 reports with a long lead II strip. Image scores are unvalidated on real scans; other layouts may not be supported.";

function ImageReportDetails({ report }: { report: NonNullable<ReturnType<typeof readEcgImageReport>> }) {
  const items = [
    ["Heart rate", report.measurements.heart_rate_bpm, "bpm"],
    ["PR", report.measurements.pr_ms, "ms"],
    ["QRS", report.measurements.qrs_ms, "ms"],
    ["QT", report.measurements.qt_ms, "ms"],
    ["QTc", report.measurements.qtc_ms, "ms"],
  ] as const;
  return (
    <div className="mt-2 space-y-1 text-xs">
      <p className="font-semibold">Read from the printed ECG report</p>
      {report.status === "no_readable_measurements" ? (
        <p className="text-muted-foreground">No readable printed measurements found. Printed values may be absent or unclear; this does not prevent image-based classification on supported reports.</p>
      ) : (
        <>
          <dl className="flex flex-wrap gap-x-4 gap-y-1">
            {items.map(([label, value, unit]) => value !== undefined ? (
              <div key={label} className="flex gap-1"><dt>{label}</dt><dd className="font-medium">{value} {unit}</dd></div>
            ) : null)}
          </dl>
          <p className="text-muted-foreground">Check the extracted values against the original report.</p>
        </>
      )}
    </div>
  );
}

function EcgPage() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const records = useQuery({ ...ecgQuery(uid), enabled: !!uid });
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview>({ kind: "none" });
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const process = useServerFn(requestEcgProcessing);

  async function pick(f: File | undefined) {
    if (!f) return;
    const err = validateEcgFile(f.name, f.size);
    setError(err ?? "");
    if (err) { setFile(null); setPreview({ kind: "none" }); return; }
    setFile(f);
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (["csv", "txt"].includes(ext)) {
      const pts = parseEcgText(await f.slice(0, 2_000_000).text());
      setPreview(pts.length > 10 ? { kind: "trace", points: pts } : { kind: "none" });
    } else if (["png", "jpg", "jpeg"].includes(ext)) setPreview({ kind: "image", url: URL.createObjectURL(f) });
    else if (ext === "pdf") setPreview({ kind: "pdf", url: URL.createObjectURL(f) });
    else setPreview({ kind: "none" });
  }

  const upload = useMutation({
    mutationFn: async () => {
      if (!file || !uid) throw new Error("No file");
      const path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
      const up = await supabase.storage.from("ecg-files").upload(path, file, { contentType: file.type || "application/octet-stream" });
      if (up.error) throw up.error;
      const { error } = await supabase.from("ecg_records").insert({ user_id: uid, file_path: path, file_name: file.name, file_size: file.size, mime_type: file.type || null });
      if (error) {
        // Don't leave a stored file that no record points to.
        await supabase.storage.from("ecg-files").remove([path]);
        throw error;
      }
      await supabase.from("assessment_history").insert({ user_id: uid, kind: "ecg_upload", summary: `ECG uploaded: ${file.name}` });
    },
    onSuccess: () => {
      toast.success("ECG uploaded securely");
      setFile(null);
      setPreview({ kind: "none" });
      qc.invalidateQueries({ queryKey: ["ecg", uid] });
      qc.invalidateQueries({ queryKey: ["history", uid] });
    },
    onError: () => toast.error("Upload failed. Please try again."),
  });

  const run = useMutation({
    mutationFn: (id: string) => process({ data: { id } }),
    onSuccess: (r) => {
      if (r.ok) toast.success("ECG processed");
      else toast.message(r.error);
      qc.invalidateQueries({ queryKey: ["ecg", uid] });
    },
    onError: () => toast.error("Couldn't start processing"),
  });

  const remove = useMutation({
    mutationFn: async (r: { id: string; file_path: string }) => {
      await supabase.storage.from("ecg-files").remove([r.file_path]);
      const { error } = await supabase.from("ecg_records").delete().eq("id", r.id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("ECG deleted"); qc.invalidateQueries({ queryKey: ["ecg", uid] }); },
    onError: () => toast.error("Couldn't delete"),
  });

  async function view(path: string) {
    const { data } = await supabase.storage.from("ecg-files").createSignedUrl(path, 120);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
    else toast.error("Couldn't open file");
  }

  const onDrop = (e: DragEvent) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); };

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Signal analysis" title="ECG Analysis" description="Upload a waveform export for signal analysis or an ECG report photo to read printed measurements." />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Panel>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            className={`flex flex-col items-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${drag ? "border-accent bg-accent/5" : "border-border"}`}
          >
            <UploadCloud className="h-10 w-10 text-accent" />
            <p className="mt-3 font-semibold">Drop an ECG file here</p>
            <p className="mt-1 text-xs text-muted-foreground">{ECG_ALLOWED_EXT.join(", ")} · up to 20 MB</p>
            <input ref={inputRef} type="file" className="sr-only" accept={ECG_ALLOWED_EXT.map((e) => "." + e).join(",")} onChange={(e) => void pick(e.target.files?.[0])} aria-label="Choose ECG file" />
            <Button variant="outline" className="mt-4" onClick={() => inputRef.current?.click()}><FileUp /> Choose file</Button>
          </div>
          {error && <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-destructive"><XCircle className="h-4 w-4" />{error}</p>}
          {file && (
            <div className="mt-4 flex items-center gap-3 rounded-lg bg-secondary p-3">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-success" />
              <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</p></div>
              <Button onClick={() => upload.mutate()} disabled={upload.isPending} className="bg-brand">{upload.isPending && <Loader2 className="animate-spin" />} Upload</Button>
            </div>
          )}
          {file && !isNumericExport(file.name) && <p className="mt-2 text-xs text-muted-foreground">{isReportImage(file.name) ? IMAGE_NOTE : REFERENCE_ONLY_NOTE}</p>}
        </Panel>
        <Panel>
          <p className="font-semibold">Preview</p>
          <div className="mt-3 h-64 overflow-hidden rounded-lg bg-background">
            {preview.kind === "trace" && <EcgTrace points={preview.points} height={256} label="Waveform from your uploaded file" />}
            {preview.kind === "image" && <img src={preview.url} alt="Uploaded ECG preview" className="h-full w-full object-contain" />}
            {preview.kind === "pdf" && <object data={preview.url} type="application/pdf" className="h-full w-full" aria-label="PDF preview" />}
            {preview.kind === "none" && <div className="grid h-full place-items-center px-6 text-center text-sm text-muted-foreground">{file ? "No inline preview for this format." : "Choose a file to preview its waveform (CSV/TXT), image or PDF."}</div>}
          </div>
          {preview.kind === "trace" && <p className="mt-2 text-xs text-muted-foreground">Plotted directly from {preview.points.length.toLocaleString()} samples in your file.</p>}
        </Panel>
      </div>

      <h2 className="mt-10 text-xl font-bold">Your ECG records</h2>
      <div className="mt-4">
        {records.isLoading ? <Skeleton className="h-24" /> : records.isError ? (
          <p className="text-sm text-destructive">Couldn't load records.</p>
        ) : (records.data?.length ?? 0) === 0 ? (
          <EmptyState icon={<Activity className="h-8 w-8" />} title="No ECGs yet" text="Upload your first ECG file above to start your assessment history." />
        ) : (
          <div className="grid gap-3">
            {records.data?.map((r) => {
              const imageReport = readEcgImageReport(r.features);
              return (
              <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-4 sm:flex">
                <div className="min-w-0 sm:flex-1">
                  <p className="truncate font-medium">{r.file_name}</p>
                  <p className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()} · {(r.file_size / 1024).toFixed(1)} KB</p>
                  {r.status === "processed" && (
                    imageReport ? <ImageReportDetails report={imageReport} /> :
                    <p className="mt-1 text-xs">HR {r.heart_rate ?? "—"} bpm · PR {r.pr_ms ?? "—"} · QRS {r.qrs_ms ?? "—"} · QTc {r.qtc_ms ?? "—"} ms</p>
                  )}
                  {r.status === "failed" && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {ecgFailureReason(r.features) ? `Not analysed: ${ecgFailureReason(r.features)}` : isNumericExport(r.file_name)
                        ? "The processing service couldn't read this file. Check that it's a 12-lead, 100 Hz export."
                        : isReportImage(r.file_name)
                          ? "The image couldn't be read. Upload an upright, sharp PNG or JPEG under 12 megapixels."
                          : REFERENCE_ONLY_NOTE}
                    </p>
                  )}
                  <EcgScores features={r.features} />
                  {r.status === "processed" && typeof r.features === "object" && r.features !== null && "image_classification" in r.features && (() => {
                    const info = r.features["image_classification"];
                    return info && typeof info === "object" && "note" in info && typeof info["note"] === "string"
                      ? <p className="mt-2 text-xs text-muted-foreground">Image classification unavailable: {info["note"]}</p> : null;
                  })()}
                </div>
                <Badge variant={r.status === "processed" ? "default" : r.status === "failed" ? "destructive" : "secondary"} className="shrink-0 capitalize">{r.status === "uploaded" ? "Awaiting processing" : r.status}</Badge>
                <div className="col-span-2 flex shrink-0 gap-1">
                  <Button size="sm" variant="ghost" onClick={() => void view(r.file_path)}>View</Button>
                  <Button size="sm" variant="outline" disabled={run.isPending} onClick={() => run.mutate(r.id)}>{run.isPending && run.variables === r.id ? <Loader2 className="animate-spin" /> : <Play />} Analyze</Button>
                  <Button size="icon" variant="ghost" aria-label={`Delete ${r.file_name}`} onClick={() => remove.mutate(r)}><Trash2 /></Button>
                </div>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
