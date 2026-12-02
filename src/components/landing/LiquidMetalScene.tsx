import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

const NOISE = /* glsl */ `
uniform float uTime;
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1.0/6.0,1.0/3.0);const vec4 D=vec4(0.0,0.5,1.0,2.0);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;
vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
i=mod289(i);vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
float n_=0.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.0*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.0*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.0-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
float disp(vec3 p){
  float t=uTime*0.25;
  return 0.38*snoise(p*0.55+vec3(t,t*0.7,-t*0.5)) + 0.06*snoise(p*1.2-vec3(t*1.3,0.0,t));
}
vec3 deform(vec3 p){ return p + normalize(p)*disp(p); }
`;

function Blob() {
  const mesh = useRef<THREE.Mesh>(null);
  const uniforms = useMemo(() => ({ uTime: { value: 0 } }), []);
  const { viewport } = useThree();
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: "#d8dde6",
      metalness: 1,
      roughness: 0.06,
      iridescence: 0.6,
      iridescenceIOR: 1.6,
      iridescenceThicknessRange: [200, 700],
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.3,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms["uTime"] = uniforms.uTime;
      shader.vertexShader = NOISE + shader.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `vec3 pp=position; vec3 tg=normalize(cross(normal, abs(normal.y)<0.99?vec3(0.,1.,0.):vec3(1.,0.,0.)));
           vec3 bt=normalize(cross(normal,tg)); float e=0.01;
           vec3 a=deform(pp); vec3 b=deform(pp+tg*e); vec3 c=deform(pp+bt*e);
           vec3 objectNormal=normalize(cross(b-a,c-a));
           #ifdef USE_TANGENT
           vec3 objectTangent=vec3(tangent.xyz);
           #endif`,
        )
        .replace("#include <begin_vertex>", "vec3 transformed = a;");
    };
    return m;
  }, [uniforms]);
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    uniforms.uTime.value = t;
    if (mesh.current) {
      mesh.current.rotation.y = t * 0.15;
      mesh.current.rotation.x = Math.sin(t * 0.2) * 0.3;
      mesh.current.position.y = Math.sin(t * 0.6) * 0.12;
    }
  });
  const wide = viewport.aspect > 1.2;
  return (
    <group position={[wide ? viewport.width * 0.22 : 0, 0, 0]} scale={wide ? 0.85 : 0.75}>
      <mesh ref={mesh} material={material}>
        <icosahedronGeometry args={[1.15, 128]} />
      </mesh>
    </group>
  );
}

function StudioEnv() {
  const { scene } = useThree();
  useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256; c.height = 128;
    const g = c.getContext("2d")!;
    const bg = g.createLinearGradient(0, 0, 0, 128);
    bg.addColorStop(0, "#f8fafc"); bg.addColorStop(0.45, "#3a3f48"); bg.addColorStop(1, "#0b0c0f");
    g.fillStyle = bg; g.fillRect(0, 0, 256, 128);
    g.fillStyle = "#3b82f6"; g.fillRect(20, 40, 50, 40);
    g.fillStyle = "#fb923c"; g.fillRect(150, 45, 50, 40);
    g.fillStyle = "#ffffff"; g.fillRect(95, 20, 40, 18);
    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.environment = tex;
  }, [scene]);
  return null;
}

export default function LiquidMetalScene({ onError }: { onError?: () => void }) {
  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 40 }}
      dpr={[1, 1.5]}
      resize={{ debounce: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: "default", failIfMajorPerformanceCaveat: false, toneMapping: THREE.ACESFilmicToneMapping }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); onError?.(); });
      }}
      style={{ background: "transparent" }}
    >
      <ambientLight intensity={0.35} />
      <directionalLight position={[-4, 1, 3]} intensity={3} color="#3b82f6" />
      <directionalLight position={[4, -1, 3]} intensity={3} color="#fb923c" />
      <directionalLight position={[0, 4, 5]} intensity={4} color="#ffffff" />
      <pointLight position={[1.5, 1.5, 3]} intensity={8} color="#ffffff" />
      <StudioEnv />
      <Blob />
    </Canvas>
  );
}
