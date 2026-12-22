/**
 * One guarded call to the external analysis service (ECG_SERVICE_URL).
 * It separates "the service refused this input" from "the service could not
 * be reached", so a sleeping or failing host is never recorded as a bad file.
 */
export type ServiceOutcome =
  | { kind: "ok"; body: unknown }
  | { kind: "rejected"; detail: string | null }
  | { kind: "missing" }
  | { kind: "not_configured" }
  | { kind: "unavailable" };

export const ANALYSIS_TIMEOUT_MS = 120_000;

export async function callAnalysisService(
  path: string,
  payload: unknown,
  options: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<ServiceOutcome> {
  const base = process.env["ECG_SERVICE_URL"];
  if (!base) return { kind: "not_configured" };
  const token = process.env["ECG_SERVICE_TOKEN"];
  let response: Response;
  try {
    response = await (options.fetcher ?? fetch)(`${base.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(options.timeoutMs ?? ANALYSIS_TIMEOUT_MS),
    });
  } catch {
    // Timeouts and network failures; never log the payload (it holds signed file links).
    console.error("analysis service unreachable", path);
    return { kind: "unavailable" };
  }
  if (response.status === 404) return { kind: "missing" };
  if (response.status === 422) {
    const body: unknown = await response.json().catch(() => null);
    const detail = body && typeof body === "object" && "detail" in body && typeof body.detail === "string" ? body.detail.trim().slice(0, 300) : "";
    return { kind: "rejected", detail: detail || null };
  }
  if (!response.ok) {
    console.error("analysis service status", path, response.status);
    return { kind: "unavailable" };
  }
  const body: unknown = await response.json().catch(() => undefined);
  if (body === undefined || body === null || typeof body !== "object") return { kind: "unavailable" };
  return { kind: "ok", body };
}
