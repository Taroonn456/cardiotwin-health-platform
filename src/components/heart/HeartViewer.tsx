import { lazy, Suspense, useEffect, useState } from "react";
import { ClientOnly } from "@tanstack/react-router";

const HeartScene = lazy(() => import("./HeartScene"));

function Placeholder() {
  return (
    <div className="grid h-full w-full place-items-center">
      <div className="h-40 w-40 animate-pulse rounded-full bg-primary/20 blur-2xl" />
    </div>
  );
}

export function HeartViewer(props: { bpm?: number; hotspots?: boolean; autoRotate?: boolean; interactive?: boolean }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <ClientOnly fallback={<Placeholder />}>
      <Suspense fallback={<Placeholder />}>
        <HeartScene {...props} autoRotate={reduced ? false : (props.autoRotate ?? true)} />
      </Suspense>
    </ClientOnly>
  );
}
