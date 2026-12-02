export type Hotspot = { id: string; label: string; detail: string; position: [number, number, number] };

export const HEART_HOTSPOTS: Hotspot[] = [
  { id: "aorta", label: "Aorta", detail: "Main artery carrying oxygenated blood to the body.", position: [0.15, 1.05, 0.2] },
  { id: "la", label: "Left atrium", detail: "Receives oxygenated blood from the lungs.", position: [0.6, 0.45, -0.1] },
  { id: "ra", label: "Right atrium", detail: "Receives blood from the body; houses the sinoatrial (SA) node pacemaker.", position: [-0.65, 0.4, 0.2] },
  { id: "lv", label: "Left ventricle", detail: "Thick-walled pumping chamber; QT reflects its electrical recovery.", position: [0.45, -0.45, 0.35] },
  { id: "rv", label: "Right ventricle", detail: "Pumps blood to the lungs.", position: [-0.3, -0.35, 0.6] },
];

