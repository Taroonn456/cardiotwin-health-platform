import { ecgFailureReason, readEcgImageReport, readEcgScores } from "@/lib/ecg";

export type ReportEcg = {
  created_at: string;
  file_name: string;
  status: string;
  heart_rate: number | null;
  pr_ms: number | null;
  qrs_ms: number | null;
  qt_ms: number | null;
  qtc_ms: number | null;
  features: unknown;
};
export type ReportLine = { text: string; size: number; gap: number };

export const REPORT_DISCLAIMER = "Research prototype. Not a medical diagnosis. Review with a qualified clinician.";

export function ecgStatusLabel(status: string): string {
  if (status === "processed") return "Analysed";
  if (status === "failed") return "Analysis failed";
  if (status === "processing") return "Analysis in progress";
  return "Awaiting analysis";
}

/** What is actually stored for one ECG; never fills a gap with a guessed value. */
export function ecgReportDetail(r: ReportEcg): string[] {
  if (r.status === "failed") return [ecgFailureReason(r.features) ?? "The file could not be analysed."];
  if (r.status !== "processed") return ["Not analysed; no measurements or scores exist for this file."];
  const lines: string[] = [];
  const image = readEcgImageReport(r.features);
  const values = image
    ? ([["Heart rate", image.measurements.heart_rate_bpm, "bpm"], ["PR", image.measurements.pr_ms, "ms"], ["QRS", image.measurements.qrs_ms, "ms"], ["QT", image.measurements.qt_ms, "ms"], ["QTc", image.measurements.qtc_ms, "ms"]] as const)
    : ([["Heart rate", r.heart_rate, "bpm"], ["PR", r.pr_ms, "ms"], ["QRS", r.qrs_ms, "ms"], ["QT", r.qt_ms, "ms"], ["QTc", r.qtc_ms, "ms"]] as const);
  const present = values.filter(([, v]) => v !== null && v !== undefined).map(([k, v, u]) => `${k} ${v} ${u}`);
  if (image) lines.push(present.length ? `Printed values read from the report image (check against the original): ${present.join(", ")}` : "No readable printed measurements on the report image.");
  else lines.push(present.length ? `Measured from the waveform: ${present.join(", ")}` : "No measurements were returned for this file.");
  const { source, scores } = readEcgScores(r.features);
  if (scores.length) lines.push(`${source === "image" ? "Image-based" : "Waveform"} research scores (unvalidated, not a diagnosis): ${scores.map((s) => `${s.name} ${s.percent}%`).join(", ")}`);
  else lines.push("No research classification scores were produced.");
  return lines;
}

export function buildReportLines(input: {
  patient: string;
  generatedAt: string;
  ecg: ReportEcg[];
  history: { created_at: string; summary: string }[];
  formatDate: (iso: string) => string;
}): ReportLine[] {
  const out: ReportLine[] = [
    { text: "CardioTwin — Cardiac Assessment Report", size: 18, gap: 10 },
    { text: `Generated ${input.generatedAt}`, size: 9, gap: 6 },
    { text: REPORT_DISCLAIMER, size: 9, gap: 10 },
    { text: "Patient", size: 13, gap: 7 },
    { text: input.patient, size: 10, gap: 10 },
    { text: "ECG records", size: 13, gap: 7 },
  ];
  if (!input.ecg.length) out.push({ text: "None", size: 10, gap: 6 });
  for (const r of input.ecg) {
    out.push({ text: `${input.formatDate(r.created_at)}  ${r.file_name}  [${ecgStatusLabel(r.status)}]`, size: 10, gap: 6 });
    for (const d of ecgReportDetail(r)) out.push({ text: `   ${d}`, size: 9, gap: 5 });
  }
  out.push({ text: "Assessment history", size: 13, gap: 7 });
  if (!input.history.length) out.push({ text: "None", size: 10, gap: 6 });
  for (const h of input.history) out.push({ text: `${input.formatDate(h.created_at)}  ${h.summary}`, size: 10, gap: 6 });
  out.push({ text: "Scores and measurements in this report come from unvalidated research models or from the files supplied. They are not a diagnosis.", size: 9, gap: 6 });
  return out;
}
