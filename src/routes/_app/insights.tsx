import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Brain, FlaskConical } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { clinicalQuery, ecgQuery, predictionsQuery } from "@/lib/data";
import { EcgScores } from "@/components/app/EcgScores";
import { Link } from "@tanstack/react-router";
import { EmptyState, PageHeader, Panel, SampleBadge } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { Skeleton } from "@/components/ui/skeleton";
import { ClinicalValidation, SHAP_EXAMPLE } from "@/components/app/ClinicalValidation";

export const Route = createFileRoute("/_app/insights")({
  head: () => appHead("Clinical Insights", "Clinical parameters and explainable AI visualizations."),
  component: Insights,
});

function ShapChart({ data }: { data: { feature: string; value: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={300}>
      <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
        <CartesianGrid stroke="var(--border)" horizontal={false} />
        <XAxis type="number" stroke="var(--muted-foreground)" fontSize={11} />
        <YAxis type="category" dataKey="feature" stroke="var(--muted-foreground)" fontSize={11} width={130} />
        <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8 }} formatter={(v: number) => [v.toFixed(3), "SHAP value"]} />
        <Bar dataKey="value" radius={4}>
          {data.map((d) => <Cell key={d.feature} fill={d.value >= 0 ? "var(--destructive)" : "var(--accent)"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function Insights() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const preds = useQuery({ ...predictionsQuery(uid), enabled: !!uid });
  const clin = useQuery({ ...clinicalQuery(uid), enabled: !!uid });
  const ecg = useQuery({ ...ecgQuery(uid), enabled: !!uid });
  const real = preds.data?.[0];
  const scoredEcg = ecg.data?.find((r) => {
    const f = r.features as Record<string, unknown> | null;
    return r.status === "processed" && !!f && typeof f === "object" && !!f["superclass_probabilities"];
  });
  const realShap = real?.explanations?.[0]?.feature_importances as Record<string, number> | undefined;
  const c = clin.data?.[0];

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader eyebrow="Explainable AI" title="Clinical Insights" description="Model outputs and the factors behind them. Unvalidated model outputs are never a clinical diagnosis." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel>
          <div className="flex items-center justify-between"><p className="font-semibold">Your model output</p><span className="text-[10px] uppercase tracking-wider text-muted-foreground">Real data</span></div>
          {preds.isLoading || ecg.isLoading ? <Skeleton className="mt-4 h-40" /> : real ? (
            <div className="mt-4">
              <p className="font-display text-4xl font-bold">{real.risk_score != null ? `${Math.round(Number(real.risk_score) * 100)}%` : "—"}</p>
              <p className="text-sm text-muted-foreground">{real.model_name} {real.model_version} · {new Date(real.created_at).toLocaleDateString()}</p>
              {!real.is_validated && <p className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-warning">Research estimate from an unvalidated model — not a diagnosis.</p>}
              {realShap && <ShapChart data={Object.entries(realShap).map(([feature, value]) => ({ feature, value }))} />}
            </div>
          ) : scoredEcg ? (
            <div className="mt-4">
              <p className="text-sm text-muted-foreground">Latest analyzed ECG: <span className="text-foreground">{scoredEcg.file_name}</span> · {new Date(scoredEcg.created_at).toLocaleString()}</p>
              <EcgScores features={scoredEcg.features} />
            </div>
          ) : (
            <div className="mt-4"><EmptyState icon={<Brain className="h-8 w-8" />} title="No model output yet" text="Upload an ECG and click Analyze on the ECG Analysis page; its research scores will appear here." /><Link to="/ecg" className="mt-3 inline-block text-sm text-accent underline">Go to ECG Analysis</Link></div>
          )}
        </Panel>
        <Panel>
          <div className="flex items-center justify-between"><p className="font-semibold">Example explanation (SHAP)</p><SampleBadge label="Cleveland example" /></div>
          <p className="mt-1 text-xs text-muted-foreground">Exact Shapley values for one Cleveland development record across all 10 inputs of the frozen model. Red bars push the score up, cyan bars push it down. Not your data.</p>
          <ShapChart data={SHAP_EXAMPLE} />
        </Panel>
      </div>
      <Panel className="mt-4"><ClinicalValidation /></Panel>
      <Panel className="mt-4">
        <div className="flex items-center justify-between"><p className="font-semibold">Clinical parameters</p><span className="text-[10px] uppercase tracking-wider text-muted-foreground">Real data</span></div>
        {clin.isLoading ? <Skeleton className="mt-4 h-16" /> : c ? (
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[["Blood pressure", c.systolic_bp ? `${c.systolic_bp}/${c.diastolic_bp}` : "—"], ["Heart rate", c.heart_rate ?? "—"], ["Potassium", c.potassium ?? "—"], ["Magnesium", c.magnesium ?? "—"]].map(([k, v]) => (
              <div key={String(k)} className="rounded-lg bg-secondary p-3"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="font-display text-lg font-bold">{String(v)}</dd></div>
            ))}
          </dl>
        ) : <div className="mt-4"><EmptyState icon={<FlaskConical className="h-8 w-8" />} title="No clinical measurements stored" text="Clinical parameters will appear once recorded through the clinical data integration." /></div>}
      </Panel>
    </div>
  );
}
