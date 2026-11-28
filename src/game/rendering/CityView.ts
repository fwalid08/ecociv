import * as THREE from 'three';
import type { Building, Citizen, CityState, CityVehicle, ProductId, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCTS } from '../data/products';
import { CELL, GRID, RoadNetwork, cellToWorld, footprintDims, footprintOffsets, mulberry32, offsetPath, placementError, roadKindAt } from '../world/grid';
import { Environment } from './Environment';
import { BuildingView } from '../animation/BuildingAnimator';
import { CitizenActor } from '../animation/CitizenActor';
import { VehicleActor, type LaneStop } from '../animation/VehicleAnimator';
import { buildLaneRoute, type SignalState, type TrafficAxis } from './TrafficLane';
import { VehicleRig } from './VehicleFactory';
import { scaleForLifeStage } from './CharacterFactory';
import { boxGeo, cylGeo, matFor, planeGeo, sphereGeo } from './materials';
import { updateEnvironment } from '../animation/EnvironmentAnimator';
import { CITIZEN_SCALE, LANE_OFFSET, VEHICLE_HEIGHT_SCALE, WORLD_SCALE } from './scale';
import type { WorkStyle } from '../animation/CharacterAnimator';
import type { VehiclePickInfo } from '../runtime';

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
function groundTexture(kind: 'grass' | 'road' | 'plaza' | 'dirt'): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  if (GROUND_TEX_CACHE.has(kind)) return GROUND_TEX_CACHE.get(kind) ?? null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  const rnd = mulberry32(kind === 'grass' ? 17 : kind === 'road' ? 29 : kind === 'dirt' ? 53 : 41);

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
  } else if (kind === 'dirt') {
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rnd() > 0.45
        ? `rgba(88,58,28,${0.08 + rnd() * 0.18})`
        : `rgba(235,208,168,${0.06 + rnd() * 0.14})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 3, 1 + rnd() * 3);
    }
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = 'rgba(72,48,24,0.22)';
      ctx.beginPath();
      ctx.arc(rnd() * size, rnd() * size, 1.2 + rnd() * 2.5, 0, Math.PI * 2);
      ctx.fill();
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
  wasInVehicle: boolean;
  style: WorkStyle;
  pendingTarget: { x: number; z: number } | null;
  pendingUntil: number;
  cruise: number;
  lateral: number;
}

interface ManagedVehicleEntry {
  actor: VehicleActor;
  kind: CityVehicle['kind'];
  atBuildingId: string | null;
  targetBuildingId: string | null;
  inTransit: boolean;
}

export class CityView {
  city: CityState;
  group = new THREE.Group();
  roads: RoadNetwork;
  env: Environment;
  private buildings = new Map<string, BuildingView>();
  private citizens = new Map<string, CitizenEntry>();
  private managedVehicles = new Map<string, ManagedVehicleEntry>();
  private serviceVehicles: VehicleActor[] = [];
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
    this.syncCitizenRoster();
    this.syncWorldVehicles(world);
    this.spawnServiceVehicles();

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

    // sidewalks and curbs along paved (asphalt & freight) road edges; dirt roads stay unpaved
    const walkSlabs: Array<{ x: number; z: number; ry: number }> = [];
    const curbPositions: Array<{ x: number; z: number; ry: number }> = [];
    const isRoadAt = (gx: number, gz: number) =>
      gx >= 0 && gz >= 0 && gx < GRID && gz < GRID && this.city.grid[gz][gx] === 'road';
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (!isRoadAt(gx, gz)) continue;
        if (roadKindAt(this.city.layout, gx, gz) === 'dirt') continue;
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

    // lane dashes (white for asphalt, amber for freight, none for dirt)
    const asphaltDashes: Array<{ x: number; z: number; ry: number }> = [];
    const freightDashes: Array<{ x: number; z: number; ry: number }> = [];
    for (const gx of this.city.layout.roadsX) {
      const kind = this.city.layout.roadsXKinds?.[gx] ?? 'asphalt';
      if (kind === 'dirt') continue;
      const target = kind === 'freight' ? freightDashes : asphaltDashes;
      for (let gz = 0; gz < GRID; gz++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        if (this.city.layout.roadsZ.includes(gz)) continue;
        const p = cellToWorld(gx, gz);
        target.push({ x: p.x, z: p.z - 1, ry: 0 }, { x: p.x, z: p.z + 1, ry: 0 });
      }
    }
    for (const gz of this.city.layout.roadsZ) {
      const kind = this.city.layout.roadsZKinds?.[gz] ?? 'asphalt';
      if (kind === 'dirt') continue;
      const target = kind === 'freight' ? freightDashes : asphaltDashes;
      for (let gx = 0; gx < GRID; gx++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        if (this.city.layout.roadsX.includes(gx)) continue;
        const p = cellToWorld(gx, gz);
        target.push({ x: p.x - 1, z: p.z, ry: Math.PI / 2 }, { x: p.x + 1, z: p.z, ry: Math.PI / 2 });
      }
    }
    const addDashBatch = (list: Array<{ x: number; z: number; ry: number }>, color: string) => {
      if (!list.length) return;
      const dashGeo = boxGeo(0.16, 0.02, 1.1);
      const dashMesh = new THREE.InstancedMesh(dashGeo, matFor(color, { roughness: 0.7 }), list.length);
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const e = new THREE.Euler();
      list.forEach((d, i) => {
        e.set(0, d.ry, 0);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(d.x, 0.152, d.z), q, new THREE.Vector3(1, 1, 1));
        dashMesh.setMatrixAt(i, m);
      });
      dashMesh.receiveShadow = true;
      this.group.add(dashMesh);
    };
    addDashBatch(asphaltDashes, '#e8e2cf');
    addDashBatch(freightDashes, '#ebb044');

    this.buildRoadDetails();
    this.buildOverpass();
  }

  /** Crosswalks, stop lines, manholes, freight bollards and repair patches. */
  private buildRoadDetails(): void {
    const stripes: Array<{ x: number; z: number; ry: number }> = [];
    for (const gx of this.city.layout.roadsX) {
      for (const gz of this.city.layout.roadsZ) {
        const kx = this.city.layout.roadsXKinds?.[gx] ?? 'asphalt';
        const kz = this.city.layout.roadsZKinds?.[gz] ?? 'asphalt';
        if (kx === 'dirt' && kz === 'dirt') continue;
        const p = cellToWorld(gx, gz);
        for (let i = 0; i < 6; i++) {
          const across = -1.2 + i * 0.48;
          if (kz !== 'dirt') {
            stripes.push({ x: p.x + across, z: p.z - 1.28, ry: 0 });
            stripes.push({ x: p.x + across, z: p.z + 1.28, ry: 0 });
          }
          if (kx !== 'dirt') {
            stripes.push({ x: p.x - 1.28, z: p.z + across, ry: Math.PI / 2 });
            stripes.push({ x: p.x + 1.28, z: p.z + across, ry: Math.PI / 2 });
          }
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

    // manholes and asphalt repair patches (only on paved roads)
    const rand = mulberry32(this.city.layout.seed + 313);
    const holes: Array<{ x: number; z: number }> = [];
    const patches: Array<{ x: number; z: number; ry: number; s: number }> = [];
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (this.city.grid[gz][gx] !== 'road') continue;
        if (roadKindAt(this.city.layout, gx, gz) === 'dirt') continue;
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

  /** Continuous distinct road strips for Jalan Tanah, Jalan Aspal, and Jalan Rute Truk Kontainer. */
  private buildRoadStrips(): void {
    const roadMap = groundTexture('road')?.clone() ?? null;
    if (roadMap) {
      roadMap.wrapS = THREE.RepeatWrapping;
      roadMap.wrapT = THREE.RepeatWrapping;
      roadMap.repeat.set(6, 26);
      roadMap.needsUpdate = true;
    }
    const dirtMap = groundTexture('dirt')?.clone() ?? null;
    if (dirtMap) {
      dirtMap.wrapS = THREE.RepeatWrapping;
      dirtMap.wrapT = THREE.RepeatWrapping;
      dirtMap.repeat.set(5, 22);
      dirtMap.needsUpdate = true;
    }
    const mats = {
      asphalt: new THREE.MeshStandardMaterial({ color: '#878e98', map: roadMap, roughness: 0.94, metalness: 0 }),
      freight: new THREE.MeshStandardMaterial({ color: '#353b44', map: roadMap, roughness: 0.88, metalness: 0.08 }),
      dirt: new THREE.MeshStandardMaterial({ color: '#9c7a4f', map: dirtMap, roughness: 1.0, metalness: 0 }),
    };
    const rutMat = matFor('#7c5e3a', { roughness: 1.0 });
    const freightEdgeMat = matFor('#f2b63d', { roughness: 0.5 });
    const jerseyMat = matFor('#b9bec4', { roughness: 0.88 });
    const gantrySteelMat = matFor('#48505a', { metalness: 0.45, roughness: 0.55 });
    const gantrySignMat = matFor('#e09f2d', { roughness: 0.55 });
    const stakeMat = matFor('#7a5b39', { roughness: 0.95 });
    const len = GRID * CELL;

    const addFreightGantry = (x: number, z: number, ry: number) => {
      const g = new THREE.Group();
      g.position.set(x, 0.14, z);
      g.rotation.y = ry;
      for (const sx of [-1.72, 1.72]) {
        const post = new THREE.Mesh(boxGeo(0.16, 2.35, 0.16), gantrySteelMat);
        post.position.set(sx, 1.175, 0);
        post.castShadow = true;
        g.add(post);
      }
      const beam = new THREE.Mesh(boxGeo(3.64, 0.18, 0.18), gantrySteelMat);
      beam.position.set(0, 2.32, 0);
      beam.castShadow = true;
      g.add(beam);
      const sign = new THREE.Mesh(boxGeo(1.85, 0.36, 0.22), gantrySignMat);
      sign.position.set(0, 2.32, 0);
      g.add(sign);
      this.group.add(g);
    };

    for (const gx of this.city.layout.roadsX) {
      const kind = this.city.layout.roadsXKinds?.[gx] ?? 'asphalt';
      const p = cellToWorld(gx, 0);
      const width = kind === 'dirt' ? CELL - 0.55 : kind === 'freight' ? CELL + 0.16 : CELL;
      const y = kind === 'dirt' ? 0.055 : kind === 'freight' ? 0.075 : 0.07;
      const strip = new THREE.Mesh(boxGeo(width, 0.14, len + 0.2), mats[kind]);
      strip.position.set(p.x, y, 0);
      strip.receiveShadow = true;
      this.group.add(strip);

      if (kind === 'dirt') {
        for (const ox of [-0.66, 0.66]) {
          const rut = new THREE.Mesh(boxGeo(0.28, 0.02, len + 0.1), rutMat);
          rut.position.set(p.x + ox, 0.128, 0);
          rut.receiveShadow = true;
          this.group.add(rut);
        }
        for (let gz = 0; gz < GRID; gz += 2) {
          if (this.city.layout.roadsZ.includes(gz)) continue;
          const cp = cellToWorld(gx, gz);
          const stake = new THREE.Mesh(cylGeo(0.06, 0.07, 0.42, 6), stakeMat);
          stake.position.set(p.x + 1.68, 0.24, cp.z);
          this.group.add(stake);
        }
      } else if (kind === 'freight') {
        for (const ox of [-1.42, 1.42]) {
          const line = new THREE.Mesh(boxGeo(0.14, 0.022, len + 0.15), freightEdgeMat);
          line.position.set(p.x + ox, 0.154, 0);
          this.group.add(line);
        }
        for (let gz = 0; gz < GRID; gz++) {
          if (this.city.layout.roadsZ.includes(gz)) continue;
          const cp = cellToWorld(gx, gz);
          for (const ox of [-1.62, 1.62]) {
            const curb = new THREE.Mesh(boxGeo(0.18, 0.24, CELL - 0.4), jerseyMat);
            curb.position.set(p.x + ox, 0.24, cp.z);
            curb.castShadow = true;
            this.group.add(curb);
            const cap = new THREE.Mesh(boxGeo(0.2, 0.06, 0.8), freightEdgeMat);
            cap.position.set(p.x + ox, 0.36, cp.z);
            this.group.add(cap);
          }
          if (gz % 5 === 1) {
            const onOverpass =
              this.city.layout.overpass?.axis === 'z' && this.city.layout.overpass.pos === gx;
            if (!onOverpass) addFreightGantry(p.x, cp.z, 0);
          }
        }
      }
    }

    for (const gz of this.city.layout.roadsZ) {
      const kind = this.city.layout.roadsZKinds?.[gz] ?? 'asphalt';
      const p = cellToWorld(0, gz);
      const depth = kind === 'dirt' ? CELL - 0.55 : kind === 'freight' ? CELL + 0.16 : CELL;
      const y = kind === 'dirt' ? 0.056 : kind === 'freight' ? 0.076 : 0.071;
      const strip = new THREE.Mesh(boxGeo(len + 0.2, 0.14, depth), mats[kind]);
      strip.position.set(0, y, p.z);
      strip.receiveShadow = true;
      this.group.add(strip);

      if (kind === 'dirt') {
        for (const oz of [-0.66, 0.66]) {
          const rut = new THREE.Mesh(boxGeo(len + 0.1, 0.02, 0.28), rutMat);
          rut.position.set(0, 0.129, p.z + oz);
          rut.receiveShadow = true;
          this.group.add(rut);
        }
        for (let gx = 0; gx < GRID; gx += 2) {
          if (this.city.layout.roadsX.includes(gx)) continue;
          const cp = cellToWorld(gx, gz);
          const stake = new THREE.Mesh(cylGeo(0.06, 0.07, 0.42, 6), stakeMat);
          stake.position.set(cp.x, 0.24, p.z + 1.68);
          this.group.add(stake);
        }
      } else if (kind === 'freight') {
        for (const oz of [-1.42, 1.42]) {
          const line = new THREE.Mesh(boxGeo(len + 0.15, 0.022, 0.14), freightEdgeMat);
          line.position.set(0, 0.155, p.z + oz);
          this.group.add(line);
        }
        for (let gx = 0; gx < GRID; gx++) {
          if (this.city.layout.roadsX.includes(gx)) continue;
          const cp = cellToWorld(gx, gz);
          for (const oz of [-1.62, 1.62]) {
            const curb = new THREE.Mesh(boxGeo(CELL - 0.4, 0.24, 0.18), jerseyMat);
            curb.position.set(cp.x, 0.24, p.z + oz);
            curb.castShadow = true;
            this.group.add(curb);
            const cap = new THREE.Mesh(boxGeo(0.8, 0.06, 0.2), freightEdgeMat);
            cap.position.set(cp.x, 0.36, p.z + oz);
            this.group.add(cap);
          }
          if (gx % 5 === 1) {
            const onOverpass =
              this.city.layout.overpass?.axis === 'x' && this.city.layout.overpass.pos === gz;
            if (!onOverpass) addFreightGantry(cp.x, p.z, Math.PI / 2);
          }
        }
      }
    }

    // softened, rounded pavement corners at paved junctions
    const padMat = new THREE.MeshStandardMaterial({
      map: groundTexture('plaza'), color: '#c2bcae', roughness: 0.96, metalness: 0,
    });
    for (const gx of this.city.layout.roadsX) {
      for (const gz of this.city.layout.roadsZ) {
        if (roadKindAt(this.city.layout, gx, gz) === 'dirt') continue;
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

  private overpassBounds(): {
    axis: 'x' | 'z';
    posCoord: number;
    rampStart: number;
    deckStart: number;
    deckEnd: number;
    rampEnd: number;
    deckY: number;
    crossCoords: number[];
  } | null {
    const op = this.city.layout.overpass;
    if (!op) return null;
    const crossIndices = op.axis === 'x' ? this.city.layout.roadsX : this.city.layout.roadsZ;
    const crossCoords = crossIndices
      .map((idx) => (op.axis === 'x' ? cellToWorld(idx, 0).x : cellToWorld(0, idx).z))
      .sort((a, b) => a - b);
    const minCross = crossCoords[0] ?? -18;
    const maxCross = crossCoords[crossCoords.length - 1] ?? 18;
    const deckStart = Math.min(minCross - 2.6, -24.6);
    const deckEnd = Math.max(maxCross + 2.6, 24.6);
    const posCoord = op.axis === 'x' ? cellToWorld(0, op.pos).z : cellToWorld(op.pos, 0).x;
    return {
      axis: op.axis,
      posCoord,
      rampStart: deckStart - 11.5,
      deckStart,
      deckEnd,
      rampEnd: deckEnd + 11.5,
      deckY: 3.1,
      crossCoords,
    };
  }

  private overpassHeightAt(x: number, z: number): number {
    const b = this.overpassBounds();
    if (!b) return 0.1;
    const t = b.axis === 'x' ? x : z;
    if (t >= b.deckStart && t <= b.deckEnd) return b.deckY + 0.14;
    if (t >= b.rampStart && t < b.deckStart) {
      const k = (t - b.rampStart) / Math.max(0.1, b.deckStart - b.rampStart);
      return 0.1 + k * (b.deckY + 0.04);
    }
    if (t > b.deckEnd && t <= b.rampEnd) {
      const k = 1 - (t - b.deckEnd) / Math.max(0.1, b.rampEnd - b.deckEnd);
      return 0.1 + k * (b.deckY + 0.04);
    }
    return 0.1;
  }

  /** Builds a full-span arterial Jalan Layang viaduct with solid ramp abutments, mid-block piers, and twin separated lanes. */
  private buildOverpass(): void {
    const b = this.overpassBounds();
    if (!b) return;
    const deckLen = b.deckEnd - b.deckStart;
    const midCoord = (b.deckStart + b.deckEnd) / 2;
    const deckWidth = 3.25;
    const concreteMat = matFor('#b5bac0', { roughness: 0.86, metalness: 0.08 });
    const girderMat = matFor('#949aa2', { roughness: 0.9 });
    const asphaltDeckMat = matFor('#474d56', { roughness: 0.9 });
    const barrierMat = matFor('#d4d8dc', { roughness: 0.84 });
    const yellowMat = matFor('#ebb245', { roughness: 0.6 });
    const whiteMat = matFor('#ece6d5', { roughness: 0.7 });
    const pierMat = matFor('#999fa6', { roughness: 0.9 });
    const lampPoleMat = matFor('#5d646b', { metalness: 0.4 });
    const lampHeadMat = matFor('#fff0bf', { emissive: '#ffdb84', emissiveIntensity: 0.85 });
    const gantrySignMat = matFor('#246b4b', { roughness: 0.6 });

    const viaduct = new THREE.Group();
    if (b.axis === 'z') viaduct.rotation.y = -Math.PI / 2;
    viaduct.position.set(b.axis === 'x' ? 0 : b.posCoord, 0, b.axis === 'x' ? b.posCoord : 0);

    // Box-girder soffit + elevated carriageway deck
    const girder = new THREE.Mesh(boxGeo(deckLen, 0.34, deckWidth * 0.62), girderMat);
    girder.position.set(midCoord, b.deckY - 0.25, 0);
    girder.castShadow = true;
    viaduct.add(girder);

    const deck = new THREE.Mesh(boxGeo(deckLen, 0.24, deckWidth), concreteMat);
    deck.position.set(midCoord, b.deckY - 0.02, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    viaduct.add(deck);

    const roadTop = new THREE.Mesh(boxGeo(deckLen - 0.05, 0.04, deckWidth - 0.38), asphaltDeckMat);
    roadTop.position.set(midCoord, b.deckY + 0.11, 0);
    roadTop.receiveShadow = true;
    viaduct.add(roadTop);

    // Side concrete guardrails + center Jersey median divider separating twin highway lanes
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(boxGeo(deckLen, 0.36, 0.18), barrierMat);
      rail.position.set(midCoord, b.deckY + 0.26, side * (deckWidth / 2 - 0.09));
      rail.castShadow = true;
      viaduct.add(rail);

      const shoulder = new THREE.Mesh(boxGeo(deckLen - 0.1, 0.02, 0.09), yellowMat);
      shoulder.position.set(midCoord, b.deckY + 0.14, side * (deckWidth / 2 - 0.26));
      viaduct.add(shoulder);
    }
    const median = new THREE.Mesh(boxGeo(deckLen - 0.2, 0.26, 0.16), barrierMat);
    median.position.set(midCoord, b.deckY + 0.22, 0);
    viaduct.add(median);

    // Dashed lane centerlines on each directional carriageway
    const dashCount = Math.max(8, Math.floor(deckLen / 2.4));
    for (let i = 0; i < dashCount; i++) {
      const dx = b.deckStart + ((i + 0.5) / dashCount) * deckLen;
      for (const laneZ of [-0.74, 0.74]) {
        const dash = new THREE.Mesh(boxGeo(0.95, 0.015, 0.08), whiteMat);
        dash.position.set(dx, b.deckY + 0.138, laneZ);
        viaduct.add(dash);
      }
    }

    // Place concrete portal piers strictly mid-block between ground cross-streets so intersections stay completely open
    const spans = [b.deckStart + 0.6, ...b.crossCoords, b.deckEnd - 0.6];
    const pierPositions: number[] = [];
    for (let i = 0; i < spans.length - 1; i++) {
      const a = spans[i];
      const c = spans[i + 1];
      if (c - a >= 4.2) pierPositions.push((a + c) / 2);
    }
    for (const px of pierPositions) {
      for (const side of [-1, 1]) {
        const col = new THREE.Mesh(cylGeo(0.24, 0.28, b.deckY - 0.2, 10), pierMat);
        col.position.set(px, (b.deckY - 0.2) / 2, side * 1.48);
        col.castShadow = true;
        viaduct.add(col);
      }
      const capBeam = new THREE.Mesh(boxGeo(0.58, 0.34, deckWidth + 0.45), concreteMat);
      capBeam.position.set(px, b.deckY - 0.34, 0);
      capBeam.castShadow = true;
      viaduct.add(capBeam);

      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(cylGeo(0.04, 0.05, 1.45, 6), lampPoleMat);
        pole.position.set(px, b.deckY + 0.95, side * (deckWidth / 2 - 0.12));
        viaduct.add(pole);
        const bulb = new THREE.Mesh(sphereGeo(0.1, 8, 6), lampHeadMat);
        bulb.position.set(px, b.deckY + 1.66, side * (deckWidth / 2 - 0.3));
        viaduct.add(bulb);
      }
    }

    // Overhead highway directional portal gantries near entry/exit of the viaduct deck
    for (const gxPos of [b.deckStart + 3.2, b.deckEnd - 3.2]) {
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(boxGeo(0.14, 1.85, 0.14), lampPoleMat);
        post.position.set(gxPos, b.deckY + 1.0, side * (deckWidth / 2 - 0.1));
        viaduct.add(post);
      }
      const truss = new THREE.Mesh(boxGeo(0.16, 0.16, deckWidth + 0.1), lampPoleMat);
      truss.position.set(gxPos, b.deckY + 1.9, 0);
      viaduct.add(truss);
      const board = new THREE.Mesh(boxGeo(0.22, 0.48, 1.9), gantrySignMat);
      board.position.set(gxPos, b.deckY + 1.9, 0);
      viaduct.add(board);
    }

    // Sloped approach ramps resting on solid concrete retaining-wall abutments
    const addRamp = (xLow: number, xHigh: number) => {
      const run = xHigh - xLow;
      const rise = b.deckY - 0.12;
      const len = Math.hypot(run, rise);
      const slope = Math.atan2(rise, Math.abs(run));
      const sign = run > 0 ? 1 : -1;
      const cx = (xLow + xHigh) / 2;
      const cy = 0.12 + rise / 2;

      const rampSlab = new THREE.Mesh(boxGeo(len, 0.24, deckWidth), concreteMat);
      rampSlab.position.set(cx, cy - 0.02, 0);
      rampSlab.rotation.z = sign * slope;
      rampSlab.castShadow = true;
      rampSlab.receiveShadow = true;
      viaduct.add(rampSlab);

      const rampRoad = new THREE.Mesh(boxGeo(len, 0.04, deckWidth - 0.38), asphaltDeckMat);
      rampRoad.position.set(cx, cy + 0.1, 0);
      rampRoad.rotation.z = sign * slope;
      rampRoad.receiveShadow = true;
      viaduct.add(rampRoad);

      const rampMedian = new THREE.Mesh(boxGeo(len - 0.4, 0.24, 0.15), barrierMat);
      rampMedian.position.set(cx, cy + 0.2, 0);
      rampMedian.rotation.z = sign * slope;
      viaduct.add(rampMedian);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(boxGeo(len, 0.32, 0.16), barrierMat);
        rail.position.set(cx, cy + 0.22, side * (deckWidth / 2 - 0.09));
        rail.rotation.z = sign * slope;
        viaduct.add(rail);
      }

      // Stepped solid concrete retaining abutment supporting the ramp underneath
      const slices = 5;
      const sliceW = Math.abs(run) / slices;
      for (let i = 0; i < slices; i++) {
        const t = (i + 0.5) / slices;
        const sx = xLow + run * t;
        const h = Math.max(0.25, t * rise - 0.06);
        const wall = new THREE.Mesh(boxGeo(sliceW + 0.08, h, deckWidth - 0.36), pierMat);
        wall.position.set(sx, 0.08 + h / 2, 0);
        wall.castShadow = true;
        wall.receiveShadow = true;
        viaduct.add(wall);
      }
    };
    addRamp(b.rampStart, b.deckStart);
    addRamp(b.rampEnd, b.deckEnd);

    this.group.add(viaduct);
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
  private roadDirectionOf(b: Building): { dx: number; dz: number } {
    const { w, d } = this.dimsOf(b);
    const dirs = [
      { dx: 0, dz: 1 }, { dx: 1, dz: 0 }, { dx: -1, dz: 0 }, { dx: 0, dz: -1 },
    ];
    return dirs.find((dir) => {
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
  }

  private buildingStand(b: Building, seed: string): { x: number; z: number } {
    const { w, d } = this.dimsOf(b);
    const p = this.centerOf(b);
    const roadDir = this.roadDirectionOf(b);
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

  private parkedPoseOf(b: Building, seed: string): { x: number; z: number; heading: number } {
    const { w, d } = this.dimsOf(b);
    const p = this.centerOf(b);
    const roadDir = this.roadDirectionOf(b);
    const h = hashString(seed);
    const sideShift = ((h % 2) === 0 ? 1 : -1) * 1.1;
    const perp = { x: -roadDir.dz, z: roadDir.dx };
    const reach = (roadDir.dx !== 0 ? w : d) * 2 - 0.12;
    return {
      x: p.x + roadDir.dx * reach + perp.x * sideShift,
      z: p.z + roadDir.dz * reach + perp.z * sideShift,
      heading: Math.atan2(-perp.z, perp.x),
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

  private selectVisibleCitizens(): Citizen[] {
    const maxVisible = 30;
    if (this.city.citizens.length <= maxVisible) return [...this.city.citizens];
    const picked: Citizen[] = [];
    const seen = new Set<string>();
    const add = (c: Citizen | undefined) => {
      if (!c || seen.has(c.id) || picked.length >= maxVisible) return;
      seen.add(c.id);
      picked.push(c);
    };
    add(this.city.citizens.find((c) => c.isPlayerCharacter));
    for (const c of this.city.citizens) {
      if (c.activity === 'reporting' || c.courtingPartnerId || c.lifeStage === 'child' || c.lifeStage === 'elder') {
        add(c);
      }
    }
    for (const c of this.city.citizens) {
      if (c.student || c.jobId) add(c);
    }
    for (const c of this.city.citizens) add(c);
    return picked;
  }

  private destinationPointOf(c: Citizen): { x: number; z: number } {
    const destId = c.destinationId ?? c.homeId;
    if (destId && this.city.buildings[destId]) {
      return this.buildingStand(this.city.buildings[destId], c.id);
    }
    const plaza = this.city.layout.plaza[0];
    return plaza ? cellToWorld(plaza.gx, plaza.gz) : { x: 0, z: 0 };
  }

  private syncCitizenRoster(): void {
    const roster = this.selectVisibleCitizens();
    const wantedIds = new Set(roster.map((c) => c.id));

    for (const [id, entry] of this.citizens) {
      if (!wantedIds.has(id)) {
        entry.actor.dispose();
        this.citizens.delete(id);
      }
    }

    for (const c of roster) {
      let entry = this.citizens.get(c.id);
      if (!entry) {
        const actor = new CitizenActor(c.id, {
          sex: c.sex,
          lifeStage: c.lifeStage,
          isPlayer: c.isPlayerCharacter,
        });
        const workB = c.jobId ? this.city.buildings[c.jobId] : null;
        const startPos = this.destinationPointOf(c);
        entry = {
          actor,
          key: `${c.activity}:${c.destinationId ?? 'home'}`,
          wasInVehicle: false,
          style: this.workStyleOf(workB),
          pendingTarget: null,
          pendingUntil: 0,
          cruise: 0.78 + this.rand() * 0.34,
          lateral: (this.rand() - 0.5) * 0.45,
        };
        actor.root.scale.setScalar(CITIZEN_SCALE * scaleForLifeStage(c.lifeStage));
        actor.walkSpeed = entry.cruise;
        actor.teleport(startPos.x, startPos.z, this.rand() * Math.PI * 2);
        this.citizens.set(c.id, entry);
        this.group.add(actor.root);
      } else {
        entry.actor.root.scale.setScalar(CITIZEN_SCALE * scaleForLifeStage(c.lifeStage));
        if (c.lifeStage === 'elder') entry.actor.rig.setElderHair(true);
      }
    }
  }

  private syncCitizens(dt: number): void {
    this.syncCitizenRoster();
    const byId = new Map(this.city.citizens.map((c) => [c.id, c]));

    for (const [id, entry] of this.citizens) {
      const c = byId.get(id);
      if (!c) {
        entry.actor.root.visible = false;
        continue;
      }

      const ridingVehicle = c.activity === 'travelling' && c.commuteMode !== 'walk';
      if (ridingVehicle) {
        entry.actor.root.visible = false;
        entry.actor.stop();
        entry.wasInVehicle = true;
        entry.key = `${c.activity}:${c.destinationId ?? 'home'}`;
        continue;
      }

      entry.actor.root.visible = true;
      const targetKey = `${c.activity}:${c.destinationId ?? 'home'}`;
      const workB = c.jobId ? this.city.buildings[c.jobId] : null;
      entry.style = this.workStyleOf(workB);

      if (entry.wasInVehicle) {
        // Citizen just disembarked from car/bus right at the destination building
        const destPt = this.destinationPointOf(c);
        entry.actor.teleport(destPt.x, destPt.z, this.rand() * Math.PI * 2);
        entry.wasInVehicle = false;
        entry.key = targetKey;
        entry.pendingTarget = null;
      } else if (targetKey !== entry.key) {
        entry.key = targetKey;
        entry.pendingTarget = this.destinationPointOf(c);
        entry.pendingUntil = this.time + this.rand() * 1.4;
        entry.actor.stop();
        entry.actor.setCarrying(c.purpose === 'shopping' || (c.purpose === 'home' && this.hourOfDay() > 17));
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
        if (c.activity === 'working') {
          entry.actor.setMode('work');
          entry.actor.setStyle(entry.style);
        } else if (c.activity === 'shopping') {
          entry.actor.setCarrying(true);
          entry.actor.setMode('idle');
        } else {
          entry.actor.setCarrying(false);
          entry.actor.setMode('idle');
        }
      }
      entry.actor.update(dt);
    }
    this.separateCitizens();
  }

  private hourOfDay(): number {
    const t = (this.currentTime ?? 7) % 24;
    return t < 0 ? t + 24 : t;
  }

  private currentTime = 7;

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

  private drivewayJoinPoint(b: Building): { x: number; z: number } {
    const { w, d } = this.dimsOf(b);
    const p = this.centerOf(b);
    const dir = this.roadDirectionOf(b);
    const reach = ((dir.dx !== 0 ? w : d) * CELL) / 2 + CELL / 2;
    return { x: p.x + dir.dx * reach, z: p.z + dir.dz * reach };
  }

  private buildBusLoop(): Array<{ id: string; x: number; z: number }> {
    const priorityTypes = ['school', 'university', 'hospital', 'market', 'shop', 'government', 'apartment', 'house_mid', 'house'];
    const stopBuildings: Building[] = [];
    for (const t of priorityTypes) {
      const b = Object.values(this.city.buildings).find((x) => x.type === t && x.progress >= 1 && !stopBuildings.includes(x));
      if (b) stopBuildings.push(b);
      if (stopBuildings.length >= 5) break;
    }
    if (stopBuildings.length >= 2) {
      const nodes: Array<{ id: string; x: number; z: number }> = [];
      for (let i = 0; i < stopBuildings.length; i++) {
        const a = this.drivewayJoinPoint(stopBuildings[i]);
        const b = this.drivewayJoinPoint(stopBuildings[(i + 1) % stopBuildings.length]);
        const seg = this.roads.routePoints(a, b, 'passenger').slice(1, -1);
        for (const pt of seg) {
          const rn = this.roads.nearestNode(pt.x, pt.z);
          if (nodes[nodes.length - 1]?.id !== rn.id) nodes.push({ id: rn.id, x: rn.x, z: rn.z });
        }
      }
      if (nodes.length >= 3) return nodes;
    }
    const loop = this.roads.randomLoopRoute(this.rand, 4, 6);
    return loop.slice(0, -1).map((p) => {
      const node = this.roads.nearestNode(p.x, p.z);
      return { id: node.id, x: node.x, z: node.z };
    });
  }

  private oneShotStops(route: Array<{ x: number; z: number }>, distances: number[], offsetShift = 0): LaneStop[] {
    const stops: LaneStop[] = [];
    for (let i = 1; i < route.length - 1; i++) {
      const p = route[i];
      const rn = this.roads.nearestNode(p.x, p.z);
      if (Math.hypot(rn.x - p.x, rn.z - p.z) > 0.35) continue;
      const prev = route[i - 1];
      const axis: TrafficAxis = Math.abs(p.z - prev.z) >= Math.abs(p.x - prev.x) ? 'ns' : 'ew';
      stops.push({ d: Math.max(0, (distances[i] ?? 0) + offsetShift - 1.55), nodeId: rn.id, axis });
    }
    return stops;
  }

  private syncWorldVehicles(world: WorldState): void {
    const cityVehicles = world.vehicles.filter((v) => v.cityId === this.city.id);
    const wanted = new Set(cityVehicles.map((v) => v.id));

    for (const [id, entry] of this.managedVehicles) {
      if (!wanted.has(id)) {
        entry.actor.dispose();
        this.managedVehicles.delete(id);
      }
    }

    let busIdx = 0;
    for (const v of cityVehicles) {
      let entry = this.managedVehicles.get(v.id);
      if (!entry) {
        if (v.kind === 'bus') {
          const nodes = this.buildBusLoop();
          const lane = buildLaneRoute(nodes, LANE_OFFSET, true, 'center');
          const rig = new VehicleRig(v.id, 'bus', v.color);
          rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
          const actor = new VehicleActor(v.id, rig, lane, {
            label: v.label,
            startAt: (busIdx * 0.48 + 0.08) % 1,
            cruiseSpeed: 4.1,
          });
          actor.setLaneStops(this.laneStops(nodes, lane.nodeDistances, true));
          actor.setSignalProvider((nid, axis) => this.signalState(nid, axis));
          actor.setPedestrianProvider((nid) => this.pedestrianAtNode(nid));
          this.group.add(rig.group);
          entry = { actor, kind: 'bus', atBuildingId: null, targetBuildingId: null, inTransit: false };
          this.managedVehicles.set(v.id, entry);
          busIdx++;
        } else {
          const homeB = v.homeBuildingId ? this.city.buildings[v.homeBuildingId] : null;
          const parkPose = homeB ? this.parkedPoseOf(homeB, v.id) : { x: 0, z: 0, heading: 0 };
          const rig = new VehicleRig(v.id, v.kind, v.color);
          rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
          const dummyLane = buildLaneRoute([{ x: parkPose.x, z: parkPose.z }, { x: parkPose.x + 0.1, z: parkPose.z }], LANE_OFFSET, false, 'center');
          const actor = new VehicleActor(v.id, rig, dummyLane, {
            label: v.label,
            cruiseSpeed: 5.2,
            oneShot: true,
            parked: true,
          });
          actor.parkAt(parkPose.x, parkPose.z, parkPose.heading);
          actor.setSignalProvider((nid, axis) => this.signalState(nid, axis));
          actor.setPedestrianProvider((nid) => this.pedestrianAtNode(nid));
          this.group.add(rig.group);
          entry = {
            actor,
            kind: v.kind,
            atBuildingId: v.homeBuildingId,
            targetBuildingId: v.homeBuildingId,
            inTransit: false,
          };
          this.managedVehicles.set(v.id, entry);
        }
      }

      entry.actor.label = v.statusLabel ?? v.label;

      if (v.kind === 'car') {
        const desiredDest =
          v.purpose === 'parked' || !v.destinationBuildingId
            ? v.homeBuildingId
            : v.destinationBuildingId;

        if (entry.inTransit && entry.actor.progress >= 0.996) {
          entry.inTransit = false;
          entry.atBuildingId = entry.targetBuildingId;
          const destB = entry.atBuildingId ? this.city.buildings[entry.atBuildingId] : null;
          if (destB) {
            const pose = this.parkedPoseOf(destB, v.id);
            entry.actor.parkAt(pose.x, pose.z, pose.heading);
          }
        }

        if (!entry.inTransit && desiredDest && desiredDest !== entry.atBuildingId) {
          const fromB = entry.atBuildingId ? this.city.buildings[entry.atBuildingId] : null;
          const toB = this.city.buildings[desiredDest];
          if (fromB && toB) {
            const fromJoin = this.drivewayJoinPoint(fromB);
            const toJoin = this.drivewayJoinPoint(toB);
            const roadWaypoints = this.roads.routePoints(fromJoin, toJoin, 'passenger');
            if (roadWaypoints.length >= 2) {
              const midLane = buildLaneRoute(roadWaypoints, LANE_OFFSET, false, 'center');
              const startPos = { x: entry.actor.position.x, z: entry.actor.position.z };
              const destPose = this.parkedPoseOf(toB, v.id);
              const firstLane = midLane.points[0];
              const pullOutShift = firstLane ? Math.hypot(firstLane.x - startPos.x, firstLane.z - startPos.z) : 0;
              const combinedPts = [startPos, ...midLane.points, { x: destPose.x, z: destPose.z }];
              const stops = this.oneShotStops(roadWaypoints, midLane.nodeDistances, pullOutShift);
              const fullLane = {
                points: combinedPts,
                nodeDistances: midLane.nodeDistances.map((d) => d + pullOutShift),
                length: midLane.length + pullOutShift,
                closed: false,
              };
              entry.actor.setRoute(fullLane, stops, true, true);
              entry.targetBuildingId = toB.id;
              entry.inTransit = true;
            }
          } else if (toB && !entry.atBuildingId) {
            // Initial bind before first trip
            const pose = this.parkedPoseOf(toB, v.id);
            entry.actor.parkAt(pose.x, pose.z, pose.heading);
            entry.atBuildingId = toB.id;
          }
        }
      }
    }
  }

  private spawnServiceVehicles(): void {
    // Purposeful urban van (markets/shops along passenger streets) & heavy container truck (industrial freight corridor)
    const retailA = Object.values(this.city.buildings).filter((b) => ['bakery', 'mill', 'farm', 'market'].includes(b.type));
    const retailB = Object.values(this.city.buildings).filter((b) => ['shop', 'market', 'coffee'].includes(b.type));
    const freightA = Object.values(this.city.buildings).filter((b) => ['steelmill', 'factory', 'warehouse', 'power_substation'].includes(b.type));
    const freightB = Object.values(this.city.buildings).filter((b) => ['warehouse', 'military', 'workshop', 'market'].includes(b.type));

    const specs: Array<{
      kind: 'van' | 'truck';
      label: string;
      mode: 'passenger' | 'freight';
      poolA: Building[];
      poolB: Building[];
      startAt: number;
    }> = [
      { kind: 'van', label: 'Van distribusi pasar kota', mode: 'passenger', poolA: retailA, poolB: retailB, startAt: 0.14 },
      { kind: 'truck', label: 'Truk kontainer rute logistik', mode: 'freight', poolA: freightA, poolB: freightB, startAt: 0.62 },
    ];

    for (let i = 0; i < specs.length; i++) {
      const spec = specs[i];
      const bA = spec.poolA[0];
      const bB = spec.poolB.find((b) => b.id !== bA?.id) ?? spec.poolB[0];
      let nodes: Array<{ id: string; x: number; z: number }> = [];
      if (bA && bB && bA.id !== bB.id) {
        const aPt = this.drivewayJoinPoint(bA);
        const bPt = this.drivewayJoinPoint(bB);
        const go = this.roads.routePoints(aPt, bPt, spec.mode).slice(1, -1);
        const back = this.roads.routePoints(bPt, aPt, spec.mode).slice(1, -1);
        nodes = [...go, ...back]
          .map((p) => {
            const rn = this.roads.nearestNode(p.x, p.z);
            return { id: rn.id, x: rn.x, z: rn.z };
          })
          .filter((n, idx, arr) => idx === 0 || n.id !== arr[idx - 1].id);
      }
      if (nodes.length < 3) {
        const loop = this.roads.randomLoopRoute(this.rand, 3, 5);
        nodes = loop.slice(0, -1).map((p) => {
          const node = this.roads.nearestNode(p.x, p.z);
          return { id: node.id, x: node.x, z: node.z };
        });
      }
      const lane = buildLaneRoute(nodes, LANE_OFFSET, true, 'center');
      const rig = new VehicleRig(`svc-${this.city.id}-${i}`, spec.kind);
      rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
      const actor = new VehicleActor(`${this.city.id}-svc-${i}`, rig, lane, {
        label: bA && bB ? `${spec.label} (${bA.name} ↔ ${bB.name})` : spec.label,
        startAt: spec.startAt,
        cruiseSpeed: spec.kind === 'truck' ? 3.8 : 4.5,
      });
      actor.setLaneStops(this.laneStops(nodes, lane.nodeDistances, true));
      actor.setSignalProvider((id, axis) => this.signalState(id, axis));
      actor.setPedestrianProvider((id) => this.pedestrianAtNode(id));
      this.serviceVehicles.push(actor);
      this.group.add(rig.group);
    }

    // Elevated Jalan Layang through-highway vehicles (two separated opposing one-way lanes running smoothly off-map ±46)
    const ob = this.overpassBounds();
    if (ob) {
      const a0 = ob.rampStart - 10;
      const a1 = ob.rampEnd + 10;
      const spanLen = Math.abs(a1 - a0);
      const lanes: Array<{
        id: string;
        kind: 'truck' | 'car';
        color: string;
        label: string;
        pts: Array<{ x: number; z: number }>;
        startAt: number;
        speed: number;
      }> = [
        {
          id: `${this.city.id}-overpass-express-eb`,
          kind: 'truck',
          color: '#e2983b',
          label: 'Truk Kontainer Ekspres (Jalan Layang)',
          pts:
            ob.axis === 'x'
              ? [{ x: a0, z: ob.posCoord + 0.74 }, { x: a1, z: ob.posCoord + 0.74 }]
              : [{ x: ob.posCoord - 0.74, z: a0 }, { x: ob.posCoord - 0.74, z: a1 }],
          startAt: 0.28,
          speed: 5.8,
        },
        {
          id: `${this.city.id}-overpass-express-wb`,
          kind: 'car',
          color: '#4f7fa8',
          label: 'Kendaraan Tol Jalan Layang',
          pts:
            ob.axis === 'x'
              ? [{ x: a1, z: ob.posCoord - 0.74 }, { x: a0, z: ob.posCoord - 0.74 }]
              : [{ x: ob.posCoord + 0.74, z: a1 }, { x: ob.posCoord + 0.74, z: a0 }],
          startAt: 0.68,
          speed: 6.4,
        },
      ];
      for (const spec of lanes) {
        const rig = new VehicleRig(spec.id, spec.kind, spec.color);
        rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
        const actor = new VehicleActor(
          spec.id,
          rig,
          { points: spec.pts, closed: false, nodeDistances: [], length: spanLen },
          {
            label: spec.label,
            startAt: spec.startAt,
            cruiseSpeed: spec.speed,
            offMapLoop: true,
          },
        );
        actor.setHeightProvider((x, z) => this.overpassHeightAt(x, z));
        this.serviceVehicles.push(actor);
        this.group.add(rig.group);
      }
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
      const target = warehouse ? this.drivewayJoinPoint(warehouse) : { x: 0, z: 0 };
      const edge = EDGE_POINTS[ship.to === this.city.id ? ship.from : ship.to] ?? { x: 34, z: 0 };
      const node = this.roads.nearestNode(edge.x, edge.z);
      const start = { x: node.x, z: node.z };
      const route = outgoing
        ? this.roads.routePoints(target, start, 'freight')
        : this.roads.routePoints(start, target, 'freight');
      const lane = buildLaneRoute(route, LANE_OFFSET, false, 'center');
      const rig = new VehicleRig(`convoy-${ship.id}`, 'truck');
      rig.group.scale.y = VEHICLE_HEIGHT_SCALE;
      const label = `Kargo ${PRODUCTS[ship.productId].name} ${outgoing ? '→' : '←'} ${outgoing ? world.cities[ship.to].name : world.cities[ship.from].name}`;
      const actor = new VehicleActor(`convoy-${ship.id}`, rig, lane, {
        label,
        cruiseSpeed: 4.5,
        startAt: Math.min(0.28, this.convoys.size * 0.09 + 0.01),
        oneShot: true,
        shipmentId: ship.id,
      });
      actor.setLaneStops(this.oneShotStops(route, lane.nodeDistances));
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

  private allMovingVehicles(): VehicleActor[] {
    const moving: VehicleActor[] = [];
    for (const entry of this.managedVehicles.values()) {
      if (!entry.actor.parked) moving.push(entry.actor);
    }
    for (const v of this.serviceVehicles) moving.push(v);
    for (const v of this.convoys.values()) moving.push(v);
    return moving;
  }

  /** Smooth look-ahead braking & deterministic intersection yielding (zero positional teleporting). */
  private applyVehicleSpacing(): void {
    const cars = this.allMovingVehicles();
    for (const a of cars) a.speedCap = Infinity;
    for (const a of cars) {
      const f = a.forward;
      for (const b of cars) {
        if (a === b) continue;
        if (Math.abs(a.position.y - b.position.y) >= 1.2) continue;
        const dx = b.position.x - a.position.x;
        const dz = b.position.z - a.position.z;
        const ahead = dx * f.x + dz * f.z;
        const side = Math.abs(-dx * f.z + dz * f.x);
        const bf = b.forward;
        const align = f.x * bf.x + f.z * bf.z;

        if (align > 0.45) {
          // Same-lane following distance
          if (ahead > 0.2 && ahead < 8.5 && side < 1.35) {
            a.speedCap = Math.min(a.speedCap, Math.max(0, (ahead - 2.65) * 1.45));
          }
        } else if (align > -0.65) {
          // Cross-traffic / intersection merge: yield smoothly without reversing or teleporting
          if (ahead > 0.3 && ahead < 4.5 && side < 1.85) {
            const bAheadOfA = (-dx) * bf.x + (-dz) * bf.z;
            const shouldYield = ahead > bAheadOfA + 0.35 || (Math.abs(ahead - bAheadOfA) <= 0.35 && a.id > b.id);
            if (shouldYield) {
              a.speedCap = Math.min(a.speedCap, Math.max(0, (ahead - 2.5) * 1.1));
            }
          }
        }
      }
      if (a.position.y > 0.8) continue;
      for (const entry of this.citizens.values()) {
        if (!entry.actor.root.visible || !entry.actor.walking) continue;
        const dx = entry.actor.position.x - a.position.x;
        const dz = entry.actor.position.z - a.position.z;
        const ahead = dx * f.x + dz * f.z;
        const side = Math.abs(-dx * f.z + dz * f.x);
        if (ahead > 0.4 && ahead < 4.6 && side < 1.25) a.speedCap = 0;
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
      const managed = this.managedVehicles.get(id)?.actor;
      const v =
        managed ??
        this.serviceVehicles.find((a) => a.id === id) ??
        [...this.convoys.values()].find((a) => a.id === id);
      if (v) return { x: v.position.x, z: v.position.z };
    }
    return null;
  }

  getPickRoots(): THREE.Object3D[] {
    const roots: THREE.Object3D[] = [];
    for (const v of this.buildings.values()) roots.push(v.group);
    for (const c of this.citizens.values()) if (c.actor.root.visible) roots.push(c.actor.root);
    for (const entry of this.managedVehicles.values()) roots.push(entry.actor.rig.group);
    for (const v of this.serviceVehicles) roots.push(v.rig.group);
    for (const v of this.convoys.values()) roots.push(v.rig.group);
    return roots;
  }

  private lastWorldRef: WorldState | null = null;

  getVehicleInfo(id: string): VehiclePickInfo | null {
    const worldVeh = this.lastWorldRef?.vehicles.find((v) => v.id === id);
    if (worldVeh) {
      return {
        label: worldVeh.label,
        kind: worldVeh.kind,
        plate: worldVeh.plate,
        driverCitizenId: worldVeh.driverCitizenId ?? null,
        passengerIds: worldVeh.passengerIds ?? [],
        statusLabel: worldVeh.statusLabel,
        destinationBuildingId: worldVeh.destinationBuildingId ?? null,
        purpose: worldVeh.purpose,
      };
    }
    const svc = this.serviceVehicles.find((a) => a.id === id);
    if (svc) return { label: svc.label, kind: svc.kind, statusLabel: 'Logistik & lalu lintas jalur khusus kota' };
    for (const c of this.convoys.values()) {
      if (c.id === id) return { label: c.label, kind: c.kind, shipmentId: c.shipmentId, statusLabel: 'Kargo antarkota via jalur kontainer' };
    }
    return null;
  }

  update(dt: number, simDt: number, world: WorldState, night: number): void {
    this.lastWorldRef = world;
    this.currentTime = world.time;
    this.time += dt;
    this.syncBuildings(simDt);
    this.syncCitizens(simDt);
    this.syncWorldVehicles(world);
    this.updateTrafficLights();
    this.applyVehicleSpacing();
    for (const entry of this.managedVehicles.values()) entry.actor.update(simDt);
    for (const v of this.serviceVehicles) v.update(simDt);
    this.spawnConvoys(world);
    for (const v of this.convoys.values()) v.update(simDt);
    updateEnvironment(this.env, dt, this.time, night);

    // selection ring
    if (this.selected) {
      const pos = this.positionOf(this.selected.kind, this.selected.id);
      if (pos && (this.selected.kind === 'building' || this.selected.kind === 'citizen' || this.selected.kind === 'vehicle')) {
        this.selectionRing.visible = true;
        this.selectionRing.position.set(pos.x, 0.24, pos.z);
        const pulse = 1 + Math.sin(this.time * 3) * 0.04;
        const selectedBuilding = this.selected.kind === 'building' ? this.city.buildings[this.selected.id] : null;
        const scale =
          this.selected.kind === 'citizen'
            ? 0.22
            : this.selected.kind === 'vehicle'
              ? 0.65
              : selectedBuilding
                ? this.footprint(selectedBuilding)
                : 1;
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
    for (const entry of this.managedVehicles.values()) entry.actor.dispose();
    this.managedVehicles.clear();
    for (const v of this.serviceVehicles) v.dispose();
    this.serviceVehicles = [];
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
