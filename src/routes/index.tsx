import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity, ArrowRight, Brain, Database, FileHeart, HeartPulse, Layers, Lock, Microscope, Pill, ShieldCheck, Upload, Waves, Cpu, GitBranch, Server, BarChart3, AlertTriangle,
} from "lucide-react";
import { SiteNav } from "@/components/landing/SiteNav";
import { Reveal } from "@/components/landing/Reveal";
import { HeartViewer } from "@/components/heart/HeartViewer";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CardioTwin — Your Heart. Your Digital Twin." },
      { name: "description", content: "AI-powered cardiac digital twin research prototype: ECG insights, explainable AI and patient-specific 3D heart visualization." },
      { property: "og:title", content: "CardioTwin — Your Heart. Your Digital Twin." },
      { property: "og:description", content: "AI-powered cardiac digital twin research prototype for cardiac risk insight and medication safety." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const STEPS = [
  { icon: Upload, title: "Capture", text: "Securely upload ECG recordings and clinical parameters to your private workspace." },
  { icon: Waves, title: "Process", text: "Signal processing extracts intervals such as heart rate, PR, QRS and QTc." },
  { icon: Brain, title: "Model", text: "Machine-learning models estimate risk, with SHAP explaining each contributing factor." },
  { icon: HeartPulse, title: "Visualize", text: "Results map onto your interactive 3D cardiac digital twin." },
];

const FEATURES = [
  { icon: HeartPulse, title: "3D digital twin", text: "Rotate, zoom and explore an anatomical heart with labelled hotspots and a live heartbeat." },
  { icon: Activity, title: "ECG analysis", text: "Upload ECG files, preview waveforms and review extracted features once processing runs." },
  { icon: BarChart3, title: "Explainable insights", text: "Feature-importance charts show why a model scored the way it did." },
  { icon: Pill, title: "Medication safety", text: "Search QT-related drug risk references with sources and review dates." },
  { icon: FileHeart, title: "Reports", text: "Assessment history and PDF export built from your real stored records." },
  { icon: Microscope, title: "AI assistant", text: "Ask questions by text or voice and get plain-language cardiac explanations." },
];

const STACK = [
  { icon: Layers, name: "React + TypeScript", role: "Interactive web platform" },
  { icon: Cpu, name: "Three.js", role: "Real-time 3D heart rendering" },
  { icon: Server, name: "Python FastAPI", role: "ECG signal processing service" },
  { icon: GitBranch, name: "Random Forest / XGBoost", role: "Risk prediction models" },
  { icon: BarChart3, name: "SHAP", role: "Explainable AI" },
  { icon: Database, name: "PostgreSQL", role: "Secure, per-user records" },
];

function Landing() {
  const reduce = useReducedMotion();
  return (
    <div className="min-h-screen bg-background">
      <div className="bg-hero relative overflow-hidden">
        <div className="grid-bg pointer-events-none absolute inset-0 opacity-30 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
        <SiteNav />
        <section className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-28 lg:pt-16">
          <motion.div initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Research prototype · Not a diagnostic tool
            </span>
            <h1 className="mt-6 text-5xl font-bold leading-[1.02] sm:text-6xl lg:text-7xl">
              Your Heart.<br /><span className="text-gradient">Your Digital Twin.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-muted-foreground">
              CardioTwin brings AI-powered cardiac data analysis, ECG insights and explainable AI together in a patient-specific 3D visualization of the heart — so complex cardiac data becomes something you can see and understand.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button size="lg" asChild className="bg-brand shadow-glow h-12 px-6 text-base">
                <Link to="/signup">Get Started <ArrowRight /></Link>
              </Button>
              <Button size="lg" variant="outline" asChild className="h-12 px-6 text-base">
                <a href="#technology">Explore Technology</a>
              </Button>
            </div>
            <dl className="mt-10 grid max-w-md grid-cols-3 gap-6">
              {[["12", "ECG leads supported"], ["5", "Anatomical hotspots"], ["100%", "Private by default"]].map(([v, l]) => (
                <div key={l}>
                  <dt className="font-display text-2xl font-bold">{v}</dt>
                  <dd className="text-xs text-muted-foreground">{l}</dd>
                </div>
              ))}
            </dl>
          </motion.div>
          <motion.div
            className="relative aspect-square w-full"
            initial={reduce ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.9, delay: 0.15 }}
          >
            <div className="absolute inset-[12%] rounded-full bg-primary/25 blur-3xl" />
            <HeartViewer bpm={68} />
            <div className="glass absolute left-0 top-[14%] hidden rounded-xl px-4 py-3 sm:block">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Heart rate</p>
              <p className="font-display text-xl font-bold">68 <span className="text-sm font-medium text-muted-foreground">bpm</span></p>
            </div>
            <div className="glass absolute bottom-[14%] right-0 hidden rounded-xl px-4 py-3 sm:block">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">QTc (sample)</p>
              <p className="font-display text-xl font-bold text-accent">412 <span className="text-sm font-medium text-muted-foreground">ms</span></p>
            </div>
            <p className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[11px] text-muted-foreground">Drag to rotate · scroll to zoom</p>
          </motion.div>
        </section>
      </div>

      <section id="overview" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
        <Reveal className="grid gap-10 lg:grid-cols-[1fr_1.2fr] lg:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-accent">Overview</p>
            <h2 className="mt-3 text-4xl font-bold sm:text-5xl">A living model of one heart — yours.</h2>
          </div>
          <p className="text-lg text-muted-foreground">
            A cardiac digital twin is a computational replica that combines a person’s measurements with anatomical and electrical models. CardioTwin explores how that idea can help people and researchers reason about cardiac risk and medication safety — transparently, and with every assumption visible.
          </p>
        </Reveal>
        <div className="mt-14 grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <Reveal key={s.title} delay={i * 0.08}>
              <div className="group h-full rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-1 hover:border-accent/40 hover:shadow-glow">
                <div className="flex items-center justify-between">
                  <s.icon className="h-6 w-6 text-accent" />
                  <span className="font-display text-sm text-muted-foreground">0{i + 1}</span>
                </div>
                <h3 className="mt-6 text-xl font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="technology" className="scroll-mt-20 border-y border-border bg-sidebar">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-widest text-accent">Technology</p>
            <h2 className="mt-3 max-w-3xl text-4xl font-bold sm:text-5xl">Built on an open, API-ready architecture.</h2>
          </Reveal>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STACK.map((t, i) => (
              <Reveal key={t.name} delay={i * 0.05}>
                <div className="flex items-center gap-4 rounded-2xl border border-border bg-card/60 p-5 transition-colors hover:bg-card">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/15"><t.icon className="h-6 w-6 text-accent" /></div>
                  <div className="min-w-0">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-sm text-muted-foreground">{t.role}</p>
                  </div>
                </div>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-10 rounded-2xl border border-warning/30 bg-warning/5 p-5 text-sm text-muted-foreground">
            <strong className="text-foreground">Integration status:</strong> the web platform, secure storage and AI assistant are live. The ECG-processing FastAPI service and the Random Forest/XGBoost + SHAP models are integration-ready but must be deployed separately before real predictions appear.
          </Reveal>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6">
        <Reveal>
          <p className="text-sm font-semibold uppercase tracking-widest text-accent">Features</p>
          <h2 className="mt-3 text-4xl font-bold sm:text-5xl">Everything around one heart.</h2>
        </Reveal>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.05}>
              <div className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-7 transition-all hover:-translate-y-1 hover:border-primary/50">
                <div className="bg-brand absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-3xl transition-opacity group-hover:opacity-40" />
                <f.icon className="h-7 w-7 text-accent" />
                <h3 className="mt-5 text-xl font-semibold">{f.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="insights" className="scroll-mt-20 px-4 pb-24 sm:px-6">
        <div className="mx-auto grid max-w-7xl gap-8 overflow-hidden rounded-3xl border border-border bg-card p-8 sm:p-12 lg:grid-cols-2">
          <Reveal>
            <p className="text-sm font-semibold uppercase tracking-widest text-accent">Research insights</p>
            <h2 className="mt-3 text-4xl font-bold">Why QT matters.</h2>
            <p className="mt-4 text-muted-foreground">
              The QT interval reflects how long the ventricles take to electrically recover. Many common medicines can lengthen it, and a markedly prolonged QTc is associated with a dangerous rhythm called torsades de pointes. Combining ECG features, electrolytes and medication context is an active area of cardiac AI research.
            </p>
            <ul className="mt-6 space-y-3 text-sm">
              {["QTc is corrected for heart rate (e.g. Bazett, Fridericia).", "Electrolytes like potassium and magnesium influence repolarization.", "Explainable models help clinicians audit what drives a risk estimate."].map((x) => (
                <li key={x} className="flex gap-3"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />{x}</li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.1}>
            <EcgArt />
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-3">
          <Reveal className="lg:col-span-2">
            <div className="h-full rounded-3xl border border-border bg-sidebar p-8 sm:p-10">
              <p className="text-sm font-semibold uppercase tracking-widest text-accent">Platform capabilities</p>
              <div className="mt-6 grid gap-6 sm:grid-cols-2">
                {[["Secure accounts", "Email and Google sign-in with encrypted sessions."], ["Private file storage", "ECG files stored in restricted, per-user folders."], ["Row-level security", "Every record is tied to and visible only by its owner."], ["Exportable reports", "Generate PDFs from your stored assessments."]].map(([t, d]) => (
                  <div key={t}>
                    <p className="font-semibold">{t}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
          <Reveal delay={0.1}>
            <div id="privacy" className="h-full rounded-3xl border border-accent/30 bg-accent/5 p-8">
              <ShieldCheck className="h-8 w-8 text-accent" />
              <h3 className="mt-4 text-2xl font-bold">Privacy first</h3>
              <p className="mt-2 text-sm text-muted-foreground">Your data is never shared or sold. Passwords are never stored in plain text, and you can edit your profile at any time.</p>
              <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Encrypted in transit and at rest</p>
            </div>
          </Reveal>
        </div>
      </section>

      <section id="about" className="scroll-mt-20 px-4 pb-24 sm:px-6">
        <Reveal className="bg-brand mx-auto max-w-7xl rounded-3xl p-10 text-center sm:p-16">
          <h2 className="text-4xl font-bold text-primary-foreground sm:text-5xl">Understand your heart.</h2>
          <p className="mx-auto mt-4 max-w-2xl text-primary-foreground/85">
            CardioTwin is an academic research prototype exploring patient-specific cardiac digital twins for cardiac risk assessment and medication safety.
          </p>
          <Button size="lg" variant="secondary" asChild className="mt-8 h-12 px-6">
            <Link to="/signup">Create your digital twin <ArrowRight /></Link>
          </Button>
        </Reveal>
      </section>

      <footer className="border-t border-border bg-sidebar">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Logo tagline />
            <p className="mt-4 flex max-w-md gap-2 text-xs text-muted-foreground">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
              CardioTwin is a research prototype and not a medical device or diagnostic tool. It does not provide medical advice. Always consult a qualified clinician.
            </p>
          </div>
          <div className="text-sm">
            <p className="font-semibold">Explore</p>
            <ul className="mt-3 space-y-2 text-muted-foreground">
              <li><a href="#overview" className="hover:text-foreground">Overview</a></li>
              <li><a href="#technology" className="hover:text-foreground">Technology</a></li>
              <li><a href="#features" className="hover:text-foreground">Features</a></li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="font-semibold">Account</p>
            <ul className="mt-3 space-y-2 text-muted-foreground">
              <li><Link to="/login" className="hover:text-foreground">Login</Link></li>
              <li><Link to="/signup" className="hover:text-foreground">Sign Up</Link></li>
              <li><a href="#privacy" className="hover:text-foreground">Privacy</a></li>
            </ul>
          </div>
        </div>
        <p className="border-t border-border py-5 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} CardioTwin research project</p>
      </footer>
    </div>
  );
}

function EcgArt() {
  const d = "M0 60 L40 60 L50 55 L60 60 L80 60 L88 64 L95 10 L102 80 L110 60 L140 60 Q160 40 180 60 L220 60 L230 55 L240 60 L260 60 L268 64 L275 10 L282 80 L290 60 L320 60 Q340 40 360 60 L400 60";
  return (
    <div className="relative h-full min-h-64 overflow-hidden rounded-2xl border border-border bg-background p-6">
      <div className="grid-bg absolute inset-0 opacity-40" />
      <svg viewBox="0 0 400 120" className="relative w-full" aria-label="Illustrative ECG trace">
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" className="[stroke-dasharray:900] [animation:dash_4s_linear_infinite] motion-reduce:animate-none" />
        <line x1="88" x2="180" y1="100" y2="100" stroke="var(--violet)" strokeDasharray="4 4" />
        <text x="125" y="115" fill="var(--muted-foreground)" fontSize="10">QT interval</text>
      </svg>
      <style>{`@keyframes dash{from{stroke-dashoffset:900}to{stroke-dashoffset:0}}`}</style>
      <p className="relative mt-4 text-xs text-muted-foreground">Illustrative trace, not patient data.</p>
    </div>
  );
}
