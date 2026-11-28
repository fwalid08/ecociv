import type {
  BuildingType, CityState, HousingListing, PublicContract, WorldState,
} from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import { COMPLAINT_COST, HOUSE_PRICE_MARGIN, SOCIAL_HOUSE_DISCOUNT } from '../data/socialConfig';
import { addStock, createBuilding, createCompany, findPlacement } from '../entities/Factory';
import { logEvent } from './helpers';
import { generateDailyPermits } from './permits';

export function setTaxRate(city: CityState, kind: 'residential' | 'business', value: number): void {
  const v = Math.max(0, Math.min(0.4, value));
  if (kind === 'residential') city.taxRateResidential = v;
  else city.taxRateBusiness = v;
}

export function subsidizeFood(world: WorldState, city: CityState): boolean {
  const cost = 25000;
  if (city.budget < cost) return false;
  city.budget -= cost;
  addStock(city, 'bread', 45, 'city');
  addStock(city, 'vegetable', 25, 'city');
  city.subsidy += 3;
  city.foodSatisfaction = Math.min(1, city.foodSatisfaction + 0.08);
  logEvent(world, `Subsidi pangan ${city.name}: 70 unit bahan pangan diimpor.`, 'good');
  return true;
}

export function investInfrastructure(world: WorldState, city: CityState): boolean {
  const cost = 30000;
  if (city.budget < cost) return false;
  city.budget -= cost;
  city.satisfaction = Math.min(100, city.satisfaction + 4);
  city.subsidy += 5;
  for (const c of city.citizens) c.happiness = Math.min(100, c.happiness + 6);
  logEvent(world, `Infrastruktur ${city.name} diperbaiki. Warga lebih puas.`, 'good');
  return true;
}

/** Finds (or founds) a construction partner for public works in this city. */
export function contractorFor(world: WorldState, city: CityState): string {
  const existing = Object.values(world.companies).find(
    (c) => c.cityId === city.id && c.sector === 'construction',
  );
  if (existing) return existing.id;
  const id = `co-build-${city.id}`;
  const company = createCompany(
    id,
    `Pembangun ${city.name}`,
    city.id,
    'construction',
    false,
    55000 + Math.random() * 25000,
    '#c98a4a',
  );
  world.companies[id] = company;
  logEvent(world, `Kontraktor ${company.name} siap menjadi mitra pembangunan ${city.name}.`, 'good');
  return id;
}

function payContractor(world: WorldState, city: CityState, contractorId: string, amount: number): void {
  const contractor = world.companies[contractorId];
  if (!contractor) return;
  city.budget -= amount;
  contractor.cash += amount;
  contractor.revenueToday += amount;
  contractor.revenueTotal += amount;
}

function createOpenTender(
  world: WorldState,
  city: CityState,
  type: BuildingType,
  kind: PublicContract['kind'],
  budget: number,
  note: string,
  reservedHouseholdId?: string,
): PublicContract {
  const contract: PublicContract = {
    id: `ctr_${city.id}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    cityId: city.id,
    kind,
    contractorId: '',
    budget,
    status: 'open',
    day: Math.floor(world.time / 24) + 1,
    note,
    buildingType: type,
    targetHouseholdId: reservedHouseholdId ?? null,
    buildingId: null,
  };
  city.contracts.push(contract);
  if (city.contracts.length > 40) city.contracts.splice(0, city.contracts.length - 40);
  logEvent(
    world,
    `Tender proyek ${kind} dibuka di ${city.name}: ${note} (nilai $${Math.round(budget).toLocaleString('id-ID')}).`,
    'info',
  );
  return contract;
}

export function acceptTender(
  world: WorldState,
  city: CityState,
  contractId: string,
  companyId: string,
): { ok: boolean; error?: string } {
  const contract = city.contracts.find((c) => c.id === contractId);
  if (!contract || contract.status !== 'open') {
    return { ok: false, error: 'Tender sudah diambil atau tidak ditemukan.' };
  }
  const contractor = world.companies[companyId];
  if (!contractor || contractor.sector !== 'construction') {
    return { ok: false, error: 'Hanya perusahaan sektor Kontraktor yang dapat mengambil tender.' };
  }
  const type: BuildingType = contract.buildingType ?? (contract.kind === 'school' ? 'school' : contract.kind === 'jobs' ? 'workshop' : 'house');
  const pos = findPlacement(
    city,
    Math.floor(Math.random() * 12) + 2,
    Math.floor(Math.random() * 12) + 2,
    BUILDINGS[type].terrain,
    type,
  );
  if (!pos) return { ok: false, error: 'Tidak ada lahan kosong yang menghadap jalan di kota ini.' };
  if (city.budget < contract.budget) {
    return { ok: false, error: 'Anggaran kota belum mencukupi untuk mendanai tender ini.' };
  }

  city.budget -= contract.budget;
  const matCost = Math.round(contract.budget * 0.55);
  contractor.cash += contract.budget - matCost;
  contractor.revenueToday += contract.budget;
  contractor.revenueTotal += contract.budget;
  contractor.expensesToday += matCost;
  contractor.expensesTotal += matCost;
  contractor.profitToday = contractor.revenueToday - contractor.expensesToday;

  const building = createBuilding(city, type, pos.gx, pos.gz, companyId, { progress: 0 });
  if (contract.targetHouseholdId) building.reservedHouseholdId = contract.targetHouseholdId;

  contract.contractorId = companyId;
  contract.status = 'active';
  contract.buildingId = building.id;

  if (contractor.isPlayer) {
    world.player.xp += Math.max(2, contract.budget / 2500);
    world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
  }

  logEvent(
    world,
    `${contractor.name} memenangkan tender ${contract.note} di ${city.name} (+laba bersih $${Math.round(contract.budget - matCost).toLocaleString('id-ID')}).`,
    'good',
  );
  return { ok: true };
}

function createPublicBuilding(
  world: WorldState,
  city: CityState,
  type: BuildingType,
  contractorId: string,
  kind: PublicContract['kind'],
  budget: number,
  note: string,
  reservedHouseholdId?: string,
): PublicContract | null {
  const contract = createOpenTender(world, city, type, kind, budget, note, reservedHouseholdId);
  const res = acceptTender(world, city, contract.id, contractorId);
  if (!res.ok) {
    city.contracts = city.contracts.filter((c) => c.id !== contract.id);
    return null;
  }
  return contract;
}

export function createHousingContract(
  world: WorldState,
  city: CityState,
  householdId: string,
  leaveOpenForPlayer = false,
): PublicContract | null {
  const budget = Math.round(BUILDINGS.house.cost * Math.max(1.12, SOCIAL_HOUSE_DISCOUNT + 0.3));
  const household = world.households[householdId];
  const note = `Rumah subsidi untuk keluarga ${household?.familyName ?? 'warga'}`;
  if (leaveOpenForPlayer) {
    const already = city.contracts.some((c) => c.targetHouseholdId === householdId && c.status !== 'done');
    if (already) return null;
    return createOpenTender(world, city, 'house', 'housing', budget, note, householdId);
  }
  const contractorId = contractorFor(world, city);
  return createPublicBuilding(world, city, 'house', contractorId, 'housing', budget, note, householdId);
}

/** Makes sure every empty house appears on the city housing market. */
export function syncHousingListings(world: WorldState, city: CityState): void {
  const occupied = new Set(city.citizens.map((c) => c.homeId).filter((id): id is string => Boolean(id)));
  city.housingListings = city.housingListings.filter((l) => {
    const b = city.buildings[l.buildingId];
    return Boolean(b) && isHouse(b.type) && b.progress >= 1 && !occupied.has(l.buildingId);
  });
  const listed = new Set(city.housingListings.map((l) => l.buildingId));
  for (const b of Object.values(city.buildings)) {
    if (!isHouse(b.type) || b.progress < 1 || occupied.has(b.id) || listed.has(b.id)) continue;
    if (b.reservedHouseholdId) continue;
    const listing: HousingListing = {
      id: `hs_${b.id}`,
      cityId: city.id,
      buildingId: b.id,
      sellerId: b.ownerId,
      price: Math.round(BUILDINGS[b.type].cost * HOUSE_PRICE_MARGIN),
      reservedBy: null,
      listedDay: Math.floor(world.time / 24) + 1,
    };
    city.housingListings.push(listing);
    if (city.housingListings.length >= 24) break;
  }
}

export function listHouseForSale(world: WorldState, city: CityState, buildingId: string): HousingListing | null {
  const b = city.buildings[buildingId];
  if (!b || !isHouse(b.type) || b.progress < 1) return null;
  if (city.citizens.some((c) => c.homeId === buildingId)) return null;
  const existing = city.housingListings.find((l) => l.buildingId === buildingId);
  if (existing) return existing;
  const listing: HousingListing = {
    id: `hs_${b.id}`,
    cityId: city.id,
    buildingId,
    sellerId: b.ownerId,
    price: Math.round(BUILDINGS[b.type].cost * HOUSE_PRICE_MARGIN),
    reservedBy: null,
    listedDay: Math.floor(world.time / 24) + 1,
  };
  city.housingListings.push(listing);
  logEvent(world, `${b.name} di ${city.name} ditawarkan di pasar rumah (${Math.round(listing.price).toLocaleString('id-ID')}).`, 'info');
  return listing;
}

/** Hands a finished public/social house to the household that was waiting for it. */
export function allocateReservedHomes(world: WorldState, city: CityState): number {
  let allocated = 0;
  for (const b of Object.values(city.buildings)) {
    if (b.progress < 1 || !b.reservedHouseholdId) continue;
    const household = world.households[b.reservedHouseholdId];
    if (household) {
      const price = Math.round(BUILDINGS[b.type].cost * SOCIAL_HOUSE_DISCOUNT);
      household.savings = Math.max(0, household.savings - price * 0.25);
      household.homeId = b.id;
      household.ownsHome = true;
      b.householdId = household.id;
      for (const id of household.memberIds) {
        const member = city.citizens.find((c) => c.id === id);
        if (!member) continue;
        member.homeId = b.id;
        member.homeTenure = 'own';
        member.housingSatisfaction = Math.max(member.housingSatisfaction, 0.75);
      }
      for (const vid of household.vehicleIds) {
        const v = world.vehicles.find((veh) => veh.id === vid);
        if (v) v.homeBuildingId = b.id;
      }
      logEvent(world, `Rumah subsidi ${b.name} diserahkan kepada keluarga ${household.familyName}.`, 'good');
      allocated += 1;
    }
    b.reservedHouseholdId = null;
    for (const contract of city.contracts) {
      if (contract.status !== 'active') continue;
      if (contract.buildingId === b.id || (contract.kind === 'housing' && contract.contractorId === b.ownerId)) {
        contract.status = 'done';
      }
    }
    for (const complaint of city.complaints) {
      if (complaint.status !== 'addressed' || complaint.kind !== 'housing') continue;
      if (complaint.householdId === b.householdId) complaint.status = 'resolved';
    }
  }
  return allocated;
}

function hasPlayerContractor(world: WorldState): boolean {
  return Object.values(world.companies).some((c) => c.isPlayer && c.sector === 'construction');
}

function resolveComplaint(world: WorldState, city: CityState, complaint: CityState['complaints'][number]): boolean {
  const kind = complaint.kind;
  const cost = COMPLAINT_COST[kind] ?? 8000;
  if (city.budget < cost) return false;
  const contractorId = contractorFor(world, city);
  const leaveOpen = world.player.mode === 'government' || hasPlayerContractor(world);

  switch (kind) {
    case 'food':
      city.budget -= cost;
      addStock(city, 'bread', 40, 'city');
      addStock(city, 'vegetable', 22, 'city');
      addStock(city, 'fish', 8, 'city');
      city.subsidy += 1;
      city.foodSatisfaction = Math.min(1, city.foodSatisfaction + 0.06);
      return true;
    case 'goods':
      city.budget -= cost;
      addStock(city, 'goods', 22, 'city');
      addStock(city, 'tools', 8, 'city');
      city.goodsSatisfaction = Math.min(1, city.goodsSatisfaction + 0.06);
      return true;
    case 'housing':
      return createHousingContract(world, city, complaint.householdId, leaveOpen) !== null;
    case 'jobs':
      if (leaveOpen) {
        createOpenTender(world, city, 'workshop', 'jobs', Math.round(BUILDINGS.workshop.cost * 1.1), 'Balai kerja & bengkel mitra');
        return true;
      }
      return createPublicBuilding(world, city, 'workshop', contractorId, 'jobs', cost * 2, 'Balai kerja dan pelatihan') !== null;
    case 'school': {
      const hasSchool = Object.values(city.buildings).some((b) => b.type === 'school' && b.progress >= 1);
      if (!hasSchool) {
        if (leaveOpen) {
          createOpenTender(world, city, 'school', 'school', Math.round(BUILDINGS.school.cost * 1.05), 'Sekolah baru untuk warga');
          return true;
        }
        return createPublicBuilding(world, city, 'school', contractorId, 'school', Math.round(BUILDINGS.school.cost * 0.9), 'Sekolah baru untuk warga') !== null;
      }
      city.budget -= cost;
      for (const c of city.citizens) {
        if (c.age >= 6 && c.age < 18 && !c.schoolId) c.schoolId = Object.values(city.buildings).find((b) => b.type === 'school')?.id ?? null;
      }
      return true;
    }
    case 'safety': {
      const hasPolice = Object.values(city.buildings).some((b) => b.type === 'police' && b.progress >= 1);
      const hasFire = Object.values(city.buildings).some((b) => b.type === 'fire_station' && b.progress >= 1);
      if (!hasPolice || !hasFire) {
        const needed: BuildingType = !hasPolice ? 'police' : 'fire_station';
        const label = needed === 'police' ? 'Kantor Polisi baru' : 'Pos Pemadam Kebakaran baru';
        if (leaveOpen) {
          createOpenTender(world, city, needed, 'safety', Math.round(BUILDINGS[needed].cost * 1.05), label);
          return true;
        }
        return createPublicBuilding(world, city, needed, contractorId, 'safety', Math.round(BUILDINGS[needed].cost * 0.95), label) !== null;
      }
      city.budget -= cost;
      city.satisfaction = Math.min(100, city.satisfaction + 3);
      for (const c of city.citizens) c.happiness = Math.min(100, c.happiness + 4);
      return true;
    }
    default:
      return false;
  }
}

export function accommodateSingleComplaint(world: WorldState, city: CityState, complaintId: string): boolean {
  const complaint = city.complaints.find((c) => c.id === complaintId && c.status === 'open');
  if (!complaint) return false;
  const ok = resolveComplaint(world, city, complaint);
  if (!ok) return false;
  complaint.status = complaint.kind === 'housing' || complaint.kind === 'jobs' || complaint.kind === 'school' ? 'addressed' : 'resolved';
  complaint.addressedDay = Math.floor(world.time / 24) + 1;
  logEvent(world, `Pemerintah ${city.name} mengakomodasi keluhan ${complaint.kind} warga.`, 'good');
  return true;
}

/**
 * Responds to citizen complaints. Housing/school/jobs complaints create public
 * contracts for construction companies; consumable shortages are resolved with
 * direct procurement.
 */
export function processComplaints(world: WorldState, city: CityState, all = false): number {
  let handled = 0;
  const limit = all ? 999 : 4;
  for (const complaint of city.complaints) {
    if (handled >= limit) break;
    if (complaint.status !== 'open') continue;
    const kind = complaint.kind;
    const ok = resolveComplaint(world, city, complaint);
    if (!ok) continue;
    complaint.status = kind === 'housing' || kind === 'jobs' || kind === 'school' ? 'addressed' : 'resolved';
    complaint.addressedDay = Math.floor(world.time / 24) + 1;
    handled += 1;
  }
  if (handled > 0) {
    logEvent(world, `Pemerintah ${city.name} menindaklanjuti ${handled} keluhan warga.`, 'good');
  }
  return handled;
}

/** Runs every tick: finishes public works and hands over social housing. */
export function runGovernment(world: WorldState, city: CityState, _dt: number): void {
  allocateReservedHomes(world, city);
}

/** Runs once per day. */
export function runDailyGovernment(world: WorldState, city: CityState): void {
  syncHousingListings(world, city);
  const day = Math.floor(world.time / 24) + 1;

  // In entrepreneur mode, AI government proactively accommodates complaints and opens contractor tenders.
  // In government mode, the player reviews and accommodates complaints from the Government panel.
  if (world.player.mode !== 'government') {
    processComplaints(world, city);
  } else {
    generateDailyPermits(world, city);
  }

  // Assign open tenders older than 2 days to AI contractor so city growth does not stall
  const fallbackContractor = contractorFor(world, city);
  for (const contract of city.contracts) {
    if (contract.status === 'open' && day - contract.day >= 2) {
      acceptTender(world, city, contract.id, fallbackContractor);
    }
  }

  allocateReservedHomes(world, city);
  // close stale complaints and completed contracts
  for (const contract of city.contracts) {
    if (contract.status === 'active' && contract.buildingId) {
      const b = city.buildings[contract.buildingId];
      if (b && b.progress >= 1 && !b.reservedHouseholdId) contract.status = 'done';
    }
  }
  for (const complaint of city.complaints) {
    if (complaint.status === 'addressed' && complaint.addressedDay && day - complaint.addressedDay > 6) {
      complaint.status = 'resolved';
    }
  }
  if (city.complaints.length > 60) city.complaints.splice(0, city.complaints.length - 60);
}

export function fundSocialHousing(world: WorldState, city: CityState): boolean {
  const homeless = Object.values(world.households).find((h) => h.cityId === city.id && !h.homeId);
  if (!homeless) return false;
  return createHousingContract(world, city, homeless.id, world.player.mode === 'government' || hasPlayerContractor(world)) !== null;
}
