import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { LiquidMetalFallback } from "./LiquidMetalFallback";

const GlassCube = lazy(() => import("@/components/ui/glass-cube"));

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2"));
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

  useEffect(() => setOk(hasWebGL()), []);
  if (ok === null) return null;
  if (!ok) return <StaticFallback />;

  return (
    <SceneBoundary>
      <Suspense fallback={null}>
        <div className="absolute inset-0 lg:left-[38%] lg:[mask-image:linear-gradient(to_right,transparent,black_30%)]"><GlassCube palette="blue" theme="dark" interactive={false} wheelZoom={false} className="h-full w-full" /></div>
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
