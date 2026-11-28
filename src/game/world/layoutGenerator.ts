import type { BuildingType, CellKind, CityLayout, GroundRoadKind, OverpassSpec } from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import type { BuildingPlan, CityPlan } from '../data/cities';
import {
  GRID, buildGrid, footprintCells, footprintDims, hasRoadNeighbor,
  mulberry32, placementError, roadKindAt,
} from './grid';

interface RoadPreset {
  roadsX: number[];
  roadsZ: number[];
  waterSide: 'east' | 'north' | 'west' | 'south';
}

const COASTAL_PRESETS: RoadPreset[] = [
  { roadsX: [2, 6, 10, 13], roadsZ: [3, 6, 10, 13], waterSide: 'north' },
  { roadsX: [2, 6, 10, 13], roadsZ: [2, 5, 9, 12], waterSide: 'south' },
  { roadsX: [3, 6, 10, 13], roadsZ: [2, 6, 10, 13], waterSide: 'west' },
  { roadsX: [2, 5, 9, 12], roadsZ: [2, 6, 10, 13], waterSide: 'east' },
];

const INLAND_PRESETS: RoadPreset[] = [
  { roadsX: [2, 6, 10, 13], roadsZ: [2, 6, 10, 13], waterSide: 'east' },
  { roadsX: [2, 5, 9, 13], roadsZ: [2, 6, 10, 13], waterSide: 'west' },
  { roadsX: [2, 6, 10, 13], roadsZ: [2, 5, 9, 13], waterSide: 'south' },
  { roadsX: [2, 5, 9, 13], roadsZ: [2, 5, 9, 13], waterSide: 'north' },
];

function createWaterCells(
  kind: CityPlan['kind'],
  preset: RoadPreset,
  rand: () => number,
): Array<{ gx: number; gz: number }> {
  const cells: Array<{ gx: number; gz: number }> = [];
  const seen = new Set<string>();
  const add = (gx: number, gz: number) => {
    if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return;
    if (preset.roadsX.includes(gx) || preset.roadsZ.includes(gz)) return;
    const k = `${gx},${gz}`;
    if (seen.has(k)) return;
    seen.add(k);
    cells.push({ gx, gz });
  };

  if (kind === 'trade') {
    // Coastal harbor: 2 cells deep along the waterfront, leaving a 1-cell dock quay in front of the boulevard
    if (preset.waterSide === 'north') {
      for (let x = 0; x < GRID; x++) {
        add(x, 0);
        add(x, 1);
      }
      add(0, 2);
      add(15, 2);
    } else if (preset.waterSide === 'south') {
      for (let x = 0; x < GRID; x++) {
        add(x, 15);
        add(x, 14);
      }
      add(0, 13);
      add(15, 13);
    } else if (preset.waterSide === 'east') {
      for (let z = 0; z < GRID; z++) {
        add(15, z);
        add(14, z);
      }
      add(13, 0);
      add(13, 15);
    } else {
      for (let z = 0; z < GRID; z++) {
        add(0, z);
        add(1, z);
      }
      add(2, 0);
      add(2, 15);
    }
    return cells;
  }

  // Inland natural curved riverbank (1..2 cells wide with green bank pockets)
  const bendStart = 4 + Math.floor(rand() * 3);
  const bendEnd = bendStart + 4;
  if (preset.waterSide === 'east') {
    for (let z = 0; z < GRID; z++) {
      add(15, z);
      if (z < bendStart || z > bendEnd) add(14, z);
    }
  } else if (preset.waterSide === 'west') {
    for (let z = 0; z < GRID; z++) {
      add(0, z);
      if (z < bendStart || z > bendEnd) add(1, z);
    }
  } else if (preset.waterSide === 'south') {
    for (let x = 0; x < GRID; x++) {
      add(x, 15);
      if (x < bendStart || x > bendEnd) add(x, 14);
    }
  } else {
    for (let x = 0; x < GRID; x++) {
      add(x, 0);
      if (x < bendStart || x > bendEnd) add(x, 1);
    }
  }
  return cells;
}

function assignRoadKinds(
  roadsX: number[],
  roadsZ: number[],
  waterSide: RoadPreset['waterSide'],
  rand: () => number,
): {
  roadsXKinds: Record<number, GroundRoadKind>;
  roadsZKinds: Record<number, GroundRoadKind>;
  overpass: OverpassSpec;
} {
  const roadsXKinds: Record<number, GroundRoadKind> = {};
  const roadsZKinds: Record<number, GroundRoadKind> = {};
  for (const gx of roadsX) roadsXKinds[gx] = 'asphalt';
  for (const gz of roadsZ) roadsZKinds[gz] = 'asphalt';

  // Dedicated heavy freight corridor on an industrial side and rural dirt lane on the agricultural edge
  const freightSide: 'x' | 'z' = rand() > 0.5 ? 'x' : 'z';
  if (freightSide === 'x') {
    const freightCol = waterSide === 'west' ? roadsX[roadsX.length - 1] : roadsX[0];
    roadsXKinds[freightCol] = 'freight';
    // Connecting industrial cross-road
    const freightRow = waterSide === 'north' ? roadsZ[roadsZ.length - 1] : roadsZ[0];
    roadsZKinds[freightRow] = 'freight';
    // Unpaved rural dirt road on the opposite outer edge
    const dirtRow = freightRow === roadsZ[0] ? roadsZ[roadsZ.length - 1] : roadsZ[0];
    roadsZKinds[dirtRow] = 'dirt';
  } else {
    const freightRow = waterSide === 'north' ? roadsZ[roadsZ.length - 1] : roadsZ[0];
    roadsZKinds[freightRow] = 'freight';
    const freightCol = waterSide === 'west' ? roadsX[roadsX.length - 1] : roadsX[0];
    roadsXKinds[freightCol] = 'freight';
    const dirtCol = freightCol === roadsX[0] ? roadsX[roadsX.length - 1] : roadsX[0];
    roadsXKinds[dirtCol] = 'dirt';
  }

  // Full-span arterial Jalan Layang ('overpass') bridging across interior cross-streets along a central asphalt avenue
  const axis: 'x' | 'z' = rand() > 0.5 ? 'x' : 'z';
  const centerXIdx = rand() > 0.5 ? 1 : 2;
  const centerZIdx = rand() > 0.5 ? 1 : 2;
  const overpass: OverpassSpec = axis === 'x'
    ? { axis: 'x', pos: roadsZ[centerZIdx], start: 0, end: GRID - 1 }
    : { axis: 'z', pos: roadsX[centerXIdx], start: 0, end: GRID - 1 };

  return { roadsXKinds, roadsZKinds, overpass };
}

function pickPlaza(
  roadsX: number[],
  roadsZ: number[],
  water: Array<{ gx: number; gz: number }>,
  rand: () => number,
): Array<{ gx: number; gz: number }> {
  const waterSet = new Set(water.map((w) => `${w.gx},${w.gz}`));
  // Pick a clean downtown corner pocket inside the central block (between roads[1] and roads[2])
  const x0 = roadsX[1] + 1;
  const z0 = roadsZ[1] + 1;
  const x1 = roadsX[2] - 1;
  const z1 = roadsZ[2] - 1;
  const candidates = [
    [{ gx: x0, gz: z0 }, { gx: x0 + 1, gz: z0 }, { gx: x0, gz: z0 + 1 }],
    [{ gx: x1 - 1, gz: z1 }, { gx: x1, gz: z1 }, { gx: x1, gz: z1 - 1 }],
    [{ gx: x0, gz: z1 - 1 }, { gx: x0, gz: z1 }, { gx: x0 + 1, gz: z1 }],
  ];
  const shuffled = [...candidates].sort(() => rand() - 0.5);
  for (const group of shuffled) {
    const valid = group.every(
      (p) =>
        p.gx >= 0 && p.gz >= 0 && p.gx < GRID && p.gz < GRID &&
        !roadsX.includes(p.gx) && !roadsZ.includes(p.gz) && !waterSet.has(`${p.gx},${p.gz}`),
    );
    if (valid) return group;
  }
  return [];
}

function scorePlacement(
  layout: CityLayout,
  grid: CellKind[][],
  placed: Record<string, { gx: number; gz: number; type: BuildingType }>,
  type: BuildingType,
  gx: number,
  gz: number,
  rand: () => number,
): number {
  const { w, d } = footprintDims(type);
  const cx = gx + (w - 1) / 2;
  const cz = gz + (d - 1) / 2;
  const centerDist = Math.hypot(cx - 7.5, cz - 7.5);

  const adjKinds = new Set<string>();
  const shape = footprintCells(type, gx, gz);
  const self = new Set(shape.map((c) => `${c.gx},${c.gz}`));
  for (const c of shape) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = c.gx + dx;
      const nz = c.gz + dz;
      if (self.has(`${nx},${nz}`)) continue;
      if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
      if (grid[nz][nx] === 'road') {
        const k = roadKindAt(layout, nx, nz);
        if (k) adjKinds.add(k);
      }
    }
  }

  let score = rand() * 1.4;
  const def = BUILDINGS[type];

  // District zoning cohesion
  if (
    type === 'steelmill' ||
    type === 'factory' ||
    type === 'warehouse' ||
    type === 'power_substation' ||
    type === 'workshop'
  ) {
    if (adjKinds.has('freight')) score += 16;
    if (adjKinds.has('dirt')) score -= 6;
    score += centerDist * 0.45;
  } else if (type === 'farm' || type === 'ranch' || type === 'sawmill') {
    if (adjKinds.has('dirt')) score += 16;
    if (adjKinds.has('freight')) score -= 2;
    score += centerDist * 0.5;
  } else if (
    type === 'government' ||
    type === 'bank' ||
    type === 'hospital' ||
    type === 'police' ||
    type === 'fire_station' ||
    type === 'school' ||
    type === 'university' ||
    type === 'market' ||
    type === 'shop' ||
    type === 'coffee'
  ) {
    if (adjKinds.has('asphalt')) score += 11;
    if (adjKinds.has('freight')) score -= 5;
    if (adjKinds.has('dirt')) score -= 9;
    score -= centerDist * 0.8;
  } else if (type === 'military') {
    if (adjKinds.has('freight')) score += 9;
    if (adjKinds.has('asphalt')) score += 4;
    score += centerDist * 0.65;
  } else if (isHouse(type)) {
    if (adjKinds.has('asphalt')) score += 8;
    if (adjKinds.has('freight')) score -= 5;
    if (adjKinds.has('dirt')) score -= 2;
    // Prefer middle residential ring
    score -= Math.abs(centerDist - 4.8) * 0.45;
  } else if (type === 'park') {
    if (adjKinds.has('asphalt')) score += 7;
    score -= centerDist * 0.45;
  }

  // Block neighborhood clustering bonus so similar buildings sit cleanly together
  for (const b of Object.values(placed)) {
    const bDist = Math.hypot(b.gx - gx, b.gz - gz);
    if (bDist > 3.5) continue;
    const otherCat = BUILDINGS[b.type].category;
    if (otherCat === def.category) score += 2.2;
    if (def.category === 'residential' && otherCat === 'industry') score -= 4.5;
    if (def.category === 'industry' && otherCat === 'residential') score -= 4.5;
  }

  return score;
}

/**
 * Generates a randomized modern city plan from a city archetype.
 * Uses tight 4-axis urban blocks, clear industrial/freight vs civic/residential vs rural zones,
 * realistic rivers/harbors, all 4 road types ('dirt', 'asphalt', 'freight', 'overpass'),
 * and all 6 modern building types.
 */
export function generateRandomCityPlan(base: CityPlan, seed: number): CityPlan {
  const rand = mulberry32(seed >>> 0);
  const presets = base.kind === 'trade' ? COASTAL_PRESETS : INLAND_PRESETS;
  const preset = presets[Math.floor(rand() * presets.length)];
  const roadsX = [...preset.roadsX];
  const roadsZ = [...preset.roadsZ];
  const water = createWaterCells(base.kind, preset, rand);
  const { roadsXKinds, roadsZKinds, overpass } = assignRoadKinds(roadsX, roadsZ, preset.waterSide, rand);
  const plaza = pickPlaza(roadsX, roadsZ, water, rand);

  const layout: CityLayout = {
    roadsX,
    roadsZ,
    roadsXKinds,
    roadsZKinds,
    overpass,
    water,
    plaza,
    theme: base.layout.theme,
    riverLabel: base.layout.riverLabel,
    seed: (seed >>> 0) % 100000,
  };

  const grid = buildGrid(layout);
  const virtualCity: {
    grid: CellKind[][];
    buildings: Record<string, { gx: number; gz: number; type: BuildingType }>;
  } = { grid, buildings: {} };

  const roster: BuildingPlan[] = base.buildings.map((b) => ({ ...b }));
  const requiredModern: Array<{ type: BuildingType; owner: 'player' | 'ai' }> = [
    { type: 'hospital', owner: 'ai' },
    { type: 'police', owner: 'ai' },
    { type: 'fire_station', owner: 'ai' },
    { type: 'military', owner: 'ai' },
    { type: 'power_substation', owner: 'ai' },
    { type: 'apartment', owner: base.kind === 'trade' ? 'ai' : 'player' },
  ];
  for (const mod of requiredModern) {
    if (!roster.some((r) => r.type === mod.type)) {
      roster.push({ type: mod.type, gx: 0, gz: 0, owner: mod.owner });
    }
  }

  // Fill out blocks with extra modern urban residences/shops if space allows so downtown feels dense & cohesive
  const urbanPad: Array<{ type: BuildingType; owner: 'player' | 'ai' }> = [
    { type: 'house', owner: 'ai' },
    { type: 'house_mid', owner: 'ai' },
    { type: 'shop', owner: 'ai' },
    { type: 'house', owner: 'ai' },
    { type: 'coffee', owner: 'ai' },
  ];
  for (const pad of urbanPad) roster.push({ type: pad.type, gx: 0, gz: 0, owner: pad.owner });

  // Place wateredge & largest complexes first
  const sorted = [...roster].sort((a, b) => {
    const da = footprintDims(a.type);
    const db = footprintDims(b.type);
    const waterA = BUILDINGS[a.type].terrain === 'wateredge' ? 100 : 0;
    const waterB = BUILDINGS[b.type].terrain === 'wateredge' ? 100 : 0;
    const civicA = BUILDINGS[a.type].category === 'civic' ? 12 : 0;
    const civicB = BUILDINGS[b.type].category === 'civic' ? 12 : 0;
    return (waterB + civicB + db.w * db.d) - (waterA + civicA + da.w * da.d);
  });

  const placed: BuildingPlan[] = [];
  let seq = 0;
  for (const item of sorted) {
    const def = BUILDINGS[item.type];
    let bestPos: { gx: number; gz: number } | null = null;
    let bestScore = -Infinity;

    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        if (placementError(virtualCity, gx, gz, def.terrain, item.type) !== null) continue;
        if (!hasRoadNeighbor(virtualCity, gx, gz, item.type)) continue;
        const sc = scorePlacement(layout, grid, virtualCity.buildings, item.type, gx, gz, rand);
        if (sc > bestScore) {
          bestScore = sc;
          bestPos = { gx, gz };
        }
      }
    }

    if (bestPos) {
      virtualCity.buildings[`tmp_${++seq}`] = { gx: bestPos.gx, gz: bestPos.gz, type: item.type };
      placed.push({ type: item.type, gx: bestPos.gx, gz: bestPos.gz, owner: item.owner });
    }
  }

  return {
    ...base,
    layout,
    buildings: placed,
  };
}

export function generateWorldPlans(basePlans: CityPlan[], seed: number): CityPlan[] {
  return basePlans.map((plan, i) => generateRandomCityPlan(plan, (seed + (i + 1) * 7919) >>> 0));
}
