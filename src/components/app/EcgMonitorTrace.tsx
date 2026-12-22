import {
  MONITOR_CYCLE_WIDTH,
  MONITOR_CURSOR_X,
  MONITOR_FIRST_CYCLE,
  MONITOR_WIDTH,
  monitorTranslation,
  wrapCardiacPhase,
} from "@/lib/ecg-monitor";

const CYCLE_COUNT = 6;

export function EcgMonitorTrace({ points, phase, height = 160, label }: { points: number[]; phase: number; height?: number; label: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const wrappedPhase = wrapCardiacPhase(phase);
  let d = "";

  for (let cycle = 0; cycle < CYCLE_COUNT; cycle += 1) {
    points.forEach((point, index) => {
      const x = (cycle + index / (points.length - 1)) * MONITOR_CYCLE_WIDTH;
      const y = height - 10 - ((point - min) / span) * (height - 20);
      d += `${cycle === 0 && index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    });
  }

  return (
    <svg
      viewBox={`0 0 ${MONITOR_WIDTH} ${height}`}
      preserveAspectRatio="none"
      className="h-full w-full"
      role="img"
      aria-label={label}
      data-phase={wrappedPhase.toFixed(4)}
    >
      <defs>
        <pattern id="ecg-monitor-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="var(--border)" strokeWidth="1" />
        </pattern>
        <clipPath id="ecg-monitor-clip">
          <rect width={MONITOR_WIDTH} height={height} />
        </clipPath>
      </defs>
      <rect width={MONITOR_WIDTH} height={height} fill="url(#ecg-monitor-grid)" />
      <g clipPath="url(#ecg-monitor-clip)">
        <g data-testid="scrolling-ecg-waveform" transform={`translate(${monitorTranslation(wrappedPhase)} 0)`}>
          <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </g>
      </g>
      <line
        data-testid="scrolling-ecg-cursor"
        data-first-cycle={MONITOR_FIRST_CYCLE}
        x1={MONITOR_CURSOR_X}
        x2={MONITOR_CURSOR_X}
        y1="0"
        y2={height}
        stroke="var(--warning)"
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
