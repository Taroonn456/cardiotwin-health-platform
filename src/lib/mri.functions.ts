import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { callAnalysisService } from "@/lib/analysis-service.server";
import { explainMriRefusal } from "@/lib/mri";

const chamber = z.object({
  end_diastolic_volume_ml: z.number(),
  end_systolic_volume_ml: z.number(),
  stroke_volume_ml: z.number(),
  ejection_fraction_percent: z.number(),
});
export const mriResultSchema = z.object({
  left_ventricle: chamber,
  right_ventricle: chamber,
  myocardium_volume_ml: z.object({ end_diastole: z.number(), end_systole: z.number() }),
});
export type MriResult = z.infer<typeof mriResultSchema>;

/** Sends paired ED/ES segmentation masks (already in the user's private storage) to the external service. */
export const requestMriBiomarkers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      edPath: z.string().min(1), esPath: z.string().min(1),
      edName: z.string().regex(/\.nii(\.gz)?$/i), esName: z.string().regex(/\.nii(\.gz)?$/i),
      assumeMm: z.boolean(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const own = `${userId}/mri/`;
    if (!data.edPath.startsWith(own) || !data.esPath.startsWith(own)) return { ok: false as const, error: "Files not found." };
    if (!process.env["ECG_SERVICE_URL"]) return { ok: false as const, error: "The analysis service isn't connected yet, so no calculation was run." };
    const [ed, es] = await Promise.all([data.edPath, data.esPath].map((p) => supabase.storage.from("ecg-files").createSignedUrl(p, 600)));
    if (!ed?.data || !es?.data) return { ok: false as const, error: "Couldn't access the uploaded files." };
    const outcome = await callAnalysisService("/mri/biomarkers", { ed_url: ed.data.signedUrl, es_url: es.data.signedUrl, ed_name: data.edName, es_name: data.esName, assume_mm: data.assumeMm });
    if (outcome.kind === "rejected") return { ok: false as const, error: explainMriRefusal(outcome.detail, { edName: data.edName, esName: data.esName }) };
    if (outcome.kind === "missing") return { ok: false as const, error: "The analysis service hasn't been updated with MRI support yet." };
    if (outcome.kind !== "ok") return { ok: false as const, error: "The analysis service didn't respond. It may be starting up, which can take about a minute. No calculation was run; try again shortly." };
    const parsed = mriResultSchema.safeParse((outcome.body as { biomarkers?: unknown }).biomarkers);
    if (!parsed.success) return { ok: false as const, error: "The analysis service sent a result that couldn't be read. No values are shown." };
    const result = parsed.data;
    const stored = await supabase.from("assessment_history").insert({
      user_id: userId, kind: "mri_biomarkers",
      summary: `MRI masks analysed: LV EF ${result.left_ventricle.ejection_fraction_percent.toFixed(1)}%`,
      data: { ...result, ed_file: data.edName, es_file: data.esName, validated: false } as never,
    });
    if (stored.error) console.error("MRI result not saved", stored.error.code);
    return { ok: true as const, result, saved: !stored.error };
  });
