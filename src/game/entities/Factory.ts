import type {
  Building, BuildingType, CityId, CityLayout, CityState, CityVehicle, Citizen, Company, Household, ProductId, Sex,
} from '../types';
import { BUILDINGS } from '../data/buildings';
import { PRODUCT_IDS, PRODUCTS, emptyProductNumbers } from '../data/products';
import {
  CITY_START_BUDGET, STORAGE_BASE, WAREHOUSE_CAPACITY,
  TAX_BASE_RESIDENTIAL, TAX_BASE_BUSINESS,
} from '../data/economyConfig';
import { buildGrid, isCellFree, mulberry32, placementError, stockRecord } from '../world/grid';
import { randomCitizenName, randomFamilyName } from '../data/names';
import { educationForAge, lifeStageOf } from '../simulation/socialRules';

let seq = 1;
export function uid(prefix: string): string {
  seq += 1;
  return `${prefix}_${Date.now().toString(36)}_${seq.toString(36)}`;
}

export function sectorWage(category: string): number {
  switch (category) {
    case 'agriculture': return 62;
    case 'industry': return 80;
    case 'commerce': return 68;
    case 'civic': return 72;
    case 'logistics': return 64;
    default: return 70;
  }
}

export function createBuilding(
  city: CityState,
  type: BuildingType,
  gx: number,
  gz: number,
  ownerId: string,
  opts: { progress?: number; name?: string } = {},
): Building {
  const def = BUILDINGS[type];
  const sameType = Object.values(city.buildings).filter((b) => b.type === type).length;
  let name = opts.name;
  if (!name) {
    if (type === 'government') name = 'Kantor Pemerintah Kota';
    else if (type === 'bank') name = 'Bank Kota';
    else if (type === 'market') name = `Pasar ${city.name}`;
    else name = `${def.name} ${sameType + 1}`;
  }
  const building: Building = {
    id: uid('b'),
    cityId: city.id,
    type,
    name,
    gx,
    gz,
    ownerId,
    progress: opts.progress ?? 1,
    workers: [],
    revenueToday: 0,
    expensesToday: 0,
    profitToday: 0,
    revenueTotal: 0,
    expensesTotal: 0,
    outputToday: 0,
    utilization: 0,
    status: (opts.progress ?? 1) >= 1 ? 'operating' : 'construction',
    priceAdjust: 0,
    lastProduction: {},
  };
  city.buildings[building.id] = building;
  if (type === 'warehouse') city.warehouseCapacity += WAREHOUSE_CAPACITY;
  return building;
}

/** Finds the nearest legal free cell to a preferred coordinate. */
export function findPlacement(
  city: CityState,
  gx: number,
  gz: number,
  terrain: 'grass' | 'wateredge' = 'grass',
  type: BuildingType = 'house',
): { gx: number; gz: number } | null {
  let best: { gx: number; gz: number } | null = null;
  let bestD = Infinity;
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      if (placementError(city, x, z, terrain, type) !== null) continue;
      const d = (x - gx) ** 2 + (z - gz) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { gx: x, gz: z };
      }
    }
  }
  return best;
}

export function addStock(city: CityState, product: ProductId, qty: number, ownerId: string): void {
  if (qty === 0) return;
  city.stock[product] += qty;
  const bucket = city.ownedStock[product];
  bucket[ownerId] = (bucket[ownerId] ?? 0) + qty;
  if (bucket[ownerId] < 0) bucket[ownerId] = 0;
}

/** Remove stock proportionally across owners; returns actually removed amount. */
export function removeStock(city: CityState, product: ProductId, qty: number): number {
  const available = city.stock[product];
  const take = Math.min(available, Math.max(0, qty));
  if (take <= 0) return 0;
  const owners = city.ownedStock[product];
  const total = available || 1;
  for (const key of Object.keys(owners)) {
    owners[key] = Math.max(0, owners[key] - (owners[key] / total) * take);
  }
  city.stock[product] = Math.max(0, available - take);
  if (city.stock[product] < 0.0001) city.stock[product] = 0;
  return take;
}

/** Remove stock from a specific owner when possible (trade purchases). */
export function removeOwnedStock(city: CityState, product: ProductId, qty: number, ownerId: string): number {
  const owners = city.ownedStock[product];
  const owned = owners[ownerId] ?? 0;
  const take = Math.min(owned, qty, city.stock[product]);
  if (take <= 0) return 0;
  owners[ownerId] = owned - take;
  city.stock[product] -= take;
  return take;
}

export function createCity(
  plan: {
    id: CityId;
    name: string;
    tagline: string;
    kind: 'agriculture' | 'industry' | 'trade';
    layout: CityLayout;
    priceBias: Record<string, number>;
    stock: Record<string, number>;
  },
): CityState {
  const rand = mulberry32(plan.layout.seed + 5);
  const stock = stockRecord(plan.stock as Partial<Record<ProductId, number>>);
  const ownedStock = {} as Record<ProductId, Record<string, number>>;
  for (const id of PRODUCT_IDS) ownedStock[id] = {};
  const prices = emptyProductNumbers();
  const priceHistory = {} as Record<ProductId, number[]>;
  for (const pid of PRODUCT_IDS) {
    const bias = plan.priceBias[pid] ?? 1;
    const p = PRODUCTS[pid].basePrice * bias * (0.96 + rand() * 0.08);
    prices[pid] = Math.round(p * 100) / 100;
    priceHistory[pid] = [prices[pid]];
  }
  const openPrices = { ...prices };
  return {
    id: plan.id,
    name: plan.name,
    tagline: plan.tagline,
    kind: plan.kind,
    population: 0,
    employment: 0,
    unemployment: 0,
    satisfaction: 72,
    foodSatisfaction: 0.85,
    goodsSatisfaction: 0.8,
    stock,
    ownedStock,
    prices,
    openPrices,
    priceHistory,
    demand: emptyProductNumbers(),
    buildings: {},
    citizens: [],
    budget: CITY_START_BUDGET,
    taxIncomeToday: 0,
    taxExpenseToday: 0,
    taxRateResidential: TAX_BASE_RESIDENTIAL,
    taxRateBusiness: TAX_BASE_BUSINESS,
    subsidy: 0,
    warehouseCapacity: STORAGE_BASE,
    history: [],
    layout: plan.layout,
    grid: buildGrid(plan.layout),
    gdpToday: 0,
    tradeVolume: 0,
    priceBias: plan.priceBias as Partial<Record<ProductId, number>>,
    complaints: [],
    housingListings: [],
    contracts: [],
    birthsToday: 0,
    deathsToday: 0,
    marriagesToday: 0,
    graveyard: 0,
    policies: {
      buildingPermit: 'auto',
      businessPermit: 'auto',
      identityPolicy: 'auto',
      immigrationPolicy: 'open',
      allowIndustrialNearHomes: true,
      restrictedZones: [],
    },
    permits: [],
  };
}

export function createCompany(
  id: string,
  name: string,
  cityId: CityId,
  sector: Company['sector'],
  isPlayer: boolean,
  cash: number,
  color: string,
): Company {
  return {
    id, name, cityId, sector, isPlayer,
    cash,
    revenueToday: 0,
    expensesToday: 0,
    profitToday: 0,
    revenueTotal: 0,
    expensesTotal: 0,
    priceAdjust: 0,
    productionTarget: 1,
    color,
  };
}

export interface CitizenOptions {
  sex?: Sex;
  age?: number;
  name?: string;
  familyName?: string;
  nasab?: string;
  fatherName?: string;
  motherName?: string;
  householdId?: string;
  homeId?: string | null;
  education?: Citizen['education'];
  parentIds?: string[];
  birthDay?: number;
  isPlayerCharacter?: boolean;
  idVerified?: boolean;
}

export function createCitizen(
  cityId: CityId,
  rand: () => number,
  day: number,
  opts: CitizenOptions = {},
): Citizen {
  const sex: Sex = opts.sex ?? (rand() > 0.5 ? 'female' : 'male');
  const age = opts.age ?? Math.floor(6 + Math.pow(rand(), 0.8) * 62);
  const familyName = opts.familyName ?? randomFamilyName(rand);
  const education = opts.education ?? educationForAge(age, rand);
  const adult = age >= 18;
  const student = age >= 6 && age < 23 && education !== 'none';
  const retired = age >= 60;
  const fatherName = opts.fatherName ?? `Tetua ${familyName}`;
  const nasab = opts.nasab ?? `${sex === 'male' ? 'bin' : 'binti'} ${fatherName}`;
  const id = uid('c');
  const idVerified = opts.idVerified ?? age >= 17;
  const code = cityId === 'greenfield' ? 'GF' : cityId === 'ironvale' ? 'IV' : 'PT';
  return {
    id,
    name: opts.name ?? randomCitizenName(rand, sex, familyName),
    familyName,
    nasab,
    fatherName,
    motherName: opts.motherName,
    sex,
    age,
    lifeStage: lifeStageOf(age),
    cityId,
    householdId: opts.householdId ?? '',
    homeId: opts.homeId ?? null,
    homeTenure: 'none',
    jobId: null,
    schoolId: null,
    education,
    student,
    retired,
    maritalStatus: 'single',
    spouseId: null,
    courtingPartnerId: null,
    courtingDays: 0,
    parentIds: opts.parentIds ? [...opts.parentIds] : [],
    childrenIds: [],
    birthDay: opts.birthDay ?? day - age * 3,
    lifespan: 64 + Math.floor(rand() * 24),
    wage: adult && !retired ? 70 : 0,
    money: adult ? 120 + rand() * 260 : 0,
    vehicleId: null,
    commuteMode: 'walk',
    purpose: 'home',
    destinationId: null,
    travelReason: 'Beristirahat di rumah',
    travelUntil: 0,
    activity: 'home',
    happiness: 65 + rand() * 20,
    foodSatisfaction: 0.8,
    goodsSatisfaction: 0.7,
    housingSatisfaction: 0.5,
    unhappyDays: 0,
    arrivalDay: day,
    pregnancyDueDay: null,
    lastComplaintDay: -999,
    isPlayerCharacter: opts.isPlayerCharacter ?? false,
    idVerified,
    idNumber: idVerified ? `KTP-${code}-${id.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase()}` : undefined,
  };
}

export function createHousehold(cityId: CityId, familyName: string, day: number): Household {
  return {
    id: uid('hh'),
    cityId,
    familyName,
    memberIds: [],
    homeId: null,
    ownsHome: false,
    savings: 0,
    vehicleIds: [],
    foundedDay: day,
  };
}

export function createCityVehicle(
  cityId: CityId,
  kind: CityVehicle['kind'],
  ownerId: string,
  homeBuildingId: string | null,
  label: string,
  color: string,
  value: number,
  driverCitizenId: string | null = null,
): CityVehicle {
  const plateTag = kind === 'bus' ? 'BUS' : kind === 'truck' ? 'TRK' : kind === 'van' ? 'VAN' : 'CAR';
  return {
    id: uid('veh'),
    cityId,
    kind,
    ownerId,
    homeBuildingId,
    driverCitizenId,
    purpose: kind === 'bus' ? 'transit' : 'parked',
    destinationBuildingId: homeBuildingId,
    passengerIds: [],
    statusLabel: kind === 'bus' ? 'Melayani rute bus kota' : 'Terparkir di rumah',
    color,
    plate: `EC ${Math.floor(1000 + Math.random() * 9000)} ${plateTag}`,
    label,
    value,
    trips: 0,
    fuel: 1,
  };
}

export function isCellOccupied(city: CityState, gx: number, gz: number): boolean {
  return !isCellFree(city, gx, gz);
}

export function syncBuildingsCapacity(city: CityState): void {
  let cap = STORAGE_BASE;
  for (const b of Object.values(city.buildings)) {
    if (b.type === 'warehouse' && b.progress >= 1) cap += WAREHOUSE_CAPACITY;
  }
  city.warehouseCapacity = cap;
}
