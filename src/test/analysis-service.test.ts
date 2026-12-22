// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { callAnalysisService } from "@/lib/analysis-service.server";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("analysis service call", () => {
  beforeEach(() => { vi.stubEnv("ECG_SERVICE_URL", "https://service.test/"); vi.stubEnv("ECG_SERVICE_TOKEN", ""); vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

  it("does not call anything when the service address is missing", async () => {
    vi.stubEnv("ECG_SERVICE_URL", "");
    const fetcher = vi.fn();
    expect(await callAnalysisService("/process", {}, { fetcher })).toEqual({ kind: "not_configured" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("returns the service answer and sends the access code only when one is set", async () => {
    const fetcher = vi.fn().mockImplementation(async () => json({ heart_rate: 64.2 }));
    expect(await callAnalysisService("/process", { file_url: "u" }, { fetcher })).toEqual({ kind: "ok", body: { heart_rate: 64.2 } });
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://service.test/process");
    expect(fetcher.mock.calls[0]?.[1].headers.authorization).toBeUndefined();
    vi.stubEnv("ECG_SERVICE_TOKEN", "synthetic-code");
    await callAnalysisService("/process", {}, { fetcher });
    expect(fetcher.mock.calls[1]?.[1].headers.authorization).toBe("Bearer synthetic-code");
  });

  it("reports a refused input with the service's reason", async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ detail: "Expected 12 leads" }, 422));
    expect(await callAnalysisService("/process", {}, { fetcher })).toEqual({ kind: "rejected", detail: "Expected 12 leads" });
  });

  it("treats a refusal without a readable reason as refused, not as a result", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response("oops", { status: 422 }));
    expect(await callAnalysisService("/process", {}, { fetcher })).toEqual({ kind: "rejected", detail: null });
  });

  it.each([500, 502, 503, 400, 401])("treats status %i as unavailable, never as a bad file", async (status) => {
    const fetcher = vi.fn().mockResolvedValue(json({ detail: "x" }, status));
    expect(await callAnalysisService("/process", {}, { fetcher })).toEqual({ kind: "unavailable" });
  });

  it("treats a missing route as an outdated service", async () => {
    const fetcher = vi.fn().mockResolvedValue(json({ detail: "Not Found" }, 404));
    expect(await callAnalysisService("/mri/biomarkers", {}, { fetcher })).toEqual({ kind: "missing" });
  });

  it("treats network failures, timeouts and non-JSON answers as unavailable", async () => {
    expect(await callAnalysisService("/process", {}, { fetcher: vi.fn().mockRejectedValue(new TypeError("fetch failed")) })).toEqual({ kind: "unavailable" });
    const hanging = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => { init.signal?.addEventListener("abort", () => reject(new Error("timeout"))); }));
    expect(await callAnalysisService("/process", {}, { fetcher: hanging as unknown as typeof fetch, timeoutMs: 20 })).toEqual({ kind: "unavailable" });
    expect(await callAnalysisService("/process", {}, { fetcher: vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })) })).toEqual({ kind: "unavailable" });
  });

  it("never logs the request payload", async () => {
    await callAnalysisService("/process", { file_url: "https://signed.example/secret-link" }, { fetcher: vi.fn().mockRejectedValue(new Error("down")) });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("secret-link");
  });
});
