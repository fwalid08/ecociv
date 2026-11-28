import type { BuildingType, CityId, Company, ProductId, WorldState } from './types';
import { BUILDINGS } from './data/buildings';
import { createBuilding, createCompany, findPlacement } from './entities/Factory';
import { placementError } from './world/grid';
import { createShipment } from './simulation/TradeSystem';
import { repayLoan, takeLoan } from './simulation/BankingSystem';
import { investInfrastructure, setTaxRate, subsidizeFood, processComplaints, fundSocialHousing, listHouseForSale } from './simulation/GovernmentSystem';
import { logEvent } from './simulation/helpers';

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
}

export function canBuild(
  world: WorldState,
  cityId: CityId,
  type: BuildingType,
  gx: number,
  gz: number,
): { ok: boolean; reason: string; cost: number } {
  const city = world.cities[cityId];
  const def = BUILDINGS[type];
  const err = placementError(city, gx, gz, def.terrain, type);
  const cost = def.cost;
  if (!city) return { ok: false, reason: 'Kota tidak ditemukan', cost };
  if (err) return { ok: false, reason: err, cost };
  if (world.player.cash < cost) return { ok: false, reason: 'Dana pemain tidak cukup', cost };
  return { ok: true, reason: '', cost };
}

export function buildBuilding(
  world: WorldState,
  type: BuildingType,
  gx: number,
  gz: number,
  ownerId?: string,
): ActionResult {
  const city = world.cities[world.activeCityId];
  const def = BUILDINGS[type];
  const check = canBuild(world, city.id, type, gx, gz);
  if (!check.ok) return { ok: false, error: check.reason };
  const owner = ownerId ?? world.player.activeCompanyId ?? world.player.companyId;
  const company = world.companies[owner];
  if (!company) return { ok: false, error: 'Perusahaan tidak ditemukan' };
  world.player.cash -= def.cost;
  world.player.xp += 2;
  const b = createBuilding(city, type, gx, gz, owner, { progress: 0 });
  logEvent(world, `Pembangunan ${b.name} dimulai di ${city.name} (${def.cost.toLocaleString('id-ID')}).`, 'info');
  return { ok: true, message: `${b.name} mulai dibangun` };
}

export function buildAtCursor(world: WorldState, type: BuildingType, gx: number, gz: number): ActionResult {
  return buildBuilding(world, type, gx, gz);
}

export function createPlayerCompany(world: WorldState, name: string, sector: Company['sector']): ActionResult {
  const cost = 25000;
  if (world.player.cash < cost) return { ok: false, error: 'Butuh 25.000 untuk mendirikan perusahaan' };
  const id = `pco_${Date.now().toString(36)}`;
  world.player.cash -= cost;
  const co = createCompany(id, name.trim() || 'Perusahaan Baru', world.activeCityId, sector, true, 15000, '#7dd3a0');
  world.companies[id] = co;
  world.player.activeCompanyId = id;
  logEvent(world, `Perusahaan baru ${co.name} didirikan (${sector}).`, 'good');
  return { ok: true, message: `${co.name} berdiri` };
}

export function setActiveCompany(world: WorldState, id: string): void {
  if (world.companies[id]) world.player.activeCompanyId = id;
}

export function setCompanyPricing(world: WorldState, id: string, priceAdjust: number): void {
  const co = world.companies[id];
  if (!co) return;
  co.priceAdjust = Math.max(-0.2, Math.min(0.3, priceAdjust));
}

export function setCompanyProduction(world: WorldState, id: string, target: number): void {
  const co = world.companies[id];
  if (!co) return;
  co.productionTarget = Math.max(0.5, Math.min(1.5, target));
}

export function withdrawDividend(world: WorldState, companyId: string): ActionResult {
  const company = world.companies[companyId];
  if (!company) return { ok: false, error: 'Perusahaan tidak ditemukan' };
  if (!company.isPlayer) return { ok: false, error: 'Bukan perusahaan pemain' };
  const amount = Math.min(company.cash, Math.max(0, company.cash - 5000));
  if (amount < 100) return { ok: false, error: 'Kas perusahaan terlalu kecil' };
  company.cash -= amount;
  world.player.cash += amount;
  logEvent(world, `Penarikan kas ${company.name}: ${Math.round(amount).toLocaleString('id-ID')}.`, 'info');
  return { ok: true, message: 'Kas ditarik ke rekening pribadi' };
}

export function injectCapital(world: WorldState, companyId: string, amount: number): ActionResult {
  const company = world.companies[companyId];
  if (!company) return { ok: false, error: 'Perusahaan tidak ditemukan' };
  const sum = Math.min(world.player.cash, Math.max(0, amount));
  if (sum < 100) return { ok: false, error: 'Dana tidak cukup' };
  world.player.cash -= sum;
  company.cash += sum;
  return { ok: true, message: 'Modal disuntikkan' };
}

export function createPlayerShipment(
  world: WorldState,
  from: CityId,
  to: CityId,
  product: ProductId,
  qty: number,
): ActionResult {
  const res = createShipment(world, from, to, product, qty, world.player.activeCompanyId, 'player');
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, message: 'Pengiriman berangkat' };
}

export function takePlayerLoan(world: WorldState, amount: number): ActionResult {
  const hasBank = Object.values(world.cities[world.activeCityId].buildings).some(
    (b) => b.type === 'bank' && b.progress >= 1,
  );
  if (!hasBank) return { ok: false, error: 'Butuh bank aktif di kota ini' };
  if (world.loans.length >= 3) return { ok: false, error: 'Maksimal 3 pinjaman aktif' };
  takeLoan(world, amount);
  return { ok: true, message: 'Pinjaman cair' };
}

export function repayPlayerLoan(world: WorldState, loanId: string): ActionResult {
  if (!repayLoan(world, loanId)) return { ok: false, error: 'Dana tidak cukup untuk melunasi' };
  return { ok: true, message: 'Pinjaman lunas' };
}

export function changeTax(world: WorldState, kind: 'residential' | 'business', value: number): void {
  const city = world.cities[world.activeCityId];
  setTaxRate(city, kind, value);
}

export function applyFoodSubsidy(world: WorldState): ActionResult {
  const city = world.cities[world.activeCityId];
  if (!subsidizeFood(world, city)) return { ok: false, error: 'Anggaran kota tidak cukup (25.000)' };
  return { ok: true, message: 'Subsidi pangan disalurkan' };
}

export function respondToComplaints(world: WorldState): ActionResult {
  const city = world.cities[world.activeCityId];
  const open = city.complaints.filter((c) => c.status === 'open').length;
  if (open === 0) return { ok: false, error: 'Tidak ada keluhan warga yang terbuka' };
  const handled = processComplaints(world, city, true);
  if (handled === 0) return { ok: false, error: 'Anggaran kota tidak cukup untuk menanggapi keluhan' };
  return { ok: true, message: `${handled} keluhan warga ditindaklanjuti` };
}

export function fundHousing(world: WorldState): ActionResult {
  const city = world.cities[world.activeCityId];
  if (!fundSocialHousing(world, city)) {
    return { ok: false, error: 'Tidak ada keluarga tanpa rumah atau anggaran tidak cukup' };
  }
  return { ok: true, message: 'Kontrak rumah subsidi diberikan ke kontraktor' };
}

export function listHouse(world: WorldState, buildingId: string): ActionResult {
  const city = world.cities[world.activeCityId];
  const listing = listHouseForSale(world, city, buildingId);
  if (!listing) return { ok: false, error: 'Rumah tidak bisa dijual (masih dihuni atau bukan hunian)' };
  return { ok: true, message: 'Rumah masuk pasar perumahan' };
}

export function applyInfrastructure(world: WorldState): ActionResult {
  const city = world.cities[world.activeCityId];
  if (!investInfrastructure(world, city)) return { ok: false, error: 'Anggaran kota tidak cukup (30.000)' };
  return { ok: true, message: 'Infrastruktur diperbaiki' };
}

export function quickPlace(world: WorldState, type: BuildingType): ActionResult {
  const city = world.cities[world.activeCityId];
  const pos = findPlacement(city, Math.floor(Math.random() * 14) + 1, Math.floor(Math.random() * 14) + 1, BUILDINGS[type].terrain, type);
  if (!pos) return { ok: false, error: 'Tidak ada lahan kosong' };
  return buildBuilding(world, type, pos.gx, pos.gz);
}
