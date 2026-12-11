import { describe, expect, it } from "vitest";
import { parseEcgText, qtcBazett, readEcgImageReport } from "@/lib/ecg";

describe("ECG helpers", () => {
  it("Bazett QTc equals QT at 60 bpm", () => expect(qtcBazett(400, 60)).toBe(400));
  it("Bazett QTc at 90 bpm", () => expect(qtcBazett(360, 90)).toBe(441));
  it("parses the last numeric column and skips headers", () => {
    expect(parseEcgText("time,mv\n0,0.1\n1,0.5\n2,-0.2")).toEqual([0.1, 0.5, -0.2]);
  });
  it("reads OCR measurements separately from waveform features", () => {
    const report = {
      source: "printed_ecg_report_ocr",
      status: "extracted",
      measurements: { heart_rate_bpm: 76, qtc_ms: 425 },
    };
    expect(readEcgImageReport({ image_report: report })).toEqual(report);
    expect(readEcgImageReport({ superclass_probabilities: { NORM: 0.8 } })).toBeNull();
    expect(readEcgImageReport({ image_report: { ...report, measurements: { qtc_ms: "425" } } })).toBeNull();
  });
});
