import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { AlertTriangle, Box, Loader2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { requestMriBiomarkers, mriResultSchema, type MriResult } from "@/lib/mri.functions";
import { mriResultCaution } from "@/lib/mri";
import { EmptyState, PageHeader, Panel, SampleBadge } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_app/mri")({
  head: () => appHead("Heart Structure (MRI)", "Ventricular volumes and ejection fraction from cardiac MRI segmentation masks."),
  component: Mri,
});

const isNifti = (f: File) => /\.nii(\.gz)?$/i.test(f.name);
/** A failure whose wording is safe to show; anything else gets a generic message. */
class MriProblem extends Error {}

function ChamberCard({ title, c }: { title: string; c: MriResult["left_ventricle"] }) {
  const rows: [string, number, string][] = [
    ["End-diastolic volume", c.end_diastolic_volume_ml, "mL"],
    ["End-systolic volume", c.end_systolic_volume_ml, "mL"],
    ["Stroke volume", c.stroke_volume_ml, "mL"],
  ];
  return (
    <Panel>
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-1 text-4xl font-bold text-accent">{c.ejection_fraction_percent.toFixed(1)}<span className="text-lg">%</span></p>
      <p className="text-xs text-muted-foreground">Ejection fraction</p>
      <dl className="mt-4 space-y-2 text-sm">
        {rows.map(([k, v, u]) => (
          <div key={k} className="flex justify-between gap-3"><dt className="text-muted-foreground">{k}</dt><dd className="font-medium">{v.toFixed(1)} {u}</dd></div>
        ))}
      </dl>
    </Panel>
  );
}

function Results({ r }: { r: MriResult }) {
  const caution = mriResultCaution(r);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2"><h2 className="text-lg font-semibold">Structural measurements</h2><SampleBadge label="Unvalidated" /></div>
      {caution && <p role="note" className="flex gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><AlertTriangle className="h-4 w-4 shrink-0 text-warning" />{caution}</p>}
      <div className="grid gap-4 md:grid-cols-3">
        <ChamberCard title="Left ventricle" c={r.left_ventricle} />
        <ChamberCard title="Right ventricle" c={r.right_ventricle} />
        <Panel>
          <p className="text-sm text-muted-foreground">Myocardium (heart muscle) volume</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><dt className="text-muted-foreground">End-diastole</dt><dd className="font-medium">{r.myocardium_volume_ml.end_diastole.toFixed(1)} mL</dd></div>
            <div className="flex justify-between"><dt className="text-muted-foreground">End-systole</dt><dd className="font-medium">{r.myocardium_volume_ml.end_systole.toFixed(1)} mL</dd></div>
          </dl>
        </Panel>
      </div>
      <p className="text-xs text-muted-foreground">Calculated directly from the masks you supplied: ejection fraction = (ED volume − ES volume) ÷ ED volume. Accuracy depends entirely on the segmentation. Research use only, not a diagnosis.</p>
    </div>
  );
}

function Mri() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const qc = useQueryClient();
  const run = useServerFn(requestMriBiomarkers);
  const [ed, setEd] = useState<File | null>(null);
  const [es, setEs] = useState<File | null>(null);
  const [assumeMm, setAssumeMm] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const latest = useQuery({
    queryKey: ["mri-latest", uid],
    enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from("assessment_history").select("data, created_at").eq("user_id", uid).eq("kind", "mri_biomarkers").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      const parsed = mriResultSchema.safeParse(data?.data);
      return parsed.success ? { result: parsed.data, at: data!.created_at } : null;
    },
  });

  const analyse = useMutation({
    mutationFn: async () => {
      if (!ed || !es) throw new Error("Choose both mask files.");
      const stamp = Date.now();
      const paths = [ed, es].map((f, i) => `${uid}/mri/${stamp}-${i === 0 ? "ed" : "es"}-${f.name.replace(/[^\w.-]/g, "_")}`);
      try {
        for (const [i, f] of [ed, es].entries()) {
          const up = await supabase.storage.from("ecg-files").upload(paths[i]!, f, { contentType: "application/octet-stream" });
          if (up.error) throw new MriProblem("Upload failed. Please try again.");
        }
        const out = await run({ data: { edPath: paths[0]!, esPath: paths[1]!, edName: ed.name, esName: es.name, assumeMm } });
        if (!out.ok) throw new MriProblem(out.error);
        return out;
      } catch (e) {
        // Masks that produced no result are not kept in storage.
        await supabase.storage.from("ecg-files").remove(paths);
        throw e instanceof MriProblem ? e : new Error("The calculation couldn't be completed and nothing was saved. Check your connection and try again.");
      }
    },
    onMutate: () => setErr(null),
    onError: (e) => setErr(e instanceof Error ? e.message : "Something went wrong."),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["mri-latest", uid] }); void qc.invalidateQueries({ queryKey: ["history"] }); },
  });

  const pick = (set: (f: File | null) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    if (f && !isNifti(f)) { setErr("Please choose a .nii or .nii.gz file."); set(null); return; }
    if (f && f.size > 80 * 1024 * 1024) { setErr("Each mask must be under 80 MB."); set(null); return; }
    setErr(null); set(f);
  };
  const shown = analyse.data?.result ?? latest.data?.result;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader eyebrow="Structural imaging" title="Heart Structure (MRI)" description="Upload end-diastolic (ED) and end-systolic (ES) segmentation masks from the same cardiac MRI to measure ventricle volumes and ejection fraction." />
      <div role="note" className="flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
        <p>This tool needs <strong>segmentation masks</strong>, not raw MRI scans: NIfTI files labelled 0 background, 1 right ventricle, 2 myocardium, 3 left ventricle (ACDC convention), on the same voxel grid. Automatic segmentation of raw scans isn't connected yet.</p>
      </div>
      <Panel>
        <div className="grid gap-4 md:grid-cols-2">
          {([["ED mask (end-diastole)", "mri-ed", setEd, ed], ["ES mask (end-systole)", "mri-es", setEs, es]] as const).map(([label, id, set, f]) => (
            <div key={id} className="space-y-2">
              <Label htmlFor={id}>{label}</Label>
              <input id={id} type="file" accept=".nii,.gz" onChange={pick(set)} className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-2 file:text-primary-foreground" />
              {f && <p className="truncate text-xs text-muted-foreground">{f.name} · {(f.size / 1024).toFixed(0)} KB</p>}
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center gap-2">
          <Checkbox id="assume-mm" checked={assumeMm} onCheckedChange={(v) => setAssumeMm(v === true)} />
          <Label htmlFor="assume-mm" className="text-sm font-normal">My files don't record units, and I've confirmed the spacing is in millimetres</Label>
        </div>
        <Button className="mt-5" disabled={!ed || !es || analyse.isPending || !uid} onClick={() => analyse.mutate()}>
          {analyse.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
          {analyse.isPending ? "Calculating…" : "Upload & calculate"}
        </Button>
        {err && <p role="alert" className="mt-3 text-sm text-destructive">{err}</p>}
        {analyse.data && !analyse.data.saved && <p role="alert" className="mt-3 text-sm text-warning">These values were calculated but couldn't be saved to your history. They will disappear when you leave this page.</p>}
        {latest.isError && <p role="alert" className="mt-3 text-sm text-destructive">Your saved MRI measurements couldn't be loaded. Refresh to try again.</p>}
      </Panel>
      {shown && !analyse.data && latest.data && <p className="text-xs text-muted-foreground">Showing your last saved calculation from {new Date(latest.data.at).toLocaleString()}.</p>}
      {shown ? <Results r={shown} /> : latest.isLoading ? null : (
        <EmptyState icon={<Box className="h-8 w-8" />} title="No MRI measurements yet" text="Upload a matched pair of ED and ES masks to see left and right ventricle volumes and ejection fraction." />
      )}
    </div>
  );
}
