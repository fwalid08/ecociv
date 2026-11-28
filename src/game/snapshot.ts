import type {
  Building, BuildingType, Citizen, CityPolicies, CityVehicle, Company, Complaint, Household,
  HousingListing, Loan, OverpassSpec, PermitRequest, ProductId, PublicContract, Shipment, CityId, WorldState, CityState,
} from './types';
import { BUILDINGS } from './data/buildings';
import { PRODUCTS } from './data/products';
import { formatClock, formatDate, dayOf } from './engine/SimulationClock';
import { housingCapacity } from './simulation/PopulationSystem';

export interface CitySummary {
  id: CityId;
  name: string;
  tagline: string;
  kind: 'agriculture' | 'industry' | 'trade';
  population: number;
  satisfaction: number;
  budget: number;
  prices: Record<ProductId, number>;
  priceChange: Record<ProductId, number>;
  stock: Record<ProductId, number>;
  benchmark: ProductId[];
  buildingCount: number;
  openComplaints: number;
}

export interface CitySnapshot extends CitySummary {
  priceHistory: Record<ProductId, number[]>;
  employment: number;
  unemployment: number;
  foodSatisfaction: number;
  goodsSatisfaction: number;
  demand: Record<ProductId, number>;
  taxRateResidential: number;
  taxRateBusiness: number;
  taxIncomeToday: number;
  taxExpenseToday: number;
  warehouseCapacity: number;
  housingCapacity: number;
  jobsTotal: number;
  jobsFilled: number;
  buildings: Building[];
  citizens: Citizen[];
  complaints: Complaint[];
  housingListings: HousingListing[];
  contracts: PublicContract[];
  birthsToday: number;
  deathsToday: number;
  marriagesToday: number;
  history: CityState['history'];
  gdp: number;
  tradeVolume: number;
  policies: CityPolicies;
  permits: PermitRequest[];
  pendingPermits: number;
  layoutSeed: number;
  overpass: OverpassSpec | null;
  roadCounts: { dirt: number; asphalt: number; freight: number; overpass: number };
}

export interface CompanyView extends Company {
  staff: number;
  buildingCount: number;
  cityName: string;
}

export interface OwnedBuildingView {
  id: string;
  cityId: CityId;
  cityName: string;
  type: BuildingType;
  name: string;
  ownerId: string;
  ownerLabel: string;
  progress: number;
  profitToday: number;
  householdId: string | null;
  listed: boolean;
}

export interface GameSnapshot {
  time: number;
  day: number;
  clock: string;
  date: string;
  activeCityId: CityId;
  activeCity: CitySnapshot;
  cities: CitySummary[];
  player: WorldState['player'];
  playerCitizen: Citizen | null;
  companies: CompanyView[];
  households: Record<string, Household>;
  vehicles: CityVehicle[];
  shipments: Shipment[];
  loans: Loan[];
  log: WorldState['log'];
  speed: number;
  paused: boolean;
  fps: number;
  settings: WorldState['settings'];
  playerCompany: CompanyView | null;
  ownedBuildings: OwnedBuildingView[];
}

const BENCHMARK: ProductId[] = ['bread', 'wheat', 'steel', 'tools', 'goods', 'fish'];

export function jobsOf(city: CityState): { total: number; filled: number } {
  let total = 0;
  let filled = 0;
  for (const b of Object.values(city.buildings)) {
    const def = BUILDINGS[b.type];
    if (b.progress < 1) continue;
    total += def.jobs;
    filled += b.workers.length;
  }
  return { total, filled };
}

export function companiesView(world: WorldState): CompanyView[] {
  return Object.values(world.companies).map((c) => {
    let staff = 0;
    let buildingCount = 0;
    for (const city of Object.values(world.cities)) {
      for (const b of Object.values(city.buildings)) {
        if (b.ownerId !== c.id) continue;
        buildingCount++;
        staff += b.workers.length;
      }
    }
    return {
      ...c,
      staff,
      buildingCount,
      cityName: world.cities[c.cityId]?.name ?? c.cityId,
      profitToday: c.revenueToday - c.expensesToday,
    };
  });
}

export function buildCitySnapshot(world: WorldState, city: CityState): CitySnapshot {
  const priceChange = {} as Record<ProductId, number>;
  for (const pid of Object.keys(PRODUCTS) as ProductId[]) {
    const open = city.openPrices[pid] || city.prices[pid];
    priceChange[pid] = open > 0 ? (city.prices[pid] - open) / open : 0;
  }
  const jobs = jobsOf(city);
  const roadCounts = { dirt: 0, asphalt: 0, freight: 0, overpass: city.layout.overpass ? 1 : 0 };
  for (const gx of city.layout.roadsX) {
    const k = city.layout.roadsXKinds?.[gx] ?? 'asphalt';
    roadCounts[k] += 1;
  }
  for (const gz of city.layout.roadsZ) {
    const k = city.layout.roadsZKinds?.[gz] ?? 'asphalt';
    roadCounts[k] += 1;
  }
  const permits = (city.permits ?? []).map((p) => ({ ...p })).reverse();
  return {
    id: city.id,
    name: city.name,
    tagline: city.tagline,
    kind: city.kind,
    population: city.population,
    satisfaction: city.satisfaction,
    budget: city.budget,
    prices: { ...city.prices },
    priceChange,
    priceHistory: Object.fromEntries(
      (Object.keys(city.priceHistory) as ProductId[]).map((pid) => [pid, [...city.priceHistory[pid]]]),
    ) as Record<ProductId, number[]>,
    stock: { ...city.stock },
    benchmark: BENCHMARK,
    buildingCount: Object.keys(city.buildings).length,
    openComplaints: city.complaints.filter((c) => c.status === 'open').length,
    employment: city.employment,
    unemployment: city.unemployment,
    foodSatisfaction: city.foodSatisfaction,
    goodsSatisfaction: city.goodsSatisfaction,
    demand: { ...city.demand },
    taxRateResidential: city.taxRateResidential,
    taxRateBusiness: city.taxRateBusiness,
    taxIncomeToday: city.taxIncomeToday,
    taxExpenseToday: city.taxExpenseToday,
    warehouseCapacity: city.warehouseCapacity,
    housingCapacity: housingCapacity(city),
    jobsTotal: jobs.total,
    jobsFilled: jobs.filled,
    buildings: Object.values(city.buildings).map((b) => ({ ...b, workers: [...b.workers] })),
    citizens: city.citizens.map((c) => ({ ...c, parentIds: [...c.parentIds], childrenIds: [...c.childrenIds] })),
    complaints: city.complaints.map((c) => ({ ...c })).reverse(),
    housingListings: city.housingListings.map((l) => ({ ...l })),
    contracts: city.contracts.map((c) => ({ ...c })).reverse(),
    birthsToday: city.birthsToday,
    deathsToday: city.deathsToday,
    marriagesToday: city.marriagesToday,
    history: city.history.map((h) => ({ ...h })),
    gdp: city.gdpToday,
    tradeVolume: city.tradeVolume,
    policies: {
      ...(city.policies ?? {
        buildingPermit: 'auto',
        businessPermit: 'auto',
        identityPolicy: 'auto',
        immigrationPolicy: 'open',
        allowIndustrialNearHomes: true,
        restrictedZones: [],
      }),
      restrictedZones: [...(city.policies?.restrictedZones ?? [])],
    },
    permits,
    pendingPermits: permits.filter((p) => p.status === 'pending').length,
    layoutSeed: city.layout.seed,
    overpass: city.layout.overpass ? { ...city.layout.overpass } : null,
    roadCounts,
  };
}

export function buildSnapshot(world: WorldState, meta: { speed: number; paused: boolean; fps: number }): GameSnapshot {
  const active = world.cities[world.activeCityId];
  const cities = (Object.values(world.cities) as CityState[]).map((c) => {
    const change = {} as Record<ProductId, number>;
    for (const pid of Object.keys(PRODUCTS) as ProductId[]) {
      const open = c.openPrices[pid] || c.prices[pid];
      change[pid] = open > 0 ? (c.prices[pid] - open) / open : 0;
    }
    return {
      id: c.id,
      name: c.name,
      tagline: c.tagline,
      kind: c.kind,
      population: c.population,
      satisfaction: c.satisfaction,
      budget: c.budget,
      prices: { ...c.prices },
      priceChange: change,
      stock: { ...c.stock },
      benchmark: BENCHMARK,
      buildingCount: Object.keys(c.buildings).length,
      openComplaints: c.complaints.filter((cmp) => cmp.status === 'open').length,
    };
  });
  const playerCitizen = world.player.citizenId
    ? (Object.values(world.cities)
        .flatMap((c) => c.citizens)
        .find((c) => c.id === world.player.citizenId) ?? null)
    : null;
  const households: Record<string, Household> = {};
  for (const [hid, hh] of Object.entries(world.households)) {
    households[hid] = { ...hh, memberIds: [...hh.memberIds], vehicleIds: [...hh.vehicleIds] };
  }
  const companies = companiesView(world);
  const playerCompanyIds = new Set(companies.filter((c) => c.isPlayer).map((c) => c.id));
  const ownedBuildings: OwnedBuildingView[] = [];
  for (const city of Object.values(world.cities)) {
    const listedSet = new Set(city.housingListings.map((l) => l.buildingId));
    for (const b of Object.values(city.buildings)) {
      if (b.ownerId !== 'player-personal' && !playerCompanyIds.has(b.ownerId)) continue;
      const co = world.companies[b.ownerId];
      ownedBuildings.push({
        id: b.id,
        cityId: city.id,
        cityName: city.name,
        type: b.type,
        name: b.name,
        ownerId: b.ownerId,
        ownerLabel: b.ownerId === 'player-personal' ? 'Pribadi' : co?.name ?? 'Usaha Anda',
        progress: b.progress,
        profitToday: b.revenueToday - b.expensesToday,
        householdId: b.householdId ?? null,
        listed: listedSet.has(b.id),
      });
    }
  }
  return {
    time: world.time,
    day: dayOf(world.time),
    clock: formatClock(world.time),
    date: formatDate(world.time),
    activeCityId: world.activeCityId,
    activeCity: buildCitySnapshot(world, active),
    cities,
    player: { ...world.player },
    playerCitizen: playerCitizen ? { ...playerCitizen } : null,
    companies,
    households,
    vehicles: world.vehicles
      .filter((v) => v.cityId === world.activeCityId)
      .map((v) => ({ ...v, passengerIds: v.passengerIds ? [...v.passengerIds] : [] })),
    shipments: world.shipments.map((s) => ({ ...s })),
    loans: world.loans.map((l) => ({ ...l })),
    log: world.log.map((l) => ({ ...l })),
    speed: meta.speed,
    paused: meta.paused,
    fps: Math.round(meta.fps),
    settings: { ...world.settings },
    playerCompany: companies.find((c) => c.id === world.player.activeCompanyId) ?? null,
    ownedBuildings,
  };
}

export function buildingTypeLabel(type: BuildingType): string {
  return BUILDINGS[type].name;
}

export function isBuildingUnderConstruction(b: Building): boolean {
  return b.progress < 1;
}

export const PRODUCT_LIST = Object.values(PRODUCTS);
