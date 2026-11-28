import type { CityId, CityState, ProductId, Shipment, WorldState } from '../types';
import { PRODUCTS, PRODUCT_IDS } from '../data/products';
import { tradeRoute } from '../data/economyConfig';
import { addStock, removeStock } from '../entities/Factory';
import { creditOwner, debitCash, logEvent } from './helpers';

export function runTrade(world: WorldState, _dt: number): void {
  for (const ship of world.shipments) {
    if (ship.status !== 'transit') continue;
    if (world.time < ship.arriveTime) continue;
    const dest = world.cities[ship.to];
    addStock(dest, ship.productId, ship.qty, ship.ownerId);
    ship.status = 'delivered';
    dest.tradeVolume += ship.qty * dest.prices[ship.productId];
    const price = Math.round(dest.prices[ship.productId] * 100) / 100;
    logEvent(
      world,
      `Pengiriman ${ship.qty.toFixed(0)} ${PRODUCTS[ship.productId].name} tiba di ${dest.name} (pasar ${price}).`,
      'good',
    );
  }
  world.shipments = world.shipments.filter(
    (s) => s.status === 'transit' || world.time - s.arriveTime < 1,
  );
}

export function createShipment(
  world: WorldState,
  from: CityId,
  to: CityId,
  productId: ProductId,
  qty: number,
  ownerId: string,
  payFrom: 'player' | 'company',
): { ok: boolean; error?: string; shipment?: Shipment } {
  if (from === to) return { ok: false, error: 'Kota asal dan tujuan harus berbeda' };
  const source = world.cities[from];
  const dest = world.cities[to];
  if (!source || !dest) return { ok: false, error: 'Kota tidak ditemukan' };
  const amount = Math.floor(qty);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Jumlah tidak valid' };
  if (source.stock[productId] < amount) return { ok: false, error: 'Stok kota asal tidak mencukupi' };
  const route = tradeRoute(from, to);
  const buyPrice = source.prices[productId];
  const unitCost = buyPrice + route.costPerUnit;
  const totalCost = unitCost * amount;
  const company = world.companies[ownerId];
  if (payFrom === 'player') {
    if (world.player.cash < totalCost) return { ok: false, error: 'Uang pemain tidak cukup' };
    world.player.cash -= totalCost;
  } else {
    if (!company || company.cash < totalCost) return { ok: false, error: 'Kas perusahaan tidak cukup' };
    company.cash -= totalCost;
    company.expensesToday += totalCost;
    company.expensesTotal += totalCost;
  }
  // pay the origin market owners
  const owners = source.ownedStock[productId] ?? {};
  const totalOwned = Object.values(owners).reduce((a, b) => a + b, 0) || 1;
  for (const key of Object.keys(owners)) {
    const take = (owners[key] / totalOwned) * amount;
    owners[key] = Math.max(0, owners[key] - take);
    creditOwner(world, source, key, take * buyPrice);
  }
  source.stock[productId] = Math.max(0, source.stock[productId] - amount);
  source.tradeVolume += amount * buyPrice;
  source.budget += route.costPerUnit * amount * 0.35;
  const shipment: Shipment = {
    id: `ship_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    productId,
    qty: amount,
    from,
    to,
    buyPrice,
    transportCost: route.costPerUnit * amount,
    totalCost,
    departTime: world.time,
    arriveTime: world.time + route.hours,
    status: 'transit',
    ownerId,
  };
  world.shipments.push(shipment);
  logEvent(
    world,
    `${amount} ${PRODUCTS[productId].name} dikirim ${source.name} → ${dest.name}, tiba dalam ${route.hours} jam.`,
    'info',
  );
  return { ok: true, shipment };
}

/** AI companies move surplus between cities so the economy lives on its own. */
export function runDailyAITrade(world: WorldState): void {
  const ids = Object.keys(world.cities) as CityId[];
  type Candidate = {
    from: CityState;
    to: CityState;
    pid: ProductId;
    qty: number;
    score: number;
  };
  const candidates: Candidate[] = [];
  for (const pid of PRODUCT_IDS) {
    for (const a of ids) {
      for (const b of ids) {
        if (a === b) continue;
        const ca = world.cities[a];
        const cb = world.cities[b];
        if (ca.stock[pid] < 35) continue;
        const route = tradeRoute(a, b);
        const spread = cb.prices[pid] - ca.prices[pid];
        if (spread <= route.costPerUnit * 1.6) continue;
        if (spread / Math.max(1, ca.prices[pid]) < 0.15) continue;
        const gap = Math.max(10, (cb.demand[pid] ?? 10) * 0.9 - cb.stock[pid]);
        const qty = Math.min(60, Math.floor(ca.stock[pid] * 0.25), Math.floor(gap));
        if (qty < 5) continue;
        candidates.push({ from: ca, to: cb, pid, qty, score: spread * qty - route.costPerUnit * qty });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  let moves = 0;
  const used = new Set<string>();
  for (const c of candidates) {
    if (moves >= 3) break;
    const key = `${c.from.id}:${c.to.id}:${c.pid}`;
    if (used.has(key)) continue;
    const route = tradeRoute(c.from.id, c.to.id);
    const ai = world.companies[`co-${c.from.id}`] ?? Object.values(world.companies).find((co) => !co.isPlayer);
    if (!ai) continue;
    const cost = c.qty * (c.from.prices[c.pid] + route.costPerUnit);
    if (ai.cash < cost * 2) continue;

    ai.cash -= cost;
    ai.expensesToday += cost;
    ai.expensesTotal += cost;
    const owners = c.from.ownedStock[c.pid] ?? {};
    const totalOwned = Object.values(owners).reduce((x, y) => x + y, 0) || 1;
    for (const owner of Object.keys(owners)) {
      const take = (owners[owner] / totalOwned) * c.qty;
      owners[owner] = Math.max(0, owners[owner] - take);
      creditOwner(world, c.from, owner, take * c.from.prices[c.pid]);
    }
    c.from.stock[c.pid] = Math.max(0, c.from.stock[c.pid] - c.qty);
    c.from.tradeVolume += c.qty * c.from.prices[c.pid];
    world.shipments.push({
      id: `aiship_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
      productId: c.pid,
      qty: c.qty,
      from: c.from.id,
      to: c.to.id,
      buyPrice: c.from.prices[c.pid],
      transportCost: route.costPerUnit * c.qty,
      totalCost: cost,
      departTime: world.time,
      arriveTime: world.time + route.hours,
      status: 'transit',
      ownerId: ai.id,
    });
    logEvent(
      world,
      `Korporasi ${c.from.name} mengirim ${c.qty} ${PRODUCTS[c.pid].name} ke ${c.to.name}.`,
      'info',
    );
    used.add(key);
    moves++;
  }
  void removeStock;
}
