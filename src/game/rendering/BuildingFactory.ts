import * as THREE from 'three';
import type { BuildingDef, BuildingType } from '../types';
import { BUILDINGS } from '../data/buildings';
import {
  LAMP_MAT, SMOKE_MAT, WINDOW_MAT, boxGeo, coneGeo, cylGeo, matFor, planeGeo, sphereGeo,
} from './materials';

export interface SmokePuff {
  mesh: THREE.Mesh;
  baseY: number;
  phase: number;
  drift: number;
}

export interface Spinner {
  obj: THREE.Object3D;
  speed: number;
  axis: 'x' | 'y' | 'z';
}

export interface BuildingModel {
  root: THREE.Group;
  stages: THREE.Group[];
  scaffolding: THREE.Group;
  smoke: SmokePuff[];
  spinners: Spinner[];
  flags: THREE.Object3D[];
  bobbing: Array<{ obj: THREE.Object3D; baseY: number; phase: number }>;
}

const STAGE_COUNT = 5;

class Kit {
  root = new THREE.Group();
  stages: THREE.Group[] = [];
  scaffolding = new THREE.Group();
  smoke: SmokePuff[] = [];
  spinners: Spinner[] = [];
  flags: THREE.Object3D[] = [];
  bobbing: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];

  constructor() {
    for (let i = 0; i < STAGE_COUNT; i++) {
      const g = new THREE.Group();
      this.stages.push(g);
      this.root.add(g);
    }
  }

  mesh(
    geo: THREE.BufferGeometry,
    color: string,
    x: number,
    y: number,
    z: number,
    opts: {
      stage?: number; cast?: boolean; receive?: boolean; rx?: number; ry?: number; rz?: number;
      flat?: boolean; emissive?: string; emissiveIntensity?: number; metalness?: number; roughness?: number;
    } = {},
  ): THREE.Mesh {
    const m = new THREE.Mesh(
      geo,
      opts.emissive
        ? matFor(color, { emissive: opts.emissive, emissiveIntensity: opts.emissiveIntensity ?? 1, roughness: opts.roughness, metalness: opts.metalness, flat: opts.flat })
        : matFor(color, { flat: opts.flat, roughness: opts.roughness, metalness: opts.metalness }),
    );
    m.position.set(x, y, z);
    m.rotation.set(opts.rx ?? 0, opts.ry ?? 0, opts.rz ?? 0);
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = opts.receive ?? true;
    this.stages[opts.stage ?? 2].add(m);
    return m;
  }

  window(x: number, y: number, z: number, w = 0.6, h = 0.55, ry = 0, stage = 2): THREE.Mesh {
    const m = new THREE.Mesh(planeGeo(w, h), WINDOW_MAT);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = false;
    m.receiveShadow = false;
    this.stages[stage].add(m);
    return m;
  }

  lamp(x: number, y: number, z: number, stage = 4): THREE.Mesh {
    const m = new THREE.Mesh(sphereGeo(0.09, 8, 6), LAMP_MAT);
    m.position.set(x, y, z);
    m.castShadow = false;
    this.stages[stage].add(m);
    return m;
  }

  addSmoke(x: number, y: number, z: number, count = 5, scale = 1): void {
    for (let i = 0; i < count; i++) {
      const puff = new THREE.Mesh(sphereGeo(0.17 * scale, 7, 6), SMOKE_MAT);
      const phase = i / count;
      puff.position.set(x, y + phase * 1.5, z);
      puff.castShadow = false;
      puff.receiveShadow = false;
      this.stages[4].add(puff);
      this.smoke.push({ mesh: puff, baseY: y, phase, drift: 0.22 });
    }
  }

  addFlag(x: number, y: number, z: number, color: string): void {
    const pole = new THREE.Mesh(cylGeo(0.035, 0.045, 1.05, 6), matFor('#c8ccd2', { metalness: 0.4 }));
    pole.position.set(x, y + 0.52, z);
    pole.castShadow = true;
    this.stages[4].add(pole);
    const flag = new THREE.Mesh(boxGeo(0.5, 0.3, 0.03), matFor(color, { flat: true }));
    flag.position.set(x + 0.25, y + 0.88, z);
    flag.castShadow = true;
    this.stages[4].add(flag);
    this.flags.push(flag);
  }

  scaffold(w = 3, h = 2.4, d = 2.4): void {
    const postGeo = cylGeo(0.045, 0.05, h, 5);
    const postMat = matFor('#a8a196');
    const xs = [-w / 2, w / 2];
    const zs = [-d / 2, d / 2];
    for (const x of xs) {
      for (const z of zs) {
        const p = new THREE.Mesh(postGeo, postMat);
        p.position.set(x, h / 2, z);
        p.castShadow = true;
        this.scaffolding.add(p);
      }
    }
    for (let level = 0; level < 2; level++) {
      const plank = new THREE.Mesh(boxGeo(w + 0.2, 0.06, 0.4), matFor('#c0a476'));
      plank.position.set(0, 0.9 + level * 0.9, d / 2);
      plank.castShadow = true;
      this.scaffolding.add(plank);
      const plank2 = plank.clone();
      plank2.position.z = -d / 2;
      this.scaffolding.add(plank2);
      const rail = new THREE.Mesh(boxGeo(w + 0.1, 0.04, 0.04), postMat);
      rail.position.set(0, 1.15 + level * 0.9, d / 2);
      this.scaffolding.add(rail);
    }
    this.scaffolding.visible = false;
    this.root.add(this.scaffolding);
  }

  finish(): BuildingModel {
    return {
      root: this.root,
      stages: this.stages,
      scaffolding: this.scaffolding,
      smoke: this.smoke,
      spinners: this.spinners,
      flags: this.flags,
      bobbing: this.bobbing,
    };
  }
}

function gableRoof(
  kit: Kit,
  w: number,
  d: number,
  h: number,
  color: string,
  y: number,
  stage = 3,
  trim = '#6b5540',
): void {
  const slope = Math.atan2(h, w / 2);
  const len = Math.sqrt(h * h + (w / 2) ** 2) + 0.24;
  const thick = 0.14;
  kit.mesh(boxGeo(len, thick, d + 0.42), color, -w / 4, y + h / 2, 0, { rz: slope, stage });
  kit.mesh(boxGeo(len, thick, d + 0.42), color, w / 4, y + h / 2, 0, { rz: -slope, stage });
  kit.mesh(boxGeo(0.14, 0.12, d + 0.46), trim, 0, y + h + 0.02, 0, { stage });
}

function door(
  kit: Kit,
  x: number,
  z: number,
  w = 0.62,
  h = 1.2,
  color = '#6b4b34',
  stage = 2,
  ry = 0,
): void {
  kit.mesh(boxGeo(w, h, 0.08), color, x, h / 2 + 0.2, z, { ry, stage, cast: false });
  kit.mesh(sphereGeo(0.045, 6, 4), '#e4c46a', x + w * 0.3, h * 0.55 + 0.2, z + 0.06, { stage, cast: false });
}

function tree(kit: Kit, x: number, z: number, scale = 1, stage = 4, tone = '#5c9a4b'): void {
  kit.mesh(cylGeo(0.07 * scale, 0.11 * scale, 0.8 * scale, 6), '#7a5a3a', x, 0.4 * scale, z, { stage });
  kit.mesh(sphereGeo(0.5 * scale, 7, 6), tone, x, 1.05 * scale, z, { stage, flat: true });
  kit.mesh(sphereGeo(0.34 * scale, 6, 5), tone, x + 0.24 * scale, 1.32 * scale, z + 0.1, { stage, flat: true });
}

function fenceLine(kit: Kit, x0: number, z0: number, x1: number, z1: number, stage = 4): void {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const count = Math.max(2, Math.round(len / 0.45));
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    kit.mesh(boxGeo(0.07, 0.55, 0.07), '#c9b18a', x0 + dx * t, 0.28, z0 + dz * t, { stage, cast: false });
  }
  const rail = kit.mesh(boxGeo(len, 0.05, 0.05), '#d7c39c', (x0 + x1) / 2, 0.42, (z0 + z1) / 2, { stage, cast: false });
  rail.rotation.y = -Math.atan2(dz, dx);
}

function crates(kit: Kit, x: number, z: number, count = 3, stage = 4, color = '#c79d63'): void {
  for (let i = 0; i < count; i++) {
    const bx = x + (i % 2) * 0.42 - 0.2;
    const bz = z + Math.floor(i / 2) * 0.42;
    const s = 0.32 + (i % 2) * 0.07;
    kit.mesh(boxGeo(s, s, s), color, bx, s / 2 + 0.2, bz, { stage, ry: (i % 2) * 0.3 });
  }
}

function awning(kit: Kit, w: number, y: number, z: number, colorA: string, colorB: string, stage = 4): void {
  const stripes = 6;
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++) {
    kit.mesh(boxGeo(sw, 0.05, 0.62), i % 2 ? colorA : colorB, -w / 2 + sw / 2 + i * sw, y, z, {
      rx: 0.28,
      stage,
      cast: false,
    });
  }
}

function house(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.35, 0.16, 3.2), '#9a958a', 0, 0.08, 0, { stage: 0 });
  // frame
  const post = '#8d6d4c';
  for (const x of [-1.25, 1.25]) {
    for (const z of [-1.1, 1.1]) {
      kit.mesh(boxGeo(0.12, 1.9, 0.12), post, x, 1.0, z, { stage: 1, cast: false });
    }
  }
  for (const y of [0.55, 1.75]) {
    kit.mesh(boxGeo(2.72, 0.1, 0.1), post, 0, y, 1.12, { stage: 1, cast: false });
    kit.mesh(boxGeo(2.72, 0.1, 0.1), post, 0, y, -1.12, { stage: 1, cast: false });
  }
  // walls
  kit.mesh(boxGeo(2.7, 1.75, 2.45), wall, 0, 1.05, 0, { stage: 2 });
  kit.mesh(boxGeo(2.8, 0.12, 2.55), trim, 0, 0.24, 0, { stage: 2, cast: false });
  gableRoof(kit, 3.0, 2.55, 0.85, roof, 1.92, 3, trim);
  kit.mesh(boxGeo(0.34, 0.95, 0.34), '#8d7b6b', 0.82, 2.35, -0.6, { stage: 3 });
  kit.mesh(boxGeo(0.42, 0.08, 0.42), '#6e6256', 0.82, 2.83, -0.6, { stage: 3, cast: false });
  // openings
  door(kit, 0, 1.24, 0.62, 1.15, '#6b4b34');
  kit.window(-0.82, 1.22, 1.245, 0.52, 0.5);
  kit.window(0.82, 1.22, 1.245, 0.52, 0.5);
  kit.window(1.36, 1.22, 0.1, 0.5, 0.5, Math.PI / 2);
  kit.window(-1.36, 1.22, -0.2, 0.5, 0.5, -Math.PI / 2);
  // porch
  kit.mesh(boxGeo(1.5, 0.09, 0.55), '#c9b491', 0, 0.22, 1.4, { stage: 4, cast: false });
  kit.mesh(cylGeo(0.05, 0.06, 1.35, 6), trim, -0.65, 0.9, 1.58, { stage: 4 });
  kit.mesh(cylGeo(0.05, 0.06, 1.35, 6), trim, 0.65, 0.9, 1.58, { stage: 4 });
  kit.mesh(boxGeo(1.7, 0.08, 0.7), roof, 0, 1.62, 1.42, { stage: 4, rz: 0.08 });
  kit.lamp(0, 1.98, 1.28);
  // garden
  fenceLine(kit, -1.3, 1.7, 1.3, 1.7, 4);
  kit.mesh(boxGeo(0.7, 0.32, 0.3), '#5f8f4a', -0.95, 0.36, 1.62, { stage: 4, flat: true, cast: false });
  kit.mesh(boxGeo(0.55, 0.26, 0.3), '#6f9e54', -0.1, 0.33, 1.62, { stage: 4, flat: true, cast: false });
  tree(kit, 1.2, 1.5, 0.55, 4, '#6aa552');
}

function houseMid(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.4, 0.16, 3.25), '#9a958a', 0, 0.08, 0, { stage: 0 });
  // ground floor
  kit.mesh(boxGeo(2.75, 1.5, 2.4), wall, 0, 0.95, 0, { stage: 2 });
  kit.mesh(boxGeo(2.9, 0.12, 2.55), trim, 0, 0.26, 0, { stage: 2, cast: false });
  // upper floor
  kit.mesh(boxGeo(2.55, 1.25, 2.2), '#f0e4ce', 0, 2.28, -0.05, { stage: 3 });
  kit.mesh(boxGeo(2.72, 0.1, 2.34), trim, 0, 1.68, -0.02, { stage: 3, cast: false });
  gableRoof(kit, 2.85, 2.3, 0.7, roof, 2.9, 3, trim);
  // boiler flue
  kit.mesh(boxGeo(0.3, 0.8, 0.3), '#a89a86', 0.85, 3.35, -0.55, { stage: 3 });
  // balcony
  kit.mesh(boxGeo(1.9, 0.09, 0.6), '#c9b491', 0, 1.92, 1.22, { stage: 4, cast: false });
  for (let i = 0; i < 7; i++) {
    kit.mesh(boxGeo(0.04, 0.3, 0.04), '#8d7b66', -0.9 + i * 0.3, 2.1, 1.48, { stage: 4, cast: false });
  }
  kit.mesh(boxGeo(1.9, 0.05, 0.05), '#8d7b66', 0, 2.26, 1.48, { stage: 4, cast: false });
  // openings
  door(kit, 0, 1.21, 0.65, 1.2, '#6b4b34');
  kit.window(-0.92, 1.18, 1.21, 0.55, 0.55);
  kit.window(0.92, 1.18, 1.21, 0.55, 0.55);
  kit.window(-0.65, 2.35, 1.16, 0.5, 0.5);
  kit.window(0.65, 2.35, 1.16, 0.5, 0.5);
  kit.window(1.29, 2.35, -0.1, 0.5, 0.5, Math.PI / 2);
  // small garage at the side
  kit.mesh(boxGeo(0.95, 1.15, 1.5), '#b9b2a3', -1.45, 0.72, 0.55, { stage: 4 });
  kit.mesh(boxGeo(0.06, 1.0, 1.3), '#8f8a7e', -1.94, 0.7, 0.55, { stage: 4, cast: false });
  // garden
  fenceLine(kit, -1.55, 1.62, 1.55, 1.62, 4);
  tree(kit, 1.35, 1.45, 0.5, 4, '#6aa552');
  kit.lamp(0, 2.05, 1.28);
}

function houseHigh(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.45, 0.2, 3.35), '#b7b2a6', 0, 0.1, 0, { stage: 0 });
  kit.mesh(boxGeo(3.2, 0.1, 3.1), '#cfc9ba', 0, 0.21, 0, { stage: 0, cast: false });
  // ground floor with broad glazing
  kit.mesh(boxGeo(2.85, 1.75, 2.4), wall, 0, 1.1, -0.1, { stage: 2 });
  kit.mesh(boxGeo(3.0, 0.14, 2.55), trim, 0, 0.34, -0.1, { stage: 2, cast: false });
  kit.window(-0.8, 1.15, 1.12, 1.0, 1.0);
  kit.window(0.6, 1.15, 1.12, 0.75, 1.0);
  door(kit, 1.12, 1.12, 0.6, 1.35, '#5d6b74');
  // cantilevered upper volume
  kit.mesh(boxGeo(2.45, 1.5, 2.05), '#f7f5ef', -0.2, 2.65, -0.18, { stage: 3 });
  kit.mesh(boxGeo(2.6, 0.12, 2.2), trim, -0.2, 3.45, -0.18, { stage: 3, cast: false });
  kit.window(-0.85, 2.68, 0.86, 1.25, 0.95);
  kit.window(0.35, 2.68, 0.86, 0.7, 0.95);
  kit.window(1.04, 2.68, -0.2, 0.75, 0.9, Math.PI / 2);
  // flat roof terrace
  kit.mesh(boxGeo(2.55, 0.12, 2.15), roof, -0.2, 3.55, -0.18, { stage: 3 });
  kit.mesh(boxGeo(2.45, 0.3, 0.06), '#d8dde0', -0.2, 3.75, 0.9, { stage: 4, cast: false });
  // roof solar panel
  kit.mesh(boxGeo(0.9, 0.05, 0.65), '#3e4c5c', 0.6, 3.67, -0.35, { stage: 4, rz: 0.14, cast: false });
  // pool + deck
  kit.mesh(boxGeo(1.7, 0.1, 0.78), '#d8d2c4', 0.35, 0.24, 1.42, { stage: 4, cast: false });
  kit.mesh(boxGeo(1.48, 0.05, 0.58), '#4aa8c4', 0.35, 0.28, 1.42, { stage: 4, cast: false, emissive: '#2f8aa8', emissiveIntensity: 0.25 });
  // palm trees
  for (const [px, pz, sc] of [[-1.5, 1.45, 0.7], [1.55, 1.35, 0.55]] as const) {
    kit.mesh(cylGeo(0.05 * sc, 0.08 * sc, 1.0 * sc, 6), '#9a7c57', px, 0.5 * sc, pz, { stage: 4 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      kit.mesh(boxGeo(0.5 * sc, 0.03, 0.14 * sc), '#5f9a4b', px + Math.cos(a) * 0.22, 1.0 * sc, pz + Math.sin(a) * 0.18, {
        stage: 4, ry: a, rz: -0.25, cast: false,
      });
    }
  }
  // low hedge + gate
  fenceLine(kit, -1.6, 1.8, 1.6, 1.8, 4);
  kit.mesh(boxGeo(1.5, 0.18, 0.18), '#cfc9ba', 0.35, 0.26, 1.42, { stage: 4, cast: false });
  kit.lamp(-1.15, 1.95, 1.15);
}

function farm(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.14, 3.4), '#9b8a63', 0, 0.07, -0.15, { stage: 0 });
  // barn
  kit.mesh(boxGeo(2.2, 1.55, 2.0), wall, -0.35, 0.95, -0.35, { stage: 2 });
  kit.mesh(boxGeo(2.3, 0.12, 2.1), trim, -0.35, 0.28, -0.35, { stage: 2, cast: false });
  gableRoof(kit, 2.5, 2.1, 0.7, roof, 1.74, 3, trim);
  kit.mesh(boxGeo(0.85, 1.2, 0.1), '#6d4a30', -0.35, 0.82, 0.66, { stage: 2, cast: false });
  kit.mesh(boxGeo(0.05, 1.2, 0.05), '#c9a06a', -0.35, 0.82, 0.72, { stage: 2, cast: false });
  kit.mesh(boxGeo(0.5, 0.4, 0.06), '#4e3a28', -0.35, 1.3, 0.68, { stage: 3, cast: false });
  // silo
  kit.mesh(cylGeo(0.46, 0.5, 2.1, 12), '#c5c0b3', 0.9, 1.2, -0.85, { stage: 2 });
  kit.mesh(coneGeo(0.55, 0.5, 12), roof, 0.9, 2.5, -0.85, { stage: 3 });
  for (let i = 0; i < 5; i++) {
    kit.mesh(boxGeo(0.95, 0.04, 0.95), '#b3ad9f', 0.9, 0.5 + i * 0.38, -0.85, { stage: 4, cast: false });
  }
  kit.mesh(cylGeo(0.04, 0.04, 1.4, 5), '#8d8a80', 1.42, 0.85, -1.25, { stage: 4, cast: false });
  // crops
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 5; c++) {
      const x = -1.35 + c * 0.62;
      const z = 0.5 + r * 0.28;
      kit.mesh(boxGeo(0.42, 0.22, 0.1), r % 2 ? '#c9b24f' : '#8dbb58', x, 0.28, z, {
        stage: 4, cast: false, flat: true,
      });
    }
  }
  fenceLine(kit, -1.6, 1.72, 1.6, 1.72, 4);
  fenceLine(kit, -1.6, 0.28, -1.6, 1.72, 4);
  fenceLine(kit, 1.6, 0.28, 1.6, 1.72, 4);
  crates(kit, 1.15, 0.6, 2, 4, '#c2a467');
  // hay bales
  for (let i = 0; i < 2; i++) {
    const hay = kit.mesh(cylGeo(0.24, 0.24, 0.5, 8), '#d6b96a', 1.35, 0.42 + i * 0.42, -0.05, { stage: 4, rz: Math.PI / 2 });
    hay.rotation.y = 0.3;
  }
  // wind vane
  const vane = new THREE.Group();
  vane.position.set(-0.35, 2.6, -0.35);
  const vaneMesh = new THREE.Mesh(boxGeo(0.35, 0.2, 0.03), matFor('#d8d2c4'));
  vaneMesh.position.x = 0.16;
  vane.add(vaneMesh);
  kit.stages[4].add(vane);
  kit.spinners.push({ obj: vane, speed: 0.4, axis: 'y' });
}

function ranch(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.14, 3.4), '#9b8a63', 0, 0.07, -0.1, { stage: 0 });
  kit.mesh(boxGeo(2.1, 1.35, 1.9), wall, -0.5, 0.85, -0.7, { stage: 2 });
  gableRoof(kit, 2.4, 2.0, 0.6, roof, 1.52, 3, trim);
  kit.mesh(boxGeo(0.8, 1.0, 0.1), '#5f4430', -0.5, 0.72, 0.3, { stage: 2, cast: false });
  kit.mesh(boxGeo(0.55, 0.42, 0.06), '#4e3a28', -0.5, 1.15, 0.32, { stage: 3, cast: false });
  // pasture
  kit.mesh(boxGeo(1.7, 0.06, 1.6), '#8fba62', 0.87, 0.2, 0.55, { stage: 4, cast: false });
  fenceLine(kit, 0.05, 0.1, 1.68, 0.1, 4);
  fenceLine(kit, 0.05, 1.35, 1.68, 1.35, 4);
  fenceLine(kit, 1.68, 0.1, 1.68, 1.35, 4);
  // cows
  const cow = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(boxGeo(0.5, 0.28, 0.24), matFor('#f2efe8'));
    body.position.y = 0.32;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(boxGeo(0.2, 0.18, 0.18), matFor('#e4ded2'));
    head.position.set(0.28, 0.36, 0);
    g.add(head);
    for (const [lx, lz] of [[-0.18, -0.08], [-0.18, 0.08], [0.18, -0.08], [0.18, 0.08]]) {
      const leg = new THREE.Mesh(boxGeo(0.05, 0.2, 0.05), matFor('#d9d2c4'));
      leg.position.set(lx, 0.1, lz);
      g.add(leg);
    }
    const spot = new THREE.Mesh(boxGeo(0.16, 0.14, 0.02), matFor('#4c4a46'));
    spot.position.set(0.02, 0.36, 0.125);
    g.add(spot);
    g.position.set(x, 0.2, z);
    g.rotation.y = ry;
    kit.stages[4].add(g);
  };
  cow(0.5, 0.55, 0.4);
  cow(1.2, 0.95, -1.1);
  // trough
  kit.mesh(boxGeo(0.55, 0.18, 0.25), '#7a6a52', 0.85, 0.35, 0.35, { stage: 4 });
  kit.mesh(boxGeo(0.45, 0.05, 0.16), '#4f8fa0', 0.85, 0.43, 0.35, { stage: 4, cast: false });
  crates(kit, 1.1, -0.2, 2, 4, '#c0a15c');
}

function mill(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(cylGeo(1.45, 1.55, 0.16, 16), '#9c9384', 0, 0.08, 0, { stage: 0 });
  kit.mesh(cylGeo(0.95, 1.18, 2.3, 14), wall, 0, 1.25, 0, { stage: 2 });
  kit.mesh(coneGeo(1.22, 0.9, 14), roof, 0, 2.85, 0, { stage: 3 });
  kit.mesh(cylGeo(0.08, 0.1, 0.5, 6), trim, 0, 3.5, 0, { stage: 3 });
  kit.window(-0.35, 1.1, 0.98, 0.4, 0.45);
  kit.window(0.45, 1.1, 0.98, 0.4, 0.45);
  door(kit, 0, 1.0, 0.7, 1.25, '#6b4b34');
  // sails
  const hub = new THREE.Group();
  hub.position.set(0, 2.15, 1.05);
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.Group();
    const spar = new THREE.Mesh(boxGeo(0.08, 1.25, 0.06), matFor('#8a6a48'));
    spar.position.y = 0.7;
    spar.castShadow = true;
    blade.add(spar);
    const cloth = new THREE.Mesh(boxGeo(0.34, 1.0, 0.02), matFor('#e7dfcd'));
    cloth.position.set(0.2, 0.72, 0.02);
    cloth.castShadow = true;
    blade.add(cloth);
    blade.rotation.z = (i * Math.PI) / 2;
    hub.add(blade);
  }
  kit.stages[3].add(hub);
  kit.spinners.push({ obj: hub, speed: 0.55, axis: 'z' });
  crates(kit, -1.2, 0.75, 3, 4, '#c9a76c');
  // cart
  kit.mesh(boxGeo(0.95, 0.32, 0.55), '#9b7a52', 1.2, 0.55, 1.0, { stage: 4 });
  for (const x of [0.85, 1.55]) {
    kit.mesh(cylGeo(0.2, 0.2, 0.08, 10), '#5f4b36', x, 0.35, 1.0, { stage: 4, rx: Math.PI / 2 });
  }
}

function bakery(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.2, 0.14, 3.1), '#9c9384', 0, 0.07, 0, { stage: 0 });
  kit.mesh(boxGeo(2.7, 1.9, 2.4), wall, 0, 1.12, -0.1, { stage: 2 });
  kit.mesh(boxGeo(2.85, 0.14, 2.55), trim, 0, 0.25, -0.1, { stage: 2, cast: false });
  gableRoof(kit, 2.95, 2.5, 0.65, roof, 2.07, 3, trim);
  kit.mesh(boxGeo(0.32, 1.35, 0.32), '#9c8368', 0.9, 2.6, -0.8, { stage: 3 });
  kit.addSmoke(0.9, 3.3, -0.8, 5, 0.9);
  door(kit, 0.05, 1.14, 0.7, 1.3, '#7a4c2f');
  kit.window(-0.85, 1.3, 1.12, 0.95, 0.72);
  awning(kit, 1.9, 1.75, 1.32, '#c46a4a', '#f0e2cc');
  kit.mesh(boxGeo(1.3, 0.3, 0.1), '#f4ead6', 0, 2.02, 1.15, { stage: 4, cast: false });
  // bread sign
  const sign = kit.mesh(cylGeo(0.16, 0.16, 0.55, 10), '#c98b4b', 0.95, 2.15, 1.12, { stage: 4, rz: Math.PI / 2 });
  sign.rotation.x = 0.4;
  // outdoor set
  kit.mesh(cylGeo(0.35, 0.35, 0.06, 12), '#d9cbb4', -0.95, 0.72, 1.42, { stage: 4 });
  kit.mesh(cylGeo(0.04, 0.05, 0.55, 6), '#7d6f5c', -0.95, 0.45, 1.42, { stage: 4 });
  kit.lamp(1.25, 1.95, 0.9);
  crates(kit, -1.25, -0.6, 2, 4, '#c9a76c');
}

function sawmill(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.16, 3.4), '#8f8266', 0, 0.08, 0, { stage: 0 });
  // open shed
  kit.mesh(boxGeo(2.9, 0.16, 2.7), roof, 0, 2.05, -0.2, { stage: 3 });
  for (const [x, z] of [[-1.25, -1.35], [1.25, -1.35], [-1.25, 0.95], [1.25, 0.95]]) {
    kit.mesh(boxGeo(0.13, 1.95, 0.13), trim, x, 1.0, z, { stage: 1 });
  }
  kit.mesh(boxGeo(2.7, 1.5, 0.12), wall, 0, 0.9, -1.4, { stage: 2 });
  kit.mesh(boxGeo(2.9, 0.1, 2.7), '#8f6b45', 0, 2.14, -0.2, { stage: 3, cast: false });
  // saw bench + spinning blade
  kit.mesh(boxGeo(1.9, 0.14, 0.7), '#b08a5c', 0, 0.85, 0.2, { stage: 4 });
  for (const x of [-0.7, 0.7]) {
    kit.mesh(boxGeo(0.14, 0.7, 0.14), '#7c5c3b', x, 0.45, 0.2, { stage: 4 });
  }
  const bladeGeo = cylGeo(0.36, 0.36, 0.035, 16).clone();
  bladeGeo.rotateX(Math.PI / 2);
  const blade = new THREE.Mesh(bladeGeo, matFor('#c7ccd2', { metalness: 0.65, roughness: 0.3 }));
  blade.position.set(0.5, 0.85, 0.2);
  blade.rotation.z = 0.3;
  blade.castShadow = true;
  kit.stages[4].add(blade);
  kit.spinners.push({ obj: blade, speed: 4.2, axis: 'z' });
  // logs
  for (let i = 0; i < 3; i++) {
    kit.mesh(cylGeo(0.16, 0.16, 1.6, 8), '#8a6038', -0.7, 0.34 + i * 0.3, -0.85, {
      stage: 4, rz: Math.PI / 2, rx: 0.02 * i,
    });
  }
  for (let i = 0; i < 4; i++) {
    kit.mesh(boxGeo(0.8, 0.08, 0.3), '#d3b183', -1.2 + (i % 2) * 0.1, 0.28 + Math.floor(i / 2) * 0.1, 1.3, {
      stage: 4, cast: false,
    });
  }
  kit.mesh(cylGeo(0.5, 0.55, 0.2, 10), '#b89a63', 1.15, 0.28, 1.1, { stage: 4, cast: false });
  tree(kit, 1.3, 1.35, 0.45, 4, '#5f8f4a');
}

function steelmill(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  const base = '#6f6b63';
  kit.mesh(boxGeo(3.5, 0.16, 3.4), base, 0, 0.08, 0, { stage: 0 });
  kit.mesh(boxGeo(3.0, 2.0, 2.5), wall, -0.15, 1.15, -0.2, { stage: 2 });
  // ribs
  for (let i = 0; i < 5; i++) {
    kit.mesh(boxGeo(0.08, 2.0, 2.55), '#7b828c', -1.35 + i * 0.6, 1.15, -0.2, { stage: 2, cast: false });
  }
  kit.mesh(boxGeo(3.15, 0.18, 2.65), roof, -0.15, 2.2, -0.2, { stage: 3 });
  kit.mesh(boxGeo(3.2, 0.1, 0.35), trim, -0.15, 2.34, 1.05, { stage: 3, cast: false });
  // chimneys
  for (const [x, h] of [[-0.95, 3.1], [0.85, 2.7]]) {
    kit.mesh(cylGeo(0.22, 0.3, h, 10), '#8c8478', x, h / 2 + 0.2, -0.9, { stage: 3 });
    kit.mesh(cylGeo(0.3, 0.24, 0.16, 10), '#5c5750', x, h + 0.25, -0.9, { stage: 3, cast: false });
    kit.addSmoke(x, h + 0.4, -0.9, 6, 1.2);
  }
  // furnace glow
  kit.mesh(boxGeo(0.9, 0.7, 0.08), '#ff7a35', 0, 0.85, 1.07, {
    stage: 4, emissive: '#ff5a1f', emissiveIntensity: 1.1, cast: false,
  });
  for (let i = 0; i < 3; i++) {
    kit.mesh(cylGeo(0.09, 0.09, 1.2, 8), '#7f8894', 0.4 + i * 0.3, 1.9, -0.9, { stage: 4, rx: Math.PI / 2 });
  }
  // ore pile
  kit.mesh(sphereGeo(0.55, 7, 5), '#6d6560', -1.15, 0.45, 1.1, { stage: 4, flat: true });
  kit.mesh(sphereGeo(0.34, 6, 5), '#7a7169', -0.65, 0.3, 1.35, { stage: 4, flat: true });
  kit.mesh(boxGeo(0.6, 0.55, 0.5), '#5d6169', 1.15, 0.48, 0.85, { stage: 4 });
  kit.mesh(boxGeo(0.62, 0.1, 0.52), '#8b8f96', 1.15, 0.76, 0.85, { stage: 4, cast: false });
}

function workshop(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.3, 0.14, 3.2), '#8e897d', 0, 0.07, 0, { stage: 0 });
  kit.mesh(boxGeo(2.8, 1.7, 2.2), wall, -0.1, 1.0, -0.3, { stage: 2 });
  kit.mesh(boxGeo(2.95, 0.16, 2.4), roof, -0.1, 1.92, -0.3, { stage: 3 });
  kit.mesh(boxGeo(0.1, 0.55, 0.55), '#6b6f66', 1.2, 2.2, -0.6, { stage: 3 });
  // roller door
  for (let i = 0; i < 6; i++) {
    kit.mesh(boxGeo(1.1, 0.13, 0.06), i % 2 ? '#a9a598' : '#9b978a', -0.1, 0.24 + i * 0.15, 0.82, {
      stage: 2, cast: false,
    });
  }
  kit.mesh(boxGeo(1.25, 0.12, 0.12), trim, -0.1, 1.15, 0.83, { stage: 3, cast: false });
  kit.window(0.95, 1.15, 0.82, 0.5, 0.4);
  kit.window(-1.0, 1.2, 0.82, 0.45, 0.4);
  // crane
  kit.mesh(cylGeo(0.12, 0.15, 1.1, 8), '#8b8f86', 1.05, 0.75, 1.05, { stage: 4 });
  const crane = new THREE.Group();
  crane.position.set(1.05, 1.35, 1.05);
  const boom = new THREE.Mesh(boxGeo(1.4, 0.12, 0.12), matFor('#d0a33f'));
  boom.position.x = 0.65;
  boom.castShadow = true;
  crane.add(boom);
  const hook = new THREE.Mesh(boxGeo(0.06, 0.4, 0.06), matFor('#6f716b'));
  hook.position.set(1.25, -0.22, 0);
  crane.add(hook);
  kit.stages[4].add(crane);
  kit.spinners.push({ obj: crane, speed: 0.5, axis: 'y' });
  crates(kit, -1.2, 1.1, 3, 4, '#a8a08a');
  kit.mesh(boxGeo(0.55, 1.1, 0.2), '#5c5c56', 1.35, 0.7, -0.2, { stage: 4 });
}

function factory(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.16, 3.35), '#86817a', 0, 0.08, 0, { stage: 0 });
  kit.mesh(boxGeo(3.1, 1.85, 2.4), wall, 0, 1.05, -0.25, { stage: 2 });
  // sawtooth roof
  for (let i = 0; i < 3; i++) {
    kit.mesh(boxGeo(1.0, 0.12, 2.55), roof, -1.0 + i * 1.0, 2.12 + (i % 2) * 0.18, -0.25, {
      stage: 3, rz: i % 2 ? -0.3 : 0.3,
    });
    kit.mesh(boxGeo(0.85, 0.5, 0.05), '#5b7182', -1.0 + i * 1.0, 2.32, 0.95, {
      stage: 3, cast: false,
    });
  }
  kit.mesh(boxGeo(0.45, 2.9, 0.45), '#8d8579', 1.15, 1.65, -1.05, { stage: 3 });
  kit.addSmoke(1.15, 3.2, -1.05, 6, 1.15);
  // loading dock
  kit.mesh(boxGeo(2.4, 0.4, 0.9), '#a09a8d', -0.2, 0.3, 1.25, { stage: 4 });
  for (let i = 0; i < 5; i++) {
    kit.mesh(boxGeo(0.85, 0.5, 0.05), i % 2 ? '#767c82' : '#8b9198', -0.5, 0.55 + i * 0.36, 1.02, {
      stage: 4, cast: false,
    });
  }
  kit.window(-1.1, 1.3, 0.97, 0.55, 0.45);
  kit.window(0.6, 1.3, 0.97, 0.55, 0.45);
  kit.mesh(boxGeo(0.55, 0.9, 0.2), '#5f5c57', 1.3, 0.65, 0.4, { stage: 4 });
  crates(kit, 0.9, 0.5, 2, 4, '#a29a86');
  kit.mesh(cylGeo(0.22, 0.22, 0.5, 8), '#8f949a', -1.25, 0.5, 0.9, { stage: 4 });
}

function fishery(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  // dock planks
  for (let i = 0; i < 7; i++) {
    kit.mesh(boxGeo(3.6, 0.09, 0.42), i % 2 ? '#b18f62' : '#a2814f', 0, 0.3, -1.4 + i * 0.42, {
      stage: 0, cast: false,
    });
  }
  for (const [x, z] of [[-1.4, -1.3], [1.4, -1.3], [-1.4, 1.1], [1.4, 1.1]]) {
    kit.mesh(cylGeo(0.09, 0.11, 1.4, 6), '#6d5335', x, -0.35, z, { stage: 0, cast: false });
  }
  kit.mesh(boxGeo(2.4, 1.3, 1.7), wall, -0.35, 1.0, -0.45, { stage: 2 });
  kit.mesh(boxGeo(2.6, 0.12, 1.9), trim, -0.35, 0.42, -0.45, { stage: 2, cast: false });
  gableRoof(kit, 2.7, 1.9, 0.55, roof, 1.62, 3, trim);
  kit.mesh(boxGeo(0.7, 0.95, 0.08), '#5b4530', -0.35, 0.75, 0.43, { stage: 2, cast: false });
  kit.window(1.05, 1.15, 0.44, 0.45, 0.4);
  // nets and floats
  kit.mesh(boxGeo(1.0, 0.06, 0.7), '#7f8f7c', 1.0, 0.42, 1.05, { stage: 4, cast: false, rx: 0.1 });
  kit.mesh(boxGeo(0.6, 0.35, 0.4), '#c98b4b', -1.2, 0.55, 1.2, { stage: 4 });
  for (const [x, z] of [[1.35, 0.4], [1.5, 1.15]]) {
    kit.mesh(sphereGeo(0.16, 8, 6), '#d96a4a', x, 0.45, z, { stage: 4, cast: false });
  }
  // boat
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(boxGeo(1.1, 0.28, 0.55), matFor('#e8e3d6'));
  hull.castShadow = true;
  boat.add(hull);
  const bow = new THREE.Mesh(coneGeo(0.28, 0.4, 4), matFor('#e8e3d6'));
  bow.rotation.z = -Math.PI / 2;
  bow.position.x = 0.7;
  bow.scale.y = 0.7;
  boat.add(bow);
  const cabin = new THREE.Mesh(boxGeo(0.35, 0.25, 0.35), matFor('#5f7d85'));
  cabin.position.set(-0.15, 0.24, 0);
  boat.add(cabin);
  boat.position.set(1.1, 0.3, -1.55);
  kit.stages[4].add(boat);
  kit.bobbing.push({ obj: boat, baseY: 0.3, phase: 0 });
  // fish crates
  for (let i = 0; i < 2; i++) {
    kit.mesh(boxGeo(0.4, 0.2, 0.28), '#cfd8d8', -1.2 + i * 0.5, 0.36, 0.9, { stage: 4, cast: false });
    kit.mesh(boxGeo(0.32, 0.06, 0.2), '#6fb7d4', -1.2 + i * 0.5, 0.47, 0.9, { stage: 4, cast: false });
  }
  kit.lamp(1.3, 1.9, 0.3);
}

function warehouse(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.16, 3.35), '#8d8a82', 0, 0.08, 0, { stage: 0 });
  kit.mesh(boxGeo(3.1, 1.7, 2.7), wall, 0, 1.05, -0.15, { stage: 2 });
  kit.mesh(boxGeo(3.25, 0.22, 2.9), roof, 0, 1.98, -0.15, { stage: 3 });
  kit.mesh(boxGeo(3.25, 0.12, 0.25), trim, 0, 2.12, 1.18, { stage: 3, cast: false });
  for (let i = 0; i < 5; i++) {
    kit.mesh(boxGeo(1.35, 0.18, 0.07), i % 2 ? '#7c858c' : '#8f979d', 0, 0.28 + i * 0.2, 1.06, {
      stage: 2, cast: false,
    });
  }
  kit.mesh(boxGeo(0.9, 0.35, 0.08), '#5f7580', -1.0, 1.4, 1.09, { stage: 4, cast: false });
  kit.mesh(boxGeo(1.9, 0.36, 0.55), '#98938a', 0, 0.28, 1.42, { stage: 4, cast: false });
  crates(kit, 1.15, 0.8, 3, 4, '#c2a266');
  crates(kit, -1.25, 0.85, 2, 4, '#b99a63');
  kit.mesh(boxGeo(0.06, 0.9, 0.06), '#797f84', 1.55, 2.4, 0.9, { stage: 4, cast: false });
  kit.mesh(boxGeo(0.4, 0.18, 0.04), '#7fa7b5', 1.55, 2.8, 0.9, { stage: 4, cast: false });
  kit.lamp(1.25, 1.65, 1.2);
}

function market(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.14, 3.4), '#a69a82', 0, 0.07, 0, { stage: 0 });
  const stall = (x: number, z: number, colorA: string, colorB: string, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0.2, z);
    g.rotation.y = ry;
    for (const [px, pz] of [[-0.6, -0.5], [0.6, -0.5], [-0.6, 0.5], [0.6, 0.5]]) {
      const post = new THREE.Mesh(boxGeo(0.08, 1.5, 0.08), matFor('#9a7b52'));
      post.position.set(px, 0.75, pz);
      post.castShadow = true;
      g.add(post);
    }
    for (let i = 0; i < 5; i++) {
      const stripe = new THREE.Mesh(boxGeo(0.28, 0.05, 1.3), matFor(i % 2 ? colorA : colorB));
      stripe.position.set(-0.56 + i * 0.28, 1.55, 0);
      stripe.rotation.z = 0.12;
      stripe.castShadow = true;
      g.add(stripe);
    }
    const table = new THREE.Mesh(boxGeo(1.1, 0.1, 0.75), matFor('#c9a97a'));
    table.position.y = 0.65;
    table.castShadow = true;
    g.add(table);
    for (let i = 0; i < 4; i++) {
      const produce = new THREE.Mesh(boxGeo(0.2, 0.14, 0.24), matFor(['#cf5a45', '#7fae4f', '#e0b84e', '#7f5ab5'][i]));
      produce.position.set(-0.36 + i * 0.24, 0.78, 0.1);
      produce.castShadow = true;
      g.add(produce);
    }
    kit.stages[4].add(g);
    return g;
  };
  stall(-0.8, -0.6, '#c85a45', '#f1e4cd', 0);
  stall(0.85, -0.55, '#4f8a7c', '#f1e4cd', 0);
  stall(0, 0.9, '#c9a04a', '#f1e4cd', Math.PI);
  // crates + barrels
  crates(kit, 1.2, 1.05, 2, 4, '#c2a266');
  kit.mesh(cylGeo(0.22, 0.24, 0.5, 10), '#8c6a44', -1.25, 0.45, 1.1, { stage: 4 });
  // flags
  kit.addFlag(-1.35, 2.35, -1.35, '#e2b74e');
  kit.addFlag(1.35, 2.25, 1.35, '#cf6b4f');
  // central lamp post
  kit.mesh(cylGeo(0.05, 0.06, 2.2, 6), '#6e6350', 1.45, 1.3, -0.3, { stage: 4 });
  kit.lamp(1.45, 2.45, -0.3);
  // produce sacks
  for (let i = 0; i < 3; i++) {
    kit.mesh(sphereGeo(0.2, 6, 5), '#d3bd86', -1.2 + i * 0.35, 0.35, -1.15, { stage: 4, flat: true });
  }
}

function shop(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.3, 0.14, 3.2), '#9c9384', 0, 0.07, 0, { stage: 0 });
  kit.mesh(boxGeo(2.7, 1.75, 2.3), wall, 0, 1.05, -0.2, { stage: 2 });
  gableRoof(kit, 2.9, 2.5, 0.65, roof, 1.98, 3, trim);
  // large storefront window + door
  kit.window(-0.65, 1.22, 0.96, 1.0, 0.85);
  kit.window(0.55, 1.22, 0.96, 0.55, 0.85);
  door(kit, 1.02, 0.96, 0.55, 1.45, '#6a4b7c');
  awning(kit, 2.2, 1.82, 1.15, '#8e6aa8', '#f0e6f6');
  // sign
  kit.mesh(boxGeo(1.5, 0.4, 0.08), '#f4eef8', 0, 2.18, 1.12, { stage: 4, cast: false });
  kit.mesh(boxGeo(1.1, 0.12, 0.1), '#9b74b5', 0, 2.18, 1.18, { stage: 4, cast: false });
  // planters
  for (const x of [-1.15, 1.3]) {
    kit.mesh(boxGeo(0.4, 0.3, 0.4), '#b0a08a', x, 0.35, 1.25, { stage: 4 });
    kit.mesh(sphereGeo(0.24, 6, 5), '#679a52', x, 0.62, 1.25, { stage: 4, flat: true });
  }
  kit.lamp(0, 2.35, 1.1);
  kit.mesh(boxGeo(0.35, 0.55, 0.35), '#7d7a72', -1.1, 2.15, -0.9, { stage: 3 });
}

function coffee(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.25, 0.14, 3.2), '#a29a8b', 0, 0.07, 0, { stage: 0 });
  kit.mesh(boxGeo(2.35, 1.55, 2.1), wall, -0.1, 0.95, -0.35, { stage: 2 });
  kit.mesh(boxGeo(2.5, 0.13, 2.25), trim, -0.1, 0.25, -0.35, { stage: 2, cast: false });
  gableRoof(kit, 2.6, 2.25, 0.5, roof, 1.72, 3, trim);
  // wide shopfront
  kit.window(-0.5, 1.1, 0.72, 1.15, 0.85);
  door(kit, 0.75, 0.72, 0.6, 1.25, '#5f4331');
  awning(kit, 1.9, 1.55, 0.95, '#b46a4a', '#f1e4cd');
  // sign board + cup
  kit.mesh(boxGeo(1.5, 0.34, 0.07), '#f2e9d8', -0.15, 1.9, 0.86, { stage: 4, cast: false });
  kit.mesh(cylGeo(0.14, 0.1, 0.22, 8), '#6f4a35', -0.15, 1.92, 0.92, { stage: 4, cast: false, rx: Math.PI / 2 });
  // outdoor tables and stools
  for (const [x, z] of [[-1.15, 1.15], [1.2, 1.15]] as const) {
    kit.mesh(cylGeo(0.3, 0.3, 0.05, 10), '#d8c9b2', x, 0.68, z, { stage: 4 });
    kit.mesh(cylGeo(0.035, 0.04, 0.5, 6), '#6e5b48', x, 0.4, z, { stage: 4 });
    kit.mesh(cylGeo(0.12, 0.12, 0.06, 8), '#a37c4f', x + 0.36, 0.36, z, { stage: 4 });
  }
  kit.mesh(boxGeo(0.5, 0.28, 0.32), '#7d8a63', 1.25, 0.36, -0.2, { stage: 4, flat: true, cast: false });
  tree(kit, 1.35, 1.25, 0.5, 4, '#6aa552');
  kit.lamp(-0.95, 1.95, 0.78);
}

function bank(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.22, 3.4), '#9d9587', 0, 0.11, 0, { stage: 0 });
  kit.mesh(boxGeo(3.3, 0.18, 3.2), '#b0a693', 0, 0.32, 0, { stage: 0, cast: false });
  kit.mesh(boxGeo(2.8, 1.9, 2.4), wall, 0, 1.3, -0.15, { stage: 2 });
  kit.mesh(boxGeo(3.0, 0.16, 2.55), trim, 0, 2.28, -0.15, { stage: 2, cast: false });
  gableRoof(kit, 3.15, 2.7, 0.62, roof, 2.34, 3, trim);
  // steps
  for (let i = 0; i < 3; i++) {
    kit.mesh(boxGeo(2.4 - i * 0.15, 0.14, 0.5 + i * 0.2), '#c3b9a5', 0, 0.14 + i * 0.14, 1.2 + i * 0.12, {
      stage: 4, cast: false,
    });
  }
  // columns
  for (const x of [-0.95, -0.32, 0.32, 0.95]) {
    kit.mesh(cylGeo(0.13, 0.15, 1.85, 10), '#e0d8c7', x, 1.28, 0.98, { stage: 4 });
  }
  door(kit, 0, 0.98, 0.62, 1.35, '#5f6d71');
  kit.window(-0.95, 1.5, 1.09, 0.4, 0.4);
  kit.window(0.95, 1.5, 1.09, 0.4, 0.4);
  kit.mesh(boxGeo(1.7, 0.32, 0.1), '#efe9db', 0, 2.12, 1.13, { stage: 4, cast: false });
  kit.mesh(boxGeo(1.2, 0.1, 0.12), '#5f6d71', 0, 2.12, 1.18, { stage: 4, cast: false });
  kit.addFlag(1.35, 2.75, -0.9, '#4f8a7c');
}

function government(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.6, 0.22, 3.45), '#9d9587', 0, 0.11, 0, { stage: 0 });
  kit.mesh(boxGeo(3.4, 0.18, 3.25), '#b3a994', 0, 0.33, 0, { stage: 0, cast: false });
  kit.mesh(boxGeo(3.2, 1.65, 2.5), wall, 0, 1.25, -0.2, { stage: 2 });
  kit.mesh(boxGeo(3.35, 0.14, 2.65), trim, 0, 2.1, -0.2, { stage: 2, cast: false });
  // pediment
  kit.mesh(boxGeo(3.2, 0.5, 0.16), trim, 0, 2.4, 1.03, { stage: 3, cast: false });
  kit.mesh(boxGeo(3.1, 0.16, 0.16), roof, 0, 2.68, 1.03, { stage: 3 });
  // tower
  kit.mesh(boxGeo(1.15, 1.15, 1.15), wall, 0, 2.85, -0.4, { stage: 3 });
  kit.mesh(boxGeo(1.32, 0.12, 1.32), trim, 0, 3.44, -0.4, { stage: 3, cast: false });
  kit.mesh(cylGeo(0.62, 0.72, 0.55, 12), '#9fb0a8', 0, 3.76, -0.4, { stage: 3 });
  kit.mesh(sphereGeo(0.5, 12, 8), '#8fa79c', 0, 3.98, -0.4, { stage: 3, flat: false });
  // clock
  kit.mesh(cylGeo(0.22, 0.22, 0.06, 12), '#f2ead8', 0, 3.2, 0.18, { stage: 4, rx: Math.PI / 2, cast: false });
  kit.mesh(boxGeo(0.04, 0.14, 0.03), '#3f4448', 0, 3.24, 0.22, { stage: 4, cast: false });
  // steps + columns
  for (let i = 0; i < 3; i++) {
    kit.mesh(boxGeo(2.7 - i * 0.15, 0.14, 0.5 + i * 0.2), '#c6bca8', 0, 0.14 + i * 0.14, 1.28 + i * 0.12, {
      stage: 4, cast: false,
    });
  }
  for (const x of [-1.2, -0.4, 0.4, 1.2]) {
    kit.mesh(cylGeo(0.12, 0.14, 1.5, 10), '#e6dece', x, 1.15, 1.06, { stage: 4 });
  }
  door(kit, 0, 1.06, 0.7, 1.2, '#5d6d68');
  kit.window(-0.9, 1.1, 1.15, 0.45, 0.55);
  kit.window(0.9, 1.1, 1.15, 0.45, 0.55);
  kit.addFlag(0.0, 4.3, -0.4, '#c85a45');
  kit.lamp(-1.35, 2.2, 1.0);
  kit.lamp(1.35, 2.2, 1.0);
  tree(kit, -1.45, 1.45, 0.55, 4, '#5f9448');
  tree(kit, 1.45, 1.45, 0.5, 4, '#6b9f50');
}

function park(kit: Kit, def: BuildingDef): void {
  kit.mesh(boxGeo(3.5, 0.12, 3.4), '#86b364', 0, 0.06, 0, { stage: 0, cast: false });
  // path
  kit.mesh(boxGeo(2.8, 0.05, 0.7), '#cbbd9b', 0, 0.14, 0.4, { stage: 0, cast: false });
  kit.mesh(boxGeo(0.7, 0.05, 1.6), '#cbbd9b', 0.4, 0.15, 1.15, { stage: 0, cast: false });
  // fountain
  kit.mesh(cylGeo(0.62, 0.7, 0.28, 14), '#b3ada0', 0, 0.2, -0.65, { stage: 2 });
  kit.mesh(cylGeo(0.52, 0.52, 0.05, 14), '#5aa3b5', 0, 0.36, -0.65, { stage: 2, cast: false });
  kit.mesh(cylGeo(0.09, 0.14, 0.5, 8), '#c3bdb0', 0, 0.55, -0.65, { stage: 3 });
  kit.mesh(sphereGeo(0.14, 8, 6), '#7fc4d4', 0, 0.82, -0.65, { stage: 3, cast: false });
  // benches
  const bench = (x: number, z: number, ry: number) => {
    const g = new THREE.Group();
    const seat = new THREE.Mesh(boxGeo(0.75, 0.08, 0.26), matFor('#a37c4f'));
    seat.position.y = 0.32;
    g.add(seat);
    const back = new THREE.Mesh(boxGeo(0.75, 0.25, 0.06), matFor('#a37c4f'));
    back.position.set(0, 0.46, -0.11);
    g.add(back);
    for (const lx of [-0.28, 0.28]) {
      const leg = new THREE.Mesh(boxGeo(0.06, 0.3, 0.2), matFor('#5e5346'));
      leg.position.set(lx, 0.15, 0);
      g.add(leg);
    }
    g.position.set(x, 0.12, z);
    g.rotation.y = ry;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = true;
    });
    kit.stages[4].add(g);
  };
  bench(-1.05, 0.75, 0.2);
  bench(1.2, 0.15, -1.4);
  // flower beds
  for (const [x, z] of [[-1.3, -1.2], [1.25, -1.25], [1.35, 0.9]]) {
    kit.mesh(cylGeo(0.32, 0.35, 0.12, 8), '#9b8163', x, 0.16, z, { stage: 4, cast: false });
    kit.mesh(sphereGeo(0.18, 6, 5), '#cf6a7a', x, 0.28, z, { stage: 4, flat: true, cast: false });
  }
  tree(kit, -1.2, -1.35, 1.1, 4, '#5c9a4b');
  tree(kit, 1.15, -1.2, 0.95, 4, '#6aa54f');
  tree(kit, -1.35, 1.25, 0.8, 4, '#4f8c45');
  // lamp
  kit.mesh(cylGeo(0.04, 0.05, 1.5, 6), '#5e5a4e', 1.35, 0.9, 1.35, { stage: 4 });
  kit.lamp(1.35, 1.72, 1.35);
  // small pond
  kit.mesh(cylGeo(0.4, 0.4, 0.04, 10), '#5aa3b5', 1.2, 0.17, 0.6, { stage: 4, cast: false });
}

function school(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.5, 0.18, 3.3), '#9d9587', 0, 0.09, 0, { stage: 0 });
  kit.mesh(boxGeo(2.9, 1.5, 2.3), wall, 0, 1.0, -0.2, { stage: 2 });
  kit.mesh(boxGeo(3.05, 0.14, 2.45), trim, 0, 1.8, -0.2, { stage: 2, cast: false });
  gableRoof(kit, 3.2, 2.55, 0.55, roof, 1.86, 3, trim);
  // classroom windows
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    kit.window(x, 1.15, 0.96, 0.4, 0.52);
  }
  door(kit, 0, 0.98, 0.62, 1.2, '#6b4b34');
  // bell tower
  kit.mesh(boxGeo(0.55, 0.9, 0.55), wall, 0.95, 2.35, -0.75, { stage: 3 });
  kit.mesh(boxGeo(0.68, 0.1, 0.68), trim, 0.95, 2.82, -0.75, { stage: 3, cast: false });
  kit.mesh(coneGeo(0.36, 0.45, 4), roof, 0.95, 3.05, -0.75, { stage: 3 });
  kit.addFlag(1.45, 2.9, -0.9, '#4f8a7c');
  // schoolyard
  kit.mesh(boxGeo(2.6, 0.05, 0.7), '#cbbd9b', 0, 0.15, 1.15, { stage: 4, cast: false });
  for (const x of [-1.3, 1.3]) {
    kit.mesh(cylGeo(0.05, 0.06, 1.2, 6), '#5e5a4e', x, 0.75, 1.35, { stage: 4 });
    kit.lamp(x, 1.4, 1.35);
  }
  tree(kit, -1.45, 1.45, 0.55, 4, '#5f9448');
  tree(kit, 1.45, 1.45, 0.5, 4, '#6b9f50');
}

function university(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.7, 0.22, 3.5), '#9d9587', 0, 0.11, 0, { stage: 0 });
  kit.mesh(boxGeo(3.5, 0.16, 3.3), '#b3a994', 0, 0.32, 0, { stage: 0, cast: false });
  kit.mesh(boxGeo(3.3, 1.85, 2.5), wall, 0, 1.3, -0.25, { stage: 2 });
  kit.mesh(boxGeo(3.45, 0.14, 2.65), trim, 0, 2.28, -0.25, { stage: 2, cast: false });
  gableRoof(kit, 3.55, 2.7, 0.6, roof, 2.34, 3, trim);
  // grand entrance columns
  for (const x of [-1.15, -0.4, 0.4, 1.15]) {
    kit.mesh(cylGeo(0.11, 0.13, 1.6, 10), '#e6dece', x, 1.05, 1.02, { stage: 4 });
  }
  door(kit, 0, 1.02, 0.75, 1.25, '#4f5f7a');
  for (const x of [-1.05, -0.55, 0.55, 1.05]) {
    kit.window(x, 1.4, 1.12, 0.35, 0.5);
  }
  // dome
  kit.mesh(cylGeo(0.62, 0.72, 0.4, 14), '#8fa79c', 0, 3.05, -0.45, { stage: 3 });
  kit.mesh(sphereGeo(0.52, 12, 8), '#9fb0a8', 0, 3.45, -0.45, { stage: 3 });
  kit.addFlag(1.55, 3.1, -0.9, '#c85a45');
  kit.lamp(-1.45, 2.3, 1.1);
  kit.lamp(1.45, 2.3, 1.1);
  tree(kit, -1.5, 1.5, 0.6, 4, '#5f9448');
  tree(kit, 1.5, 1.5, 0.55, 4, '#6b9f50');
}

function apartment(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  // Wide 2x2 residential podium & courtyard
  kit.mesh(boxGeo(3.6, 0.18, 3.5), '#959086', 0, 0.09, 0, { stage: 0 });
  kit.mesh(boxGeo(2.8, 0.65, 2.5), '#b7ad9a', 0, 0.45, -0.1, { stage: 1 });
  // 4-story apartment tower body
  kit.mesh(boxGeo(2.6, 3.05, 2.2), wall, 0, 2.05, -0.15, { stage: 2 });
  // Balcony slabs & window strips per floor
  for (let floor = 0; floor < 4; floor++) {
    const fy = 0.95 + floor * 0.68;
    kit.mesh(boxGeo(2.82, 0.09, 2.48), trim, 0, fy - 0.18, -0.08, { stage: 2, cast: false });
    kit.mesh(boxGeo(2.78, 0.16, 0.06), '#7e8992', 0, fy - 0.07, 1.15, { stage: 4, cast: false });
    for (const wx of [-0.85, -0.28, 0.28, 0.85]) {
      kit.window(wx, fy + 0.12, 0.97, 0.4, 0.34, 0, 2);
      kit.window(wx, fy + 0.12, -1.26, 0.4, 0.34, Math.PI, 2);
    }
  }
  door(kit, 0, 1.12, 0.68, 0.88, '#4f6270');
  kit.mesh(boxGeo(1.15, 0.1, 0.65), trim, 0, 1.15, 1.32, { stage: 4 });
  // Rooftop deck + penthouse + AC units
  kit.mesh(boxGeo(2.76, 0.16, 2.38), roof, 0, 3.64, -0.15, { stage: 3 });
  kit.mesh(boxGeo(0.95, 0.55, 0.85), trim, -0.55, 3.96, -0.35, { stage: 3 });
  kit.mesh(cylGeo(0.24, 0.24, 0.42, 10), '#8f9ea8', 0.72, 3.92, -0.2, { stage: 4 });
  kit.lamp(-1.25, 1.2, 1.25);
  kit.lamp(1.25, 1.2, 1.25);
  tree(kit, -1.45, 1.35, 0.6, 4, '#5c9a4b');
  tree(kit, 1.45, 1.35, 0.55, 4, '#6aa552');
}

function hospital(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.75, 0.18, 3.55), '#9ba0a5', 0, 0.09, 0, { stage: 0 });
  // Main clinical wing + upper ward block
  kit.mesh(boxGeo(3.45, 1.65, 2.4), wall, 0, 1.0, -0.22, { stage: 2 });
  kit.mesh(boxGeo(2.2, 0.85, 1.85), '#f5f8fa', -0.45, 2.2, -0.32, { stage: 2 });
  kit.mesh(boxGeo(3.55, 0.14, 2.52), trim, 0, 1.86, -0.22, { stage: 3, cast: false });
  kit.mesh(boxGeo(2.32, 0.12, 1.98), roof, -0.45, 2.66, -0.32, { stage: 3 });
  // Windows across wards
  for (const wx of [-1.2, -0.6, 0, 0.6, 1.2]) {
    kit.window(wx, 1.28, 0.99, 0.42, 0.44, 0, 2);
  }
  for (const wx of [-1.05, -0.45, 0.15]) {
    kit.window(wx, 2.22, 0.62, 0.38, 0.36, 0, 2);
  }
  // Emergency ambulance canopy + red cross sign
  kit.mesh(boxGeo(1.35, 0.12, 0.95), '#df4b4b', 0.85, 1.05, 1.22, { stage: 4 });
  door(kit, 0.85, 0.99, 0.72, 0.92, '#4c6d80');
  kit.mesh(boxGeo(0.54, 0.16, 0.08), '#e04242', -0.45, 2.52, 0.64, { stage: 4, emissive: '#a82222', emissiveIntensity: 0.45 });
  kit.mesh(boxGeo(0.16, 0.54, 0.08), '#e04242', -0.45, 2.52, 0.64, { stage: 4, emissive: '#a82222', emissiveIntensity: 0.45 });
  // Helipad on rooftop
  kit.mesh(cylGeo(0.62, 0.66, 0.08, 16), '#6b7784', -0.45, 2.75, -0.32, { stage: 4, cast: false });
  kit.mesh(boxGeo(0.42, 0.03, 0.1), '#f2f5f7', -0.45, 2.8, -0.32, { stage: 4, cast: false });
  kit.mesh(boxGeo(0.1, 0.03, 0.55), '#f2f5f7', -0.62, 2.8, -0.32, { stage: 4, cast: false });
  kit.mesh(boxGeo(0.1, 0.03, 0.55), '#f2f5f7', -0.28, 2.8, -0.32, { stage: 4, cast: false });
  kit.lamp(0.85, 1.2, 1.6);
  tree(kit, -1.55, 1.35, 0.55, 4, '#5f9448');
}

function police(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.55, 0.18, 3.25), '#8c9299', 0, 0.09, 0, { stage: 0 });
  kit.mesh(boxGeo(3.1, 1.6, 2.35), wall, 0, 0.98, -0.15, { stage: 2 });
  kit.mesh(boxGeo(3.25, 0.16, 2.5), trim, 0, 1.84, -0.15, { stage: 3 });
  kit.mesh(boxGeo(3.1, 0.24, 2.35), roof, 0, 2.02, -0.15, { stage: 3 });
  // Precinct stripe & glass entrance
  kit.mesh(boxGeo(3.16, 0.16, 0.06), '#3574c4', 0, 1.48, 1.04, { stage: 4, cast: false });
  door(kit, -0.55, 1.03, 0.68, 1.05, '#2b4360');
  kit.window(0.55, 1.15, 1.04, 0.95, 0.55);
  // Patrol dispatch bay on side
  kit.mesh(boxGeo(0.9, 0.9, 0.1), '#637180', 0.72, 0.65, 1.05, { stage: 4, cast: false });
  // Rotating rooftop beacon + comms antenna
  const beacon = kit.mesh(cylGeo(0.14, 0.14, 0.2, 8), '#4389ea', -0.95, 2.25, 0.4, {
    stage: 4,
    emissive: '#3884ff',
    emissiveIntensity: 0.9,
  });
  kit.spinners.push({ obj: beacon, speed: 3.4, axis: 'y' });
  kit.mesh(cylGeo(0.035, 0.05, 0.95, 6), '#bfc6ce', 1.15, 2.55, -0.65, { stage: 4 });
  kit.addFlag(-1.35, 2.15, -0.75, '#3b6ea5');
}

function fireStation(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.6, 0.18, 3.3), '#95918a', 0, 0.09, 0, { stage: 0 });
  kit.mesh(boxGeo(3.15, 1.55, 2.3), wall, -0.1, 0.95, -0.15, { stage: 2 });
  kit.mesh(boxGeo(3.3, 0.14, 2.45), trim, -0.1, 1.78, -0.15, { stage: 3 });
  kit.mesh(boxGeo(3.15, 0.22, 2.3), roof, -0.1, 1.94, -0.15, { stage: 3 });
  // Twin red engine bay doors facing +Z
  for (const bx of [-0.9, 0.1]) {
    kit.mesh(boxGeo(0.8, 1.05, 0.08), '#c73a32', bx, 0.72, 1.01, { stage: 4, cast: false });
    kit.mesh(boxGeo(0.76, 0.14, 0.1), '#e9edf0', bx, 0.92, 1.02, { stage: 4, cast: false });
  }
  door(kit, 1.02, 1.01, 0.52, 0.98, '#5a3a34');
  // Tall hose-drying watchtower
  kit.mesh(boxGeo(0.82, 2.65, 0.82), '#d14338', 1.05, 1.5, -0.75, { stage: 3 });
  kit.mesh(boxGeo(0.94, 0.12, 0.94), trim, 1.05, 2.86, -0.75, { stage: 3 });
  kit.mesh(sphereGeo(0.14, 8, 6), '#ff5e42', 1.05, 3.06, -0.75, {
    stage: 4,
    emissive: '#ff4830',
    emissiveIntensity: 1.1,
  });
  kit.lamp(-1.35, 1.65, 1.05);
}

function military(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  kit.mesh(boxGeo(3.65, 0.18, 3.55), '#7c7e76', 0, 0.09, 0, { stage: 0 });
  // Reinforced bunker headquarters block
  kit.mesh(boxGeo(2.85, 1.5, 2.35), wall, 0, 0.92, -0.15, { stage: 2 });
  kit.mesh(boxGeo(3.05, 0.16, 2.55), trim, 0, 1.72, -0.15, { stage: 3 });
  kit.mesh(boxGeo(2.6, 0.45, 1.95), roof, -0.1, 2.0, -0.2, { stage: 3 });
  // Corner guard turrets & blast blocks
  for (const [px, pz] of [[-1.45, 1.25], [1.45, 1.25]]) {
    kit.mesh(boxGeo(0.45, 0.52, 0.35), '#8c8f86', px, 0.44, pz, { stage: 4 });
  }
  door(kit, 0, 1.04, 0.72, 1.02, '#434b3c');
  kit.window(-0.92, 1.15, 1.04, 0.46, 0.34);
  kit.window(0.92, 1.15, 1.04, 0.46, 0.34);
  // Spinning radar dish on roof
  kit.mesh(cylGeo(0.08, 0.1, 0.55, 8), '#5f6659', 0.72, 2.45, -0.25, { stage: 4 });
  const radar = new THREE.Group();
  radar.position.set(0.72, 2.82, -0.25);
  const dish = new THREE.Mesh(boxGeo(0.68, 0.34, 0.1), matFor('#b8c2b0', { metalness: 0.45, roughness: 0.5 }));
  dish.rotation.x = -0.35;
  radar.add(dish);
  kit.stages[4].add(radar);
  kit.spinners.push({ obj: radar, speed: 1.8, axis: 'y' });
  kit.addFlag(-1.15, 2.22, -0.75, '#4b7a4f');
}

function powerSubstation(kit: Kit, def: BuildingDef): void {
  const { wall, roof, trim } = def.palette;
  // Concrete industrial pad + perimeter safety fence corners
  kit.mesh(boxGeo(3.6, 0.16, 3.2), '#7e8388', 0, 0.08, 0, { stage: 0 });
  fenceLine(kit, -1.65, 1.45, 1.65, 1.45, 4);
  fenceLine(kit, -1.65, -1.45, 1.65, -1.45, 4);
  // Control house
  kit.mesh(boxGeo(1.1, 1.25, 1.4), wall, -1.05, 0.78, -0.5, { stage: 2 });
  kit.mesh(boxGeo(1.22, 0.12, 1.52), roof, -1.05, 1.44, -0.5, { stage: 3 });
  // Twin heavy step-up transformer tanks
  for (const tx of [0.15, 1.05]) {
    kit.mesh(boxGeo(0.68, 1.05, 1.05), '#51697c', tx, 0.68, -0.25, { stage: 2, metalness: 0.4, roughness: 0.5 });
    // Cooling radiator fins
    kit.mesh(boxGeo(0.84, 0.75, 0.48), '#6b7b88', tx, 0.68, -0.25, { stage: 3, metalness: 0.5 });
    // Ceramic HV insulator bushings
    for (const bz of [-0.45, 0.05]) {
      kit.mesh(cylGeo(0.06, 0.09, 0.55, 8), '#d4dde3', tx, 1.45, bz, { stage: 4 });
    }
  }
  // Steel overhead busbar gantry frame
  for (const gx of [-0.25, 1.38]) {
    kit.mesh(boxGeo(0.1, 2.15, 0.1), trim, gx, 1.22, 0.72, { stage: 3, metalness: 0.55 });
  }
  kit.mesh(boxGeo(1.9, 0.1, 0.12), trim, 0.56, 2.25, 0.72, { stage: 3, metalness: 0.55 });
  // High-voltage warning beacon
  kit.mesh(sphereGeo(0.12, 8, 6), '#f5b342', -1.05, 1.62, -0.5, {
    stage: 4,
    emissive: '#f09a24',
    emissiveIntensity: 1.0,
  });
}

const BUILDERS: Record<BuildingType, (kit: Kit, def: BuildingDef) => void> = {
  house, house_mid: houseMid, house_high: houseHigh, apartment,
  school, university, hospital, police, fire_station: fireStation, military, power_substation: powerSubstation,
  farm, ranch, mill, bakery, sawmill,
  steelmill, workshop, factory, fishery, warehouse, market, shop, coffee, bank, government, park,
};

export function createBuildingModel(type: BuildingType): BuildingModel {
  const def = BUILDINGS[type];
  const kit = new Kit();
  const builder = BUILDERS[type];
  if (builder) builder(kit, def);
  const width = type === 'park' || type === 'market' ? 3.2 : 2.9;
  kit.scaffold(width, 2.4, 2.4);
  return kit.finish();
}
