import type { BuildingType, CellKind, CityLayout, ProductId } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCT_IDS, emptyProductNumbers } from '../data/products';

export const GRID = 16;
export const CELL = 4;
export const HALF_GRID = (GRID - 1) / 2;

export function cellToWorld(gx: number, gz: number): { x: number; z: number } {
  return { x: (gx - HALF_GRID) * CELL, z: (gz - HALF_GRID) * CELL };
}

export function worldToCell(x: number, z: number): { gx: number; gz: number } {
  return { gx: Math.round(x / CELL + HALF_GRID), gz: Math.round(z / CELL + HALF_GRID) };
}

export function cellKey(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

export function buildGrid(layout: CityLayout): CellKind[][] {
  const grid: CellKind[][] = [];
  const water = new Set(layout.water.map((w) => cellKey(w.gx, w.gz)));
  const plaza = new Set(layout.plaza.map((p) => cellKey(p.gx, p.gz)));
  for (let gz = 0; gz < GRID; gz++) {
    const row: CellKind[] = [];
    for (let gx = 0; gx < GRID; gx++) {
      const k = cellKey(gx, gz);
      if (water.has(k)) row.push('water');
      else if (plaza.has(k)) row.push('plaza');
      else if (layout.roadsX.includes(gx) || layout.roadsZ.includes(gz)) row.push('road');
      else row.push('grass');
    }
    grid.push(row);
  }
  return grid;
}

export function cellAt(city: { grid: CellKind[][] }, gx: number, gz: number): CellKind | null {
  if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return null;
  return city.grid[gz][gx];
}

export function isRoad(city: { grid: CellKind[][] }, gx: number, gz: number): boolean {
  return cellAt(city, gx, gz) === 'road';
}

export function footprintDims(type: BuildingType): { w: number; d: number } {
  const def = BUILDINGS[type];
  const w = Math.max(1, def?.w ?? def?.size ?? 1);
  const d = Math.max(1, def?.d ?? def?.size ?? w);
  return { w, d };
}

/** Relative cells occupied by a building type, minus any irregular cut corners. */
export function footprintOffsets(type: BuildingType): Array<{ dx: number; dz: number }> {
  const { w, d } = footprintDims(type);
  const cut = new Set((BUILDINGS[type]?.cut ?? []).map(([dx, dz]) => `${dx},${dz}`));
  const out: Array<{ dx: number; dz: number }> = [];
  for (let dz = 0; dz < d; dz++) {
    for (let dx = 0; dx < w; dx++) {
      if (!cut.has(`${dx},${dz}`)) out.push({ dx, dz });
    }
  }
  return out;
}

export function footprintCells(type: BuildingType, gx: number, gz: number): Array<{ gx: number; gz: number }> {
  return footprintOffsets(type).map((o) => ({ gx: gx + o.dx, gz: gz + o.dz }));
}

export function buildingSize(b: { type: BuildingType }): number {
  const { w, d } = footprintDims(b.type);
  return Math.max(w, d);
}

/** True when every cell of the footprint at (gx,gz) is inside the map. */
export function footprintInBounds(gx: number, gz: number, type: BuildingType): boolean {
  return footprintCells(type, gx, gz).every(
    (c) => c.gx >= 0 && c.gz >= 0 && c.gx < GRID && c.gz < GRID,
  );
}

export function hasRoadNeighbor(city: { grid: CellKind[][] }, gx: number, gz: number, type: BuildingType = 'house'): boolean {
  const shape = footprintCells(type, gx, gz);
  const self = new Set(shape.map((c) => `${c.gx},${c.gz}`));
  for (const c of shape) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.gx + dx;
      const nz = c.gz + dz;
      if (self.has(`${nx},${nz}`)) continue;
      if (isRoad(city, nx, nz)) return true;
    }
  }
  return false;
}

export function hasWaterNeighbor(city: { grid: CellKind[][] }, gx: number, gz: number, type: BuildingType = 'house'): boolean {
  const shape = footprintCells(type, gx, gz);
  const self = new Set(shape.map((c) => `${c.gx},${c.gz}`));
  for (const c of shape) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.gx + dx;
      const nz = c.gz + dz;
      if (self.has(`${nx},${nz}`)) continue;
      if (cellAt(city, nx, nz) === 'water') return true;
    }
  }
  return false;
}

export function isCellFree(
  city: { buildings: Record<string, { gx: number; gz: number; type: BuildingType }> },
  gx: number,
  gz: number,
  type: BuildingType = 'house',
): boolean {
  const occupied = new Set<string>();
  for (const b of Object.values(city.buildings)) {
    for (const o of footprintOffsets(b.type)) occupied.add(`${b.gx + o.dx},${b.gz + o.dz}`);
  }
  return footprintCells(type, gx, gz).every((c) => !occupied.has(`${c.gx},${c.gz}`));
}

export type ZoneId = 'center' | 'north' | 'south' | 'west' | 'east';

export const CITY_ZONES: Array<{ id: ZoneId; label: string }> = [
  { id: 'center', label: 'Pusat Kota' },
  { id: 'north', label: 'Blok Utara' },
  { id: 'south', label: 'Blok Selatan' },
  { id: 'west', label: 'Blok Barat' },
  { id: 'east', label: 'Blok Timur' },
];

export function zoneOfCell(gx: number, gz: number): { id: ZoneId; label: string } {
  if (gx >= 5 && gx <= 10 && gz >= 5 && gz <= 10) return { id: 'center', label: 'Pusat Kota' };
  if (gz < 5) return { id: 'north', label: 'Blok Utara' };
  if (gz > 10) return { id: 'south', label: 'Blok Selatan' };
  if (gx < 5) return { id: 'west', label: 'Blok Barat' };
  return { id: 'east', label: 'Blok Timur' };
}

export function roadKindAt(layout: CityLayout, gx: number, gz: number): 'dirt' | 'asphalt' | 'freight' | null {
  const onX = layout.roadsX.includes(gx);
  const onZ = layout.roadsZ.includes(gz);
  if (!onX && !onZ) return null;
  const kx = onX ? (layout.roadsXKinds?.[gx] ?? 'asphalt') : null;
  const kz = onZ ? (layout.roadsZKinds?.[gz] ?? 'asphalt') : null;
  if (kx === 'freight' || kz === 'freight') return 'freight';
  if (kx === 'asphalt' || kz === 'asphalt') return 'asphalt';
  return kx ?? kz ?? 'asphalt';
}

export function isOnOverpass(layout: CityLayout, gx: number, gz: number): boolean {
  const op = layout.overpass;
  if (!op) return false;
  if (op.axis === 'x') return gz === op.pos && gx >= op.start && gx <= op.end;
  return gx === op.pos && gz >= op.start && gz <= op.end;
}

export function adjacentRoadKind(
  city: { layout: CityLayout; grid: CellKind[][] },
  gx: number,
  gz: number,
  type: BuildingType = 'house',
): 'dirt' | 'asphalt' | 'freight' | 'overpass' | null {
  const shape = footprintCells(type, gx, gz);
  const self = new Set(shape.map((c) => `${c.gx},${c.gz}`));
  const found: Array<'dirt' | 'asphalt' | 'freight' | 'overpass'> = [];
  for (const c of shape) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.gx + dx;
      const nz = c.gz + dz;
      if (self.has(`${nx},${nz}`)) continue;
      if (isRoad(city, nx, nz)) {
        if (isOnOverpass(city.layout, nx, nz)) found.push('overpass');
        const k = roadKindAt(city.layout, nx, nz);
        if (k) found.push(k);
      }
    }
  }
  if (found.includes('freight')) return 'freight';
  if (found.includes('overpass')) return 'overpass';
  if (found.includes('asphalt')) return 'asphalt';
  return found[0] ?? null;
}

export function placementError(
  city: { grid: CellKind[][]; buildings: Record<string, { gx: number; gz: number; type: BuildingType }> },
  gx: number,
  gz: number,
  terrain: 'grass' | 'wateredge',
  type: BuildingType = 'house',
): string | null {
  if (!footprintInBounds(gx, gz, type)) return 'Di luar batas kota';
  for (const c of footprintCells(type, gx, gz)) {
    const kind = cellAt(city, c.gx, c.gz);
    if (kind === 'water') return 'Tidak dapat membangun di atas air';
    if (kind !== 'grass') return 'Lahan ini tidak dapat dibangun';
  }
  if (!isCellFree(city, gx, gz, type)) return 'Lahan sudah terpakai';
  if (!hasRoadNeighbor(city, gx, gz, type)) return 'Bangunan harus menghadap jalan';
  if (terrain === 'wateredge' && !hasWaterNeighbor(city, gx, gz, type)) return 'Dermaga harus dekat air';
  return null;
}

export interface RoadNode {
  id: string;
  gx: number;
  gz: number;
  x: number;
  z: number;
}

interface Edge {
  to: string;
  dist: number;
  kind: 'dirt' | 'asphalt' | 'freight';
}

export class RoadNetwork {
  nodes: RoadNode[] = [];
  private byId = new Map<string, RoadNode>();
  private adj = new Map<string, Edge[]>();

  constructor(layout: CityLayout) {
    for (const gx of layout.roadsX) {
      for (const gz of layout.roadsZ) {
        const id = `${gx}:${gz}`;
        const p = cellToWorld(gx, gz);
        const node = { id, gx, gz, x: p.x, z: p.z };
        this.nodes.push(node);
        this.byId.set(id, node);
        this.adj.set(id, []);
      }
    }
    const connect = (a: RoadNode, b: RoadNode, kind: 'dirt' | 'asphalt' | 'freight') => {
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      this.adj.get(a.id)!.push({ to: b.id, dist, kind });
      this.adj.get(b.id)!.push({ to: a.id, dist, kind });
    };
    for (const gx of layout.roadsX) {
      const kind = layout.roadsXKinds?.[gx] ?? 'asphalt';
      const col = this.nodes.filter((n) => n.gx === gx).sort((a, b) => a.gz - b.gz);
      for (let i = 1; i < col.length; i++) connect(col[i - 1], col[i], kind);
    }
    for (const gz of layout.roadsZ) {
      const kind = layout.roadsZKinds?.[gz] ?? 'asphalt';
      const row = this.nodes.filter((n) => n.gz === gz).sort((a, b) => a.gx - b.gx);
      for (let i = 1; i < row.length; i++) connect(row[i - 1], row[i], kind);
    }
  }

  nearestNode(x: number, z: number): RoadNode {
    let best = this.nodes[0];
    let bestD = Infinity;
    for (const n of this.nodes) {
      const d = (n.x - x) ** 2 + (n.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  pathBetweenNodes(
    startId: string,
    endId: string,
    mode: 'standard' | 'passenger' | 'freight' = 'standard',
  ): string[] {
    const dist = new Map<string, number>();
    const prev = new Map<string, string | null>();
    const visited = new Set<string>();
    for (const n of this.nodes) dist.set(n.id, Infinity);
    dist.set(startId, 0);
    prev.set(startId, null);
    while (visited.size < this.nodes.length) {
      let cur: string | null = null;
      let best = Infinity;
      for (const n of this.nodes) {
        if (visited.has(n.id)) continue;
        const d = dist.get(n.id)!;
        if (d < best) {
          best = d;
          cur = n.id;
        }
      }
      if (!cur || best === Infinity) break;
      visited.add(cur);
      if (cur === endId) break;
      for (const e of this.adj.get(cur) ?? []) {
        const mult =
          mode === 'freight'
            ? (e.kind === 'freight' ? 0.35 : e.kind === 'asphalt' ? 1.6 : 5.5)
            : mode === 'passenger'
              ? (e.kind === 'asphalt' ? 0.75 : e.kind === 'freight' ? 2.8 : 2.2)
              : (e.kind === 'asphalt' ? 0.95 : e.kind === 'freight' ? 1.15 : 1.35);
        const nd = best + e.dist * mult;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, cur);
        }
      }
    }
    const out: string[] = [];
    let cur: string | null | undefined = endId;
    while (cur) {
      out.push(cur);
      cur = prev.get(cur) ?? null;
    }
    return out.reverse();
  }

  routePoints(
    from: { x: number; z: number },
    to: { x: number; z: number },
    mode: 'standard' | 'passenger' | 'freight' = 'standard',
  ): Array<{ x: number; z: number }> {
    const a = this.nearestNode(from.x, from.z);
    const b = this.nearestNode(to.x, to.z);
    const nodeIds = this.pathBetweenNodes(a.id, b.id, mode);
    const pts: Array<{ x: number; z: number }> = [{ x: from.x, z: from.z }];
    for (const id of nodeIds) {
      const n = this.byId.get(id)!;
      pts.push({ x: n.x, z: n.z });
    }
    pts.push({ x: to.x, z: to.z });
    return dedupe(pts);
  }

  randomLoopRoute(rand: () => number, minSteps = 3, maxSteps = 5): Array<{ x: number; z: number }> {
    const start = this.nodes[Math.floor(rand() * this.nodes.length)];
    const ids = [start.id];
    let cur = start.id;
    for (let i = 0; i < minSteps + Math.floor(rand() * (maxSteps - minSteps + 1)); i++) {
      const options = (this.adj.get(cur) ?? []).filter((e) => !ids.includes(e.to));
      if (!options.length) break;
      cur = options[Math.floor(rand() * options.length)].to;
      ids.push(cur);
    }
    // Always return along real roads instead of cutting diagonally back to the start.
    if (cur !== start.id) {
      const back = this.pathBetweenNodes(cur, start.id);
      for (const id of back.slice(1)) {
        if (ids[ids.length - 1] !== id) ids.push(id);
      }
    }
    if (ids[ids.length - 1] !== start.id) ids.push(start.id);
    return ids.map((id) => {
      const n = this.byId.get(id)!;
      return { x: n.x, z: n.z };
    });
  }
}

export function dedupe(points: Array<{ x: number; z: number }>): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(last.x - p.x, last.z - p.z) > 0.3) out.push(p);
  }
  return out;
}

/** Offset a polyline sideways (positive = right of travel direction). */
export function offsetPath(
  points: Array<{ x: number; z: number }>,
  offset: number,
  closed = false,
): Array<{ x: number; z: number }> {
  const out: Array<{ x: number; z: number }> = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;
    out.push({ x: points[i].x + nx * offset, z: points[i].z + nz * offset });
  }
  return out;
}

export function makeLayout(
  roadsX: number[],
  roadsZ: number[],
  water: Array<{ gx: number; gz: number }>,
  theme: CityLayout['theme'],
  seed: number,
  plaza: Array<{ gx: number; gz: number }> = [],
): CityLayout {
  return { roadsX, roadsZ, water, plaza, theme, seed };
}

export function stockRecord(init: Partial<Record<ProductId, number>>): Record<ProductId, number> {
  const base = emptyProductNumbers();
  for (const id of PRODUCT_IDS) base[id] = init[id] ?? 0;
  return base;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
