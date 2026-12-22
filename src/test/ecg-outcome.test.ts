import { describe, expect, it } from "vitest";
import { ECG_SERVICE_UNAVAILABLE, resolveEcgOutcome } from "@/lib/ecg-outcome";

describe("ECG analysis outcome", () => {
  it("stores only what the service returned and leaves missing measurements empty", () => {
    const r = resolveEcgOutcome({ kind: "ok", body: { heart_rate: 64.2, features: { superclass_probabilities: { NORM: 0.96 } } } }, "uploaded");
    expect(r.ok).toBe(true);
    expect(r.patch).toEqual({ status: "processed", heart_rate: 64.2, qt_ms: null, qtc_ms: null, pr_ms: null, qrs_ms: null, features: { superclass_probabilities: { NORM: 0.96 } } });
  });

  it("keeps an analysed record analysed when the service is unreachable", () => {
    const r = resolveEcgOutcome({ kind: "unavailable" }, "processed");
    expect(r).toEqual({ ok: false, patch: { status: "processed" }, error: ECG_SERVICE_UNAVAILABLE });
  });

  it("does not mark a file failed because the service is down or not connected", () => {
    expect(resolveEcgOutcome({ kind: "unavailable" }, "uploaded").patch).toEqual({ status: "uploaded" });
    expect(resolveEcgOutcome({ kind: "not_configured" }, "uploaded").patch).toEqual({ status: "uploaded" });
    expect(resolveEcgOutcome({ kind: "missing" }, "failed").patch).toEqual({ status: "failed" });
  });

  it("releases a record left in progress by an interrupted run", () => {
    expect(resolveEcgOutcome({ kind: "unavailable" }, "processing").patch).toEqual({ status: "uploaded" });
  });

  it("marks a refused file failed and keeps the reason", () => {
    const r = resolveEcgOutcome({ kind: "rejected", detail: "Expected 12 leads" }, "uploaded");
    expect(r.patch).toEqual({ status: "failed", features: { analysis_error: "Expected 12 leads" } });
    expect(r.ok ? "" : r.error).toContain("Expected 12 leads");
  });

  it("does not store an unreadable answer as a result", () => {
    const r = resolveEcgOutcome({ kind: "ok", body: { heart_rate: "fast" } }, "uploaded");
    expect(r.ok).toBe(false);
    expect(r.patch).toEqual({ status: "uploaded" });
  });
});
