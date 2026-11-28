import type { BuildingType, CityId, CityLayout } from '../types';
import { makeLayout } from '../world/grid';

export interface BuildingPlan {
  type: BuildingType;
  gx: number;
  gz: number;
  owner: 'player' | 'ai';
}

export interface CityPlan {
  id: CityId;
  name: string;
  tagline: string;
  kind: 'agriculture' | 'industry' | 'trade';
  population: number;
  layout: CityLayout;
  buildings: BuildingPlan[];
  priceBias: Record<string, number>;
  stock: Record<string, number>;
  description: string;
}

const greenfieldWater = (() => {
  const w: Array<{ gx: number; gz: number }> = [];
  for (let z = 0; z < 16; z++) w.push({ gx: 15, gz: z });
  w.push({ gx: 0, gz: 0 }, { gx: 1, gz: 0 }, { gx: 0, gz: 1 });
  return w;
})();

const porttownWater = (() => {
  const w: Array<{ gx: number; gz: number }> = [];
  for (let x = 0; x < 16; x++) {
    w.push({ gx: x, gz: 0 }, { gx: x, gz: 1 });
  }
  w.push({ gx: 14, gz: 2 }, { gx: 15, gz: 2 });
  return w;
})();

export const CITY_PLANS: CityPlan[] = [
  {
    id: 'greenfield',
    name: 'Greenfield',
    tagline: 'Lumbung pangan lembah hijau',
    kind: 'agriculture',
    population: 78,
    description:
      'Ladang gandum, peternakan, dan penggilingan tepung. Greenfield memasok pangan ke seluruh lembah.',
    layout: makeLayout(
      [3, 8, 13],
      [3, 8, 13],
      greenfieldWater,
      {
        grass: '#86b263',
        grassAlt: '#79a856',
        dirt: '#b49a6a',
        waterDeep: '#3d7f8c',
        waterShallow: '#6fb0b4',
        skyDay: '#a8d6ef',
        skyNight: '#0b1424',
        fog: '#d3e6ef',
        groundBase: '#5d8447',
      },
      11,
      [{ gx: 6, gz: 6 }, { gx: 6, gz: 7 }, { gx: 7, gz: 7 }],
    ),
    priceBias: { wheat: 0.86, vegetable: 0.86, milk: 0.9, meat: 0.95, bread: 1.02, fish: 1.15 },
    stock: {
      wheat: 55, vegetable: 42, milk: 26, meat: 16, flour: 22, bread: 38,
      ore: 12, wood: 22, steel: 8, lumber: 10, tools: 4, goods: 12, fish: 6,
    },
    buildings: [
      { type: 'farm', gx: 2, gz: 9, owner: 'player' },
      { type: 'farm', gx: 2, gz: 12, owner: 'ai' },
      { type: 'ranch', gx: 4, gz: 10, owner: 'ai' },
      { type: 'mill', gx: 4, gz: 7, owner: 'ai' },
      { type: 'bakery', gx: 7, gz: 6, owner: 'player' },
      { type: 'warehouse', gx: 12, gz: 7, owner: 'ai' },
      { type: 'market', gx: 9, gz: 11, owner: 'ai' },
      { type: 'shop', gx: 14, gz: 10, owner: 'ai' },
      { type: 'market', gx: 10, gz: 3, owner: 'ai' },
      { type: 'shop', gx: 12, gz: 2, owner: 'ai' },
      { type: 'coffee', gx: 11, gz: 11, owner: 'player' },
      { type: 'warehouse', gx: 6, gz: 2, owner: 'ai' },
      { type: 'government', gx: 7, gz: 10, owner: 'ai' },
      { type: 'school', gx: 9, gz: 7, owner: 'ai' },
      { type: 'park', gx: 4, gz: 3, owner: 'ai' },
      { type: 'house_mid', gx: 2, gz: 1, owner: 'player' },
      { type: 'house', gx: 4, gz: 2, owner: 'player' },
      { type: 'house', gx: 10, gz: 7, owner: 'ai' },
      { type: 'house_high', gx: 6, gz: 11, owner: 'player' },
      { type: 'house', gx: 2, gz: 6, owner: 'ai' },
      { type: 'house', gx: 4, gz: 5, owner: 'player' },
      { type: 'house', gx: 7, gz: 2, owner: 'ai' },
      { type: 'house', gx: 10, gz: 2, owner: 'ai' },
      { type: 'house', gx: 12, gz: 4, owner: 'player' },
      { type: 'house', gx: 14, gz: 6, owner: 'ai' },
      { type: 'house', gx: 6, gz: 14, owner: 'ai' },
    ],
  },
  {
    id: 'ironvale',
    name: 'Ironvale',
    tagline: 'Jantung baja di lembah batu',
    kind: 'industry',
    population: 84,
    description:
      'Peleburan baja, penggergajian kayu, dan manufaktur. Ironvale mengolah bahan mentah menjadi produk bernilai tinggi.',
    layout: makeLayout(
      [3, 8, 13],
      [2, 8, 14],
      [
        { gx: 0, gz: 11 }, { gx: 1, gz: 11 }, { gx: 0, gz: 12 }, { gx: 1, gz: 12 },
      ],
      {
        grass: '#8a9b6c',
        grassAlt: '#7e9062',
        dirt: '#9a8a70',
        waterDeep: '#356b72',
        waterShallow: '#5d9a9c',
        skyDay: '#adc8d8',
        skyNight: '#0a111e',
        fog: '#cbd8de',
        groundBase: '#5f6f4a',
      },
      23,
      [{ gx: 6, gz: 6 }, { gx: 6, gz: 7 }, { gx: 7, gz: 7 }],
    ),
    priceBias: { ore: 0.8, steel: 0.92, tools: 0.94, lumber: 0.95, bread: 1.1, vegetable: 1.12, fish: 1.12 },
    stock: {
      wheat: 22, vegetable: 22, milk: 16, meat: 9, flour: 12, bread: 34,
      ore: 72, wood: 58, steel: 32, lumber: 30, tools: 14, goods: 24, fish: 8,
    },
    buildings: [
      { type: 'steelmill', gx: 2, gz: 4, owner: 'ai' },
      { type: 'sawmill', gx: 4, gz: 5, owner: 'player' },
      { type: 'farm', gx: 6, gz: 9, owner: 'ai' },
      { type: 'mill', gx: 5, gz: 3, owner: 'ai' },
      { type: 'bakery', gx: 4, gz: 7, owner: 'ai' },
      { type: 'workshop', gx: 2, gz: 9, owner: 'player' },
      { type: 'factory', gx: 4, gz: 11, owner: 'ai' },
      { type: 'warehouse', gx: 2, gz: 13, owner: 'ai' },
      { type: 'market', gx: 9, gz: 4, owner: 'ai' },
      { type: 'shop', gx: 7, gz: 5, owner: 'ai' },
      { type: 'coffee', gx: 10, gz: 6, owner: 'player' },
      { type: 'market', gx: 11, gz: 5, owner: 'ai' },
      { type: 'shop', gx: 10, gz: 7, owner: 'ai' },
      { type: 'warehouse', gx: 12, gz: 9, owner: 'ai' },
      { type: 'bank', gx: 7, gz: 9, owner: 'ai' },
      { type: 'government', gx: 9, gz: 12, owner: 'ai' },
      { type: 'school', gx: 13, gz: 7, owner: 'ai' },
      { type: 'university', gx: 13, gz: 10, owner: 'ai' },
      { type: 'park', gx: 12, gz: 3, owner: 'ai' },
      { type: 'house_mid', gx: 2, gz: 1, owner: 'player' },
      { type: 'house', gx: 4, gz: 1, owner: 'player' },
      { type: 'house', gx: 6, gz: 3, owner: 'ai' },
      { type: 'house', gx: 9, gz: 6, owner: 'ai' },
      { type: 'house', gx: 12, gz: 4, owner: 'player' },
      { type: 'house', gx: 14, gz: 5, owner: 'ai' },
      { type: 'house', gx: 2, gz: 6, owner: 'player' },
      { type: 'house', gx: 4, gz: 9, owner: 'ai' },
      { type: 'house', gx: 10, gz: 9, owner: 'ai' },
      { type: 'house_high', gx: 12, gz: 11, owner: 'ai' },
      { type: 'house', gx: 11, gz: 7, owner: 'ai' },
      { type: 'house', gx: 7, gz: 13, owner: 'ai' },
    ],
  },
  {
    id: 'porttown',
    name: 'Porttown',
    tagline: 'Gerbang dagang pesisir',
    kind: 'trade',
    population: 70,
    description:
      'Pelabuhan, gudang, dan pusat distribusi. Porttown menghubungkan Greenfield dan Ironvale dengan dunia luar.',
    layout: makeLayout(
      [2, 7, 12],
      [4, 9, 13],
      porttownWater,
      {
        grass: '#7fae7b',
        grassAlt: '#74a370',
        dirt: '#b3a077',
        waterDeep: '#277a94',
        waterShallow: '#59b0c4',
        skyDay: '#a6dbe6',
        skyNight: '#0a1220',
        fog: '#d6e9ec',
        groundBase: '#567f5b',
      },
      37,
      [{ gx: 5, gz: 7 }, { gx: 6, gz: 7 }, { gx: 5, gz: 8 }, { gx: 6, gz: 8 }],
    ),
    priceBias: { fish: 0.78, goods: 0.9, tools: 0.92, bread: 1.05, wheat: 1.08, steel: 1.06 },
    stock: {
      wheat: 24, vegetable: 24, milk: 15, meat: 8, flour: 12, bread: 32,
      ore: 12, wood: 18, steel: 22, lumber: 22, tools: 9, goods: 30, fish: 58,
    },
    buildings: [
      { type: 'fishery', gx: 3, gz: 3, owner: 'player' },
      { type: 'fishery', gx: 6, gz: 3, owner: 'ai' },
      { type: 'warehouse', gx: 8, gz: 3, owner: 'player' },
      { type: 'warehouse', gx: 3, gz: 6, owner: 'ai' },
      { type: 'warehouse', gx: 8, gz: 11, owner: 'ai' },
      { type: 'mill', gx: 4, gz: 10, owner: 'ai' },
      { type: 'bakery', gx: 9, gz: 8, owner: 'ai' },
      { type: 'farm', gx: 10, gz: 4, owner: 'ai' },
      { type: 'house', gx: 2, gz: 7, owner: 'ai' },
      { type: 'house', gx: 11, gz: 11, owner: 'ai' },
      { type: 'market', gx: 5, gz: 5, owner: 'ai' },
      { type: 'shop', gx: 9, gz: 5, owner: 'ai' },
      { type: 'coffee', gx: 10, gz: 6, owner: 'player' },
      { type: 'market', gx: 11, gz: 5, owner: 'ai' },
      { type: 'shop', gx: 10, gz: 7, owner: 'ai' },
      { type: 'bank', gx: 8, gz: 7, owner: 'ai' },
      { type: 'government', gx: 6, gz: 10, owner: 'ai' },
      { type: 'school', gx: 7, gz: 9, owner: 'ai' },
      { type: 'park', gx: 10, gz: 10, owner: 'ai' },
      { type: 'house', gx: 1, gz: 3, owner: 'player' },
      { type: 'house', gx: 3, gz: 5, owner: 'ai' },
      { type: 'house', gx: 6, gz: 6, owner: 'player' },
      { type: 'house', gx: 8, gz: 5, owner: 'ai' },
      { type: 'house_mid', gx: 1, gz: 10, owner: 'player' },
      { type: 'house', gx: 3, gz: 11, owner: 'ai' },
      { type: 'house', gx: 6, gz: 12, owner: 'ai' },
      { type: 'house', gx: 11, gz: 6, owner: 'ai' },
      { type: 'house_high', gx: 13, gz: 7, owner: 'ai' },
    ],
  },
];

export const CITY_ORDER: CityId[] = ['greenfield', 'ironvale', 'porttown'];
