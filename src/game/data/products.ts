import type { ProductDef, ProductId } from '../types';

export const PRODUCTS: Record<ProductId, ProductDef> = {
  wheat: {
    id: 'wheat', name: 'Gandum', short: 'Gandum', icon: '🌾', color: '#e0b84e', basePrice: 6,
    category: 'food', perCapita: 0.02, describedAs: 'Bahan baku roti dan tepung.',
  },
  vegetable: {
    id: 'vegetable', name: 'Sayuran', short: 'Sayur', icon: '🥬', color: '#7cc25a', basePrice: 9,
    category: 'food', perCapita: 0.2, describedAs: 'Kebutuhan pangan segar harian.',
  },
  milk: {
    id: 'milk', name: 'Susu', short: 'Susu', icon: '🥛', color: '#e8eef4', basePrice: 11,
    category: 'food', perCapita: 0.12, describedAs: 'Hasil peternakan untuk konsumsi rumah tangga.',
  },
  meat: {
    id: 'meat', name: 'Daging', short: 'Daging', icon: '🥩', color: '#c2645c', basePrice: 24,
    category: 'food', perCapita: 0.06, describedAs: 'Protein premium dari peternakan.',
  },
  flour: {
    id: 'flour', name: 'Tepung', short: 'Tepung', icon: '🌫️', color: '#e6ddc8', basePrice: 10,
    category: 'intermediate', perCapita: 0, describedAs: 'Gandum yang digiling, bahan roti.',
  },
  bread: {
    id: 'bread', name: 'Roti', short: 'Roti', icon: '🍞', color: '#c98b4b', basePrice: 20,
    category: 'food', perCapita: 0.35, describedAs: 'Makanan pokok penduduk kota.',
  },
  ore: {
    id: 'ore', name: 'Bijih Besi', short: 'Bijih', icon: '🪨', color: '#8b8578', basePrice: 12,
    category: 'raw', perCapita: 0, describedAs: 'Bahan mentah peleburan baja.',
  },
  wood: {
    id: 'wood', name: 'Kayu', short: 'Kayu', icon: '🪵', color: '#9a6f45', basePrice: 10,
    category: 'raw', perCapita: 0, describedAs: 'Kayu gelondongan dari hutan sekitar.',
  },
  steel: {
    id: 'steel', name: 'Baja', short: 'Baja', icon: '🔩', color: '#9aa7b4', basePrice: 60,
    category: 'intermediate', perCapita: 0, describedAs: 'Baja olahan untuk peralatan dan barang manufaktur.',
  },
  lumber: {
    id: 'lumber', name: 'Kayu Olahan', short: 'Kayu Olahan', icon: '🪚', color: '#c99b63', basePrice: 26,
    category: 'intermediate', perCapita: 0, describedAs: 'Papan dan balok untuk industri manufaktur.',
  },
  tools: {
    id: 'tools', name: 'Peralatan', short: 'Peralatan', icon: '🔧', color: '#6f8fa8', basePrice: 220,
    category: 'goods', perCapita: 0.004, describedAs: 'Peralatan kerja dan mesin kecil.',
  },
  goods: {
    id: 'goods', name: 'Barang Manufaktur', short: 'Manufaktur', icon: '📦', color: '#b07cc9', basePrice: 160,
    category: 'goods', perCapita: 0.06, describedAs: 'Barang konsumsi rumah tangga buatan pabrik.',
  },
  fish: {
    id: 'fish', name: 'Ikan', short: 'Ikan', icon: '🐟', color: '#6fb7d4', basePrice: 14,
    category: 'food', perCapita: 0.1, describedAs: 'Tangkapan segar dari dermaga Porttown.',
  },
};

export const PRODUCT_IDS = Object.keys(PRODUCTS) as ProductId[];
export const FOOD_PRODUCTS: ProductId[] = ['bread', 'vegetable', 'milk', 'meat', 'fish'];
export const GOODS_PRODUCTS: ProductId[] = ['goods', 'tools'];

export function emptyProductRecord<T>(factory: () => T): Record<ProductId, T> {
  const out = {} as Record<ProductId, T>;
  for (const id of PRODUCT_IDS) out[id] = factory();
  return out;
}

export function emptyProductNumbers(): Record<ProductId, number> {
  return emptyProductRecord(() => 0);
}
