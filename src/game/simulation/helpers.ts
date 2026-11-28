import type { Building, CityState, Company, ProductId, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCT_IDS } from '../data/products';
import { removeStock } from '../entities/Factory';

export function getCompany(world: WorldState, id: string): Company | null {
  return world.companies[id] ?? null;
}

export function ownerCash(world: WorldState, city: CityState, ownerId: string): number {
  if (ownerId === 'city') return city.budget;
  if (ownerId === 'player-personal') return world.player.cash;
  return world.companies[ownerId]?.cash ?? 0;
}

function syncPersonalCitizenCash(world: WorldState): void {
  if (!world.player.citizenId) return;
  for (const c of Object.values(world.cities)) {
    const pc = c.citizens.find((x) => x.id === world.player.citizenId);
    if (pc) {
      pc.money = world.player.cash;
      return;
    }
  }
}

export function creditOwner(world: WorldState, city: CityState, ownerId: string, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  if (ownerId === 'city') {
    city.budget += amount;
    return;
  }
  if (ownerId === 'player-personal') {
    world.player.cash += amount;
    world.player.totalProfit += amount;
    syncPersonalCitizenCash(world);
    return;
  }
  const company = world.companies[ownerId];
  if (!company) return;
  company.cash += amount;
  company.revenueToday += amount;
  company.revenueTotal += amount;
}

export function debitCash(world: WorldState, city: CityState, ownerId: string, amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) return;
  if (ownerId === 'city') {
    city.budget -= amount;
    return;
  }
  if (ownerId === 'player-personal') {
    world.player.cash = Math.max(0, world.player.cash - amount);
    syncPersonalCitizenCash(world);
    return;
  }
  const company = world.companies[ownerId];
  if (!company) return;
  company.cash -= amount;
  company.expensesToday += amount;
  company.expensesTotal += amount;
}

export function staffFactor(b: Building): number {
  const def = BUILDINGS[b.type];
  if (!def.jobs) return 1;
  return Math.min(1, b.workers.length / def.jobs);
}

/**
 * Removes stock and pays each stock owner its share at the given price.
 * Returns removed quantity and total value.
 */
export function sellStock(
  world: WorldState,
  city: CityState,
  product: ProductId,
  qty: number,
  price: number,
): { qty: number; value: number } {
  const available = city.stock[product] ?? 0;
  const take = Math.min(available, Math.max(0, qty));
  if (take <= 0) return { qty: 0, value: 0 };
  const owners = city.ownedStock[product] ?? {};
  const totalOwned = Object.values(owners).reduce((a, b) => a + b, 0);
  let value = 0;
  if (totalOwned > 0.0001) {
    for (const key of Object.keys(owners)) {
      const shareQty = (owners[key] / totalOwned) * take;
      const factor = key === 'city' ? 1 : 1 + (world.companies[key]?.priceAdjust ?? 0);
      const paid = shareQty * price * factor;
      owners[key] = Math.max(0, owners[key] - shareQty);
      creditOwner(world, city, key, paid);
      value += paid;
    }
  } else {
    value = take * price;
    creditOwner(world, city, 'city', value);
  }
  removeStock(city, product, take);
  city.tradeVolume += value;
  return { qty: take, value };
}

export function logEvent(world: WorldState, text: string, kind: 'info' | 'good' | 'bad' = 'info'): void {
  world.log.unshift({ id: `log_${world.time.toFixed(2)}_${Math.random().toString(36).slice(2, 6)}`, time: world.time, text, kind });
  if (world.log.length > 60) world.log.length = 60;
}

export function cityProductsInStock(city: CityState, products: ProductId[]): number {
  return products.reduce((sum, p) => sum + city.stock[p], 0);
}

export function totalStock(city: CityState): number {
  return PRODUCT_IDS.reduce((sum, p) => sum + city.stock[p], 0);
}

export function retailBuildings(city: CityState, kind: 'food' | 'goods'): Building[] {
  const type = kind === 'food' ? 'market' : 'shop';
  return Object.values(city.buildings).filter(
    (b) => b.type === type && b.progress >= 1 && staffFactor(b) > 0,
  );
}

export function totalWages(city: CityState): number {
  const byId = new Map(city.citizens.map((c) => [c.id, c]));
  let total = 0;
  for (const b of Object.values(city.buildings)) {
    for (const wid of b.workers) {
      const worker = byId.get(wid);
      if (worker) total += worker.wage;
    }
  }
  return total;
}

export function ownerOfBuilding(world: WorldState, b: Building): Company | null {
  return world.companies[b.ownerId] ?? null;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}
