import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, ExternalLink, Pill, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { EmptyState, PageHeader } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/medication-safety")({
  head: () => appHead("Medication Safety", "QT-related medication reference information."),
  component: Meds,
});

const RISK_STYLE: Record<string, string> = {
  "Known risk": "border-destructive/50 bg-destructive/10 text-destructive",
  "Possible risk": "border-warning/50 bg-warning/10 text-warning",
  "Conditional risk": "border-violet/50 bg-violet/10 text-violet",
  "No known QT risk": "border-success/50 bg-success/10 text-success",
};

function Meds() {
  const [q, setQ] = useState("");
  const meds = useQuery({
    queryKey: ["medications"],
    queryFn: async () => {
      const { data, error } = await supabase.from("medications").select("*").order("name");
      if (error) throw error;
      return data;
    },
  });
  const list = (meds.data ?? []).filter((m) => (m.name + m.drug_class).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Reference information" title="Medication Safety" description="Look up QT-related risk categories for common medicines." />
      <div role="note" className="mb-6 flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
        <AlertTriangle className="h-5 w-5 shrink-0 text-warning" />
        <p><strong>Clinical review required.</strong> This is reference information only. Never start, stop or change a medicine based on this page — always talk to your doctor or pharmacist.</p>
      </div>
      <div className="relative mb-6 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a medicine or drug class…" className="h-11 pl-9" aria-label="Search medications" />
      </div>
      {meds.isLoading ? <Skeleton className="h-40" /> : meds.isError ? <p className="text-destructive">Couldn't load medication data.</p> : list.length === 0 ? (
        <EmptyState icon={<Pill className="h-8 w-8" />} title="No matches" text={`No medicines match “${q}” in this small reference set. A medicine missing from this list may still affect the QT interval.`} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((m) => (
            <article key={m.id} className="rounded-2xl border border-border bg-card p-5 transition-colors hover:border-accent/40">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0"><h3 className="truncate text-lg font-semibold">{m.name}</h3><p className="text-xs text-muted-foreground">{m.drug_class}</p></div>
                <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${RISK_STYLE[m.qt_risk] ?? ""}`}>{m.qt_risk}</span>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{m.summary}</p>
              <p className="mt-4 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                <a href={m.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">{m.source_name} <ExternalLink className="h-3 w-3" /></a>
                <span>Last updated {new Date(m.last_updated).toLocaleDateString()}</span>
              </p>
            </article>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-muted-foreground">This is a fixed reference set of {meds.data?.length ?? 0} medicines, not a complete drug database, and it does not check your own medicines or ECG. Categories summarise public references (CredibleMeds, FDA) as of the date shown on each entry. A medicine that is not listed here may still affect the QT interval.</p>
    </div>
  );
}
