// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyzeReport } from "@/lib/report-ner.server";
import { REPORT_FIXTURE, SYNTHETIC_REPORT } from "./report-fixture";
import { REPORT_LIMIT } from "@/lib/report-ner";
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
function request(text: string) { const body = new FormData(); body.set("text", text); return new Request("http://localhost/api/chat", { method: "POST", body }); }
function configure() { vi.stubEnv("REPORT_NER_URL", "https://private-service.example"); vi.stubEnv("REPORT_NER_TOKEN", "test-only-not-a-real-credential"); }
describe("Report server proxy", () => {
  it("reports a missing dependency without a dev-server 503 or inference", async () => { vi.stubEnv("REPORT_NER_URL", ""); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher); const response = await analyzeReport(request(SYNTHETIC_REPORT)); expect(response.status).toBe(424); expect(await response.json()).toEqual({ error: "Report review service is not connected. You can still use ordinary chat." }); expect(fetcher).not.toHaveBeenCalled(); });
  it("forwards text via multipart and returns only validated mentions without caching", async () => {
    configure(); const fetcher = vi.fn().mockResolvedValue(Response.json({ ...REPORT_FIXTURE, raw_text: "must not return" })); vi.stubGlobal("fetch", fetcher);
    const response = await analyzeReport(request(SYNTHETIC_REPORT)); expect(response.status).toBe(200); expect(await response.json()).toEqual(REPORT_FIXTURE);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://private-service.example/extract");
    expect(fetcher.mock.calls[0]?.[1].body.get("text")).toBe(SYNTHETIC_REPORT);
  });
  it("enforces the text bound server-side", async () => { configure(); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher); expect((await analyzeReport(request("x".repeat(12001)))).status).toBe(422); expect(fetcher).not.toHaveBeenCalled(); });
  it("rejects multiple inputs", async () => { configure(); const body = new FormData(); body.append("text", "one"); body.append("text", "two"); expect((await analyzeReport(new Request("http://localhost/api/chat", { method: "POST", body }))).status).toBe(422); });
  it("strips identifying filenames before forwarding uploads", async () => { configure(); const fetcher = vi.fn().mockResolvedValue(Response.json(REPORT_FIXTURE)); vi.stubGlobal("fetch", fetcher); const body = new FormData(); body.append("file", new File(["%PDF-"], "patient-name.pdf", { type: "application/pdf" })); expect((await analyzeReport(new Request("http://localhost/api/chat", { method: "POST", body }))).status).toBe(200); expect(fetcher.mock.calls[0]?.[1].body.get("file").name).toBe("report.pdf"); });
  it("handles no-text PDFs with a page-image remedy", async () => { configure(); vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ detail: "No readable text. For an image-only PDF, upload its page as an image." }, { status: 422 }))); const response = await analyzeReport(request(SYNTHETIC_REPORT)); expect(await response.json()).toEqual({ error: "No readable text found. If the PDF has no text layer, upload the relevant page as a PNG or JPEG." }); });
  it("does not expose or log private upstream errors", async () => { configure(); vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error(SYNTHETIC_REPORT))); const logger = vi.spyOn(console, "error"); const response = await analyzeReport(request(SYNTHETIC_REPORT)); expect(response.status).toBe(502); expect(await response.json()).toEqual({ error: "Report review is temporarily unavailable." }); expect(logger).not.toHaveBeenCalled(); logger.mockRestore(); });
  it("maps upstream service failures to a safe gateway error, not a dev-server 503", async () => { configure(); vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("private upstream detail", { status: 503 }))); const response = await analyzeReport(request(SYNTHETIC_REPORT)); expect(response.status).toBe(502); expect(await response.json()).toEqual({ error: "Report review is temporarily unavailable." }); expect(response.headers.get("cache-control")).toBe("no-store"); });
  it("rejects oversized multipart requests without Content-Length", async () => { const body = new FormData(); body.append("file", new File([new Uint8Array(REPORT_LIMIT + 40000)], "report.png", { type: "image/png" })); expect((await analyzeReport(new Request("http://localhost/api/chat", { method: "POST", body }))).status).toBe(413); });
});
