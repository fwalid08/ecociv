import type { Building, ProductId, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCTS } from '../data/products';
import { addStock } from '../entities/Factory';
import { debitCash, sellStock, staffFactor } from './helpers';

const POWERED_INDUSTRIAL_TYPES = new Set(['mill', 'bakery', 'sawmill', 'steelmill', 'workshop', 'factory']);

export function powerBoostForCity(city: WorldState['cities'][keyof WorldState['cities']]): number {
  const stations = Object.values(city.buildings).filter(
    (b) => b.type === 'power_substation' && b.progress >= 1 && staffFactor(b) > 0.2,
  ).length;
  return 1 + Math.min(0.3, stations * 0.12);
}

/**
 * Production: consumes inputs (paid to their owners), creates output owned by the
 * building's company. Input cost is booked as building expense; production value
 * is booked as building revenue (recognised when production is converted to stock).
 */
export function runProduction(world: WorldState, city: WorldState['cities'][keyof WorldState['cities']], dt: number): void {
  const dayFactor = dt / 24;
  const powerMult = powerBoostForCity(city);
  for (const b of Object.values(city.buildings)) {
    if (b.progress < 1) continue;
    const def = BUILDINGS[b.type];
    if (!def.recipe) continue;
    const owner = world.companies[b.ownerId];
    const staff = staffFactor(b);
    const target = owner ? owner.productionTarget : 1;
    const gridBoost = POWERED_INDUSTRIAL_TYPES.has(b.type) ? powerMult : 1;
    let factor = staff * target * gridBoost;

    if (factor <= 0.001) {
      b.utilization = b.utilization * 0.95;
      b.status = 'idle';
      // still pays a base operating cost
      const upkeep = def.opexDay * dayFactor * 0.35;
      b.expensesToday += upkeep;
      debitCash(world, city, b.ownerId, upkeep);
      continue;
    }

    // input availability check
    for (const [pid, need] of Object.entries(def.recipe.inputs) as Array<[ProductId, number]>) {
      const required = need * dt * factor;
      const available = city.stock[pid];
      if (available < required) factor = Math.min(factor, available / (need * dt));
    }
    factor = Math.max(0, Math.min(factor, 1.6));
    if (factor <= 0.0001) {
      b.utilization = b.utilization * 0.9;
      b.status = 'idle';
      continue;
    }

    let inputCost = 0;
    for (const [pid, need] of Object.entries(def.recipe.inputs) as Array<[ProductId, number]>) {
      const qty = need * dt * factor;
      const price = city.prices[pid];
      const sold = sellStock(world, city, pid, qty, price);
      inputCost += sold.value;
    }
    // pay for inputs from the producing company (the owners were credited above)
    if (inputCost > 0) {
      debitCash(world, city, b.ownerId, inputCost);
      // undo double counting of revenue/expense on buyers' books: debitCash booked expense
      b.expensesToday += inputCost;
    }

    let outputValue = 0;
    for (const [pid, rate] of Object.entries(def.recipe.outputs) as Array<[ProductId, number]>) {
      const qty = rate * dt * factor;
      if (qty <= 0) continue;
      addStock(city, pid, qty, b.ownerId);
      outputValue += qty * city.prices[pid];
      b.lastProduction[pid] = (b.lastProduction[pid] ?? 0) + qty;
    }
    b.outputToday += outputValue;
    b.revenueToday += outputValue;
    b.revenueTotal += outputValue;
    city.gdpToday += outputValue;
    b.utilization = b.utilization * 0.85 + factor * 0.15;
    b.status = factor > 0.1 ? 'operating' : 'idle';
    const op = def.opexDay * dayFactor;
    b.expensesToday += op;
    debitCash(world, city, b.ownerId, op);
    void PRODUCTS;
  }
}

export function productionCapacityPerDay(b: Building): Partial<Record<ProductId, number>> {
  const def = BUILDINGS[b.type];
  if (!def.recipe) return {};
  const factor = staffFactor(b);
  const out: Partial<Record<ProductId, number>> = {};
  for (const [pid, rate] of Object.entries(def.recipe.outputs) as Array<[ProductId, number]>) {
    out[pid] = rate * 24 * factor;
  }
  return out;
}
