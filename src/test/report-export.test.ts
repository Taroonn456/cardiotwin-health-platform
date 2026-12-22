import { describe, expect, it } from "vitest";
import { REPORT_DISCLAIMER, buildReportLines, ecgReportDetail, ecgStatusLabel, type ReportEcg } from "@/lib/report-export";

const base: ReportEcg = { created_at: "2026-01-02T03:04:05Z", file_name: "synthetic.csv", status: "uploaded", heart_rate: null, pr_ms: null, qrs_ms: null, qt_ms: null, qtc_ms: null, features: null };
const waveform: ReportEcg = { ...base, status: "processed", heart_rate: 64.2, features: { superclass_probabilities: { NORM: 0.96, MI: 0.03, STTC: 0.02, CD: 0.02, HYP: 0 } } };
const image: ReportEcg = {
  ...base, file_name: "synthetic.jpg", status: "processed",
  features: { classification_source: "ecg_report_pixels", superclass_probabilities: { NORM: 0.02, MI: 0.89 }, image_report: { source: "printed_ecg_report_ocr", status: "extracted", measurements: { heart_rate_bpm: 76, qtc_ms: 425 } } },
};

describe("report contents", () => {
  it("lists waveform measurements and labelled research scores without inventing missing intervals", () => {
    const [measured, scores] = ecgReportDetail(waveform);
    expect(measured).toBe("Measured from the waveform: Heart rate 64.2 bpm");
    expect(scores).toBe("Waveform research scores (unvalidated, not a diagnosis): Normal pattern 96%, Heart-scar pattern 3%, ST / T change 2%, Conduction delay 2%, Hypertrophy 0%");
  });

  it("separates printed image values from image-based scores", () => {
    const [printed, scores] = ecgReportDetail(image);
    expect(printed).toBe("Printed values read from the report image (check against the original): Heart rate 76 bpm, QTc 425 ms");
    expect(scores).toBe("Image-based research scores (unvalidated, not a diagnosis): Normal pattern 2%, Heart-scar pattern 89%");
  });

  it("says plainly when nothing was analysed or analysis failed", () => {
    expect(ecgReportDetail(base)).toEqual(["Not analysed; no measurements or scores exist for this file."]);
    expect(ecgReportDetail({ ...base, status: "failed", features: { analysis_error: "Expected 12 leads" } })).toEqual(["Expected 12 leads"]);
    expect(ecgReportDetail({ ...base, status: "failed" })).toEqual(["The file could not be analysed."]);
    expect(ecgReportDetail({ ...base, status: "processed" })).toEqual(["No measurements were returned for this file.", "No research classification scores were produced."]);
  });

  it("names each stored status", () => {
    expect(["uploaded", "processing", "processed", "failed"].map(ecgStatusLabel)).toEqual(["Awaiting analysis", "Analysis in progress", "Analysed", "Analysis failed"]);
  });

  it("builds the whole document with the research disclaimer and stored history only", () => {
    const text = buildReportLines({
      patient: "Synthetic Tester", generatedAt: "now", ecg: [waveform, base],
      history: [{ created_at: "2026-01-03T00:00:00Z", summary: "MRI masks analysed: LV EF 50.0%" }],
      formatDate: (iso) => iso.slice(0, 10),
    }).map((l) => l.text);
    expect(text).toContain(REPORT_DISCLAIMER);
    expect(text).toContain("2026-01-02  synthetic.csv  [Analysed]");
    expect(text).toContain("2026-01-02  synthetic.csv  [Awaiting analysis]");
    expect(text).toContain("2026-01-03  MRI masks analysed: LV EF 50.0%");
    expect(text.at(-1)).toMatch(/not a diagnosis/);
    const empty = buildReportLines({ patient: "x", generatedAt: "now", ecg: [], history: [], formatDate: (i) => i }).map((l) => l.text);
    expect(empty.filter((t) => t === "None")).toHaveLength(2);
  });
});
