export const MONITOR_WIDTH = 1000;
export const MONITOR_CURSOR_X = 720;
export const MONITOR_CYCLE_WIDTH = 500;
export const MONITOR_FIRST_CYCLE = 2;

/** Keep a cardiac phase in the half-open interval [0, 1). */
export function wrapCardiacPhase(phase: number) {
  return ((phase % 1) + 1) % 1;
}

/** Phase shared by the simulated heart and its ECG at a given elapsed time. */
export function cardiacPhaseAt(elapsedMs: number, bpm: number) {
  return wrapCardiacPhase(elapsedMs / (60000 / bpm));
}

/** Translate the repeated trace left while the sampling cursor stays fixed. */
export function monitorTranslation(phase: number) {
  return MONITOR_CURSOR_X - (MONITOR_FIRST_CYCLE + wrapCardiacPhase(phase)) * MONITOR_CYCLE_WIDTH;
}

/** Time at a chart position, relative to the fixed cursor, in milliseconds. */
export function formatMonitorTimeAtX(x: number, bpm: number) {
  const rr = 60000 / bpm;
  const milliseconds = Math.round(((x - MONITOR_CURSOR_X) / MONITOR_CYCLE_WIDTH) * rr);
  return `${milliseconds > 0 ? "+" : ""}${milliseconds} ms`;
}
