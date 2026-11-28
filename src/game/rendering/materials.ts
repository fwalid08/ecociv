import * as THREE from 'three';

const geoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();

function key(args: unknown[]): string {
  return args.map((a) => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join('|');
}

export function boxGeo(w: number, h: number, d: number): THREE.BoxGeometry {
  const k = `box:${w}:${h}:${d}`;
  let g = geoCache.get(k) as THREE.BoxGeometry | undefined;
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(k, g);
  }
  return g;
}

export function cylGeo(rt: number, rb: number, h: number, seg = 10): THREE.CylinderGeometry {
  const k = `cyl:${rt}:${rb}:${h}:${seg}`;
  let g = geoCache.get(k) as THREE.CylinderGeometry | undefined;
  if (!g) {
    g = new THREE.CylinderGeometry(rt, rb, h, seg);
    geoCache.set(k, g);
  }
  return g;
}

export function sphereGeo(r: number, ws = 10, hs = 8): THREE.SphereGeometry {
  const k = `sph:${r}:${ws}:${hs}`;
  let g = geoCache.get(k) as THREE.SphereGeometry | undefined;
  if (!g) {
    g = new THREE.SphereGeometry(r, ws, hs);
    geoCache.set(k, g);
  }
  return g;
}

export function coneGeo(r: number, h: number, seg = 8): THREE.ConeGeometry {
  const k = `cone:${r}:${h}:${seg}`;
  let g = geoCache.get(k) as THREE.ConeGeometry | undefined;
  if (!g) {
    g = new THREE.ConeGeometry(r, h, seg);
    geoCache.set(k, g);
  }
  return g;
}

export function capsuleGeo(r: number, len: number, capSeg = 3, radSeg = 7): THREE.CapsuleGeometry {
  const k = `cap:${r}:${len}:${capSeg}:${radSeg}`;
  let g = geoCache.get(k) as THREE.CapsuleGeometry | undefined;
  if (!g) {
    g = new THREE.CapsuleGeometry(r, len, capSeg, radSeg);
    geoCache.set(k, g);
  }
  return g;
}

export function planeGeo(w: number, h: number): THREE.PlaneGeometry {
  const k = `plane:${w}:${h}`;
  let g = geoCache.get(k) as THREE.PlaneGeometry | undefined;
  if (!g) {
    g = new THREE.PlaneGeometry(w, h);
    geoCache.set(k, g);
  }
  return g;
}

export function matFor(
  color: string,
  opts: {
    roughness?: number;
    metalness?: number;
    flat?: boolean;
    emissive?: string;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
    side?: THREE.Side;
  } = {},
): THREE.MeshStandardMaterial {
  const k = key([color, opts]);
  let m = matCache.get(k);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.88,
      metalness: opts.metalness ?? 0.04,
      flatShading: opts.flat ?? false,
      emissive: new THREE.Color(opts.emissive ?? '#000000'),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      transparent: opts.transparent ?? false,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
    });
    matCache.set(k, m);
  }
  return m;
}

export const WINDOW_MAT = new THREE.MeshStandardMaterial({
  color: '#2a3542',
  emissive: new THREE.Color('#ffc978'),
  emissiveIntensity: 0,
  roughness: 0.35,
  metalness: 0.25,
  side: THREE.DoubleSide,
});

export const LAMP_MAT = new THREE.MeshStandardMaterial({
  color: '#ffe7b0',
  emissive: new THREE.Color('#ffd27a'),
  emissiveIntensity: 0,
  roughness: 0.3,
});

export const SMOKE_MAT = new THREE.MeshStandardMaterial({
  color: '#d7dde2',
  transparent: true,
  opacity: 0.34,
  depthWrite: false,
  roughness: 1,
});

export const WATER_HALO_MAT = new THREE.MeshBasicMaterial({
  color: '#9fd8e8',
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});

export function setNightLighting(factor: number): void {
  WINDOW_MAT.emissiveIntensity = factor * 2.1;
  LAMP_MAT.emissiveIntensity = factor * 3.2;
}

export function applyShadows(root: THREE.Object3D, cast = true, receive = true): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
  });
}
