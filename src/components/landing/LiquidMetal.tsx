import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";

const LiquidMetalScene = lazy(() => import("./LiquidMetalScene"));

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {}
  override render() {
    return this.state.failed ? <StaticFallback /> : this.props.children;
  }
}

function StaticFallback() {
  return (
    <div
      aria-hidden
      className="absolute inset-0"
      style={{
        background:
          "radial-gradient(circle at 60% 45%, rgba(203,213,225,0.35), rgba(59,130,246,0.15) 25%, rgba(251,146,60,0.08) 40%, transparent 60%)",
      }}
    />
  );
}

function Gate() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => setOk(hasWebGL()), []);
  if (ok === null) return null;
  if (!ok) return <StaticFallback />;
  return (
    <SceneBoundary>
      <Suspense fallback={null}>
        <LiquidMetalScene />
      </Suspense>
    </SceneBoundary>
  );
}

export function LiquidMetal() {
  return (
    <ClientOnly fallback={null}>
      <Gate />
    </ClientOnly>
  );
}
