import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { HeartViewer } from "@/components/heart/HeartViewer";
import { HEART_HOTSPOTS } from "@/components/heart/hotspots";
import { EcgMonitorTrace } from "@/components/app/EcgMonitorTrace";
import { PageHeader, Panel, SampleBadge } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { useAuth } from "@/hooks/use-auth";
import { ecgQuery, profileQuery } from "@/lib/data";
import { qtcBazett, simulateBeat } from "@/lib/ecg";
import { MONITOR_CURSOR_X, MONITOR_WIDTH, cardiacPhaseAt, formatMonitorTimeAtX } from "@/lib/ecg-monitor";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/digital-twin")({
  head: () => appHead("Digital Twin", "Explore your interactive 3D cardiac digital twin."),
  component: Twin,
});

const DEFAULTS = { bpm: 72, qt: 400, contractility: 80 };

function Twin() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const profile = useQuery({ ...profileQuery(uid), enabled: !!uid });
  const ecg = useQuery({ ...ecgQuery(uid), enabled: !!uid });
  const [p, setP] = useState(DEFAULTS);
  const [cursor, setCursor] = useState(0);
  const beat = simulateBeat(p.bpm, p.qt, 400);
  const qtc = qtcBazett(p.qt, p.bpm);
  const processed = ecg.data?.find((e) => e.status === "processed");

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      setCursor(cardiacPhaseAt(now - start, p.bpm));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [p.bpm]);

  const phase = cursor < 0.16 ? "DIASTOLE · filling" : cursor < 0.16 + p.qt / (60000 / p.bpm) ? "SYSTOLE · ejection" : "DIASTOLE · relaxation";
  const slider = (k: keyof typeof DEFAULTS, label: string, unit: string, min: number, max: number, step = 1) => (
    <div>
      <div className="flex items-center justify-between text-sm"><span className="font-medium">{label}</span><span className="font-display font-semibold text-accent">{p[k]} {unit}</span></div>
      <Slider className="mt-3" min={min} max={max} step={step} value={[p[k]]} onValueChange={([v]) => setP((s) => ({ ...s, [k]: v ?? s[k] }))} aria-label={label} />
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl">
      <PageHeader eyebrow="Patient-specific simulation · prototype" title="Digital Twin" description="An anatomical heart linked to adjustable electrical and mechanical parameters. Simulated values are for exploration only." />
      <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="relative h-[460px] overflow-hidden rounded-3xl border border-border bg-sidebar sm:h-[600px]">
          <div className="absolute inset-[22%] rounded-full bg-primary/20 blur-3xl" />
          <HeartViewer bpm={p.bpm} hotspots autoRotate={false} />
          <div className="pointer-events-none absolute left-4 top-4">
            <p className="font-semibold">Personalized cardiac model</p>
            <p className="text-xs text-muted-foreground">Tap the glowing points to inspect anatomy</p>
            <span className="mt-3 inline-block rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">{phase}</span>
          </div>
          <span className="absolute right-4 top-4 rounded-md border border-border bg-background/60 px-2 py-1 text-xs">Cycle {Math.round(cursor * 100)}%</span>
        </div>
        <div className="space-y-4">
          <Panel>
            <div className="flex items-center justify-between"><p className="font-semibold">Synchronized ECG</p><span className="rounded-md border border-border px-2 py-1 text-xs">QTc {qtc} ms</span></div>
            <div className="mt-1 flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">Lead II · scrolling monitor</p><SampleBadge label="Simulated ECG" /></div>
            <div className="mt-3 h-44"><EcgMonitorTrace points={beat.map((b) => b.v)} phase={cursor} label="Simulated scrolling lead II ECG" /></div>
            <div className="mt-1 grid grid-cols-3 text-[10px] text-muted-foreground">
              <span>{formatMonitorTimeAtX(0, p.bpm)}</span>
              <span className="text-center">Cursor · {formatMonitorTimeAtX(MONITOR_CURSOR_X, p.bpm)}</span>
              <span className="text-right">{formatMonitorTimeAtX(MONITOR_WIDTH, p.bpm)}</span>
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>2 cardiac cycles shown</span><span>RR {Math.round(60000 / p.bpm)} ms</span></div>
          </Panel>
          <Panel>
            <div className="flex items-center justify-between"><p className="font-semibold">Patient parameters</p><SampleBadge label="Simulated" /></div>
            <div className="mt-5 space-y-6">
              {slider("bpm", "Heart rate", "bpm", 40, 160)}
              {slider("qt", "QT interval", "ms", 300, 600, 5)}
              {slider("contractility", "Ventricular contractility", "%", 20, 100)}
            </div>
            {qtc > 470 && <p className="mt-4 rounded-md border border-warning/40 bg-warning/10 p-2 text-xs text-warning">Simulated QTc above 470 ms is commonly considered prolonged in the literature.</p>}
            <Button variant="outline" size="sm" className="mt-4" onClick={() => setP(DEFAULTS)}><RotateCcw /> Reset</Button>
          </Panel>
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel>
          <p className="font-semibold">Patient data</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div><dt className="text-muted-foreground">Name</dt><dd>{profile.data?.full_name ?? "—"}</dd></div>
            <div><dt className="text-muted-foreground">Age</dt><dd>{profile.data?.age ?? "—"}</dd></div>
            <div><dt className="text-muted-foreground">Measured heart rate</dt><dd>{processed?.heart_rate ? `${processed.heart_rate} bpm` : "No processed ECG"}</dd></div>
            <div><dt className="text-muted-foreground">Measured QTc</dt><dd>{processed?.qtc_ms ? `${processed.qtc_ms} ms` : "No processed ECG"}</dd></div>
          </dl>
        </Panel>
        <Panel>
          <p className="font-semibold">Anatomy guide</p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            {HEART_HOTSPOTS.map((h) => <li key={h.id}><span className="font-medium">{h.label}</span><p className="text-xs text-muted-foreground">{h.detail}</p></li>)}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
