import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { ClientOnly } from "@tanstack/react-router";

const HeartScene = lazy(() => import("./HeartScene"));

function Placeholder() {
  return (
    <div className="grid h-full w-full place-items-center">
      <div className="h-40 w-40 animate-pulse rounded-full bg-primary/20 blur-2xl" />
    </div>
  );
}

function NoWebGL() {
  return (
    <div className="grid h-full w-full place-items-center p-6 text-center text-sm text-muted-foreground">
      <p>3D view isn't available in this browser. Turn on hardware acceleration in your browser settings to see the heart model.</p>
    </div>
  );
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch() {}
  override render() {
    return this.state.failed ? <NoWebGL /> : this.props.children;
  }
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function HeartViewer(props: { bpm?: number; hotspots?: boolean; autoRotate?: boolean; interactive?: boolean }) {
  const [reduced, setReduced] = useState(false);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {
    setWebgl(hasWebGL());
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <ClientOnly fallback={<Placeholder />}>
      {webgl === false ? (
        <NoWebGL />
      ) : webgl === null ? (
        <Placeholder />
      ) : (
        <SceneBoundary>
          <Suspense fallback={<Placeholder />}>
            <HeartScene {...props} autoRotate={reduced ? false : (props.autoRotate ?? true)} />
          </Suspense>
        </SceneBoundary>
      )}
    </ClientOnly>
  );
}
