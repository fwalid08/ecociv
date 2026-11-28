import * as THREE from 'three';
import type { Building, CityState, ProductId, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCTS } from '../data/products';
import { CELL, GRID, RoadNetwork, cellToWorld, footprintDims, footprintOffsets, mulberry32, offsetPath, placementError } from '../world/grid';
import { Environment } from './Environment';
import { BuildingView } from '../animation/BuildingAnimator';
import { CitizenActor } from '../animation/CitizenActor';
import { VehicleActor, type LaneStop } from '../animation/VehicleAnimator';
import { buildLaneRoute, type SignalState, type TrafficAxis } from './TrafficLane';
import { VehicleRig } from './VehicleFactory';
import { boxGeo, cylGeo, matFor, planeGeo, sphereGeo } from './materials';
import { updateEnvironment } from '../animation/EnvironmentAnimator';
import { CITIZEN_SCALE, LANE_OFFSET, VEHICLE_HEIGHT_SCALE, WORLD_SCALE } from './scale';
import type { WorkStyle } from '../animation/CharacterAnimator';

const CONTACT_SHADOW_TEX = (() => {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();

const CONTACT_MAT = new THREE.MeshBasicMaterial({
  map: CONTACT_SHADOW_TEX,
  transparent: true,
  depthWrite: false,
  opacity: 0.55,
});

const GROUND_TEX_CACHE = new Map<string, THREE.Texture | null>();

/** Procedural ground texture: keeps tiles from looking like flat colour blocks. */
function groundTexture(kind: 'grass' | 'road' | 'plaza'): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  if (GROUND_TEX_CACHE.has(kind)) return GROUND_TEX_CACHE.get(kind) ?? null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(kind === 'grass' ? 17 : kind === 'road' ? 29 : 41);

  if (kind === 'grass') {
    for (let i = 0; i < 46; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 12 + rnd() * 36;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rnd() > 0.5 ? 'rgba(46,68,30,0.10)' : 'rgba(255,255,225,0.10)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 1700; i++) {
      ctx.fillStyle = rnd() > 0.55
        ? `rgba(42,66,30,${0.08 + rnd() * 0.16})`
        : `rgba(255,255,235,${0.05 + rnd() * 0.12})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    for (let i = 0; i < 170; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      ctx.strokeStyle = `rgba(46,74,32,${0.12 + rnd() * 0.18})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rnd() - 0.5) * 3, y - 2 - rnd() * 4);
      ctx.stroke();
    }
  } else if (kind === 'road') {
    for (let i = 0; i < 3400; i++) {
      ctx.fillStyle = rnd() > 0.5
        ? `rgba(0,0,0,${0.05 + rnd() * 0.13})`
        : `rgba(255,255,255,${0.03 + rnd() * 0.09})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
    }
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = `rgba(0,0,0,${0.1 + rnd() * 0.1})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      let x = rnd() * size;
      let y = rnd() * size;
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        x += (rnd() - 0.5) * 26;
        y += (rnd() - 0.5) * 26;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else {
    const step = 64;
    ctx.strokeStyle = 'rgba(60,52,40,0.18)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i <= size; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    for (let i = 0; i < 1300; i++) {
      ctx.fillStyle = rnd() > 0.5
        ? `rgba(65,55,42,${0.03 + rnd() * 0.08})`
        : `rgba(255,255,245,${0.05 + rnd() * 0.1})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  GROUND_TEX_CACHE.set(kind, tex);
  return tex;
}

interface CitizenEntry {
  actor: CitizenActor;
  key: string;
  home: { x: number; z: number };
  work: { x: number; z: number };
  market: { x: number; z: number };
  style: WorkStyle;
  pendingTarget: { x: number; z: number } | null;
  pendingUntil: number;
  cruise: number;
  lateral: number;
  shift: number;
}

export class CityView {
  city: CityState;
  group = new THREE.Group();
  roads: RoadNetwork;
  env: Environment;
  private buildings = new Map<string, BuildingView>();
  private citizens = new Map<string, CitizenEntry>();
  private vehicles: VehicleActor[] = [];
  private convoys = new Map<string, VehicleActor>();
  private selectionRing: THREE.Mesh;
  private hoverRing: THREE.Mesh;
  private ghost: THREE.Group;
  private ghostMat: THREE.MeshBasicMaterial;
  private time = 0;
  private rand: () => number;
  private selected: { kind: string; id: string } | null = null;
  private hoverId: string | null = null;
  private trafficLights: Array<{
    gx: number;
    gz: number;
    axis: TrafficAxis;
    red: THREE.MeshStandardMaterial;
    yellow: THREE.MeshStandardMaterial;
    green: THREE.MeshStandardMaterial;
  }> = [];

  constructor(world: WorldState, city: CityState) {
    this.city = city;
    this.roads = new RoadNetwork(city.layout);
    this.rand = mulberry32(city.layout.seed + 99);
    const occupied = new Set<string>();
    for (const b of Object.values(city.buildings)) {
      for (const o of footprintOffsets(b.type)) occupied.add(`${b.gx + o.dx},${b.gz + o.dz}`);
    }
    this.env = new Environment(city, occupied);
    this.group.add(this.env.group);

    this.buildTerrain();
    this.buildTrafficLights();
    this.buildBuildings();
    this.spawnCitizens(world);
    this.spawnVehicles();

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(1.55, 1.95, 40),
      new THREE.MeshBasicMaterial({ color: '#ffd36e', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.22;
    this.selectionRing.visible = false;
    this.group.add(this.selectionRing);

    this.hoverRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.2, 32),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }),
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.position.y = 0.215;
    this.hoverRing.visible = false;
    this.group.add(this.hoverRing);

    this.ghostMat = new THREE.MeshBasicMaterial({
      color: '#5fd48a',
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    this.ghost = new THREE.Group();
    const ghostBody = new THREE.Mesh(boxGeo(3.2, 1.4, 3.2), this.ghostMat);
    ghostBody.position.y = 0.9;
    this.ghost.add(ghostBody);
    const ghostBase = new THREE.Mesh(planeGeo(3.7, 3.7), this.ghostMat);
    ghostBase.rotation.x = -Math.PI / 2;
    ghostBase.position.y = 0.23;
    this.ghost.add(ghostBase);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(boxGeo(3.7, 2.4, 3.7)),
      new THREE.LineBasicMaterial({ color: '#e9fff1', transparent: true, opacity: 0.55 }),
    );
    edges.position.y = 1.2;
    this.ghost.add(edges);
    this.ghost.visible = false;
    this.group.add(this.ghost);

    // The city is authored in 4-unit cells; present it at 8 m per cell.
    this.group.scale.setScalar(WORLD_SCALE);
  }

  // ---------- terrain ----------
  private buildTerrain(): void {
    const theme = this.city.layout.theme;
    const grassTex = groundTexture('grass')?.clone() ?? null;
    if (grassTex) {
      grassTex.wrapS = THREE.RepeatWrapping;
      grassTex.wrapT = THREE.RepeatWrapping;
      grassTex.repeat.set(90, 90);
      grassTex.needsUpdate = true;
    }
    const base = new THREE.Mesh(
      planeGeo(420, 420),
      new THREE.MeshStandardMaterial({ color: theme.groundBase, map: grassTex, roughness: 1, metalness: 0 }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = -0.05;
    base.receiveShadow = true;
    this.group.add(base);

    const groups: Record<string, Array<{ gx: number; gz: number; color: THREE.Color }>> = {
      grass: [], road: [], plaza: [], water: [],
    };
    const grassA = new THREE.Color(theme.grass);
    const grassB = new THREE.Color(theme.grassAlt);
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        const kind = this.city.grid[gz][gx];
        const jitter = (this.rand() - 0.5) * 0.035;
        if (kind === 'grass') {
          // painted by the continuous grass plane, not per-cell tiles
          void grassA;
          void grassB;
          void jitter;
        } else if (kind === 'road') {
          groups.road.push({ gx, gz, color: new THREE.Color('#565b64').offsetHSL(0, 0, jitter * 0.08) });
        } else if (kind === 'plaza') {
          groups.plaza.push({ gx, gz, color: new THREE.Color('#b8ab92').offsetHSL(0, 0, jitter * 0.06) });
        } else if (kind === 'water') {
          groups.water.push({ gx, gz, color: new THREE.Color(theme.waterDeep) });
        }
      }
    }

    const tileGeo = boxGeo(CELL - 0.05, 0.2, CELL - 0.05);
    const tileMats: Record<string, THREE.MeshStandardMaterial> = {
      grass: new THREE.MeshStandardMaterial({ map: groundTexture('grass'), color: '#ffffff', roughness: 1, metalness: 0 }),
      road: new THREE.MeshStandardMaterial({ map: groundTexture('road'), color: '#ffffff', roughness: 0.94, metalness: 0 }),
      plaza: new THREE.MeshStandardMaterial({ map: groundTexture('plaza'), color: '#ffffff', roughness: 0.96, metalness: 0 }),
      water: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, metalness: 0 }),
    };
    const addTiles = (kind: keyof typeof groups, y: number, h: number) => {
      const list = groups[kind];
      if (!list.length) return;
      const geo = kind === 'water' ? boxGeo(CELL - 0.02, h, CELL - 0.02) : kind === 'road' ? boxGeo(CELL - 0.05, h, CELL - 0.05) : tileGeo;
      const mesh = new THREE.InstancedMesh(geo, tileMats[kind], list.length);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      const m = new THREE.Matrix4();
      list.forEach((item, i) => {
        const p = cellToWorld(item.gx, item.gz);
        m.makeTranslation(p.x, y, p.z);
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, item.color);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      this.group.add(mesh);
    };
    addTiles('plaza', 0.09, 0.18);
    addTiles('water', 0.02, 0.08);
    this.buildRoadStrips();

    // sidewalks and curbs along road edges
    const walkSlabs: Array<{ x: number; z: number; ry: number }> = [];
    const curbPositions: Array<{ x: number; z: number; ry: number }> = [];
    const isRoadAt = (gx: number, gz: number) =>
      gx >= 0 && gz >= 0 && gx < GRID && gz < GRID && this.city.grid[gz][gx] === 'road';
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (!isRoadAt(gx, gz)) continue;
        const p = cellToWorld(gx, gz);
        const checks: Array<[number, number]> = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const [dx, dz] of checks) {
          if (isRoadAt(gx + dx, gz + dz)) continue;
          if (dx !== 0) {
            const x = p.x + dx * (CELL / 2 - 0.32);
            walkSlabs.push({ x, z: p.z, ry: Math.PI / 2 });
            curbPositions.push({ x: p.x + dx * (CELL / 2 - 0.68), z: p.z, ry: Math.PI / 2 });
          } else {
            const z = p.z + dz * (CELL / 2 - 0.32);
            walkSlabs.push({ x: p.x, z, ry: 0 });
            curbPositions.push({ x: p.x, z: p.z + dz * (CELL / 2 - 0.68), ry: 0 });
          }
        }
      }
    }
    if (walkSlabs.length) {
      const slabGeo = boxGeo(CELL + 0.04, 0.12, 0.66);
      const slabMat = new THREE.MeshStandardMaterial({
        map: groundTexture('plaza'), color: '#c2bcae', roughness: 0.96, metalness: 0,
      });
      const walk = new THREE.InstancedMesh(slabGeo, slabMat, walkSlabs.length);
      walk.receiveShadow = true;
      walk.castShadow = false;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      walkSlabs.forEach((s, i) => {
        e.set(0, s.ry, 0);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(s.x, 0.19, s.z), q, new THREE.Vector3(1, 1, 1));
        walk.setMatrixAt(i, m);
      });
      this.group.add(walk);
    }
    if (curbPositions.length) {
      const curbGeo = boxGeo(CELL + 0.02, 0.18, 0.13);
      const curbMesh = new THREE.InstancedMesh(curbGeo, matFor('#d9d4c6', { roughness: 0.9 }), curbPositions.length);
      curbMesh.receiveShadow = true;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      curbPositions.forEach((c, i) => {
        e.set(0, c.ry, 0);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(c.x, 0.19, c.z), q, new THREE.Vector3(1, 1, 1));
        curbMesh.setMatrixAt(i, m);
      });
      this.group.add(curbMesh);
    }

    // lane dashes
    const dashes: Array<{ x: number; z: number; ry: number }> = [];
    for (const gx of this.city.layout.roadsX) {
      for (let gz = 0; gz < GRID; gz++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        if (this.city.layout.roadsZ.includes(gz)) continue;
        const p = cellToWorld(gx, gz);
        dashes.push({ x: p.x, z: p.z - 1, ry: 0 }, { x: p.x, z: p.z + 1, ry: 0 });
      }
    }
    for (const gz of this.city.layout.roadsZ) {
      for (let gx = 0; gx < GRID; gx++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        if (this.city.layout.roadsX.includes(gx)) continue;
        const p = cellToWorld(gx, gz);
        dashes.push({ x: p.x - 1, z: p.z, ry: Math.PI / 2 }, { x: p.x + 1, z: p.z, ry: Math.PI / 2 });
      }
    }
    if (dashes.length) {
      const dashGeo = boxGeo(0.16, 0.02, 1.1);
      const dashMesh = new THREE.InstancedMesh(dashGeo, matFor('#e8e2cf', { roughness: 0.7 }), dashes.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      dashes.forEach((d, i) => {
        e.set(0, d.ry, 0);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(d.x, 0.152, d.z), q, new THREE.Vector3(1, 1, 1));
        dashMesh.setMatrixAt(i, m);
      });
      dashMesh.receiveShadow = true;
      this.group.add(dashMesh);
    }

    this.buildRoadDetails();
  }

  /** Crosswalks, stop lines, manholes and repair patches break up the asphalt. */
  private buildRoadDetails(): void {
    const stripes: Array<{ x: number; z: number; ry: number }> = [];
    for (const gx of this.city.layout.roadsX) {
      for (const gz of this.city.layout.roadsZ) {
        const p = cellToWorld(gx, gz);
        for (let i = 0; i < 6; i++) {
          const across = -1.2 + i * 0.48;
          stripes.push({ x: p.x + across, z: p.z - 1.28, ry: 0 });
          stripes.push({ x: p.x + across, z: p.z + 1.28, ry: 0 });
          stripes.push({ x: p.x - 1.28, z: p.z + across, ry: Math.PI / 2 });
          stripes.push({ x: p.x + 1.28, z: p.z + across, ry: Math.PI / 2 });
        }
      }
    }
    if (stripes.length) {
      const geo = boxGeo(0.36, 0.02, 0.82);
      const mesh = new THREE.InstancedMesh(geo, matFor('#ece6d5', { roughness: 0.75 }), stripes.length);
      mesh.receiveShadow = true;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      stripes.forEach((s, i) => {
        e.set(0, s.ry, 0);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(s.x, 0.157, s.z), q, new THREE.Vector3(1, 1, 1));
        mesh.setMatrixAt(i, m);
      });
      this.group.add(mesh);
    }

    // manholes and asphalt repair patches
    const rand = mulberry32(this.city.layout.seed + 313);
    const holes: Array<{ x: number; z: number }> = [];
    const patches: Array<{ x: number; z: number; ry: number; s: number }> = [];
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        const junction = this.city.layout.roadsX.includes(gx) && this.city.layout.roadsZ.includes(gz);
        if (junction) continue;
        const p = cellToWorld(gx, gz);
        if (rand() < 0.14) {
          holes.push({ x: p.x + (rand() - 0.5) * 2.2, z: p.z + (rand() - 0.5) * 2.2 });
        }
        if (rand() < 0.18) {
          patches.push({
            x: p.x + (rand() - 0.5) * 1.6,
            z: p.z + (rand() - 0.5) * 1.6,
            ry: rand() * Math.PI,
            s: 0.7 + rand() * 0.7,
          });
        }
      }
    }
    if (holes.length) {
      const geo = cylGeo(0.3, 0.3, 0.02, 12);
      const mesh = new THREE.InstancedMesh(geo, matFor('#3d4046', { roughness: 0.7, metalness: 0.25 }), holes.length);
      const m = new THREE.Matrix4();
      holes.forEach((h, i) => {
        m.makeTranslation(h.x, 0.158, h.z);
        mesh.setMatrixAt(i, m);
      });
      this.group.add(mesh);
    }
    if (patches.length) {
      const geo = boxGeo(1.5, 0.012, 0.9);
      const mesh = new THREE.InstancedMesh(geo, matFor('#464a51', { roughness: 0.98 }), patches.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      patches.forEach((patch, i) => {
        e.set(0, patch.ry, 0);
        q.setFromEuler(e);
        m.compose(
          new THREE.Vector3(patch.x, 0.151, patch.z),
          q,
          new THREE.Vector3(patch.s, 1, patch.s),
        );
        mesh.setMatrixAt(i, m);
      });
      this.group.add(mesh);
    }
  }

  /** Continuous asphalt strips: no per-cell road seams. */
  private buildRoadStrips(): void {
    const map = groundTexture('road')?.clone() ?? null;
    if (map) {
      map.wrapS = THREE.RepeatWrapping;
      map.wrapT = THREE.RepeatWrapping;
      map.repeat.set(6, 26);
      map.needsUpdate = true;
    }
    const asphalt = new THREE.MeshStandardMaterial({ color: '#8b919b', map, roughness: 0.95, metalness: 0 });
    const len = GRID * CELL;
    for (const gx of this.city.layout.roadsX) {
      const p = cellToWorld(gx, 0);
      const strip = new THREE.Mesh(boxGeo(CELL, 0.14, len + 0.2), asphalt);
      strip.position.set(p.x, 0.07, 0);
      strip.receiveShadow = true;
      this.group.add(strip);
    }
    for (const gz of this.city.layout.roadsZ) {
      const p = cellToWorld(0, gz);
      const strip = new THREE.Mesh(boxGeo(len + 0.2, 0.14, CELL), asphalt);
      strip.position.set(0, 0.071, p.z);
      strip.receiveShadow = true;
      this.group.add(strip);
    }

    // softened, rounded pavement corners at every junction
    const padMat = new THREE.MeshStandardMaterial({
      map: groundTexture('plaza'), color: '#c2bcae', roughness: 0.96, metalness: 0,
    });
    for (const gx of this.city.layout.roadsX) {
      for (const gz of this.city.layout.roadsZ) {
        const p = cellToWorld(gx, gz);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          const pad = new THREE.Mesh(cylGeo(1.0, 1.0, 0.12, 12), padMat);
          pad.position.set(p.x + dx * 1.72, 0.2, p.z + dz * 1.72);
          pad.receiveShadow = true;
          this.group.add(pad);
        }
      }
    }
  }

  // ---------- buildings ----------
  private dimsOf(b: Building): { w: number; d: number } {
    return footprintDims(b.type);
  }

  private footprint(b: Building): number {
    const { w, d } = this.dimsOf(b);
    return Math.max(w, d);
  }

  private centerOf(b: Building): { x: number; z: number } {
    const { w, d } = this.dimsOf(b);
    return cellToWorld(b.gx + (w - 1) / 2, b.gz + (d - 1) / 2);
  }

  private facingRotation(b: Building): number {
    const { w, d } = this.dimsOf(b);
    const dirs: Array<{ dx: number; dz: number; ry: number }> = [
      { dx: 0, dz: 1, ry: 0 },
      { dx: 1, dz: 0, ry: Math.PI / 2 },
      { dx: 0, dz: -1, ry: Math.PI },
      { dx: -1, dz: 0, ry: -Math.PI / 2 },
    ];
    for (const d2 of dirs) {
      if (d2.dx !== 0) {
        const gx = b.gx + (d2.dx > 0 ? w : -1);
        for (let i = 0; i < d; i++) {
          const gz = b.gz + i;
          if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) continue;
          if (this.city.grid[gz][gx] === 'road') return d2.ry;
        }
      } else {
        const gz = b.gz + (d2.dz > 0 ? d : -1);
        for (let i = 0; i < w; i++) {
          const gx = b.gx + i;
          if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) continue;
          if (this.city.grid[gz][gx] === 'road') return d2.ry;
        }
      }
    }
    return 0;
  }

  private addBuildingView(b: Building): void {
    const view = new BuildingView(b);
    const p = this.centerOf(b);
    const { w, d } = this.dimsOf(b);
    view.group.position.set(p.x, 0.2, p.z);
    // Rotating a non-square footprint by 90 degrees would swap its long axis
    // and push the model onto the neighbouring road, so only allow 0/180 here.
    let ry = this.facingRotation(b);
    if (w !== d && Math.abs(Math.sin(ry)) > 0.5) {
      const roadNorth = this.city.grid[b.gz + d]?.[b.gx] === 'road';
      ry = roadNorth ? 0 : Math.PI;
    }
    view.group.rotation.y = ry;
    // Keep a small yard between the facade and the plot edge so houses never
    // read as if they were built on top of the pavement.
    view.group.scale.set(w * 0.92, Math.max(w, d) > 1 ? 1.08 : 1, d * 0.92);
    this.buildings.set(b.id, view);
    this.group.add(view.group);
    const shadow = new THREE.Mesh(planeGeo(4.6 * w * 0.94, 4.6 * d * 0.94), CONTACT_MAT);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(p.x, 0.205, p.z);
    shadow.renderOrder = 1;
    this.group.add(shadow);
  }

  private buildBuildings(): void {
    for (const b of Object.values(this.city.buildings)) this.addBuildingView(b);
  }

  private syncBuildings(dt: number): void {
    for (const b of Object.values(this.city.buildings)) {
      let view = this.buildings.get(b.id);
      if (!view) {
        this.addBuildingView(b);
        view = this.buildings.get(b.id)!;
      }
      view.update(dt, b.progress, this.time);
    }
  }

  // ---------- citizens ----------
  private buildingStand(b: Building, seed: string): { x: number; z: number } {
    const { w, d } = this.dimsOf(b);
    const p = this.centerOf(b);
    const dirs = [
      { dx: 0, dz: 1 }, { dx: 1, dz: 0 }, { dx: -1, dz: 0 }, { dx: 0, dz: -1 },
    ];
    const roadDir = dirs.find((dir) => {
      if (dir.dx !== 0) {
        const gx = b.gx + (dir.dx > 0 ? w : -1);
        for (let i = 0; i < d; i++) {
          const gz = b.gz + i;
          if (gx >= 0 && gz >= 0 && gx < GRID && gz < GRID && this.city.grid[gz][gx] === 'road') return true;
        }
      } else {
        const gz = b.gz + (dir.dz > 0 ? d : -1);
        for (let i = 0; i < w; i++) {
          const gx = b.gx + i;
          if (gx >= 0 && gz >= 0 && gx < GRID && gz < GRID && this.city.grid[gz][gx] === 'road') return true;
        }
      }
      return false;
    }) ?? dirs[0];
    const h = hashString(seed);
    const lateral = ((h % 100) / 100 - 0.5) * 1.5;
    const perp = { x: -roadDir.dz, z: roadDir.dx };
    // Stand on the pavement just outside the facade, never on the asphalt.
    const reach = (roadDir.dx !== 0 ? w : d) * 2 - 0.3;
    return {
      x: p.x + roadDir.dx * reach + perp.x * lateral,
      z: p.z + roadDir.dz * reach + perp.z * lateral,
    };
  }

  private workStyleOf(b: Building | null): WorkStyle {
    if (!b) return 'retail';
    switch (b.type) {
      case 'farm': case 'ranch': case 'mill': case 'fishery': case 'sawmill':
        return 'chop';
      case 'bakery': case 'workshop': case 'factory': case 'steelmill':
        return 'craft';
      default:
        return 'retail';
    }
  }

  private spawnCitizens(_world: WorldState): void {
    const marketB = Object.values(this.city.buildings).find((b) => b.type === 'market' || b.type === 'shop');
    // Spread the crowd: show every other citizen, with private destinations and walking speeds.
    const sample = this.city.citizens.filter((_, i) => i % 2 === 0).slice(0, 22);
    for (const c of sample) {
      const actor = new CitizenActor(c.id);
      const homeB = c.homeId ? this.city.buildings[c.homeId] : null;
      const workB = c.jobId ? this.city.buildings[c.jobId] : null;
      const home = homeB ? this.buildingStand(homeB, c.id) : { x: 0, z: 0 };
      const work = workB ? this.buildingStand(workB, c.id + 'w') : home;
      const market = marketB ? this.buildingStand(marketB, c.id + 'm') : cellToWorld(7, 7);
      const entry: CitizenEntry = {
        actor,
        key: 'init',
        home,
        work,
        market,
        style: this.workStyleOf(workB),
        pendingTarget: null,
        pendingUntil: 0,
        cruise: 0.72 + this.rand() * 0.32,
        lateral: (this.rand() - 0.5) * 0.45,
        shift: (this.rand() - 0.5) * 1.2,
      };
      actor.root.scale.setScalar(CITIZEN_SCALE);
      actor.walkSpeed = entry.cruise;
      actor.teleport(home.x, home.z, this.rand() * Math.PI * 2);
      this.citizens.set(c.id, entry);
      this.group.add(actor.root);
    }
  }

  private scheduleKey(c: { jobId: string | null }, shift = 0): string {
    const hour = ((this.city ? this.hourOfDay() : 12) + shift + 24) % 24;
    if (hour < 6.4) return 'home';
    if (hour < 8) return c.jobId ? 'work' : 'home';
    if (hour < 16.2) return c.jobId ? 'work' : 'market';
    if (hour < 18.4) return 'market';
    return 'home';
  }

  private hourOfDay(): number {
    const t = (this.currentTime ?? 7) % 24;
    return t < 0 ? t + 24 : t;
  }

  private currentTime = 7;

  private syncCitizens(dt: number): void {
    const byId = new Map(this.city.citizens.map((c) => [c.id, c]));
    for (const [id, entry] of this.citizens) {
      const c = byId.get(id);
      if (!c) {
        entry.actor.root.visible = false;
        continue;
      }
      entry.actor.root.visible = true;
      const key = this.scheduleKey(c, entry.shift);
      if (key !== entry.key) {
        entry.key = key;
        entry.pendingTarget = key === 'work' ? entry.work : key === 'market' ? entry.market : entry.home;
        entry.pendingUntil = this.time + this.rand() * 5.5;
        entry.actor.stop();
        entry.actor.setCarrying(key === 'home' && this.hourOfDay() > 17);
      }
      if (entry.pendingTarget && this.time >= entry.pendingUntil) {
        const target = entry.pendingTarget;
        const from = entry.actor.position;
        const dist = Math.hypot(target.x - from.x, target.z - from.z);
        if (dist > 1.2) {
          const route = this.roads.routePoints({ x: from.x, z: from.z }, target);
          const nodes = route.slice(1, -1).map((p) => {
            const node = this.roads.nearestNode(p.x, p.z);
            return { id: node.id, x: node.x, z: node.z };
          });
          let points = offsetPath(route, 1.55 + entry.lateral);
          if (nodes.length >= 2) {
            const walk = buildLaneRoute(nodes, 1.55 + entry.lateral, false, 'outside');
            if (walk.points.length >= 2) points = [route[0], ...walk.points, route[route.length - 1]];
          }
          entry.actor.walkSpeed = entry.cruise;
          entry.actor.walkTo(points);
        } else {
          entry.actor.stop();
        }
        entry.pendingTarget = null;
      }
      if (!entry.actor.walking) {
        if (key === 'work') {
          entry.actor.setMode('work');
          entry.actor.setStyle(entry.style);
        } else if (key === 'market') {
          entry.actor.setMode('idle');
        } else {
          entry.actor.setMode('idle');
        }
      }
      entry.actor.update(dt);
    }
    this.separateCitizens();
  }

  private separateCitizens(): void {
    const actors = [...this.citizens.values()]
      .filter((e) => e.actor.root.visible)
      .map((e) => e.actor);
    for (let i = 0; i < actors.length; i++) {
      for (let j = i + 1; j < actors.length; j++) {
        const a = actors[i].root.position;
        const b = actors[j].root.position;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let d = Math.hypot(dx, dz);
        if (d >= 0.4) continue;
        if (d < 0.001) {
          const angle = (i * 1.7 + j * 2.3) % (Math.PI * 2);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          d = 0.001;
        }
        const push = (0.4 - d) * 0.55;
        a.x -= (dx / d) * push;
        a.z -= (dz / d) * push;
        b.x += (dx / d) * push;
        b.z += (dz / d) * push;
      }
    }
  }

  // ---------- traffic ----------
  private signalStateFor(gx: number, gz: number, axis: TrafficAxis): SignalState {
    const offset = ((gx * 7 + gz * 11) % 13) * 0.37;
    const t = (this.time + offset) % 28;
    if (axis === 'ns') {
      if (t < 10) return 'green';
      if (t < 12.5) return 'yellow';
      return 'red';
    }
    if (t >= 14 && t < 24) return 'green';
    if (t >= 24 && t < 26.5) return 'yellow';
    return 'red';
  }

  private signalState(nodeId: string, axis: TrafficAxis): SignalState {
    const [gx, gz] = nodeId.split(':').map(Number);
    return this.signalStateFor(gx, gz, axis);
  }

  private pedestrianAtNode(nodeId: string): boolean {
    const node = this.roads.nodes.find((n) => n.id === nodeId);
    if (!node) return false;
    for (const entry of this.citizens.values()) {
      if (!entry.actor.root.visible || !entry.actor.walking) continue;
      const dx = entry.actor.position.x - node.x;
      const dz = entry.actor.position.z - node.z;
      const d = Math.hypot(dx, dz);
      // only someone actually on the crossing, not a sidewalk walker
      if (d < 1.35) return true;
    }
    return false;
  }

  private buildTrafficLights(): void {
    const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
    for (const gx of this.city.layout.roadsX) {
      for (const gz of this.city.layout.roadsZ) {
        const p = cellToWorld(gx, gz);
        for (const [dx, dz] of corners) {
          const axis: TrafficAxis = dx === dz ? 'ns' : 'ew';
          const group = new THREE.Group();
          group.position.set(p.x + dx * 1.95, 0.18, p.z + dz * 1.95);
          group.rotation.y = Math.atan2(-dx, -dz);

          const pole = new THREE.Mesh(cylGeo(0.045, 0.06, 2.55, 6), matFor('#4d5258', { metalness: 0.35, roughness: 0.6 }));
          pole.position.y = 1.28;
          pole.castShadow = true;
          group.add(pole);

          const head = new THREE.Mesh(boxGeo(0.34, 0.82, 0.28), matFor('#33383d', { roughness: 0.7 }));
          head.position.set(0, 2.35, 0.02);
          head.castShadow = true;
          group.add(head);

          const mk = (color: string, y: number) => {
            const m = new THREE.MeshStandardMaterial({
              color,
              emissive: new THREE.Color(color),
              emissiveIntensity: 0.06,
              roughness: 0.4,
            });
            const lamp = new THREE.Mesh(sphereGeo(0.105, 10, 8), m);
            lamp.position.set(0, y, 0.18);
            group.add(lamp);
            return m;
          };
          const red = mk('#e04a3d', 2.6);
          const yellow = mk('#e7b84a', 2.35);
          const green = mk('#46bf6d', 2.1);
          this.trafficLights.push({ gx, gz, axis, red, yellow, green });
          this.group.add(group);
        }
      }
    }
  }

  private updateTrafficLights(): void {
    for (const light of this.trafficLights) {
      const state = this.signalStateFor(light.gx, light.gz, light.axis);
      light.red.emissiveIntensity = state === 'red' ? 2.2 : 0.05;
      light.yellow.emissiveIntensity = state === 'yellow' ? 2.2 : 0.05;
      light.green.emissiveIntensity = state === 'green' ? 2.2 : 0.05;
    }
  }

  private laneStops(
    nodes: Array<{ id: string; x: number; z: number }>,
    distances: number[],
    closed: boolean,
  ): LaneStop[] {
    const out: LaneStop[] = [];
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      if (!closed && (i === 0 || i === n - 1)) continue;
      const prev = nodes[(i - 1 + n) % n];
      const node = nodes[i];
      const axis: TrafficAxis = Math.abs(node.z - prev.z) >= Math.abs(node.x - prev.x) ? 'ns' : 'ew';
      out.push({ d: Math.max(0, (distances[i] ?? 0) - 1.25), nodeId: node.id, axis });
    }
    return out;
  }

  private spawnVehicles(): void {
    const kinds: Array<'car' | 'car' | 'van' | 'truck' | 'car'> = ['car', 'car', 'van', 'truck', 'car'];
    for (let i = 0; i < kinds.length; i++) {
      const loop = this.roads.randomLoopRoute(this.rand, 3, 5);
      const nodes = loop.slice(0, -1).map((p) => {
        const node = this.roads.nearestNode(p.x, p.z);
        return { id: node.id, x: node.x, z: node.z };
      });
      const lane = buildLaneRoute(nodes, LANE_OFFSET, true, 'center');
      const rig = new VehicleRig(`veh-${this.city.id}-${i}`, kinds[i]);
      rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
      const label =
        kinds[i] === 'truck' ? 'Truk logistik kota' : kinds[i] === 'van' ? 'Van pengantar' : 'Mobil warga';
      const actor = new VehicleActor(`${this.city.id}-veh-${i}`, rig, lane, {
        label,
        startAt: this.rand(),
        cruiseSpeed: kinds[i] === 'truck' ? 3.6 : 4.6 + this.rand() * 1.2,
      });
      actor.setLaneStops(this.laneStops(nodes, lane.nodeDistances, true));
      actor.setSignalProvider((id, axis) => this.signalState(id, axis));
      actor.setPedestrianProvider((id) => this.pedestrianAtNode(id));
      this.vehicles.push(actor);
      this.group.add(rig.group);
    }
  }

  private spawnConvoys(world: WorldState): void {
    const active = new Set<string>();
    for (const ship of world.shipments) {
      if (ship.status !== 'transit') continue;
      if (ship.from !== this.city.id && ship.to !== this.city.id) continue;
      active.add(ship.id);
      if (this.convoys.has(ship.id)) continue;
      if (this.convoys.size >= 3) continue;
      const outgoing = ship.from === this.city.id;
      const warehouse = Object.values(this.city.buildings).find((b) => b.type === 'warehouse') ??
        Object.values(this.city.buildings)[0];
      const target = warehouse ? this.buildingStand(warehouse, warehouse.id) : { x: 0, z: 0 };
      const edge = EDGE_POINTS[ship.to === this.city.id ? ship.from : ship.to] ?? { x: 34, z: 0 };
      const node = this.roads.nearestNode(edge.x, edge.z);
      const start = { x: node.x, z: node.z };
      const route = outgoing
        ? this.roads.routePoints(target, start)
        : this.roads.routePoints(start, target);
      const lane = buildLaneRoute(route, LANE_OFFSET, false, 'center');
      const rig = new VehicleRig(`convoy-${ship.id}`, 'truck');
      rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
      const label = `Kargo ${PRODUCTS[ship.productId].name} ${outgoing ? '→' : '←'} ${outgoing ? world.cities[ship.to].name : world.cities[ship.from].name}`;
      const actor = new VehicleActor(`convoy-${ship.id}`, rig, lane, {
        label,
        cruiseSpeed: 4.6,
        startAt: Math.min(0.3, this.convoys.size * 0.07 + 0.02),
        oneShot: true,
        shipmentId: ship.id,
      });
      const stops: LaneStop[] = [];
      for (let i = 1; i < route.length - 1; i++) {
        const p = route[i];
        const rn = this.roads.nearestNode(p.x, p.z);
        if (Math.hypot(rn.x - p.x, rn.z - p.z) > 0.2) continue;
        const prev = route[i - 1];
        const axis: TrafficAxis = Math.abs(p.z - prev.z) >= Math.abs(p.x - prev.x) ? 'ns' : 'ew';
        stops.push({ d: Math.max(0, (lane.nodeDistances[i] ?? 0) - 1.25), nodeId: rn.id, axis });
      }
      actor.setLaneStops(stops);
      actor.setSignalProvider((id, axis) => this.signalState(id, axis));
      actor.setPedestrianProvider((id) => this.pedestrianAtNode(id));
      this.convoys.set(ship.id, actor);
      this.group.add(rig.group);
    }
    for (const [id, actor] of this.convoys) {
      if (!active.has(id)) {
        actor.dispose();
        this.convoys.delete(id);
      }
    }
  }

  private resolveVehicleOverlaps(): void {
    const cars = [...this.vehicles, ...this.convoys.values()];
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cars.length; i++) {
        for (let j = i + 1; j < cars.length; j++) {
          const a = cars[i];
          const b = cars[j];
          const d = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
          if (d >= 2.05) continue;
          const push = (2.05 - d) * 0.55 + 0.02;
          const movedA = a.retreat(push);
          const movedB = b.retreat(push);
          // Two vehicles spawned on the same point cannot retreat forever; send one forward.
          if (!movedA && !movedB) b.advance(push * 2.2);
          else if (!movedA) b.advance(push * 0.8);
          else if (!movedB) a.advance(push * 0.8);
        }
      }
    }
  }

  private applyVehicleSpacing(): void {
    const cars = [...this.vehicles, ...this.convoys.values()];
    for (const a of cars) a.speedCap = Infinity;
    for (const a of cars) {
      const f = a.forward;
      for (const b of cars) {
        if (a === b) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const ahead = dx * f.x + dz * f.z;
        const side = Math.abs(-dx * f.z + dz * f.x);
        if (ahead < 1 || ahead > 7.5 || side > 1.55) continue;
        const bf = b.forward;
        if (f.x * bf.x + f.z * bf.z < 0.3) continue;
        a.speedCap = Math.min(a.speedCap, Math.max(0, (ahead - 2.8) * 1.4));
      }
      for (const entry of this.citizens.values()) {
        if (!entry.actor.root.visible || !entry.actor.walking) continue;
        const dx = entry.actor.position.x - a.position.x;
        const dz = entry.actor.position.z - a.position.z;
        const ahead = dx * f.x + dz * f.z;
        const side = Math.abs(-dx * f.z + dz * f.x);
        if (ahead > 0.4 && ahead < 4.8 && side < 1.3) a.speedCap = 0;
      }
    }
  }

  // ---------- public ----------
  setSelection(kind: string | null, id: string | null): void {
    this.selected = kind && id ? { kind, id } : null;
    if (!this.selected) this.selectionRing.visible = false;
  }

  setHover(id: string | null): void {
    this.hoverId = id;
  }

  setGhostCell(gx: number | null, gz: number | null, valid: boolean, w = 1, d = 1): void {
    if (gx === null || gz === null) {
      this.ghost.visible = false;
      return;
    }
    const fw = Math.max(1, w);
    const fd = Math.max(1, d);
    const p = cellToWorld(gx + (fw - 1) / 2, gz + (fd - 1) / 2);
    this.ghost.visible = true;
    this.ghost.position.set(p.x, 0.2, p.z);
    this.ghost.scale.set(fw, 1, fd);
    const c = valid ? '#5fd48a' : '#e4634f';
    this.ghostMat.color.set(c);
    this.ghostMat.opacity = valid ? 0.26 : 0.22;
  }

  positionOf(kind: string, id: string): { x: number; z: number } | null {
    if (kind === 'building') {
      const b = this.city.buildings[id];
      if (!b) return null;
      return this.centerOf(b);
    }
    if (kind === 'citizen') {
      const c = this.citizens.get(id);
      if (!c) return null;
      return { x: c.actor.position.x, z: c.actor.position.z };
    }
    if (kind === 'vehicle') {
      const v = this.vehicles.find((a) => a.id === id) ??
        [...this.convoys.values()].find((a) => a.id === id);
      if (v) return { x: v.position.x, z: v.position.z };
    }
    return null;
  }

  getPickRoots(): THREE.Object3D[] {
    const roots: THREE.Object3D[] = [];
    for (const v of this.buildings.values()) roots.push(v.group);
    for (const c of this.citizens.values()) if (c.actor.root.visible) roots.push(c.actor.root);
    for (const v of this.vehicles) roots.push(v.rig.group);
    for (const v of this.convoys.values()) roots.push(v.rig.group);
    return roots;
  }

  getVehicleInfo(id: string): { label: string; shipmentId?: string; kind: string } | null {
    const v = this.vehicles.find((a) => a.id === id);
    if (v) return { label: v.label, kind: v.kind };
    for (const c of this.convoys.values()) {
      if (c.id === id) return { label: c.label, kind: c.kind, shipmentId: c.shipmentId };
    }
    return null;
  }

  update(dt: number, simDt: number, world: WorldState, night: number): void {
    this.currentTime = world.time;
    this.time += dt;
    this.syncBuildings(simDt);
    this.syncCitizens(simDt);
    this.updateTrafficLights();
    this.applyVehicleSpacing();
    for (const v of this.vehicles) v.update(simDt);
    this.spawnConvoys(world);
    for (const v of this.convoys.values()) v.update(simDt);
    this.resolveVehicleOverlaps();
    updateEnvironment(this.env, dt, this.time, night);

    // selection ring
    if (this.selected) {
      const pos = this.positionOf(this.selected.kind, this.selected.id);
      if (pos && (this.selected.kind === 'building' || this.selected.kind === 'citizen')) {
        this.selectionRing.visible = true;
        this.selectionRing.position.set(pos.x, 0.24, pos.z);
        const pulse = 1 + Math.sin(this.time * 3) * 0.04;
        const selectedBuilding = this.selected.kind === 'building' ? this.city.buildings[this.selected.id] : null;
        const scale = this.selected.kind === 'citizen' ? 0.22 : selectedBuilding ? this.footprint(selectedBuilding) : 1;
        this.selectionRing.scale.setScalar(scale * pulse);
      } else {
        this.selectionRing.visible = false;
      }
    }
    if (this.hoverId && this.city.buildings[this.hoverId]) {
      const b = this.city.buildings[this.hoverId];
      const pos = this.centerOf(b);
      this.hoverRing.visible = true;
      this.hoverRing.position.set(pos.x, 0.235, pos.z);
      this.hoverRing.scale.setScalar(this.footprint(b));
    } else {
      this.hoverRing.visible = false;
    }
    void placementError;
  }

  dispose(): void {
    for (const c of this.citizens.values()) c.actor.dispose();
    this.citizens.clear();
    for (const v of this.vehicles) v.dispose();
    for (const v of this.convoys.values()) v.dispose();
    this.convoys.clear();
    for (const v of this.buildings.values()) v.dispose();
    this.buildings.clear();
    this.env.dispose();
    this.group.clear();
    this.group.removeFromParent();
  }
}

const EDGE_POINTS: Record<string, { x: number; z: number }> = {
  greenfield: { x: -34, z: 0 },
  ironvale: { x: 34, z: 0 },
  porttown: { x: 0, z: 34 },
};

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type { ProductId };
