import { useEffect, useRef } from "react";

/** Animated 2D liquid-chrome blob used when WebGL is unavailable. */
export function LiquidMetalFallback() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    let raf = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const resize = () => {
      const d = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = canvas.clientWidth * d;
      canvas.height = canvas.clientHeight * d;
    };
    resize();
    window.addEventListener("resize", resize);
    const draw = (ms: number) => {
      const t = ms / 1000;
      const w = canvas.width, h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const wide = w / h > 1.2;
      const cx = wide ? w * 0.7 : w * 0.5;
      const cy = h * 0.5 + Math.sin(t * 0.6) * h * 0.02;
      const R = Math.min(w, h) * (wide ? 0.3 : 0.32);
      const pts: [number, number][] = [];
      const N = 96;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2 + t * 0.15;
        const r = R * (1 + 0.12 * Math.sin(3 * a + t * 0.9) + 0.07 * Math.sin(5 * a - t * 1.3) + 0.04 * Math.cos(7 * a + t * 0.7));
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      ctx.beginPath();
      for (let i = 0; i < N; i++) {
        const p = pts[i]!, n = pts[(i + 1) % N]!;
        const mx = (p[0] + n[0]) / 2, my = (p[1] + n[1]) / 2;
        if (i === 0) ctx.moveTo(mx, my); else ctx.quadraticCurveTo(p[0], p[1], mx, my);
      }
      ctx.closePath();
      ctx.save();
      ctx.shadowColor = "rgba(59,130,246,0.35)";
      ctx.shadowBlur = R * 0.4;
      const base = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
      const s = Math.sin(t * 0.5) * 0.1;
      base.addColorStop(0, "#f8fafc");
      base.addColorStop(0.25 + s, "#94a3b8");
      base.addColorStop(0.45 + s, "#1e293b");
      base.addColorStop(0.6 + s, "#3b82f6");
      base.addColorStop(0.8, "#fb923c");
      base.addColorStop(1, "#0f172a");
      ctx.fillStyle = base;
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.clip();
      const blobs: [number, number, number, string][] = [
        [-0.35 + Math.sin(t * 0.7) * 0.15, -0.4 + Math.cos(t * 0.5) * 0.1, 0.55, "rgba(255,255,255,0.9)"],
        [0.4 + Math.cos(t * 0.6) * 0.15, 0.3 + Math.sin(t * 0.8) * 0.15, 0.6, "rgba(251,146,60,0.55)"],
        [-0.45 + Math.sin(t * 0.4) * 0.1, 0.35, 0.6, "rgba(59,130,246,0.6)"],
        [0.15 + Math.sin(t * 1.1) * 0.2, -0.15, 0.25, "rgba(255,247,237,0.8)"],
      ];
      for (const [ox, oy, rr, col] of blobs) {
        const g = ctx.createRadialGradient(cx + ox * R, cy + oy * R, 0, cx + ox * R, cy + oy * R, rr * R);
        g.addColorStop(0, col);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(cx - R * 1.5, cy - R * 1.5, R * 3, R * 3);
      }
      ctx.restore();
      if (!reduce) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
