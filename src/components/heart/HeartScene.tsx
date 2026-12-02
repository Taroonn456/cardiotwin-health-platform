import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { OrbitControls, Environment, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import fbxAsset from "@/assets/heart.fbx.asset.json";
import baseAsset from "@/assets/heart-base.jpg.asset.json";
import normalAsset from "@/assets/heart-normal.jpg.asset.json";
import { HEART_HOTSPOTS, type Hotspot } from "./hotspots";

type Props = { bpm?: number; hotspots?: boolean; autoRotate?: boolean; interactive?: boolean };

function useBeat(bpm: number) {
  return (t: number) => {
    const period = 60 / Math.max(30, bpm);
    const phase = (t % period) / period;
    const s1 = Math.exp(-Math.pow((phase - 0.08) / 0.05, 2));
    const s2 = 0.5 * Math.exp(-Math.pow((phase - 0.28) / 0.06, 2));
    return 1 + 0.045 * (s1 + s2);
  };
}

function FbxHeart({ bpm, onReady }: { bpm: number; onReady: () => void }) {
  const fbx = useLoader(FBXLoader, fbxAsset.url);
  const map = useLoader(THREE.TextureLoader, baseAsset.url);
  const normal = useLoader(THREE.TextureLoader, normalAsset.url);
  const ref = useRef<THREE.Group>(null);
  const beat = useBeat(bpm);
  const model = useMemo(() => {
    const obj = fbx.clone(true);
    map.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshStandardMaterial({ map, normalMap: normal, roughness: 0.55, metalness: 0.05 });
    obj.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) (c as THREE.Mesh).material = mat;
    });
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = 2.4 / Math.max(size.x, size.y, size.z);
    obj.position.sub(center.multiplyScalar(scale));
    obj.scale.setScalar(scale);
    return obj;
  }, [fbx, map, normal]);
  useEffect(() => {
    onReady();
  }, [onReady]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(beat(clock.getElapsedTime()));
  });
  return (
    <group ref={ref}>
      <primitive object={model} />
    </group>
  );
}

function FallbackHeart({ bpm, onReady }: { bpm: number; onReady: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const beat = useBeat(bpm);
  const geom = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, -1.1);
    s.bezierCurveTo(-1.6, -0.2, -1.3, 1.1, -0.55, 1.05);
    s.bezierCurveTo(-0.2, 1.05, 0, 0.75, 0, 0.55);
    s.bezierCurveTo(0, 0.75, 0.2, 1.05, 0.55, 1.05);
    s.bezierCurveTo(1.3, 1.1, 1.6, -0.2, 0, -1.1);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.6, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.3, bevelSegments: 10 });
    g.center();
    return g;
  }, []);
  useEffect(() => {
    onReady();
  }, [onReady]);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar(beat(clock.getElapsedTime()));
  });
  return (
    <mesh ref={ref} geometry={geom}>
      <meshStandardMaterial color="#9b1c31" roughness={0.4} metalness={0.1} emissive="#3b0610" />
    </mesh>
  );
}

class ModelBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function HotspotMarker({ h, active, onSelect }: { h: Hotspot; active: boolean; onSelect: () => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.scale.setScalar((active || hover ? 1.5 : 1) * (1 + 0.15 * Math.sin(clock.getElapsedTime() * 3)));
  });
  return (
    <mesh
      ref={ref}
      position={h.position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "";
      }}
    >
      <sphereGeometry args={[0.05, 16, 16]} />
      <meshBasicMaterial color={active ? "#facc15" : "#22d3ee"} toneMapped={false} />
    </mesh>
  );
}

export default function HeartScene({ bpm = 72, hotspots = false, autoRotate = true, interactive = true }: Props) {
  const [active, setActive] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const ready = useMemo(() => () => setLoaded(true), []);
  const activeSpot = HEART_HOTSPOTS.find((h) => h.id === active);
  const toggle = (id: string) => setActive((a) => (a === id ? null : id));
  return (
    <div className="relative h-full w-full">
      {!loaded && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="h-3 w-3 animate-spin rounded-full border-2 border-accent border-t-transparent" /> Loading 3D heart…
          </div>
        </div>
      )}
      <Canvas camera={{ position: [0, 0.2, 4.2], fov: 40 }} dpr={[1, 1.75]} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[3, 4, 5]} intensity={1.6} color="#dbeafe" />
        <pointLight position={[-3, -1, 2]} intensity={8} color="#22d3ee" />
        <pointLight position={[3, -2, -2]} intensity={6} color="#8b5cf6" />
        <Suspense fallback={null}>
          <ModelBoundary fallback={<FallbackHeart bpm={bpm} onReady={ready} />}>
            <FbxHeart bpm={bpm} onReady={ready} />
          </ModelBoundary>
          <Environment preset="city" environmentIntensity={0.35} />
          <ContactShadows position={[0, -1.5, 0]} opacity={0.35} scale={6} blur={2.5} far={3} />
        </Suspense>
        {hotspots && HEART_HOTSPOTS.map((h) => <HotspotMarker key={h.id} h={h} active={active === h.id} onSelect={() => toggle(h.id)} />)}
        <OrbitControls enablePan={false} enableZoom={interactive} enableRotate={interactive} minDistance={2.6} maxDistance={7} autoRotate={autoRotate} autoRotateSpeed={0.8} />
      </Canvas>
      {hotspots && (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap gap-2">
          {HEART_HOTSPOTS.map((h) => (
            <button
              key={h.id}
              type="button"
              aria-pressed={active === h.id}
              onClick={() => toggle(h.id)}
              className={`rounded-full border px-3 py-1 text-xs backdrop-blur transition-colors ${active === h.id ? "border-warning bg-warning/20 text-warning" : "border-accent/40 bg-background/60 text-foreground hover:border-accent"}`}
            >
              {h.label}
            </button>
          ))}
        </div>
      )}
      {activeSpot && (
        <div className="glass absolute bottom-14 left-3 max-w-xs rounded-xl p-3 text-sm" role="status">
          <p className="font-semibold">{activeSpot.label}</p>
          <p className="mt-1 text-xs text-muted-foreground">{activeSpot.detail}</p>
        </div>
      )}
    </div>
  );
}
