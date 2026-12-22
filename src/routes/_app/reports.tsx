import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { ecgQuery, historyQuery, profileQuery } from "@/lib/data";
import { EmptyState, PageHeader, Panel } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { buildReportLines, ecgReportDetail, ecgStatusLabel } from "@/lib/report-export";

export const Route = createFileRoute("/_app/reports")({
  head: () => appHead("Reports", "Assessment history and downloadable reports."),
  component: Reports,
});

function Reports() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const history = useQuery({ ...historyQuery(uid), enabled: !!uid });
  const ecg = useQuery({ ...ecgQuery(uid), enabled: !!uid });
  const profile = useQuery({ ...profileQuery(uid), enabled: !!uid });
  const [busy, setBusy] = useState(false);
  const hasData = (history.data?.length ?? 0) > 0 || (ecg.data?.length ?? 0) > 0;

  async function exportPdf() {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF();
      let y = 20;
      const line = (t: string, size = 10, gap = 6) => {
        doc.setFontSize(size);
        for (const l of doc.splitTextToSize(t, 180) as string[]) {
          if (y > 280) { doc.addPage(); y = 20; }
          doc.text(l, 15, y);
          y += gap;
        }
      };
      const p = profile.data;
      const lines = buildReportLines({
        patient: p ? `${p.full_name} · Age ${p.age} · ${p.location} · ${p.email}` : `Account: ${user?.email ?? ""}`,
        generatedAt: new Date().toLocaleString(),
        ecg: ecg.data ?? [],
        history: history.data ?? [],
        formatDate: (iso) => new Date(iso).toLocaleString(),
      });
      for (const l of lines) line(l.text, l.size, l.gap);
      doc.save(`cardiotwin-report-${new Date().toISOString().slice(0, 10)}.pdf`);
      toast.success("Report downloaded");
    } catch {
      toast.error("Couldn't create the PDF");
    } finally {
      setBusy(false);
    }
  }

  const loading = history.isLoading || ecg.isLoading;
  const failed = history.isError || ecg.isError;
  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        eyebrow="Records"
        title="Reports"
        description="Your assessment history and ECG reports, built only from data you've stored."
        actions={hasData && !failed ? <Button onClick={exportPdf} disabled={busy || profile.isLoading} className="bg-brand">{busy ? <Loader2 className="animate-spin" /> : <Download />} Export PDF</Button> : undefined}
      />
      {loading ? <Skeleton className="h-40" /> : failed ? (
        <p role="alert" className="text-sm text-destructive">Your records couldn't be loaded, so no report can be shown or exported. Refresh to try again.</p>
      ) : !hasData ? (
        <EmptyState icon={<FileText className="h-8 w-8" />} title="No reports yet" text="Reports become available after you upload an ECG or complete an assessment." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel>
            <p className="font-semibold">Assessment history</p>
            <ol className="mt-4 space-y-3 border-l border-border pl-4">
              {history.data?.map((h) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-accent" />
                  <p className="text-sm">{h.summary}</p>
                  <p className="text-xs text-muted-foreground">{new Date(h.created_at).toLocaleString()}</p>
                </li>
              ))}
            </ol>
          </Panel>
          <Panel>
            <p className="font-semibold">ECG reports</p>
            <ul className="mt-4 divide-y divide-border">
              {ecg.data?.map((r) => (
                <li key={r.id} className="py-3 text-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <span className="truncate">{r.file_name}</span>
                    <span className="text-xs text-muted-foreground">{ecgStatusLabel(r.status)}</span>
                  </div>
                  {ecgReportDetail(r).map((d) => <p key={d} className="mt-1 text-xs text-muted-foreground">{d}</p>)}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </div>
  );
}
