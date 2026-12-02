import { describe, expect, it } from "vitest";
import { parseEcgText, qtcBazett } from "@/lib/ecg";

describe("ECG helpers", () => {
  it("Bazett QTc equals QT at 60 bpm", () => expect(qtcBazett(400, 60)).toBe(400));
  it("Bazett QTc at 90 bpm", () => expect(qtcBazett(360, 90)).toBe(441));
  it("parses the last numeric column and skips headers", () => {
    expect(parseEcgText("time,mv\n0,0.1\n1,0.5\n2,-0.2")).toEqual([0.1, 0.5, -0.2]);
  });
});
