import type { CityState, ProductId, WorldState } from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import { FOOD_ORDER, GOODS_ORDER, FOOD_PER_CAPITA_DAY, GOODS_PER_CAPITA_DAY, RETAIL_MARGIN, GOV_SERVICE_COST_PER_CAPITA, HOUSING_RENT_PER_RESIDENT } from '../data/economyConfig';
import { PRODUCTS } from '../data/products';
import { debitCash, clamp, creditOwner, damp, sellStock, staffFactor, logEvent } from './helpers';

function payRetail(world: WorldState, city: CityState, kind: 'food' | 'goods', amount: number): void {
  const peers = Object.values(city.buildings).filter(
    (b) => b.type === (kind === 'food' ? 'market' : 'shop') && b.progress >= 1,
  );
  if (!peers.length || amount <= 0) return;
  const weights = peers.map((b) => Math.max(0.15, staffFactor(b)));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  peers.forEach((b, i) => {
    const share = (weights[i] / total) * amount;
    b.revenueToday += share;
    b.revenueTotal += share;
    creditOwner(world, city, b.ownerId, share);
  });
}

function spendCitizens(city: CityState, amount: number): number {
  if (amount <= 0) return 0;
  const payers = city.citizens.filter((c) => c.money > 0 && !c.isPlayerCharacter);
  const pool = payers.reduce((a, c) => a + c.money, 0);
  if (pool <= 0) return 0;
  const ratio = Math.min(1, amount / pool);
  let collected = 0;
  for (const c of payers) {
    const pay = c.money * ratio;
    c.money -= pay;
    collected += pay;
  }
  return collected;
}

function consumeCategory(
  world: WorldState,
  city: CityState,
  products: ProductId[],
  totalPerCapita: number,
  dt: number,
  kind: 'food' | 'goods',
): number {
  const desiredPerProduct: Array<{ pid: ProductId; qty: number }> = [];
  const weightSum = products.reduce((sum, pid) => sum + PRODUCTS[pid].perCapita, 0) || 1;
  const dayShare = dt / 24;
  for (const pid of products) {
    const qty = city.population * totalPerCapita * (PRODUCTS[pid].perCapita / weightSum) * dayShare;
    if (qty > 0) desiredPerProduct.push({ pid, qty });
  }
  const estCost = desiredPerProduct.reduce((sum, d) => sum + d.qty * city.prices[d.pid], 0);
  if (estCost <= 0) return 0.8;
  const payers = city.citizens.filter((c) => c.money > 0 && !c.isPlayerCharacter);
  const pool = payers.reduce((a, c) => a + c.money, 0);
  const budgetScale = clamp(pool / estCost, 0, 1);
  let boughtUnits = 0;
  let desiredUnits = 0;
  let cost = 0;
  for (const d of desiredPerProduct) {
    desiredUnits += d.qty;
    const want = d.qty * budgetScale;
    if (want <= 0) continue;
    const sold = sellStock(world, city, d.pid, want, city.prices[d.pid]);
    boughtUnits += sold.qty;
    cost += sold.value;
  }
  if (cost > 0) {
    const margin = cost * RETAIL_MARGIN;
    const paid = spendCitizens(city, cost + margin);
    payRetail(world, city, kind, Math.min(margin, paid * 0.35));
    // retail value added is part of local GDP
    city.gdpToday += Math.max(0, paid - cost) + cost;
  }
  return desiredUnits > 0 ? clamp(boughtUnits / desiredUnits, 0, 1) : 0;
}

export function runEconomy(world: WorldState, city: CityState, dt: number): void {
  const dayShare = dt / 24;
  // payroll + non-production upkeep
  const citizenById = new Map(city.citizens.map((c) => [c.id, c]));
  for (const b of Object.values(city.buildings)) {
    if (b.progress < 1) continue;
    const def = BUILDINGS[b.type];
    let payroll = 0;
    for (const wid of b.workers) {
      const worker = citizenById.get(wid);
      if (!worker) continue;
      // Player character gains an active career/performance multiplier with XP level
      const mult = worker.isPlayerCharacter ? 1 + (world.player.level - 1) * 0.25 : 1;
      const pay = worker.wage * mult * dayShare;
      if (worker.isPlayerCharacter) {
        world.player.cash += pay;
        world.player.xp += pay / 45;
        world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
        worker.money = world.player.cash;
      } else {
        worker.money += pay;
      }
      payroll += pay;
    }
    if (payroll > 0) {
      debitCash(world, city, b.ownerId, payroll);
      b.expensesToday += payroll;
    }
    if (!def.recipe) {
      const upkeep = def.opexDay * dayShare;
      b.expensesToday += upkeep;
      debitCash(world, city, b.ownerId, upkeep);
    }
    if (def.recipe) b.profitToday = b.revenueToday - b.expensesToday;
  }

  // consumption -> stock changes + market satisfaction
  const foodSat = consumeCategory(world, city, FOOD_ORDER, FOOD_PER_CAPITA_DAY, dt, 'food');
  const goodsSat = consumeCategory(world, city, GOODS_ORDER, GOODS_PER_CAPITA_DAY, dt, 'goods');
  city.foodSatisfaction = damp(city.foodSatisfaction, foodSat, 0.4, dt);
  city.goodsSatisfaction = damp(city.goodsSatisfaction, goodsSat, 0.3, dt);
}

/** Runs once per game day at midnight. */
export function runDailyEconomy(world: WorldState, city: CityState): void {
  const day = Math.floor(world.time / 24) + 1;

  // residential tax
  let taxCollected = 0;
  for (const c of city.citizens) {
    if (!c.jobId || c.money <= 0) continue;
    const tax = c.wage * city.taxRateResidential;
    const pay = Math.min(c.money, tax);
    c.money -= pay;
    if (c.isPlayerCharacter) {
      world.player.cash = Math.max(0, world.player.cash - pay);
      c.money = world.player.cash;
    }
    taxCollected += pay;
  }
  // business tax on owned buildings
  for (const company of Object.values(world.companies)) {
    const owns = Object.values(city.buildings).some((b) => b.ownerId === company.id);
    if (!owns) continue;
    const profit = company.revenueToday - company.expensesToday;
    if (profit > 0) {
      const tax = profit * city.taxRateBusiness;
      company.cash -= tax;
      company.expensesToday += tax;
      taxCollected += tax;
    }
  }
  city.budget += taxCollected;
  city.taxIncomeToday = taxCollected;

  // basic public services cost
  const serviceCost = city.population * GOV_SERVICE_COST_PER_CAPITA;
  city.budget -= serviceCost;
  city.taxExpenseToday = serviceCost;

  // housing rent to owners (owner-occupied homes are not charged)
  for (const b of Object.values(city.buildings)) {
    if (!isHouse(b.type) || b.progress < 1) continue;
    const tenants = city.citizens.filter((c) => c.homeId === b.id && c.homeTenure === 'rent' && c.money > 0);
    if (!tenants.length) continue;
    const tierMult =
      b.type === 'house_high' ? 2.8 : b.type === 'apartment' ? 1.55 : b.type === 'house_mid' ? 1.8 : 1;
    const rent = tenants.length * HOUSING_RENT_PER_RESIDENT * tierMult;
    const pool = tenants.reduce((a, c) => a + c.money, 0) || 1;
    for (const c of tenants) c.money -= Math.min(c.money, (c.money / pool) * rent);
    creditOwner(world, city, b.ownerId, rent);
    b.revenueToday += rent;
    b.revenueTotal += rent;
    city.gdpToday += rent;
  }

  // government subsidy decay
  city.subsidy = Math.max(0, city.subsidy - 1);
  if (city.budget < 0) {
    logEvent(world, `Anggaran ${city.name} defisit. Layanan publik menurun.`, 'bad');
  }

  // reset daily counters
  for (const b of Object.values(city.buildings)) {
    b.revenueToday = 0;
    b.expensesToday = 0;
    b.profitToday = 0;
    b.outputToday = 0;
    b.lastProduction = {};
  }
  city.gdpToday = 0;
  city.foodSatisfaction = clamp(city.foodSatisfaction, 0, 1);

  void day;
}
