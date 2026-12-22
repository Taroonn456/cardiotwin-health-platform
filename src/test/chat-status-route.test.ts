// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const { verify, captured } = vi.hoisted(() => ({ verify: vi.fn(), captured: { get: null as null | ((args: { request: Request }) => Promise<Response>) } }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: { server: { handlers: { GET: (args: { request: Request }) => Promise<Response> } } }) => { captured.get = options.server.handlers.GET; return options; } }));
vi.mock("@/lib/api-auth.server", () => ({ verifyBearer: verify }));
vi.mock("@/lib/report-ner.server", () => ({ analyzeReport: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ streamResponse: vi.fn(), GatewayError: class extends Error {} }));
import "@/routes/api/chat";
const status = () => captured.get!({ request: new Request("http://localhost/api/chat") });
beforeEach(() => { verify.mockResolvedValue({ userId: "test-user" }); });
afterEach(() => { vi.unstubAllEnvs(); });

it("reports report review as not connected until both settings exist, without exposing them", async () => {
  vi.stubEnv("REPORT_NER_URL", ""); vi.stubEnv("REPORT_NER_TOKEN", "");
  expect(await (await status()).json()).toEqual({ reportReview: false });
  vi.stubEnv("REPORT_NER_URL", "https://ner.test");
  expect(await (await status()).json()).toEqual({ reportReview: false });
  vi.stubEnv("REPORT_NER_TOKEN", "synthetic-code");
  const text = await (await status()).text();
  expect(JSON.parse(text)).toEqual({ reportReview: true });
  expect(text).not.toContain("ner.test"); expect(text).not.toContain("synthetic-code");
});

it("requires sign-in for the status check", async () => {
  verify.mockResolvedValue(new Response("Unauthorized", { status: 401 }));
  expect((await status()).status).toBe(401);
});
