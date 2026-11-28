import type { CityState, ProductId, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCTS, PRODUCT_IDS } from '../data/products';
import {
  FOOD_ORDER, GOODS_ORDER, FOOD_PER_CAPITA_DAY, GOODS_PER_CAPITA_DAY,
  PRICE_DAMP, PRICE_ELASTICITY, PRICE_MAX_FACTOR, PRICE_MIN_FACTOR,
} from '../data/economyConfig';
import { clamp, sellStock } from './helpers';
import { addStock } from '../entities/Factory';

/** The valley sells surplus to buyers outside the map at a discount. */
const EXPORT_DISCOUNT = 0.85;
const EXPORT_RATE_PER_HOUR = 0.12;

/** Estimated daily demand for each product, from citizens + industry. */
export function estimateDemand(world: WorldState, city: CityState): Record<ProductId, number> {
  const demand = {} as Record<ProductId, number>;
  for (const pid of PRODUCT_IDS) demand[pid] = 0;

  // consumer demand (same normalized weights the consumption system uses)
  const foodWeight = FOOD_ORDER.reduce((sum, pid) => sum + PRODUCTS[pid].perCapita, 0) || 1;
  const goodsWeight = GOODS_ORDER.reduce((sum, pid) => sum + PRODUCTS[pid].perCapita, 0) || 1;
  for (const pid of FOOD_ORDER) {
    demand[pid] += city.population * FOOD_PER_CAPITA_DAY * (PRODUCTS[pid].perCapita / foodWeight);
  }
  for (const pid of GOODS_ORDER) {
    demand[pid] += city.population * GOODS_PER_CAPITA_DAY * (PRODUCTS[pid].perCapita / goodsWeight);
  }

  // industrial input demand
  for (const b of Object.values(city.buildings)) {
    if (b.progress < 1) continue;
    const recipe = BUILDINGS[b.type].recipe;
    if (!recipe) continue;
    const staff = BUILDINGS[b.type].jobs ? b.workers.length / BUILDINGS[b.type].jobs : 1;
    for (const [pid, rate] of Object.entries(recipe.inputs) as Array<[ProductId, number]>) {
      demand[pid] += rate * 24 * staff;
    }
  }
  return demand;
}

export function runMarket(world: WorldState, city: CityState, dt: number): void {
  const demand = estimateDemand(world, city);
  city.demand = demand;
  const dtDays = dt / 24;
  for (const pid of PRODUCT_IDS) {
    const base = PRODUCTS[pid].basePrice * (city.priceBias[pid] ?? 1);
    const stock = city.stock[pid];
    const d = demand[pid];
    // equilibrium stock target proportional to demand
    const targetStock = Math.max(8, d * 0.6);
    const buffer = Math.max(8, d * 0.6);
    const ratio = (targetStock + buffer) / (stock + buffer);
    const pressure = Math.pow(ratio, PRICE_ELASTICITY);
    const target = clamp(base * pressure, base * PRICE_MIN_FACTOR, base * PRICE_MAX_FACTOR);
    const cur = city.prices[pid];
    let next = cur + (target - cur) * (1 - Math.exp(-PRICE_DAMP * dt));
    // limit step to keep market stable
    const maxStep = cur * 0.02 + 0.01;
    next = clamp(next, cur - maxStep, cur + maxStep);
    city.prices[pid] = Math.max(0.5, Math.round(next * 100) / 100);
    const hist = city.priceHistory[pid];
    hist.push(city.prices[pid]);
    if (hist.length > 40) hist.shift();
    // spoilage when over capacity
    const cap = city.warehouseCapacity;
    if (stock > cap && city.stock[pid] > 0) {
      const over = stock - cap;
      const spoil = Math.min(over, over * 0.02 * dtDays * 24);
      city.stock[pid] -= spoil;
    }

    // external export market absorbs big surpluses so prices do not collapse
    const current = city.stock[pid];
    const exportFloor = Math.max(targetStock * 1.15, 18);
    if (current > exportFloor) {
      const excess = current - exportFloor;
      const qty = excess * EXPORT_RATE_PER_HOUR * dt;
      if (qty > 0.01) {
        sellStock(world, city, pid, qty, city.prices[pid] * EXPORT_DISCOUNT);
      }
    }

    // raw materials are imported from outside the valley by the city trade office
    if (pid === 'ore' || pid === 'wood') {
      const rawTarget = Math.max(36, d * 1.2);
      const missing = rawTarget - city.stock[pid];
      if (missing > 0) {
        const buy = Math.min(missing, 5 * dt);
        addStock(city, pid, buy, 'city');
      }
    }
  }
}
