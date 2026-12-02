import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";

const LiquidMetalScene = lazy(() => import("./LiquidMetalScene"));

export function LiquidMetal() {
  return (
    <ClientOnly fallback={null}>
      <Suspense fallback={null}>
        <LiquidMetalScene />
      </Suspense>
    </ClientOnly>
  );
}
