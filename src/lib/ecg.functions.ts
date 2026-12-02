import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
    const serviceUrl = process.env["ECG_SERVICE_URL"];
    const { data: rec, error } = await supabase.from("ecg_records").select("*").eq("id", data.id).maybeSingle();
    if (error || !rec) return { ok: false as const, error: "ECG record not found" };
    if (!serviceUrl) return { ok: false as const, error: "The ECG processing service isn't connected yet, so no analysis was run." };
    const { data: signed } = await supabase.storage.from("ecg-files").createSignedUrl(rec.file_path, 600);
    if (!signed) return { ok: false as const, error: "Couldn't access the file" };
    await supabase.from("ecg_records").update({ status: "processing" }).eq("id", rec.id);
    try {
      const res = await fetch(`${serviceUrl.replace(/\/$/, "")}/process`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(process.env["ECG_SERVICE_TOKEN"] ? { authorization: `Bearer ${process.env["ECG_SERVICE_TOKEN"]}` } : {}) },
        body: JSON.stringify({ file_url: signed.signedUrl, file_name: rec.file_name }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const out = z
        .object({ heart_rate: z.number().nullable(), qt_ms: z.number().nullable(), qtc_ms: z.number().nullable(), pr_ms: z.number().nullable(), qrs_ms: z.number().nullable(), features: z.record(z.string(), z.unknown()).nullable() })
        .partial()
        .parse(await res.json());
      await supabase
        .from("ecg_records")
        .update({ status: "processed", heart_rate: out.heart_rate ?? null, qt_ms: out.qt_ms ?? null, qtc_ms: out.qtc_ms ?? null, pr_ms: out.pr_ms ?? null, qrs_ms: out.qrs_ms ?? null, features: (out.features ?? null) as never })
        .eq("id", rec.id);
      await supabase.from("assessment_history").insert({ user_id: rec.user_id, kind: "ecg_processed", summary: `ECG processed: ${rec.file_name}`, data: out as never });
      return { ok: true as const };
    } catch (e) {
      console.error("ECG service error", e);
      await supabase.from("ecg_records").update({ status: "failed" }).eq("id", rec.id);
      return { ok: false as const, error: "The processing service returned an error." };
    }
  });
