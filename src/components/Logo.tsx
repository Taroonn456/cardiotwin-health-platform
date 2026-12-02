import { Link } from "@tanstack/react-router";

export function LogoMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="ctg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="var(--sidebar)" />
      <path d="M32 50S13 38.5 13 25.5C13 19 18 14 24 14c3.6 0 6.4 1.8 8 4.5C33.6 15.8 36.4 14 40 14c6 0 11 5 11 11.5C51 38.5 32 50 32 50z" fill="none" stroke="url(#ctg)" strokeWidth="4" strokeLinejoin="round" />
      <path d="M16 31h9l3-6 5 12 3-6h12" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ tagline = false }: { tagline?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="CardioTwin home">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="font-display text-lg font-bold tracking-tight">
          Cardio<span className="text-gradient">Twin</span>
        </span>
        {tagline && <span className="mt-1 hidden text-[10px] text-muted-foreground sm:block">Understand Your Heart. Empower Better Decisions.</span>}
      </span>
    </Link>
  );
}
