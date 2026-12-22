import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAnalysisService } from "@/lib/analysis-service.server";
import { resolveEcgOutcome } from "@/lib/ecg-outcome";

/**
 * Sends an uploaded ECG to the external Python FastAPI processing service.
 * Expected service contract: POST {ECG_SERVICE_URL}/process { file_url } ->
 * { heart_rate, qt_ms, qtc_ms, pr_ms, qrs_ms, features }
 */
export const requestEcgProcessing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const { data: rec, error } = await supabase.from("ecg_records").select("*").eq("id", data.id).maybeSingle();
    if (error || !rec) return { ok: false as const, error: "ECG record not found" };
    if (!process.env["ECG_SERVICE_URL"]) return { ok: false as const, error: "The ECG processing service isn't connected yet, so no analysis was run." };
    const { data: signed } = await supabase.storage.from("ecg-files").createSignedUrl(rec.file_path, 600);
    if (!signed) return { ok: false as const, error: "The stored file couldn't be opened. Nothing was changed." };
    await supabase.from("ecg_records").update({ status: "processing" }).eq("id", rec.id);
    const outcome = await callAnalysisService("/process", { file_url: signed.signedUrl, file_name: rec.file_name });
    const resolved = resolveEcgOutcome(outcome, rec.status);
    const saved = await supabase.from("ecg_records").update(resolved.patch as never).eq("id", rec.id);
    if (saved.error) {
      console.error("ECG result not saved", saved.error.code);
      await supabase.from("ecg_records").update({ status: rec.status === "processing" ? "uploaded" : rec.status }).eq("id", rec.id);
      return { ok: false as const, error: "The result couldn't be saved. Press Analyze again." };
    }
    if (!resolved.ok) return { ok: false as const, error: resolved.error };
    await supabase.from("assessment_history").insert({ user_id: rec.user_id, kind: "ecg_processed", summary: `ECG processed: ${rec.file_name}`, data: resolved.history as never });
    return { ok: true as const };
  });
