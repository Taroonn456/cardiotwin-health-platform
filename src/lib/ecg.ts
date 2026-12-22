import { z } from "zod";

/** Parametric single-beat lead II waveform used only for simulation/visualization. */
export function simulateBeat(bpm: number, qtMs: number, samples = 400): { t: number; v: number }[] {
  const rr = 60000 / bpm;
  const g = (x: number, mu: number, sd: number, a: number) => a * Math.exp(-Math.pow((x - mu) / sd, 2) / 2);
  const qStart = 0.16 * rr;
  const tPeak = qStart + qtMs * 0.78;
  return Array.from({ length: samples }, (_, i) => {
    const t = (i / (samples - 1)) * rr;
    const v = g(t, qStart - 90, 22, 0.15) + g(t, qStart + 5, 6, -0.12) + g(t, qStart + 25, 9, 1.1) + g(t, qStart + 45, 8, -0.22) + g(t, tPeak, 45, 0.3);
    return { t, v };
  });
}

/** Bazett QTc in ms. */
export function qtcBazett(qtMs: number, bpm: number): number {
  return Math.round(qtMs / Math.sqrt(60 / bpm));
}

/** Parses numeric samples from a CSV/TXT ECG export. Uses the last numeric column of each row. */
export function parseEcgText(text: string, max = 5000): number[] {
  const out: number[] = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/[,;\t ]+/).filter(Boolean);
    for (let i = cells.length - 1; i >= 0; i--) {
      const n = Number(cells[i]);
      if (Number.isFinite(n)) {
        out.push(n);
        break;
      }
    }
    if (out.length >= max) break;
  }
  return out;
}

const imageReport = z.object({
  source: z.literal("printed_ecg_report_ocr"),
  status: z.enum(["extracted", "no_readable_measurements"]),
  measurements: z.object({
    heart_rate_bpm: z.number().int().positive().optional(),
    pr_ms: z.number().int().positive().optional(),
    qrs_ms: z.number().int().positive().optional(),
    qt_ms: z.number().int().positive().optional(),
    qtc_ms: z.number().int().positive().optional(),
  }),
});
const imageFeatures = z.object({ image_report: imageReport });

export function readEcgImageReport(features: unknown) {
  const result = imageFeatures.safeParse(features);
  return result.success ? result.data.image_report : null;
}

/** Why the analysis service refused a file, as stored with a failed record. */
export function ecgFailureReason(features: unknown): string | null {
  if (!features || typeof features !== "object" || Array.isArray(features)) return null;
  const reason = (features as Record<string, unknown>)["analysis_error"];
  return typeof reason === "string" && reason.trim() ? reason.trim() : null;
}

export const ECG_SCORE_LABELS = [
  { key: "NORM", name: "Normal pattern" },
  { key: "MI", name: "Heart-scar pattern" },
  { key: "STTC", name: "ST / T change" },
  { key: "CD", name: "Conduction delay" },
  { key: "HYP", name: "Hypertrophy" },
] as const;

/** Research scores exactly as the service returned them; an empty list when there are none. */
export function readEcgScores(features: unknown): { source: "image" | "waveform"; scores: { name: string; percent: number }[] } {
  const f = features && typeof features === "object" && !Array.isArray(features) ? (features as Record<string, unknown>) : {};
  const raw = f["superclass_probabilities"];
  const probs = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const scores = ECG_SCORE_LABELS.flatMap((l) => {
    const v = probs[l.key];
    return typeof v === "number" && Number.isFinite(v) ? [{ name: l.name, percent: Math.round(v * 100) }] : [];
  });
  return { source: f["classification_source"] === "ecg_report_pixels" ? "image" : "waveform", scores };
}
