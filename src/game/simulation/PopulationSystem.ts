import type { CityId, CityState, ProductId, WorldState } from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import { PRODUCTS } from '../data/products';
import { randomCitizenName, randomFamilyName } from '../data/names';
import { createCitizen, createHousehold, sectorWage } from '../entities/Factory';
import { clamp, damp, logEvent } from './helpers';
import { formatIdNumber, submitIdentityPermit, submitResidencePermit } from './permits';
import { educationWageBonus, isWorkingAge } from './socialRules';
import { removeCitizen } from './SocialSystem';

const lastAssign = new Map<CityId, number>();

export function housingCapacity(city: CityState): number {
  let cap = 0;
  for (const b of Object.values(city.buildings)) {
    if (isHouse(b.type) && b.progress >= 1) cap += BUILDINGS[b.type].housing;
  }
  return cap;
}

export function houseOccupants(city: CityState): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of city.citizens) {
    if (c.homeId) map.set(c.homeId, (map.get(c.homeId) ?? 0) + 1);
  }
  return map;
}

export function assignHomesAndJobs(world: WorldState, city: CityState): void {
  const occupants = houseOccupants(city);
  const houses = Object.values(city.buildings).filter((b) => isHouse(b.type) && b.progress >= 1);
  const day = Math.floor(world.time / 24) + 1;
  for (const c of city.citizens) {
    if (!c.householdId || !world.households[c.householdId]) {
      const household = createHousehold(city.id, c.familyName, day);
      household.memberIds = [c.id];
      world.households[household.id] = household;
      c.householdId = household.id;
    }
    const household = world.households[c.householdId];
    if (!household.memberIds.includes(c.id)) household.memberIds.push(c.id);
    if (c.homeId && household.homeId && c.homeId !== household.homeId) {
      // a member follows the household home
      c.homeId = household.homeId;
    }
    if (!c.homeId && household.homeId && city.buildings[household.homeId]) {
      c.homeId = household.homeId;
      occupants.set(c.homeId, (occupants.get(c.homeId) ?? 0) + 1);
    }
    if (!c.homeId || !city.buildings[c.homeId] || !isHouse(city.buildings[c.homeId].type)) {
      c.homeId = null;
      for (const h of houses) {
        if (h.householdId && h.householdId !== c.householdId) continue;
        if ((occupants.get(h.id) ?? 0) < BUILDINGS[h.type].housing) {
          c.homeId = h.id;
          occupants.set(h.id, (occupants.get(h.id) ?? 0) + 1);
          household.homeId = h.id;
          h.householdId = household.id;
          break;
        }
      }
    }
    const house = c.homeId ? city.buildings[c.homeId] : null;
    if (house) {
      const capacity = BUILDINGS[house.type].housing || 1;
      const residents = occupants.get(house.id) ?? 1;
      const tierBase = house.type === 'house_high'
        ? 0.95
        : house.type === 'apartment'
          ? 0.86
          : house.type === 'house_mid'
            ? 0.82
            : 0.6;
      c.housingSatisfaction = clamp(tierBase + (1 - residents / capacity) * 0.2, 0.3, 1);
      c.homeTenure = household.ownsHome ? 'own' : 'rent';
    } else {
      c.housingSatisfaction = 0.15;
      c.homeTenure = 'none';
    }
  }

  // remove invalid job links
  const citizenIds = new Set(city.citizens.map((c) => c.id));
  for (const b of Object.values(city.buildings)) {
    b.workers = b.workers.filter((id) => citizenIds.has(id));
  }

  const unemployed = city.citizens
    .filter((c) => !c.jobId && isWorkingAge(c.age) && !c.student && !c.retired && !c.isPlayerCharacter)
    .sort((a, b) => a.money - b.money);
  let ui = 0;
  for (const b of Object.values(city.buildings)) {
    if (b.progress < 1) continue;
    const def = BUILDINGS[b.type];
    if (!def.jobs) continue;
    while (b.workers.length < def.jobs && ui < unemployed.length) {
      const c = unemployed[ui++];
      c.jobId = b.id;
      c.wage = sectorWage(def.category) + educationWageBonus(c.education);
      b.workers.push(c.id);
    }
  }
  // citizens with dead job ids
  for (const c of city.citizens) {
    if (c.jobId && !city.buildings[c.jobId]) c.jobId = null;
    if (c.isPlayerCharacter) c.money = world.player.cash;
  }

  city.population = city.citizens.length;
  const adults = city.citizens.filter((c) => c.age >= 18).length;
  const employed = city.citizens.filter((c) => c.jobId).length;
  city.employment = adults > 0 ? employed / adults : 0;
  city.unemployment = adults > 0 ? Math.max(0, (adults - employed) / adults) : 0;
}

export function runPopulation(world: WorldState, city: CityState, dt: number): void {
  const last = lastAssign.get(city.id) ?? -999;
  if (world.time - last > 0.6 || last < 0) {
    assignHomesAndJobs(world, city);
    lastAssign.set(city.id, world.time);
  }

  const parks = Object.values(city.buildings).filter((b) => b.type === 'park' && b.progress >= 1).length;
  const govBuildings = Object.values(city.buildings).filter((b) => b.type === 'government' && b.progress >= 1).length;
  const hospitals = Object.values(city.buildings).filter((b) => b.type === 'hospital' && b.progress >= 1).length;
  const police = Object.values(city.buildings).filter((b) => b.type === 'police' && b.progress >= 1).length;
  const fireStations = Object.values(city.buildings).filter((b) => b.type === 'fire_station' && b.progress >= 1).length;
  const militaryBases = Object.values(city.buildings).filter((b) => b.type === 'military' && b.progress >= 1).length;
  const tax = city.taxRateResidential;
  const serviceQuality = govBuildings > 0 ? clamp(0.35 + city.budget / 400000, 0.35, 1) : 0.3;
  const parkBonus = clamp(parks / Math.max(1, city.population / 25), 0, 1.2);
  const healthBonus = Math.min(7, hospitals * 5);
  const civicSafetyBonus = Math.min(8, police * 3 + fireStations * 2.5 + militaryBases * 2.5);

  let totalHappiness = 0;
  for (const c of city.citizens) {
    c.foodSatisfaction = damp(c.foodSatisfaction, city.foodSatisfaction, 0.8, dt);
    c.goodsSatisfaction = damp(c.goodsSatisfaction, city.goodsSatisfaction, 0.8, dt);
    let target =
      30 +
      c.foodSatisfaction * 28 +
      c.goodsSatisfaction * 9 +
      c.housingSatisfaction * 18 +
      (c.jobId ? 9 : -6) +
      parkBonus * 6 +
      serviceQuality * 5 +
      healthBonus +
      civicSafetyBonus -
      tax * 60 -
      (c.money < 40 ? 7 : 0) +
      (city.subsidy > 0 ? 4 : 0);
    target = clamp(target, 0, 100);
    c.happiness = damp(c.happiness, target, 0.6, dt);
    if (c.happiness < 34) c.unhappyDays += dt / 24;
    else c.unhappyDays = Math.max(0, c.unhappyDays - dt / 48);
    totalHappiness += c.happiness;
  }

  city.satisfaction = city.citizens.length
    ? city.satisfaction * 0.9 + (totalHappiness / city.citizens.length) * 0.1
    : 50;
  city.population = city.citizens.length;
  const adults = city.citizens.filter((c) => c.age >= 18).length;
  const employed = city.citizens.filter((c) => c.jobId).length;
  city.employment = adults > 0 ? employed / adults : 0;
  city.unemployment = adults > 0 ? Math.max(0, (adults - employed) / adults) : 0;

}

/** Called once per game day. Ageing, births and deaths live in SocialSystem. */
export function runDailyPopulation(world: WorldState, city: CityState): void {
  const cap = housingCapacity(city);
  let added = 0;
  const canGrow = city.unemployment < 0.25;
  const immPolicy = city.policies?.immigrationPolicy ?? 'open';
  if (immPolicy === 'review' && city.satisfaction > 56 && cap - city.citizens.length >= 1 && canGrow) {
    const familyName = randomFamilyName(Math.random);
    const sex = Math.random() > 0.5 ? 'male' : 'female';
    submitResidencePermit(world, city, {
      applicantName: randomCitizenName(Math.random, sex, familyName),
      familyName,
      age: 22 + Math.floor(Math.random() * 14),
      sex,
      education: Math.random() > 0.5 ? 'vocational' : 'secondary',
      savings: 1800 + Math.round(Math.random() * 2400),
    });
  } else if (immPolicy === 'open' && city.satisfaction > 56 && cap - city.citizens.length >= 1 && canGrow) {
    const room = cap - city.citizens.length;
    const rate = city.satisfaction > 72 ? 2 : 1;
    const n = Math.min(rate, room, Math.max(1, Math.round(city.satisfaction / 45)));
    for (let i = 0; i < n; i++) {
      const c = createCitizen(city.id, Math.random, Math.floor(world.time / 24) + 1);
      c.age = Math.max(18, c.age);
      c.lifeStage = 'adult';
      c.idVerified = city.policies?.identityPolicy !== 'review';
      c.idNumber = c.idVerified ? formatIdNumber(city.id, c.id) : undefined;
      const household = createHousehold(city.id, c.familyName, Math.floor(world.time / 24) + 1);
      household.memberIds = [c.id];
      world.households[household.id] = household;
      c.householdId = household.id;
      city.citizens.push(c);
      if (!c.idVerified && city.policies?.identityPolicy === 'review') {
        submitIdentityPermit(world, city, c);
      }
      added++;
    }
  }
  if (added > 0) logEvent(world, `${added} penduduk baru pindah ke ${city.name}.`, 'good');

  let left = 0;
  if (city.satisfaction < 36 || city.citizens.length > cap + 4) {
    const n = city.satisfaction < 28 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const idx = city.citizens.findIndex((c) => c.unhappyDays > 2 && !c.isPlayerCharacter);
      const nonPlayer = city.citizens.filter((c) => !c.isPlayerCharacter);
      const minH = nonPlayer.length ? Math.min(...nonPlayer.map((c) => c.happiness)) : 999;
      const victimIdx = idx >= 0 ? idx : city.citizens.findIndex((c) => !c.isPlayerCharacter && c.happiness === minH);
      if (victimIdx >= 0) {
        const c = city.citizens[victimIdx];
        removeCitizen(world, city, c);
        left++;
      }
    }
  }
  if (left > 0) logEvent(world, `${left} penduduk meninggalkan ${city.name} karena tidak puas.`, 'bad');

  assignHomesAndJobs(world, city);
  city.population = city.citizens.length;
}

export function buildableHouseCount(city: CityState): number {
  return Object.values(city.buildings).filter((b) => isHouse(b.type) && b.progress >= 1).length;
}

export function demandWeight(pid: ProductId): number {
  return PRODUCTS[pid].perCapita;
}
