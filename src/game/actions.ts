import type { BuildingType, CityId, CityPolicies, Company, ComplaintKind, ProductId, WorldState } from './types';
import { BUILDINGS, isHouse, isMunicipalOnly } from './data/buildings';
import { CAR_PRICE } from './data/socialConfig';
import { createBuilding, createCityVehicle, createCompany, findPlacement, sectorWage } from './entities/Factory';
import { placementError } from './world/grid';
import { createShipment } from './simulation/TradeSystem';
import { repayLoan, takeLoan } from './simulation/BankingSystem';
import {
  acceptTender, accommodateSingleComplaint, createHousingContract,
  fundSocialHousing, investInfrastructure, listHouseForSale, processComplaints,
  setTaxRate, subsidizeFood,
} from './simulation/GovernmentSystem';
import {
  decidePermit, isBuildingZoneAllowed, setCityPolicy, submitBuildingPermit,
  submitBusinessPermit, toggleCityRestrictedZone,
} from './simulation/permits';
import { educationWageBonus } from './simulation/socialRules';
import { logEvent } from './simulation/helpers';

function syncPlayerCitizenCash(world: WorldState): void {
  if (!world.player.citizenId) return;
  for (const c of Object.values(world.cities)) {
    const pc = c.citizens.find((x) => x.id === world.player.citizenId);
    if (pc) {
      pc.money = world.player.cash;
      return;
    }
  }
}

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
  const cost = def.cost;
  if (!city) return { ok: false, reason: 'Kota tidak ditemukan', cost };
  const err = placementError(city, gx, gz, def.terrain, type);
  if (err) return { ok: false, reason: err, cost };

  const zoneCheck = isBuildingZoneAllowed(city, type, gx, gz);
  if (!zoneCheck.allowed) {
    return { ok: false, reason: zoneCheck.reason ?? 'Wilayah dibatasi kebijakan tata ruang', cost };
  }

  if (world.player.mode === 'government') {
    if (city.budget < cost) return { ok: false, reason: 'Anggaran kota tidak cukup', cost };
    return { ok: true, reason: '', cost };
  }

  if (isMunicipalOnly(type)) {
    return { ok: false, reason: 'Bangunan layanan kota hanya dapat dibangun oleh Pemerintah Kota', cost };
  }

  const owner = world.player.activeCompanyId || world.player.companyId;
  const hasCompany = Boolean(owner && world.companies[owner]);
  if (!hasCompany && !isHouse(type)) {
    return { ok: false, reason: 'Dirikan perusahaan terlebih dahulu di panel Usaha', cost };
  }
  if (world.player.cash < cost) return { ok: false, reason: 'Dana pribadi pemain tidak cukup', cost };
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

  if (world.player.mode === 'government') {
    city.budget -= def.cost;
    world.player.xp += 2;
    world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
    const b = createBuilding(city, type, gx, gz, 'city', { progress: 0 });
    logEvent(world, `Proyek pemerintah ${b.name} dimulai di ${city.name} ($${def.cost.toLocaleString('id-ID')}).`, 'good');
    return { ok: true, message: `${b.name} mulai dibangun oleh pemerintah` };
  }

  const resolvedOwner =
    ownerId ?? (world.player.activeCompanyId || world.player.companyId || (isHouse(type) ? 'player-personal' : ''));
  const company = resolvedOwner && resolvedOwner !== 'player-personal' ? world.companies[resolvedOwner] : null;
  if (resolvedOwner !== 'player-personal' && !company) {
    return { ok: false, error: 'Dirikan perusahaan terlebih dahulu di panel Usaha' };
  }

  if (city.policies.buildingPermit === 'review') {
    submitBuildingPermit(world, city, {
      applicantName: company?.name ?? world.player.name,
      applicantId: world.player.citizenId ?? undefined,
      ownerId: resolvedOwner,
      buildingType: type,
      gx,
      gz,
    });
    return { ok: true, message: `Permohonan IMB ${def.name} dikirim ke Pemerintah Kota` };
  }

  world.player.cash -= def.cost;
  syncPlayerCitizenCash(world);
  world.player.xp += 2;
  world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
  const b = createBuilding(city, type, gx, gz, resolvedOwner, { progress: 0 });
  logEvent(world, `Pembangunan ${b.name} dimulai di ${city.name} (${def.cost.toLocaleString('id-ID')}).`, 'info');
  return { ok: true, message: `${b.name} mulai dibangun` };
}

export function buildAtCursor(world: WorldState, type: BuildingType, gx: number, gz: number): ActionResult {
  return buildBuilding(world, type, gx, gz);
}

export function createPlayerCompany(world: WorldState, name: string, sector: Company['sector']): ActionResult {
  if (world.player.mode === 'government') {
    return { ok: false, error: 'Mode pemerintahan tidak mendirikan perusahaan swasta.' };
  }
  const city = world.cities[world.activeCityId];
  const isFirst = !world.player.companyId;
  const cost = isFirst ? 3500 : 25000;
  const startCash = isFirst ? 1500 : 15000;
  if (world.player.cash < cost) {
    return { ok: false, error: `Butuh $${cost.toLocaleString('id-ID')} untuk mendirikan perusahaan` };
  }
  if (city.policies.businessPermit === 'review') {
    submitBusinessPermit(world, city, {
      applicantName: world.player.name,
      applicantId: world.player.citizenId ?? undefined,
      companyName: name.trim() || 'Perusahaan Baru',
      sector,
      capital: startCash,
    });
    return { ok: true, message: `Permohonan izin usaha ${name.trim() || 'Perusahaan Baru'} dikirim ke Pemerintah Kota` };
  }
  const id = `pco_${Date.now().toString(36)}`;
  world.player.cash -= cost;
  if (world.player.citizenId) {
    const pc = Object.values(world.cities).flatMap((c) => c.citizens).find((c) => c.id === world.player.citizenId);
    if (pc) pc.money = world.player.cash;
  }
  const co = createCompany(id, name.trim() || 'Perusahaan Baru', world.activeCityId, sector, true, startCash, '#f5b544');
  world.companies[id] = co;
  if (!world.player.companyId) world.player.companyId = id;
  world.player.activeCompanyId = id;
  world.player.xp += 5;
  world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
  logEvent(world, `Perusahaan baru ${co.name} didirikan di sektor ${sector}.`, 'good');
  return { ok: true, message: `${co.name} berdiri!` };
}

export function applyForJob(world: WorldState, buildingId: string): ActionResult {
  if (world.player.mode !== 'entrepreneur' || !world.player.citizenId) {
    return { ok: false, error: 'Karakter pekerja hanya tersedia di mode Pengusaha.' };
  }
  const city = world.cities[world.activeCityId];
  const citizen = city.citizens.find((c) => c.id === world.player.citizenId);
  if (!citizen) {
    return { ok: false, error: 'Karakter Anda berada di kota asal; pindah ke kota tersebut untuk bekerja.' };
  }
  const b = city.buildings[buildingId];
  if (!b || b.progress < 1) return { ok: false, error: 'Tempat kerja belum beroperasi.' };
  const def = BUILDINGS[b.type];
  if (!def.jobs) return { ok: false, error: 'Bangunan ini tidak membuka lowongan kerja.' };
  if (citizen.jobId === b.id) return { ok: false, error: 'Anda sudah bekerja di sini.' };
  if (b.workers.length >= def.jobs) return { ok: false, error: 'Lowongan di tempat ini sudah penuh.' };

  if (citizen.jobId && city.buildings[citizen.jobId]) {
    const prev = city.buildings[citizen.jobId];
    prev.workers = prev.workers.filter((id) => id !== citizen.id);
  }
  citizen.jobId = b.id;
  b.workers.push(citizen.id);
  citizen.wage = sectorWage(def.category) + educationWageBonus(citizen.education);
  logEvent(world, `${citizen.name} diterima bekerja di ${b.name} (upah $${citizen.wage}/hari).`, 'good');
  return { ok: true, message: `Bekerja di ${b.name}` };
}

export function quitJob(world: WorldState): ActionResult {
  if (!world.player.citizenId) return { ok: false, error: 'Tidak ada karakter aktif.' };
  for (const city of Object.values(world.cities)) {
    const citizen = city.citizens.find((c) => c.id === world.player.citizenId);
    if (!citizen) continue;
    if (!citizen.jobId) return { ok: false, error: 'Anda sedang tidak terikat pekerjaan.' };
    const b = city.buildings[citizen.jobId];
    if (b) b.workers = b.workers.filter((id) => id !== citizen.id);
    citizen.jobId = null;
    citizen.wage = 0;
    logEvent(world, `${citizen.name} mengundurkan diri dari pekerjaannya.`, 'info');
    return { ok: true, message: 'Berhenti dari pekerjaan' };
  }
  return { ok: false, error: 'Karakter tidak ditemukan.' };
}

export function acceptPublicTender(world: WorldState, contractId: string): ActionResult {
  const city = world.cities[world.activeCityId];
  const contractor =
    Object.values(world.companies).find((c) => c.isPlayer && c.sector === 'construction' && c.cityId === city.id) ??
    Object.values(world.companies).find((c) => c.isPlayer && c.sector === 'construction');
  if (!contractor) {
    return { ok: false, error: 'Anda butuh perusahaan sektor Kontraktor untuk mengambil tender pembangunan.' };
  }
  const res = acceptTender(world, city, contractId, contractor.id);
  if (!res.ok) return { ok: false, error: res.error };
  return { ok: true, message: `Tender diterima oleh ${contractor.name}` };
}

export function accommodateComplaintAction(world: WorldState, complaintId: string): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  if (!accommodateSingleComplaint(world, city, complaintId)) {
    return { ok: false, error: 'Anggaran kota tidak cukup atau keluhan sudah ditangani.' };
  }
  return { ok: true, message: 'Keluhan warga diakomodasi' };
}

export function openHousingTenderAction(world: WorldState, householdId: string): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  const ctr = createHousingContract(world, city, householdId, true);
  if (!ctr) return { ok: false, error: 'Tender untuk keluarga ini sudah terbuka atau anggaran kurang.' };
  return { ok: true, message: 'Tender rumah dibuka untuk mitra kontraktor' };
}

export function buyPersonalHome(world: WorldState, listingId: string): ActionResult {
  if (world.player.mode !== 'entrepreneur' || !world.player.citizenId) {
    return { ok: false, error: 'Pembelian rumah pribadi hanya tersedia di Mode Pengusaha.' };
  }
  const city = world.cities[world.activeCityId];
  const listing = city.housingListings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, error: 'Properti ini tidak lagi tersedia di pasar.' };
  const b = city.buildings[listing.buildingId];
  if (!b || !isHouse(b.type) || b.progress < 1) {
    return { ok: false, error: 'Bangunan hunian tidak valid.' };
  }
  if (world.player.cash < listing.price) {
    return { ok: false, error: `Kas pribadi kurang (butuh $${Math.round(listing.price).toLocaleString('id-ID')}).` };
  }

  let pc = null;
  for (const c of Object.values(world.cities)) {
    const found = c.citizens.find((x) => x.id === world.player.citizenId);
    if (found) { pc = found; break; }
  }
  if (!pc) return { ok: false, error: 'Karakter pemain tidak ditemukan.' };
  const household = world.households[pc.householdId];

  world.player.cash -= listing.price;
  syncPlayerCitizenCash(world);
  if (listing.sellerId === 'city') {
    city.budget += listing.price;
  } else if (listing.sellerId !== 'player-personal') {
    const seller = world.companies[listing.sellerId];
    if (seller) {
      seller.cash += listing.price;
      seller.revenueToday += listing.price;
      seller.revenueTotal += listing.price;
    }
  }

  city.housingListings = city.housingListings.filter((l) => l.id !== listingId);
  b.ownerId = 'player-personal';
  world.player.xp += 3;
  world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));

  const moveIn = pc.cityId === city.id && (!household || !household.ownsHome);
  if (moveIn && household) {
    household.homeId = b.id;
    household.ownsHome = true;
    b.householdId = household.id;
    for (const mid of household.memberIds) {
      const m = city.citizens.find((c) => c.id === mid);
      if (!m) continue;
      m.homeId = b.id;
      m.homeTenure = 'own';
      m.housingSatisfaction = Math.max(m.housingSatisfaction, 0.85);
    }
    for (const vid of household.vehicleIds) {
      const v = world.vehicles.find((veh) => veh.id === vid);
      if (v) v.homeBuildingId = b.id;
    }
    logEvent(world, `${world.player.name} membeli rumah tinggal pribadi ${b.name} di ${city.name}.`, 'good');
    return { ok: true, message: `${b.name} kini menjadi rumah pribadi Anda!` };
  }

  b.householdId = null;
  logEvent(world, `${world.player.name} membeli properti investasi ${b.name} di ${city.name}.`, 'good');
  return { ok: true, message: `${b.name} dibeli sebagai properti milik Anda` };
}

export function buyPersonalCar(world: WorldState): ActionResult {
  if (world.player.mode !== 'entrepreneur' || !world.player.citizenId) {
    return { ok: false, error: 'Pembelian kendaraan pribadi hanya tersedia di Mode Pengusaha.' };
  }
  let pc = null;
  let pcCity = null;
  for (const c of Object.values(world.cities)) {
    const found = c.citizens.find((x) => x.id === world.player.citizenId);
    if (found) { pc = found; pcCity = c; break; }
  }
  if (!pc || !pcCity) return { ok: false, error: 'Karakter pemain tidak ditemukan.' };
  if (pc.vehicleId) return { ok: false, error: 'Anda sudah memiliki mobil pribadi.' };
  if (!pc.homeId) return { ok: false, error: 'Anda harus memiliki atau menyewa rumah terlebih dahulu untuk garasi mobil.' };
  if (world.player.cash < CAR_PRICE) {
    return { ok: false, error: `Dana pribadi kurang (harga mobil $${CAR_PRICE.toLocaleString('id-ID')}).` };
  }

  world.player.cash -= CAR_PRICE;
  syncPlayerCitizenCash(world);
  const hh = world.households[pc.householdId];
  const car = createCityVehicle(
    pcCity.id,
    'car',
    hh?.id ?? pc.id,
    pc.homeId,
    `Mobil ${pc.name.split(' ')[0]}`,
    '#4374a8',
    CAR_PRICE,
    pc.id,
  );
  world.vehicles.push(car);
  if (hh && !hh.vehicleIds.includes(car.id)) hh.vehicleIds.push(car.id);
  pc.vehicleId = car.id;
  pc.commuteMode = 'car';
  world.player.xp += 2;
  world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
  logEvent(world, `${pc.name} membeli mobil pribadi (${car.plate}) seharga $${CAR_PRICE.toLocaleString('id-ID')}.`, 'good');
  return { ok: true, message: `Mobil pribadi ${car.plate} berhasil dibeli!` };
}

export function sellPersonalProperty(world: WorldState, buildingId: string): ActionResult {
  if (world.player.mode !== 'entrepreneur') {
    return { ok: false, error: 'Aksi ini khusus Mode Pengusaha.' };
  }
  for (const city of Object.values(world.cities)) {
    const b = city.buildings[buildingId];
    if (!b) continue;
    const owned = b.ownerId === 'player-personal' || Boolean(world.companies[b.ownerId]?.isPlayer);
    if (!owned) return { ok: false, error: 'Properti ini bukan milik Anda.' };
    if (!isHouse(b.type)) return { ok: false, error: 'Hanya properti hunian yang dapat ditawarkan ke pasar rumah.' };
    const listing = listHouseForSale(world, city, buildingId);
    if (!listing) return { ok: false, error: 'Properti masih dihuni atau belum selesai dibangun.' };
    return { ok: true, message: `${b.name} ditawarkan di pasar rumah ($${Math.round(listing.price).toLocaleString('id-ID')})` };
  }
  return { ok: false, error: 'Properti tidak ditemukan.' };
}

export function filePlayerComplaint(world: WorldState, kind: ComplaintKind, text: string): ActionResult {
  if (world.player.mode !== 'entrepreneur') {
    return { ok: false, error: 'Laporan warga hanya dikirim oleh warga di Mode Pengusaha.' };
  }
  const city = world.cities[world.activeCityId];
  const citizen = world.player.citizenId ? city.citizens.find((c) => c.id === world.player.citizenId) : null;
  if (!citizen) return { ok: false, error: 'Anda harus berada di kota asal karakter Anda untuk melapor.' };
  const day = Math.floor(world.time / 24) + 1;
  city.complaints.push({
    id: `cmp_${city.id}_${citizen.id}_${day}_${Math.random().toString(36).slice(2, 5)}`,
    cityId: city.id,
    citizenId: citizen.id,
    householdId: citizen.householdId,
    kind,
    text: text.trim() || `Keluhan ${kind} dari warga.`,
    day,
    status: 'open',
  });
  logEvent(world, `${citizen.name} mengirim laporan ${kind} ke Kantor Pemerintah ${city.name}.`, 'bad');
  return { ok: true, message: 'Keluhan terkirim ke Kantor Pemerintah' };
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
  if (amount < 100) return { ok: false, error: 'Kas perusahaan terlalu kecil (minimal sisa $5.000)' };
  company.cash -= amount;
  world.player.cash += amount;
  if (world.player.citizenId) {
    const pc = Object.values(world.cities).flatMap((c) => c.citizens).find((c) => c.id === world.player.citizenId);
    if (pc) pc.money = world.player.cash;
  }
  logEvent(world, `Penarikan kas ${company.name}: ${Math.round(amount).toLocaleString('id-ID')}.`, 'info');
  return { ok: true, message: 'Kas ditarik ke rekening pribadi' };
}

export function injectCapital(world: WorldState, companyId: string, amount: number): ActionResult {
  const company = world.companies[companyId];
  if (!company) return { ok: false, error: 'Perusahaan tidak ditemukan' };
  const sum = Math.min(world.player.cash, Math.max(0, amount));
  if (sum < 100) return { ok: false, error: 'Dana pribadi tidak cukup' };
  world.player.cash -= sum;
  if (world.player.citizenId) {
    const pc = Object.values(world.cities).flatMap((c) => c.citizens).find((c) => c.id === world.player.citizenId);
    if (pc) pc.money = world.player.cash;
  }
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
  if (world.player.mode === 'government') {
    return { ok: false, error: 'Mode pemerintahan tidak mengirim kargo bisnis swasta.' };
  }
  if (!world.player.activeCompanyId) {
    return { ok: false, error: 'Dirikan perusahaan terlebih dahulu sebelum mengirim kargo.' };
  }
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
  if (world.player.mode !== 'government') return;
  const city = world.cities[world.activeCityId];
  setTaxRate(city, kind, value);
}

export function applyFoodSubsidy(world: WorldState): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  if (!subsidizeFood(world, city)) return { ok: false, error: 'Anggaran kota tidak cukup (25.000)' };
  return { ok: true, message: 'Subsidi pangan disalurkan' };
}

export function respondToComplaints(world: WorldState): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  const open = city.complaints.filter((c) => c.status === 'open').length;
  if (open === 0) return { ok: false, error: 'Tidak ada keluhan warga yang terbuka' };
  const handled = processComplaints(world, city, true);
  if (handled === 0) return { ok: false, error: 'Anggaran kota tidak cukup untuk menanggapi keluhan' };
  return { ok: true, message: `${handled} keluhan warga ditindaklanjuti` };
}

export function fundHousing(world: WorldState): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  if (!fundSocialHousing(world, city)) {
    return { ok: false, error: 'Tidak ada keluarga tanpa rumah atau anggaran tidak cukup' };
  }
  return { ok: true, message: 'Kontrak rumah subsidi dibuka untuk kontraktor' };
}

export function listHouse(world: WorldState, buildingId: string): ActionResult {
  const city = world.cities[world.activeCityId];
  const listing = listHouseForSale(world, city, buildingId);
  if (!listing) return { ok: false, error: 'Rumah tidak bisa dijual (masih dihuni atau bukan hunian)' };
  return { ok: true, message: 'Rumah masuk pasar perumahan' };
}

export function applyInfrastructure(world: WorldState): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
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

export function updateCityPolicyAction(world: WorldState, patch: Partial<CityPolicies>): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  setCityPolicy(world, city, patch);
  return { ok: true, message: 'Kebijakan kota diperbarui' };
}

export function toggleRestrictedZoneAction(world: WorldState, zoneId: string): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  toggleCityRestrictedZone(world, city, zoneId);
  return { ok: true, message: 'Zonasi wilayah diperbarui' };
}

export function decidePermitAction(
  world: WorldState,
  permitId: string,
  decision: 'approve' | 'reject',
  note?: string,
): ActionResult {
  if (world.player.mode !== 'government') return { ok: false, error: 'Aksi ini khusus Mode Pemerintah.' };
  const city = world.cities[world.activeCityId];
  return decidePermit(world, city, permitId, decision, note);
}
