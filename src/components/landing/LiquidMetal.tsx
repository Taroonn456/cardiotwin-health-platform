import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { LiquidMetalFallback } from "./LiquidMetalFallback";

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

const StaticFallback = LiquidMetalFallback;

function Gate() {
  const [ok, setOk] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => setOk(hasWebGL()), []);
  if (ok === null) return null;
  if (!ok) return <StaticFallback />;
  if (failed) return <StaticFallback />;
  return (
    <SceneBoundary>
      <Suspense fallback={null}>
        <LiquidMetalScene onError={() => setFailed(true)} />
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
