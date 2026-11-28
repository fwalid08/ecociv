import type { BuildingDef, BuildingType } from '../types';

const pal = (wall: string, roof: string, trim: string) => ({ wall, roof, trim });

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  house: {
    type: 'house', name: 'Rumah Sederhana', desc: 'Hunian masyarakat bawah. Kapasitas 10 orang.',
    category: 'residential', cost: 9000, opexDay: 20, jobs: 0, housing: 10, size: 1, w: 1, d: 1, terrain: 'grass',
    icon: '🏠', palette: pal('#e7d9c3', '#a9553f', '#f2eee6'), constructionHours: 8, tier: 'low',
  },
  house_mid: {
    type: 'house_mid', name: 'Rumah Menengah', desc: 'Hunian masyarakat menengah dengan dua lantai. Kapasitas 22 orang.',
    category: 'residential', cost: 22000, opexDay: 45, jobs: 0, housing: 22, size: 2, w: 2, d: 1, terrain: 'grass',
    icon: '🏡', palette: pal('#efe0c8', '#8c5a45', '#f6ead8'), constructionHours: 14, tier: 'mid',
  },
  house_high: {
    type: 'house_high', name: 'Rumah Mewah', desc: 'Hunian masyarakat atas dengan taman dan kolam. Kapasitas 36 orang.',
    category: 'residential', cost: 52000, opexDay: 90, jobs: 0, housing: 36, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🏘️', palette: pal('#f4f1e9', '#5d6b74', '#d9dde0'), constructionHours: 22, tier: 'high',
  },
  school: {
    type: 'school', name: 'Sekolah', desc: 'Mendidik anak usia 6–17 tahun. Warga belajar di sini pada hari kerja.',
    category: 'civic', cost: 30000, opexDay: 180, jobs: 6, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🏫', palette: pal('#e6ddc8', '#8a5a44', '#f4ecdc'), constructionHours: 16,
  },
  university: {
    type: 'university', name: 'Universitas', desc: 'Pendidikan tinggi untuk warga dewasa muda. Meningkatkan upah dan peluang karier.',
    category: 'civic', cost: 85000, opexDay: 500, jobs: 12, housing: 0, size: 3, w: 3, d: 2, terrain: 'grass',
    icon: '🎓', palette: pal('#e9e3d5', '#4f5f7a', '#f5f1e7'), constructionHours: 26,
  },
  farm: {
    type: 'farm', name: 'Ladang', desc: 'Menanam gandum dan sayuran untuk kota.',
    category: 'agriculture', cost: 36000, opexDay: 120, jobs: 6, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🌾', palette: pal('#c9b183', '#8f6a45', '#d9c8a4'),
    constructionHours: 14,
    recipe: { inputs: {}, outputs: { wheat: 7, vegetable: 2.4 } },
  },
  ranch: {
    type: 'ranch', name: 'Peternakan', desc: 'Menghasilkan susu dan daging segar.',
    category: 'agriculture', cost: 32000, opexDay: 130, jobs: 5, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🐄', palette: pal('#d8c3a1', '#7a4b34', '#b9a382'),
    constructionHours: 14,
    recipe: { inputs: {}, outputs: { milk: 2, meat: 1.2 } },
  },
  mill: {
    type: 'mill', name: 'Penggilingan', desc: 'Menggiling gandum menjadi tepung.',
    category: 'industry', cost: 26000, opexDay: 90, jobs: 4, housing: 0, size: 1, terrain: 'grass',
    icon: '🌬️', palette: pal('#ded2bb', '#7c6a52', '#c4b394'),
    constructionHours: 12,
    recipe: { inputs: { wheat: 5 }, outputs: { flour: 4 } },
  },
  bakery: {
    type: 'bakery', name: 'Toko Roti', desc: 'Memanggang tepung menjadi roti.',
    category: 'industry', cost: 24000, opexDay: 110, jobs: 5, housing: 0, size: 1, terrain: 'grass',
    icon: '🍞', palette: pal('#e3c9a4', '#96563a', '#f0e2cc'),
    constructionHours: 10,
    recipe: { inputs: { flour: 4 }, outputs: { bread: 5 } },
  },
  sawmill: {
    type: 'sawmill', name: 'Penggergajian', desc: 'Mengolah kayu menjadi kayu olahan.',
    category: 'industry', cost: 26000, opexDay: 100, jobs: 5, housing: 0, size: 2, w: 2, d: 1, terrain: 'grass',
    icon: '🪚', palette: pal('#b49268', '#6a4d34', '#d3b58c'),
    constructionHours: 12,
    recipe: { inputs: { wood: 4 }, outputs: { lumber: 3.4 } },
  },
  steelmill: {
    type: 'steelmill', name: 'Peleburan Baja', desc: 'Melebur bijih besi menjadi baja.',
    category: 'industry', cost: 58000, opexDay: 300, jobs: 8, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🏭', palette: pal('#8d939c', '#5b616b', '#b6bdc7'),
    constructionHours: 20,
    recipe: { inputs: { ore: 4 }, outputs: { steel: 2 } },
  },
  workshop: {
    type: 'workshop', name: 'Bengkel Peralatan', desc: 'Merakit baja dan kayu menjadi peralatan.',
    category: 'industry', cost: 42000, opexDay: 180, jobs: 6, housing: 0, size: 1, terrain: 'grass',
    icon: '🔧', palette: pal('#a8a394', '#5f6459', '#c9c4b4'),
    constructionHours: 15,
    recipe: { inputs: { steel: 0.8, lumber: 0.6 }, outputs: { tools: 0.5 } },
  },
  factory: {
    type: 'factory', name: 'Pabrik Manufaktur', desc: 'Memproduksi barang konsumsi massal.',
    category: 'industry', cost: 50000, opexDay: 240, jobs: 8, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '⚙️', palette: pal('#b6ac9b', '#59606b', '#d7cdbb'),
    constructionHours: 18,
    recipe: { inputs: { steel: 1, lumber: 0.8 }, outputs: { goods: 0.9 } },
  },
  fishery: {
    type: 'fishery', name: 'Dermaga Ikan', desc: 'Menangkap ikan di perairan Porttown.',
    category: 'agriculture', cost: 28000, opexDay: 140, jobs: 4, housing: 0, size: 2, w: 2, d: 1, terrain: 'wateredge',
    icon: '🐟', palette: pal('#a9b7b9', '#4d6b72', '#d4dcdb'),
    constructionHours: 12,
    recipe: { inputs: {}, outputs: { fish: 3.5 } },
  },
  warehouse: {
    type: 'warehouse', name: 'Gudang', desc: 'Menambah kapasitas penyimpanan kota.',
    category: 'logistics', cost: 17000, opexDay: 70, jobs: 3, housing: 0, size: 2, w: 2, d: 1, terrain: 'grass',
    icon: '🏬', palette: pal('#a7b0b8', '#5d6a74', '#c6ced4'), constructionHours: 9,
  },
  market: {
    type: 'market', name: 'Pasar', desc: 'Pusat penjualan pangan dengan margin keuntungan.',
    category: 'commerce', cost: 22000, opexDay: 110, jobs: 5, housing: 0, size: 1, terrain: 'grass',
    icon: '🏪', palette: pal('#d8b48a', '#b0543c', '#f0dfc4'), constructionHours: 9,
  },
  shop: {
    type: 'shop', name: 'Toko', desc: 'Menjual barang konsumsi dan peralatan.',
    category: 'commerce', cost: 18000, opexDay: 90, jobs: 4, housing: 0, size: 1, w: 1, d: 1, terrain: 'grass',
    icon: '🛍️', palette: pal('#cdb8d8', '#6a4d7c', '#eee2f2'), constructionHours: 8,
  },
  coffee: {
    type: 'coffee', name: 'Kedai Kopi', desc: 'Kedai kecil yang muat di lahan sempit dan gang. Menyerap 3 pekerja.',
    category: 'commerce', cost: 14000, opexDay: 75, jobs: 3, housing: 0, size: 1, w: 1, d: 1, terrain: 'grass',
    icon: '☕', palette: pal('#e6d3b8', '#6f4a35', '#f5ead8'), constructionHours: 6,
  },
  bank: {
    type: 'bank', name: 'Bank', desc: 'Memberi pinjaman dan menyimpan dana kota.',
    category: 'civic', cost: 62000, opexDay: 260, jobs: 6, housing: 0, size: 2, w: 2, d: 1, terrain: 'grass',
    icon: '🏦', palette: pal('#d9d2c2', '#5f6d71', '#efe9db'), constructionHours: 16,
  },
  government: {
    type: 'government', name: 'Kantor Pemerintah', desc: 'Mengelola pajak dan anggaran kota.',
    category: 'civic', cost: 72000, opexDay: 350, jobs: 8, housing: 0, size: 3, w: 3, d: 2, cut: [[2, 0]], terrain: 'grass',
    icon: '🏛️', palette: pal('#e2dccb', '#7b8c86', '#f4efe2'), constructionHours: 20,
  },
  park: {
    type: 'park', name: 'Taman Kota', desc: 'Menambah kebahagiaan dan keindahan kota.',
    category: 'civic', cost: 6000, opexDay: 30, jobs: 0, housing: 0, size: 2, w: 2, d: 2, terrain: 'grass',
    icon: '🌳', palette: pal('#7fb069', '#5c8a4c', '#a3cf88'), constructionHours: 5,
  },
};

export const BUILDING_TYPES = Object.keys(BUILDINGS) as BuildingType[];

export const BUILDABLE_TYPES: BuildingType[] = [
  'house', 'house_mid', 'house_high', 'school', 'university', 'farm', 'ranch', 'mill', 'bakery', 'sawmill',
  'steelmill', 'workshop', 'factory', 'fishery', 'warehouse', 'market', 'shop', 'coffee',
  'bank', 'government', 'park',
];

export function isProductionBuilding(type: BuildingType): boolean {
  return Boolean(BUILDINGS[type].recipe);
}

export const HOUSE_TYPES: BuildingType[] = ['house', 'house_mid', 'house_high'];

export function isHouse(type: BuildingType): boolean {
  return type === 'house' || type === 'house_mid' || type === 'house_high';
}

export function isSchool(type: BuildingType): boolean {
  return type === 'school' || type === 'university';
}

export const HOUSE_CAPACITY = BUILDINGS.house.housing;
