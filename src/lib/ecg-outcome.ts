import { z } from "zod";
import type { ServiceOutcome } from "@/lib/analysis-service.server";

const processed = z
  .object({
    heart_rate: z.number().nullable(),
    qt_ms: z.number().nullable(),
    qtc_ms: z.number().nullable(),
    pr_ms: z.number().nullable(),
    qrs_ms: z.number().nullable(),
    features: z.record(z.string(), z.unknown()).nullable(),
  })
  .partial();

export const ECG_SERVICE_UNAVAILABLE = "The analysis service didn't respond. It may be starting up, which can take about a minute. Nothing was changed; press Analyze again shortly.";

export type EcgResolution =
  | { ok: true; patch: Record<string, unknown>; history: Record<string, unknown> }
  | { ok: false; patch: Record<string, unknown>; error: string };

/**
 * Decides what to store after an analysis attempt. Only a real service answer
 * may mark a record processed, and only a real refusal may mark it failed.
 */
export function resolveEcgOutcome(outcome: ServiceOutcome, statusBefore: string): EcgResolution {
  // A record left at "processing" by an interrupted run goes back to "uploaded".
  const restore = { status: statusBefore === "processing" ? "uploaded" : statusBefore };
  if (outcome.kind === "ok") {
    const out = processed.safeParse(outcome.body);
    if (!out.success) return { ok: false, patch: restore, error: "The analysis service sent a result that couldn't be read. Nothing was changed." };
    const d = out.data;
    return {
      ok: true,
      patch: { status: "processed", heart_rate: d.heart_rate ?? null, qt_ms: d.qt_ms ?? null, qtc_ms: d.qtc_ms ?? null, pr_ms: d.pr_ms ?? null, qrs_ms: d.qrs_ms ?? null, features: d.features ?? null },
      history: d,
    };
  }
  if (outcome.kind === "rejected") {
    return {
      ok: false,
      patch: { status: "failed", features: { analysis_error: outcome.detail } },
      error: outcome.detail ? `This file couldn't be analysed: ${outcome.detail}` : "This file couldn't be analysed. Check that it matches a supported format.",
    };
  }
  if (outcome.kind === "not_configured") return { ok: false, patch: restore, error: "The ECG processing service isn't connected yet, so no analysis was run." };
  if (outcome.kind === "missing") return { ok: false, patch: restore, error: "The analysis service doesn't support this request yet. Nothing was changed." };
  return { ok: false, patch: restore, error: ECG_SERVICE_UNAVAILABLE };
}
