import type {
  CityId, CityState, CityVehicle, Citizen, Company, EntrepreneurTier, Household, PlayMode, PlayerState, Sex, WorldState,
} from '../types';
import { BUILDINGS, isHouse } from './buildings';
import { PRODUCTS, PRODUCT_IDS } from './products';
import { CITY_PLANS } from './cities';
import { COMPANY_NAMES, randomFamilyName } from './names';
import {
  PLAYER_COMPANY_CASH, PLAYER_START_CASH, START_HOUR, DAY_HOURS,
} from './economyConfig';
import {
  AGE_DAYS_PER_YEAR, CAR_OWNERSHIP_CHANCE, CAR_PRICE,
} from './socialConfig';
import {
  addStock, createBuilding, createCitizen, createCity, createCityVehicle, createCompany,
  createHousehold, findPlacement, sectorWage,
} from '../entities/Factory';
import { educationForAge, educationRank, educationWageBonus, isWorkingAge } from '../simulation/socialRules';
import { mulberry32 } from '../world/grid';
import { generateWorldPlans } from '../world/layoutGenerator';
import { defaultCityPolicies, seedInitialGovernmentPermits } from '../simulation/permits';
import { syncHousingListings } from '../simulation/GovernmentSystem';

const CAR_COLORS = ['#c9533f', '#4f7fa8', '#5f9a6a', '#d8b34a', '#8a6aa8', '#c9c4b8', '#3f6a7c'];

function opposite(sex: Sex): Sex {
  return sex === 'male' ? 'female' : 'male';
}

export interface NewGameOptions {
  mode?: PlayMode;
  tier?: EntrepreneurTier;
  cityId?: CityId;
  companySector?: Company['sector'];
  layoutSeed?: number;
}

export function createInitialWorld(
  playerName = 'Wira Adhitama',
  companyName = 'Nordwind Holdings',
  opts: NewGameOptions = {},
): WorldState {
  const layoutSeed = opts.layoutSeed ?? Math.floor((Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0);
  const rand = mulberry32(layoutSeed ^ 0x9e3779b9);
  const plans = generateWorldPlans(CITY_PLANS, layoutSeed);
  const startTime = START_HOUR;
  const mode: PlayMode = opts.mode ?? 'entrepreneur';
  const tier: EntrepreneurTier = mode === 'government' ? 'tycoon' : (opts.tier ?? 'tycoon');
  const startCity: CityId = opts.cityId ?? 'greenfield';

  const startCash =
    mode === 'government'
      ? 0
      : tier === 'zero'
        ? 150
        : tier === 'starter'
          ? 65000
          : PLAYER_START_CASH;
  const startCoCash = tier === 'starter' ? 30000 : PLAYER_COMPANY_CASH;
  const hasStartCompany = mode === 'entrepreneur' && tier !== 'zero';

  const player: PlayerState = {
    name: playerName,
    mode,
    startTier: tier,
    citizenId: null,
    cityId: startCity,
    cash: startCash,
    companyId: hasStartCompany ? 'player-co' : '',
    activeCompanyId: hasStartCompany ? 'player-co' : '',
    xp: tier === 'tycoon' ? 20 : tier === 'starter' ? 5 : 0,
    level: tier === 'tycoon' ? 3 : 1,
    totalProfit: 0,
  };

  const companies: Record<string, Company> = {};
  if (hasStartCompany) {
    companies['player-co'] = createCompany(
      'player-co',
      companyName || 'Nordwind Holdings',
      startCity,
      opts.companySector ?? 'commerce',
      true,
      startCoCash,
      '#f5b544',
    );
  }

  const cities = {} as Record<CityId, CityState>;
  for (const plan of plans) {
    const city = createCity(plan);
    city.policies = defaultCityPolicies(mode);
    cities[plan.id] = city;
  }

  // AI companies and construction contractor partners per city
  const aiColors = ['#5fb6c9', '#cf7c6a', '#8ea9e0'];
  plans.forEach((plan, idx) => {
    const id = `co-${plan.id}`;
    companies[id] = createCompany(
      id,
      COMPANY_NAMES[plan.id][idx % COMPANY_NAMES[plan.id].length],
      plan.id,
      plan.kind === 'agriculture' ? 'agriculture' : plan.kind === 'industry' ? 'industry' : 'logistics',
      false,
      140000 + rand() * 60000,
      aiColors[idx % aiColors.length],
    );
    const buildId = `co-build-${plan.id}`;
    companies[buildId] = createCompany(
      buildId,
      `Kontraktor ${plan.name}`,
      plan.id,
      'construction',
      false,
      75000 + rand() * 25000,
      '#c98a4a',
    );
  });

  // Place initial buildings + stock ownership
  const playerOwnsInitialBuildings = mode === 'entrepreneur' && tier === 'tycoon';
  for (const plan of plans) {
    const city = cities[plan.id];
    const aiId = `co-${plan.id}`;
    for (const bp of plan.buildings) {
      const pos = findPlacement(city, bp.gx, bp.gz, BUILDINGS[bp.type].terrain, bp.type);
      if (!pos) continue;
      const publicBuilding =
        bp.type === 'government' ||
        bp.type === 'school' ||
        bp.type === 'university' ||
        bp.type === 'hospital' ||
        bp.type === 'police' ||
        bp.type === 'fire_station' ||
        bp.type === 'military' ||
        bp.type === 'park';
      const owner = publicBuilding
        ? 'city'
        : bp.owner === 'player' && playerOwnsInitialBuildings
          ? 'player-co'
          : aiId;
      createBuilding(city, bp.type, pos.gx, pos.gz, owner);
    }
    for (const pid of PRODUCT_IDS) {
      const total = city.stock[pid];
      if (total <= 0) continue;
      city.stock[pid] = 0;
      city.ownedStock[pid] = {};
      addStock(city, pid, total * 0.6, 'city');
      addStock(city, pid, total * (playerOwnsInitialBuildings ? 0.3 : 0.4), aiId);
      if (playerOwnsInitialBuildings) addStock(city, pid, total * 0.1, 'player-co');
    }
  }

  const households: Record<string, Household> = {};
  const vehicles: CityVehicle[] = [];

  // Families, homes, jobs and schools
  for (const plan of plans) {
    const city = cities[plan.id];
    const houses = Object.values(city.buildings)
      .filter((b) => isHouse(b.type) && b.progress >= 1)
      .sort((a, b) => a.id.localeCompare(b.id));
    const school = Object.values(city.buildings).find((b) => b.type === 'school' && b.progress >= 1);
    const university = Object.values(city.buildings).find((b) => b.type === 'university' && b.progress >= 1);
    const target = plan.population;
    let created = 0;
    const usedNames = new Set<string>();

    for (const house of houses) {
      if (created >= target) break;
      const capacity = BUILDINGS[house.type].housing;
      let familyName = randomFamilyName(rand);
      while (usedNames.has(familyName)) familyName = randomFamilyName(rand);
      usedNames.add(familyName);

      const household = createHousehold(city.id, familyName, 1);
      household.homeId = house.id;
      household.ownsHome = rand() > 0.4;
      household.savings = 1500 + rand() * 12000;
      households[household.id] = household;
      house.householdId = household.id;

      const adults: Citizen[] = [];
      const adultCount = capacity >= 10 ? (rand() > 0.22 ? 2 : 1) : 1;
      for (let i = 0; i < adultCount && created < target; i++) {
        const sex: Sex = i === 0 ? (rand() > 0.5 ? 'male' : 'female') : opposite(adults[0].sex);
        const age = 20 + Math.floor(rand() * 33);
        const citizen = createCitizen(city.id, rand, 1, {
          sex,
          age,
          familyName,
          householdId: household.id,
          homeId: house.id,
          birthDay: 1 - age * AGE_DAYS_PER_YEAR,
        });
        citizen.homeTenure = household.ownsHome ? 'own' : 'rent';
        citizen.housingSatisfaction = 0.7;
        city.citizens.push(citizen);
        household.memberIds.push(citizen.id);
        adults.push(citizen);
        created++;
      }

      if (adults.length === 2) {
        const [a, b] = adults;
        a.maritalStatus = 'married';
        b.maritalStatus = 'married';
        a.spouseId = b.id;
        b.spouseId = a.id;
      }

      const father = adults.find((a) => a.sex === 'male') ?? adults[0];
      const mother = adults.find((a) => a.sex === 'female') ?? adults[1];

      const maxChildren = Math.max(0, Math.min(capacity - adults.length, 3));
      const childCount = Math.floor(rand() * (maxChildren + 1));
      for (let i = 0; i < childCount && created < target; i++) {
        const sex: Sex = rand() > 0.5 ? 'female' : 'male';
        const age = Math.floor(rand() * 17);
        const fatherName = father?.name ?? `Tetua ${familyName}`;
        const citizen = createCitizen(city.id, rand, 1, {
          sex,
          age,
          familyName,
          fatherName,
          motherName: mother?.name,
          nasab: `${sex === 'male' ? 'bin' : 'binti'} ${fatherName}`,
          householdId: household.id,
          homeId: house.id,
          parentIds: adults.map((a) => a.id),
          birthDay: 1 - age * AGE_DAYS_PER_YEAR,
        });
        citizen.homeTenure = household.ownsHome ? 'own' : 'rent';
        citizen.housingSatisfaction = 0.7;
        city.citizens.push(citizen);
        household.memberIds.push(citizen.id);
        for (const adult of adults) adult.childrenIds.push(citizen.id);
        created++;
      }

      // Some houses host a second renter household.
      if (created < target && capacity - (adults.length + childCount) >= 1 && rand() > 0.55) {
        const renter = createHousehold(city.id, randomFamilyName(rand), 1);
        renter.homeId = house.id;
        renter.ownsHome = false;
        renter.savings = 400 + rand() * 3500;
        households[renter.id] = renter;
        const citizen = createCitizen(city.id, rand, 1, {
          age: 18 + Math.floor(rand() * 38),
          familyName: renter.familyName,
          householdId: renter.id,
          homeId: house.id,
        });
        citizen.homeTenure = 'rent';
        citizen.housingSatisfaction = 0.62;
        city.citizens.push(citizen);
        renter.memberIds.push(citizen.id);
        created++;
      }
    }

    // Overflow becomes homeless households with a housing complaint.
    while (created < target) {
      const familyName = randomFamilyName(rand);
      const household = createHousehold(city.id, familyName, 1);
      household.savings = 100 + rand() * 1200;
      households[household.id] = household;
      const citizen = createCitizen(city.id, rand, 1, {
        age: 18 + Math.floor(rand() * 40),
        familyName,
        householdId: household.id,
        homeId: null,
      });
      citizen.homeTenure = 'none';
      citizen.housingSatisfaction = 0.2;
      city.citizens.push(citizen);
      household.memberIds.push(citizen.id);
      created++;
    }

    // Spawn Player Character inside the starting city when in entrepreneur mode
    if (mode === 'entrepreneur' && plan.id === startCity) {
      const nameParts = playerName.trim().split(/\s+/);
      const pFamily = nameParts.length > 1 ? nameParts[nameParts.length - 1] : randomFamilyName(rand);
      const playerHouse = houses[0]?.id ?? null;
      const pHousehold = createHousehold(city.id, pFamily, 1);
      pHousehold.homeId = playerHouse;
      pHousehold.ownsHome = tier === 'tycoon';
      pHousehold.savings = tier === 'tycoon' ? 25000 : tier === 'starter' ? 8000 : 150;
      households[pHousehold.id] = pHousehold;
      const playerCitizen = createCitizen(city.id, rand, 1, {
        sex: 'male',
        age: tier === 'tycoon' ? 30 : tier === 'starter' ? 26 : 22,
        name: playerName.trim() || 'Wira Adhitama',
        familyName: pFamily,
        fatherName: `Hadi ${pFamily}`,
        nasab: `bin Hadi ${pFamily}`,
        householdId: pHousehold.id,
        homeId: playerHouse,
        education: tier === 'tycoon' ? 'university' : tier === 'starter' ? 'vocational' : 'secondary',
        birthDay: 1 - (tier === 'tycoon' ? 30 : tier === 'starter' ? 26 : 22) * AGE_DAYS_PER_YEAR,
        isPlayerCharacter: true,
      });
      playerCitizen.student = false;
      playerCitizen.money = startCash;
      playerCitizen.homeTenure = pHousehold.ownsHome ? 'own' : playerHouse ? 'rent' : 'none';
      playerCitizen.housingSatisfaction = playerHouse ? 0.72 : 0.25;
      pHousehold.memberIds.push(playerCitizen.id);
      city.citizens.unshift(playerCitizen);
      player.citizenId = playerCitizen.id;
    }

    city.population = city.citizens.length;

    // Jobs: educated adults first, but leave some unemployed.
    // Note: if tier === 'zero', leave the player's character unemployed at start so they actively apply for work!
    const candidates = city.citizens
      .filter((c) => isWorkingAge(c.age) && !c.student && !c.retired && !(c.isPlayerCharacter && tier === 'zero'))
      .sort((a, b) => educationRank(b.education) - educationRank(a.education) || a.money - b.money);
    let cursor = 0;
    for (const b of Object.values(city.buildings)) {
      const def = BUILDINGS[b.type];
      if (!def.jobs) continue;
      // Leave at least 2 slots open in starting city if player is starting with zero capital
      const maxInitialFill = tier === 'zero' && plan.id === startCity ? Math.max(1, def.jobs - 1) : def.jobs;
      for (let k = 0; k < maxInitialFill && cursor < candidates.length; k++) {
        const citizen = candidates[cursor++];
        citizen.jobId = b.id;
        citizen.wage = sectorWage(def.category) + educationWageBonus(citizen.education) + Math.round((rand() - 0.5) * 8);
        b.workers.push(citizen.id);
      }
      if (cursor >= candidates.length) break;
    }

    // Schooling and initial vehicles.
    for (const citizen of city.citizens) {
      if (citizen.isPlayerCharacter) continue;
      if (citizen.age >= 6 && citizen.age < 18) {
        citizen.student = true;
        citizen.schoolId = school?.id ?? null;
      } else if (citizen.age >= 18 && citizen.age < 23 && citizen.education === 'university') {
        citizen.student = true;
        citizen.schoolId = university?.id ?? school?.id ?? null;
      } else {
        citizen.student = false;
        citizen.schoolId = null;
      }
      if (!citizen.student) {
        citizen.education = citizen.education === 'none' ? educationForAge(citizen.age, rand) : citizen.education;
      }
    }

    for (const household of Object.values(households)) {
      if (household.cityId !== city.id || !household.homeId) continue;
      const members = household.memberIds
        .map((id) => city.citizens.find((c) => c.id === id))
        .filter((c): c is Citizen => Boolean(c));
      const driver = members.find((c) => c.jobId && !c.vehicleId && !c.student && !c.retired);
      if (!driver) continue;
      if (!driver.isPlayerCharacter && rand() > CAR_OWNERSHIP_CHANCE) continue;
      if (driver.isPlayerCharacter && tier !== 'tycoon') continue;
      if (household.savings < CAR_PRICE * 0.4) continue;
      const car = createCityVehicle(
        city.id,
        'car',
        household.id,
        household.homeId,
        `Mobil ${driver.name}`,
        CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)],
        CAR_PRICE,
        driver.id,
      );
      vehicles.push(car);
      household.vehicleIds.push(car.id);
      driver.vehicleId = car.id;
      driver.commuteMode = 'car';
      household.savings = Math.max(0, household.savings - CAR_PRICE * 0.35);
    }

    city.birthsToday = 0;
    city.deathsToday = 0;
    city.marriagesToday = 0;
    city.history = [{ day: 1, population: city.population, gdp: 0, satisfaction: city.satisfaction }];
  }

  // Public buses & service vans for every city.
  for (const plan of plans) {
    for (let i = 0; i < 2; i++) {
      vehicles.push(createCityVehicle(plan.id, 'bus', 'city', null, `Bus Kota ${plan.name} #${i + 1}`, '#2f7d8c', 0, null));
    }
  }

  const introMsg =
    mode === 'government'
      ? `Selamat datang Wali Kota ${playerName}. Tata kota modern diacak; atur kebijakan, perizinan warga & usaha.`
      : tier === 'zero'
        ? `${playerName} memulai hidup dari nol di ${cities[startCity].name}. Lamar pekerjaan dulu untuk mengumpulkan modal usaha!`
        : tier === 'starter'
          ? `${playerName} merintis usaha ${companyName} di ${cities[startCity].name} dengan modal awal.`
          : `Selamat datang di ECOCIV. Konglomerasi ${companyName} siap berekspansi di tiga kota.`;

  const world: WorldState = {
    version: 3,
    time: startTime,
    startTime,
    player,
    companies,
    households,
    vehicles,
    cities,
    shipments: [],
    loans: [],
    activeCityId: startCity,
    log: [
      { id: 'log-1', time: startTime, text: introMsg, kind: 'info' },
      { id: 'log-2', time: startTime, text: 'Tata letak kota modern dengan jalan tanah, aspal, rute kontainer & jalan layang aktif.', kind: 'good' },
    ],
    lastDay: 1,
    settings: { shadows: true, quality: 'high', cameraSpeed: 1 },
  };

  // make sure prices reflect local bias
  for (const city of Object.values(world.cities)) {
    for (const pid of PRODUCT_IDS) {
      const bias = city.priceBias[pid] ?? 1;
      city.prices[pid] = Math.round(PRODUCTS[pid].basePrice * bias * 100) / 100;
      city.priceHistory[pid] = [city.prices[pid]];
      city.openPrices[pid] = city.prices[pid];
    }
    syncHousingListings(world, city);
    if (mode === 'government') seedInitialGovernmentPermits(world, city);
  }

  return world;
}

export function gameDay(time: number): number {
  return Math.floor(time / DAY_HOURS) + 1;
}
