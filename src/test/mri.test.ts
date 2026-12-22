import { describe, expect, it } from "vitest";
import { explainMriRefusal, mriResultCaution } from "@/lib/mri";

const names = { edName: "syn_ed.nii.gz", esName: "syn_es.nii" };
const explain = (detail: string | null) => explainMriRefusal(detail, names);

describe("explainMriRefusal", () => {
  it("points the missing-units refusal at the user's file and the confirmation box, not a command-line flag", () => {
    const text = explain("ed.nii has unspecified spatial units. Verify them before using --assume-mm.");
    expect(text).toContain("The ED mask (syn_ed.nii.gz)");
    expect(text).toContain("tick the units box");
    expect(text).not.toContain("--assume-mm");
  });

  it.each([
    ["es.nii.gz contains labels outside the ACDC label set.", "The ES mask (syn_es.nii)", "0, 1, 2 and 3"],
    ["ed.nii.gz needs LV, RV and myocardium labels.", "The ED mask (syn_ed.nii.gz)", "empty or is missing"],
    ["ed.nii.gz must contain a single 3D segmentation mask.", "The ED mask (syn_ed.nii.gz)", "not a 4D series"],
    ["es.nii has invalid voxel geometry.", "The ES mask (syn_es.nii)", "invalid voxel spacing"],
  ])("names the affected file for %s", (detail, file, reason) => {
    expect(explain(detail)).toContain(file);
    expect(explain(detail)).toContain(reason);
  });

  it("explains a grid mismatch and a phase swap without naming one file", () => {
    expect(explain("ED and ES masks must be on the same voxel grid.")).toContain("aren't on the same voxel grid");
    expect(explain("LV has larger volume at ES. Check phase order and segmentation.")).toContain("left ventricle is larger in the ES mask");
    expect(explain("RV has larger volume at ES. Check phase order and segmentation.")).toContain("right ventricle is larger in the ES mask");
  });

  it.each([
    'Cannot work out file type of "/es.nii"',
    "Compressed file ended before the end-of-stream marker was reached",
    "CRC check failed 0x86817e3e != 0x112ccae3",
    "Expected 49152 bytes, got 4648 bytes from /es.nii\n - could the file be damaged?",
    "Empty file: '/es.nii.gz'",
    "File /es.nii.gz is not a gzip file",
  ])("reports library error %s as an unreadable file", (detail) => {
    const text = explain(detail);
    expect(text).toContain("couldn't be read as a NIfTI file");
    expect(text).not.toMatch(/CRC|bytes|gzip|file type/);
  });

  it("names the ES file when the library error mentions it, and neither file otherwise", () => {
    expect(explain("Empty file: '/es.nii.gz'")).toContain("The ES mask (syn_es.nii)");
    expect(explain("CRC check failed 0x1 != 0x2")).toContain("One of the masks");
  });

  it("always states that nothing was calculated", () => {
    for (const detail of [null, "ED and ES masks must be on the same voxel grid.", "anything else"]) {
      expect(explain(detail)).toContain("No values were calculated.");
    }
  });
});

describe("mriResultCaution", () => {
  const chamber = (stroke: number) => ({ stroke_volume_ml: stroke });
  it("flags identical ED and ES volumes", () => {
    expect(mriResultCaution({ left_ventricle: chamber(0), right_ventricle: chamber(0) })).toContain("two different phases");
  });
  it("stays silent for an ordinary result", () => {
    expect(mriResultCaution({ left_ventricle: chamber(72), right_ventricle: chamber(60) })).toBeNull();
    expect(mriResultCaution({ left_ventricle: chamber(0), right_ventricle: chamber(5) })).toBeNull();
  });
});
