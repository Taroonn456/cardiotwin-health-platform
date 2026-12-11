import { SampleBadge } from "@/components/app/PageHeader";

const LABELS: { key: string; name: string }[] = [
  { key: "NORM", name: "Normal pattern" },
  { key: "MI", name: "Heart-scar pattern" },
  { key: "STTC", name: "ST / T change" },
  { key: "CD", name: "Conduction delay" },
  { key: "HYP", name: "Hypertrophy" },
];

function asRecord(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/**
 * Renders the five PTB-XL superclass scores returned by the ECG processing
 * service. Shows nothing unless real scores are present — never invents them.
 */
export function EcgScores({ features }: { features: unknown }) {
  const f = asRecord(features);
  const probs = asRecord(f["superclass_probabilities"]);
  const thresholds = asRecord(f["decision_thresholds"]);

  const rows = LABELS.map((l) => {
    const raw = probs[l.key];
    const value = typeof raw === "number" && Number.isFinite(raw) ? raw : null;
    const tRaw = thresholds[l.key];
    const threshold = typeof tRaw === "number" && Number.isFinite(tRaw) ? tRaw : null;
    return { ...l, value, threshold, flagged: value !== null && threshold !== null && value >= threshold };
  }).filter((r) => r.value !== null);

  if (rows.length === 0) return null;

  const model = typeof f["model"] === "string" ? (f["model"] as string) : "";
  const note =
    typeof f["output_note"] === "string"
      ? (f["output_note"] as string)
      : "Independent, uncalibrated research classification scores; not a diagnosis or clinical risk estimate.";

  return (
    <div className="mt-3 rounded-lg border border-border bg-background/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold">{f["classification_source"] === "ecg_report_pixels" ? "Image-based research classification" : "Waveform research classification"}</p>
        <SampleBadge label="Unvalidated" />
      </div>

      <div className="mt-3 grid gap-2">
        {rows.map((r) => {
          const pct = Math.round((r.value as number) * 100);
          return (
            <div key={r.key} className="grid grid-cols-[7.5rem_1fr_2.75rem] items-center gap-2">
              <span className="truncate text-[11px]" title={`${r.name}${r.threshold !== null ? ` · model cutoff ${Math.round(r.threshold * 100)}%` : ""}`}>
                {r.name}
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, pct))}%`, background: "var(--accent)", opacity: r.flagged ? 1 : 0.4 }}
                />
              </span>
              <span className={`text-right text-[11px] tabular-nums ${r.flagged ? "text-accent" : "text-muted-foreground"}`}>{pct}%</span>
            </div>
          );
        })}
      </div>

      <p className="mt-3 text-[10px] leading-snug text-muted-foreground">
        {model ? `${model} · ` : ""}
        {note}
      </p>
    </div>
  );
}
