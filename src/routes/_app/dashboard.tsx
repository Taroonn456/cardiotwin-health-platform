import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { Activity, ArrowRight, ClipboardCheck, FileHeart, HeartPulse, Timer, User } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { displayName, ecgQuery, historyQuery, profileQuery } from "@/lib/data";
import { HeartViewer } from "@/components/heart/HeartViewer";
import { EcgTrace } from "@/components/app/EcgTrace";
import { Panel, SampleBadge } from "@/components/app/PageHeader";
import { appHead } from "@/components/app/head";
import { simulateBeat } from "@/lib/ecg";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => appHead("Dashboard", "Your personalized cardiac digital twin dashboard."),
  component: Dashboard,
});

function Dashboard() {
  const { user } = useAuth();
  const uid = user?.id ?? "";
  const profile = useQuery({ ...profileQuery(uid), enabled: !!uid });
  const ecg = useQuery({ ...ecgQuery(uid), enabled: !!uid });
  const history = useQuery({ ...historyQuery(uid), enabled: !!uid });
  const reduce = useReducedMotion();
  const name = displayName(profile.data?.full_name, user?.email, user?.user_metadata);
  const latest = ecg.data?.[0];
  const processed = ecg.data?.find((e) => e.status === "processed");
  const beat = simulateBeat(72, 400, 300);
  const trace = [...beat, ...beat, ...beat].map((p) => p.v);

  const cards = [
    { icon: User, label: "Patient profile", value: profile.isLoading ? null : profile.data ? `${profile.data.age} yrs` : "Incomplete", sub: profile.data?.location ?? "Add your details", to: "/profile" as const },
    { icon: HeartPulse, label: "Heart rate", value: ecg.isLoading ? null : processed?.heart_rate ? `${processed.heart_rate} bpm` : "—", sub: processed ? "From latest processed ECG" : "No processed ECG yet", to: "/ecg" as const },
    { icon: Timer, label: "QTc", value: ecg.isLoading ? null : processed?.qtc_ms ? `${processed.qtc_ms} ms` : "—", sub: processed ? "Bazett corrected" : "Awaiting ECG processing", to: "/ecg" as const },
    { icon: Activity, label: "Latest ECG", value: ecg.isLoading ? null : latest ? new Date(latest.created_at).toLocaleDateString() : "None", sub: latest ? latest.file_name : "Upload a file", to: "/ecg" as const },
    { icon: ClipboardCheck, label: "Assessment status", value: history.isLoading ? null : `${history.data?.length ?? 0} entries`, sub: latest?.status === "processed" ? "Up to date" : latest ? "Processing pending" : "Not started", to: "/reports" as const },
  ];

  return (
    <div className="mx-auto max-w-7xl">
      <motion.div initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">Overview</p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Welcome back, {name.split(" ")[0]}.</h1>
        <p className="mt-2 text-muted-foreground">Here's your cardiac digital twin at a glance.</p>
      </motion.div>

      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-5">
        {cards.map((c, i) => (
          <motion.div key={c.label} initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={i === 4 ? "col-span-2 lg:col-span-1" : ""}>
            <Link to={c.to} className="group block h-full rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-accent/40">
              <div className="flex items-center justify-between"><c.icon className="h-5 w-5 text-accent" /><ArrowRight className="h-4 w-4 opacity-0 transition-opacity group-hover:opacity-100" /></div>
              <p className="mt-4 text-xs text-muted-foreground">{c.label}</p>
              {c.value === null ? <Skeleton className="mt-1 h-7 w-20" /> : <p className="font-display mt-1 text-2xl font-bold">{c.value}</p>}
              <p className="mt-1 truncate text-xs text-muted-foreground">{c.sub}</p>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1fr_2fr_1fr]">
        <div className="order-2 space-y-4 xl:order-1">
          <Panel>
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">Rhythm</p><SampleBadge label="Simulated" /></div>
            <p className="font-display mt-3 text-3xl font-bold">Sinus</p>
            <p className="text-xs text-muted-foreground">Visualization rhythm at 72 bpm</p>
          </Panel>
          <Panel>
            <div className="flex items-center justify-between"><p className="text-sm font-semibold">Intervals</p><SampleBadge /></div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[["PR", "160"], ["QRS", "92"], ["QT", "400"]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-secondary p-2"><dt className="text-[10px] text-muted-foreground">{k}</dt><dd className="font-display font-bold">{v}<span className="text-[10px] text-muted-foreground"> ms</span></dd></div>
              ))}
            </dl>
          </Panel>
        </div>
        <div className="relative order-1 h-[420px] overflow-hidden rounded-3xl border border-border bg-sidebar sm:h-[520px] xl:order-2">
          <div className="absolute inset-[20%] rounded-full bg-primary/25 blur-3xl" />
          <HeartViewer bpm={72} />
          <div className="absolute left-4 top-4"><p className="text-sm font-semibold">Your digital twin</p><p className="text-xs text-muted-foreground">Drag to rotate · scroll to zoom</p></div>
          <Button asChild size="sm" variant="secondary" className="absolute bottom-4 right-4"><Link to="/digital-twin">Open twin <ArrowRight /></Link></Button>
        </div>
        <div className="order-3 space-y-4">
          <Panel>
            <p className="text-sm font-semibold">Next steps</p>
            <ul className="mt-3 space-y-2 text-sm">
              {!profile.data && <li><Link to="/profile" className="flex items-center gap-2 text-accent hover:underline"><User className="h-4 w-4" />Complete your profile</Link></li>}
              <li><Link to="/ecg" className="flex items-center gap-2 text-accent hover:underline"><Activity className="h-4 w-4" />Upload an ECG file</Link></li>
              <li><Link to="/medication-safety" className="flex items-center gap-2 text-accent hover:underline"><FileHeart className="h-4 w-4" />Check medication QT risk</Link></li>
            </ul>
          </Panel>
          <Panel>
            <p className="text-sm font-semibold">Recent activity</p>
            {history.isLoading ? <Skeleton className="mt-3 h-12" /> : (history.data?.length ?? 0) === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {history.data?.slice(0, 4).map((h) => <li key={h.id} className="truncate text-muted-foreground"><span className="text-foreground">{h.summary}</span> · {new Date(h.created_at).toLocaleDateString()}</li>)}
              </ul>
            )}
          </Panel>
        </div>
      </div>

      <Panel className="mt-4">
        <div className="flex items-center justify-between"><p className="text-sm font-semibold">Lead II</p><SampleBadge label="Simulated waveform" /></div>
        <div className="mt-3 h-36"><EcgTrace points={trace} label="Simulated lead II ECG" /></div>
      </Panel>
    </div>
  );
}
