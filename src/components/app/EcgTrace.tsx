export function EcgTrace({ points, height = 160, cursor, label }: { points: number[]; height?: number; cursor?: number; label: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const w = 1000;
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${((i / (points.length - 1)) * w).toFixed(1)} ${(height - 10 - ((p - min) / span) * (height - 20)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={label}>
      <defs>
        <pattern id="ecg-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="var(--border)" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={w} height={height} fill="url(#ecg-grid)" />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {cursor !== undefined && <line x1={cursor * w} x2={cursor * w} y1="0" y2={height} stroke="var(--warning)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}
