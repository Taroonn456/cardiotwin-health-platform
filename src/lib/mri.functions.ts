import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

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
    if (!data.edPath.startsWith(`${userId}/`) || !data.esPath.startsWith(`${userId}/`)) return { ok: false as const, error: "Files not found." };
    const serviceUrl = process.env["ECG_SERVICE_URL"];
    if (!serviceUrl) return { ok: false as const, error: "The analysis service isn't connected yet, so no calculation was run." };
    const [ed, es] = await Promise.all([data.edPath, data.esPath].map((p) => supabase.storage.from("ecg-files").createSignedUrl(p, 600)));
    if (!ed?.data || !es?.data) return { ok: false as const, error: "Couldn't access the uploaded files." };
    try {
      const res = await fetch(`${serviceUrl.replace(/\/$/, "")}/mri/biomarkers`, {
        method: "POST",
        headers: { "content-type": "application/json", ...(process.env["ECG_SERVICE_TOKEN"] ? { authorization: `Bearer ${process.env["ECG_SERVICE_TOKEN"]}` } : {}) },
        body: JSON.stringify({ ed_url: ed.data.signedUrl, es_url: es.data.signedUrl, ed_name: data.edName, es_name: data.esName, assume_mm: data.assumeMm }),
      });
      const body = (await res.json().catch(() => null)) as { detail?: unknown; biomarkers?: unknown } | null;
      if (res.status === 422) return { ok: false as const, error: typeof body?.detail === "string" ? body.detail : "These masks couldn't be used." };
      if (res.status === 404) return { ok: false as const, error: "The analysis service hasn't been updated with MRI support yet." };
      if (!res.ok) throw new Error(String(res.status));
      const result = mriResultSchema.parse(body?.biomarkers);
      await supabase.from("assessment_history").insert({
        user_id: userId, kind: "mri_biomarkers",
        summary: `MRI masks analysed: LV EF ${result.left_ventricle.ejection_fraction_percent.toFixed(1)}%`,
        data: { ...result, ed_file: data.edName, es_file: data.esName, validated: false } as never,
      });
      return { ok: true as const, result };
    } catch (e) {
      console.error("MRI service error", e);
      return { ok: false as const, error: "The analysis service returned an error." };
    }
  });
