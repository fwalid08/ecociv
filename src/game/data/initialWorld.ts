import type {
  CityId, CityState, CityVehicle, Citizen, Company, Household, PlayerState, Sex, WorldState,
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

const CAR_COLORS = ['#c9533f', '#4f7fa8', '#5f9a6a', '#d8b34a', '#8a6aa8', '#c9c4b8', '#3f6a7c'];

function opposite(sex: Sex): Sex {
  return sex === 'male' ? 'female' : 'male';
}

export function createInitialWorld(playerName = 'Pemain', companyName = 'Nordwind Holdings'): WorldState {
  const rand = mulberry32(987654);
  const startTime = START_HOUR;

  const player: PlayerState = {
    name: playerName,
    cash: PLAYER_START_CASH,
    companyId: 'player-co',
    activeCompanyId: 'player-co',
    xp: 0,
    level: 1,
    totalProfit: 0,
  };

  const companies: Record<string, Company> = {
    'player-co': createCompany('player-co', companyName, 'greenfield', 'commerce', true, PLAYER_COMPANY_CASH, '#f5b544'),
  };

  const cities = {} as Record<CityId, CityState>;
  for (const plan of CITY_PLANS) {
    cities[plan.id] = createCity(plan);
  }

  // AI companies per city
  const aiColors = ['#5fb6c9', '#cf7c6a', '#8ea9e0'];
  CITY_PLANS.forEach((plan, idx) => {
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
  });

  // Place initial buildings + stock ownership
  for (const plan of CITY_PLANS) {
    const city = cities[plan.id];
    const aiId = `co-${plan.id}`;
    for (const bp of plan.buildings) {
      const pos = findPlacement(city, bp.gx, bp.gz, BUILDINGS[bp.type].terrain, bp.type);
      if (!pos) continue;
      const publicBuilding = bp.type === 'government' || bp.type === 'school' || bp.type === 'university';
      const owner = publicBuilding ? 'city' : bp.owner === 'player' ? 'player-co' : aiId;
      createBuilding(city, bp.type, pos.gx, pos.gz, owner);
    }
    for (const pid of PRODUCT_IDS) {
      const total = city.stock[pid];
      if (total <= 0) continue;
      city.stock[pid] = 0;
      city.ownedStock[pid] = {};
      addStock(city, pid, total * 0.6, 'city');
      addStock(city, pid, total * 0.3, aiId);
      addStock(city, pid, total * 0.1, 'player-co');
    }
  }

  const households: Record<string, Household> = {};
  const vehicles: CityVehicle[] = [];

  // Families, homes, jobs and schools
  for (const plan of CITY_PLANS) {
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

      const maxChildren = Math.max(0, Math.min(capacity - adults.length, 3));
      const childCount = Math.floor(rand() * (maxChildren + 1));
      for (let i = 0; i < childCount && created < target; i++) {
        const sex: Sex = rand() > 0.5 ? 'female' : 'male';
        const age = Math.floor(rand() * 17);
        const citizen = createCitizen(city.id, rand, 1, {
          sex,
          age,
          familyName,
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

    city.population = city.citizens.length;

    // Jobs: educated adults first, but leave some unemployed.
    const candidates = city.citizens
      .filter((c) => isWorkingAge(c.age) && !c.student && !c.retired)
      .sort((a, b) => educationRank(b.education) - educationRank(a.education) || a.money - b.money);
    let cursor = 0;
    for (const b of Object.values(city.buildings)) {
      const def = BUILDINGS[b.type];
      if (!def.jobs) continue;
      for (let k = 0; k < def.jobs && cursor < candidates.length; k++) {
        const citizen = candidates[cursor++];
        citizen.jobId = b.id;
        citizen.wage = sectorWage(def.category) + educationWageBonus(citizen.education) + Math.round((rand() - 0.5) * 8);
        b.workers.push(citizen.id);
      }
      if (cursor >= candidates.length) break;
    }

    // Schooling and initial vehicles.
    for (const citizen of city.citizens) {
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
      if (rand() > CAR_OWNERSHIP_CHANCE) continue;
      if (household.savings < CAR_PRICE * 0.4) continue;
      const car = createCityVehicle(
        city.id,
        'car',
        household.id,
        household.homeId,
        `Mobil ${driver.name}`,
        CAR_COLORS[Math.floor(rand() * CAR_COLORS.length)],
        CAR_PRICE,
      );
      vehicles.push(car);
      household.vehicleIds.push(car.id);
      driver.vehicleId = car.id;
      household.savings = Math.max(0, household.savings - CAR_PRICE * 0.35);
    }

    city.birthsToday = 0;
    city.deathsToday = 0;
    city.marriagesToday = 0;
    city.history = [{ day: 1, population: city.population, gdp: 0, satisfaction: city.satisfaction }];
  }

  // Public buses for every city.
  for (const plan of CITY_PLANS) {
    for (let i = 0; i < 2; i++) {
      vehicles.push(createCityVehicle(plan.id, 'bus', 'city', null, `Bus Kota ${i + 1}`, '#2f7d8c', 0));
    }
  }

  const world: WorldState = {
    version: 2,
    time: startTime,
    startTime,
    player,
    companies,
    households,
    vehicles,
    cities,
    shipments: [],
    loans: [],
    activeCityId: 'greenfield',
    log: [
      { id: 'log-1', time: startTime, text: 'Selamat datang di ECOCIV. Dunia ekonomi lembah dimulai.', kind: 'info' },
      { id: 'log-2', time: startTime, text: 'Keluarga-keluarga mulai menetap. Sekolah dan bus kota beroperasi.', kind: 'good' },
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
  }

  return world;
}

export function gameDay(time: number): number {
  return Math.floor(time / DAY_HOURS) + 1;
}
