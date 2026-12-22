import { describe, expect, it } from "vitest";
import {
  MONITOR_CURSOR_X,
  MONITOR_CYCLE_WIDTH,
  MONITOR_FIRST_CYCLE,
  MONITOR_WIDTH,
  cardiacPhaseAt,
  formatMonitorTimeAtX,
  monitorTranslation,
  wrapCardiacPhase,
} from "@/lib/ecg-monitor";

describe("Digital Twin scrolling ECG", () => {
  it("keeps phase continuous across successive cardiac cycles", () => {
    const rr = 60000 / 72;
    expect(cardiacPhaseAt(rr - 1, 72)).toBeCloseTo(0.9988, 3);
    expect(cardiacPhaseAt(rr, 72)).toBe(0);
    expect(cardiacPhaseAt(rr + rr / 4, 72)).toBeCloseTo(0.25, 8);
    expect(cardiacPhaseAt(2 * rr + rr / 2, 72)).toBeCloseTo(0.5, 8);
  });

  it("advances the shared phase at the selected heart rate", () => {
    expect(cardiacPhaseAt(250, 60)).toBeCloseTo(0.25, 8);
    expect(cardiacPhaseAt(250, 120)).toBeCloseTo(0.5, 8);
  });

  it("keeps the stationary cursor on the current simulated beat phase", () => {
    for (const phase of [0, 0.16, 0.25, 0.5, 0.75, 0.999]) {
      const cycleAtCursor = (MONITOR_CURSOR_X - monitorTranslation(phase)) / MONITOR_CYCLE_WIDTH;
      expect(wrapCardiacPhase(cycleAtCursor - MONITOR_FIRST_CYCLE)).toBeCloseTo(phase, 8);
    }
  });

  it("wraps the moving trace by exactly one repeated beat", () => {
    const beforeWrap = monitorTranslation(0.999999);
    const afterWrap = monitorTranslation(0);
    expect(beforeWrap - afterWrap).toBeCloseTo(-MONITOR_CYCLE_WIDTH, 2);
  });

  it.each([
    { bpm: 60, left: "-1440 ms", right: "+560 ms" },
    { bpm: 72, left: "-1200 ms", right: "+467 ms" },
    { bpm: 120, left: "-720 ms", right: "+280 ms" },
  ])("labels the two-cycle window relative to the cursor at $bpm bpm", ({ bpm, left, right }) => {
    expect(formatMonitorTimeAtX(0, bpm)).toBe(left);
    expect(formatMonitorTimeAtX(MONITOR_CURSOR_X, bpm)).toBe("0 ms");
    expect(formatMonitorTimeAtX(MONITOR_WIDTH, bpm)).toBe(right);
  });
});
