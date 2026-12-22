/** Client-safe helpers for the MRI mask workflow: plain-language refusals and result cautions. */

type Chamber = { stroke_volume_ml: number };
type Names = { edName: string; esName: string };

const NOTHING = " No values were calculated.";

/** The service names the files it received `ed.nii[.gz]` / `es.nii[.gz]`; map that back to the user's file. */
function fileLabel(detail: string, { edName, esName }: Names): string | null {
  const phase = /(?:^|[\s/"'])(ed|es)\.nii(?:\.gz)?\b/i.exec(detail)?.[1]?.toLowerCase();
  if (phase === "ed") return `The ED mask (${edName})`;
  if (phase === "es") return `The ES mask (${esName})`;
  return null;
}

/**
 * Turns the analysis service's refusal reason into wording that refers to the
 * user's own files and the controls on the page. The reason itself is never
 * changed in meaning, and an unrecognised reason is reported as an unreadable file.
 */
export function explainMriRefusal(detail: string | null, names: Names): string {
  if (!detail) return `These masks couldn't be used.${NOTHING}`;
  const file = fileLabel(detail, names);
  const subject = file ?? "One of the masks";
  if (/unspecified spatial units/i.test(detail)) return `${subject} doesn't record its measurement units. If you have confirmed the spacing is in millimetres, tick the units box and calculate again.${NOTHING}`;
  if (/single 3D/i.test(detail)) return `${subject} must hold one 3D mask for a single phase, not a 4D series.${NOTHING}`;
  if (/invalid voxel geometry/i.test(detail)) return `${subject} has invalid voxel spacing, so volumes can't be worked out.${NOTHING}`;
  if (/outside the ACDC label set/i.test(detail)) return `${subject} contains values other than the whole-number labels 0, 1, 2 and 3.${NOTHING}`;
  if (/needs LV, RV and myocardium/i.test(detail)) return `${subject} is empty or is missing the right ventricle (1), myocardium (2) or left ventricle (3).${NOTHING}`;
  if (/same voxel grid/i.test(detail)) return `The ED and ES masks aren't on the same voxel grid: their size, spacing or position differ. Use two masks from the same scan.${NOTHING}`;
  const larger = /\b(LV|RV) has larger volume at ES/i.exec(detail)?.[1]?.toUpperCase();
  if (larger) return `The ${larger === "LV" ? "left" : "right"} ventricle is larger in the ES mask than in the ED mask. Check that the two files aren't swapped and that the segmentation is correct.${NOTHING}`;
  if (/must be \.nii/i.test(detail)) return `Masks must be .nii or .nii.gz files.${NOTHING}`;
  return `${subject} couldn't be read as a NIfTI file. It may be damaged, incomplete or saved in another format.${NOTHING}`;
}

/** A caution to show beside a result that is arithmetically valid but probably a selection mistake. */
export function mriResultCaution(result: { left_ventricle: Chamber; right_ventricle: Chamber }): string | null {
  if (result.left_ventricle.stroke_volume_ml === 0 && result.right_ventricle.stroke_volume_ml === 0) {
    return "Both ventricles have the same volume in the ED and ES masks, so the ejection fraction is 0%. Check that you chose two different phases.";
  }
  return null;
}
