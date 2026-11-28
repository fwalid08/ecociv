import type {
  Citizen, CityState, Complaint, ComplaintKind, CommuteMode, Household, TravelPurpose, WorldState,
} from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import {
  AGE_DAYS_PER_YEAR, BIRTH_CHANCE_PER_DAY, CAR_DAILY_COST, CAR_OWNERSHIP_CHANCE, CAR_PRICE,
  COMPLAINT_COOLDOWN_DAYS, FERTILITY_MAX_AGE, FERTILITY_MIN_AGE, HOUSEHOLD_SAVINGS_RATE,
  HOUSE_PRICE_MARGIN, LONG_COMMUTE_CELLS, MARRIAGE_CHANCE_PER_DAY, MARRIAGE_MAX_AGE,
  MARRIAGE_MIN_AGE, MAX_CHILDREN_PER_HOUSEHOLD, PREGNANCY_DAYS,
} from '../data/socialConfig';
import { createCitizen, createCityVehicle, createHousehold } from '../entities/Factory';
import { clamp, logEvent } from './helpers';
import {
  educationForAge, isSchoolAge, isUniversityAge, isWorkingAge, lifeStageOf,
} from './socialRules';

const CAR_COLORS = ['#c9533f', '#4f7fa8', '#5f9a6a', '#d8b34a', '#8a6aa8', '#c9c4b8', '#3f6a7c'];
const MAX_MARRIAGES_PER_DAY = 2;
const MAX_BIRTHS_PER_DAY = 3;
const MAX_COMPLAINTS_PER_DAY = 3;

function gameDay(world: WorldState): number {
  return Math.floor(world.time / 24) + 1;
}

function hourOf(world: WorldState): number {
  const h = world.time % 24;
  return h < 0 ? h + 24 : h;
}

function distanceInCells(a: { gx: number; gz: number } | null, b: { gx: number; gz: number } | null): number {
  if (!a || !b) return 0;
  return Math.hypot(a.gx - b.gx, a.gz - b.gz);
}

function pickSchool(city: CityState, university: boolean): string | null {
  const type = university ? 'university' : 'school';
  const list = Object.values(city.buildings)
    .filter((b) => b.type === type && b.progress >= 1)
    .sort((a, b) => a.id.localeCompare(b.id));
  return list[0]?.id ?? null;
}

/** Removes a citizen from the city and every index that references them. */
export function removeCitizen(world: WorldState, city: CityState, citizen: Citizen): void {
  const idx = city.citizens.findIndex((c) => c.id === citizen.id);
  if (idx < 0) return;
  city.citizens.splice(idx, 1);
  for (const b of Object.values(city.buildings)) {
    b.workers = b.workers.filter((id) => id !== citizen.id);
  }
  for (const other of city.citizens) {
    if (other.spouseId === citizen.id) {
      other.spouseId = null;
      if (other.maritalStatus === 'married') other.maritalStatus = 'widowed';
    }
    other.parentIds = other.parentIds.filter((id) => id !== citizen.id);
    other.childrenIds = other.childrenIds.filter((id) => id !== citizen.id);
  }
  const household = world.households[citizen.householdId];
  if (household) {
    household.memberIds = household.memberIds.filter((id) => id !== citizen.id);
    if (household.memberIds.length === 0) {
      if (household.homeId && city.buildings[household.homeId]) {
        city.buildings[household.homeId].householdId = null;
      }
      delete world.households[household.id];
    }
  }
  const vehicle = citizen.vehicleId ? world.vehicles.find((v) => v.id === citizen.vehicleId) : null;
  if (vehicle) {
    vehicle.ownerId = 'city';
    vehicle.homeBuildingId = null;
  }
}

function mergeHouseholds(world: WorldState, city: CityState, a: Citizen, b: Citizen): void {
  const ha = world.households[a.householdId];
  const hb = world.households[b.householdId];
  if (!ha || !hb) return;
  let keeper = ha;
  let absorbed = hb;
  if (!ha.homeId && hb.homeId) {
    keeper = hb;
    absorbed = ha;
  }
  for (const id of absorbed.memberIds) {
    const member = city.citizens.find((c) => c.id === id);
    if (!member) continue;
    member.householdId = keeper.id;
    if (keeper.homeId) {
      member.homeId = keeper.homeId;
      member.homeTenure = keeper.ownsHome ? 'own' : 'rent';
    }
    if (!keeper.memberIds.includes(id)) keeper.memberIds.push(id);
  }
  if (absorbed.homeId && city.buildings[absorbed.homeId]) {
    city.buildings[absorbed.homeId].householdId = null;
  }
  delete world.households[absorbed.id];
  if (keeper.homeId && city.buildings[keeper.homeId]) {
    city.buildings[keeper.homeId].householdId = keeper.id;
  }
}

function marriageCandidate(city: CityState, citizen: Citizen): Citizen | null {
  if (citizen.age < MARRIAGE_MIN_AGE || citizen.age > MARRIAGE_MAX_AGE) return null;
  if (citizen.maritalStatus !== 'single' || citizen.student) return null;
  const candidates = city.citizens.filter((other) => {
    if (other.id === citizen.id) return false;
    if (other.sex === citizen.sex) return false;
    if (other.age < MARRIAGE_MIN_AGE || other.age > MARRIAGE_MAX_AGE) return false;
    if (other.maritalStatus !== 'single' || other.student) return false;
    if (other.householdId === citizen.householdId) return false;
    if (other.parentIds.some((id) => citizen.parentIds.includes(id))) return false;
    return true;
  });
  if (!candidates.length) return null;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function updateEducation(world: WorldState, city: CityState, citizen: Citizen): void {
  const wasStage = citizen.lifeStage;
  citizen.lifeStage = lifeStageOf(citizen.age);
  citizen.retired = citizen.age >= 60;
  if (citizen.retired) {
    citizen.student = false;
    citizen.schoolId = null;
    citizen.jobId = null;
    citizen.wage = 0;
    return;
  }
  if (isSchoolAge(citizen.age)) {
    citizen.student = true;
    citizen.education = citizen.age < 13 ? 'primary' : 'secondary';
    citizen.schoolId = pickSchool(city, false);
  } else if (isUniversityAge(citizen.age)) {
    const canStudy = citizen.education === 'secondary' || citizen.education === 'university';
    citizen.student = canStudy;
    citizen.schoolId = canStudy ? pickSchool(city, true) ?? pickSchool(city, false) : null;
    if (canStudy && citizen.education === 'secondary' && citizen.age >= 21) citizen.education = 'university';
  } else if (citizen.age >= 23) {
    citizen.student = false;
    citizen.schoolId = null;
    if (citizen.education === 'none') citizen.education = educationForAge(citizen.age, Math.random);
    if (citizen.education === 'secondary' && Math.random() < 0.15) citizen.education = 'vocational';
  } else {
    citizen.student = false;
    citizen.schoolId = null;
  }
  if (wasStage !== citizen.lifeStage) {
    logEvent(
      world,
      `${citizen.name} kini ${citizen.lifeStage === 'elder' ? 'lanjut usia' : citizen.lifeStage === 'adult' ? 'dewasa' : citizen.lifeStage === 'teen' ? 'remaja' : citizen.lifeStage === 'child' ? 'anak-anak' : 'bayi'}.`,
      'info',
    );
  }
}

function makeComplaint(world: WorldState, city: CityState, citizen: Citizen, kind: ComplaintKind, text: string, day: number): void {
  const complaint: Complaint = {
    id: `cmp_${city.id}_${citizen.id}_${day}_${Math.random().toString(36).slice(2, 5)}`,
    cityId: city.id,
    citizenId: citizen.id,
    householdId: citizen.householdId,
    kind,
    text,
    day,
    status: 'open',
  };
  city.complaints.push(complaint);
  if (city.complaints.length > 80) city.complaints.splice(0, city.complaints.length - 80);
  citizen.lastComplaintDay = day;
  logEvent(world, `${citizen.name} melapor ke pemerintah ${city.name}: ${text}`, 'bad');
}

function raiseComplaints(world: WorldState, city: CityState, day: number): void {
  let made = 0;
  for (const citizen of city.citizens) {
    if (made >= MAX_COMPLAINTS_PER_DAY) break;
    if (day - citizen.lastComplaintDay < COMPLAINT_COOLDOWN_DAYS) continue;
    if (citizen.age < 18) continue;
    if (citizen.homeId === null || citizen.housingSatisfaction < 0.34) {
      makeComplaint(world, city, citizen, 'housing', 'Saya dan keluarga belum punya rumah layak.', day);
      made++;
      continue;
    }
    if (citizen.foodSatisfaction < 0.42) {
      makeComplaint(world, city, citizen, 'food', 'Harga dan pasokan pangan di pasar terlalu sulit.', day);
      made++;
      continue;
    }
    if (citizen.goodsSatisfaction < 0.4) {
      makeComplaint(world, city, citizen, 'goods', 'Barang kebutuhan sehari-hari langka di toko.', day);
      made++;
      continue;
    }
    if (isWorkingAge(citizen.age) && !citizen.jobId && !citizen.student) {
      makeComplaint(world, city, citizen, 'jobs', 'Saya kesulitan mendapat pekerjaan di kota ini.', day);
      made++;
      continue;
    }
    if (isSchoolAge(citizen.age) && !citizen.schoolId) {
      makeComplaint(world, city, citizen, 'school', 'Anak kami belum mendapat sekolah.', day);
      made++;
      continue;
    }
    if (citizen.happiness < 30) {
      makeComplaint(world, city, citizen, 'safety', 'Lingkungan saya terasa tidak aman dan tidak nyaman.', day);
      made++;
    }
  }
}

function housePrice(city: CityState, buildingId: string): number {
  const b = city.buildings[buildingId];
  if (!b) return 0;
  return Math.round(BUILDINGS[b.type].cost * HOUSE_PRICE_MARGIN);
}

function vacantHouse(city: CityState): string | null {
  const occupied = new Set(city.citizens.map((c) => c.homeId).filter((id): id is string => Boolean(id)));
  const list = Object.values(city.buildings)
    .filter((b) => isHouse(b.type) && b.progress >= 1 && !occupied.has(b.id))
    .filter((b) => !b.householdId || !city.citizens.some((c) => c.householdId === b.householdId))
    .sort((a, b) => a.id.localeCompare(b.id));
  return list[0]?.id ?? null;
}

function sellHome(world: WorldState, city: CityState, household: Household, buildingId: string, price: number): void {
  const b = city.buildings[buildingId];
  if (!b) return;
  if (household.savings < price) return;
  household.savings -= price;
  if (b.ownerId === 'city') city.budget += price;
  else {
    const seller = world.companies[b.ownerId];
    if (seller) {
      seller.cash += price;
      seller.revenueToday += price;
      seller.revenueTotal += price;
    }
  }
  b.householdId = household.id;
  household.homeId = buildingId;
  household.ownsHome = true;
  for (const id of household.memberIds) {
    const member = city.citizens.find((c) => c.id === id);
    if (!member) continue;
    member.homeId = buildingId;
    member.homeTenure = 'own';
    member.housingSatisfaction = clamp(member.housingSatisfaction + 0.28, 0, 1);
  }
  city.housingListings = city.housingListings.filter((l) => l.buildingId !== buildingId);
  logEvent(world, `Keluarga ${household.familyName} membeli rumah di ${city.name}.`, 'good');
}

function rentHome(world: WorldState, city: CityState, household: Household, buildingId: string): void {
  const b = city.buildings[buildingId];
  if (!b) return;
  b.householdId = household.id;
  household.homeId = buildingId;
  household.ownsHome = false;
  for (const id of household.memberIds) {
    const member = city.citizens.find((c) => c.id === id);
    if (!member) continue;
    member.homeId = buildingId;
    member.homeTenure = 'rent';
    member.housingSatisfaction = Math.max(member.housingSatisfaction, 0.5);
  }
  city.housingListings = city.housingListings.filter((l) => l.buildingId !== buildingId);
}

function buyHomes(world: WorldState, city: CityState): void {
  for (const household of Object.values(world.households)) {
    if (household.cityId !== city.id) continue;
    if (household.homeId) continue;
    const listing = city.housingListings.find((l) => !l.reservedBy);
    const buildingId = listing?.buildingId ?? vacantHouse(city);
    if (!buildingId) continue;
    const price = listing?.price ?? housePrice(city, buildingId);
    if (household.savings >= price) {
      sellHome(world, city, household, buildingId, price);
    } else if (household.savings > 1500) {
      rentHome(world, city, household, buildingId);
    }
  }
}

function buyVehicles(world: WorldState, city: CityState): void {
  for (const household of Object.values(world.households)) {
    if (household.cityId !== city.id || !household.homeId) continue;
    if (household.savings < CAR_PRICE) continue;
    const members = household.memberIds
      .map((id) => city.citizens.find((c) => c.id === id))
      .filter((c): c is Citizen => Boolean(c));
    const driver = members.find((c) => c.jobId && !c.vehicleId && !c.student && !c.retired && c.age >= 18);
    if (!driver) continue;
    if (Math.random() > CAR_OWNERSHIP_CHANCE) continue;
    const car = createCityVehicle(
      city.id,
      'car',
      household.id,
      household.homeId,
      `Mobil ${driver.name}`,
      CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
      CAR_PRICE,
    );
    world.vehicles.push(car);
    household.vehicleIds.push(car.id);
    household.savings -= CAR_PRICE;
    driver.vehicleId = car.id;
    driver.commuteMode = 'car';
    logEvent(world, `Keluarga ${household.familyName} membeli mobil untuk ${driver.name}.`, 'good');
  }
}

function runMarriages(world: WorldState, city: CityState, day: number): void {
  let count = 0;
  for (const citizen of city.citizens) {
    if (count >= MAX_MARRIAGES_PER_DAY) break;
    if (citizen.maritalStatus !== 'single') continue;
    if (Math.random() > MARRIAGE_CHANCE_PER_DAY) continue;
    const partner = marriageCandidate(city, citizen);
    if (!partner) continue;
    citizen.maritalStatus = 'married';
    partner.maritalStatus = 'married';
    citizen.spouseId = partner.id;
    partner.spouseId = citizen.id;
    mergeHouseholds(world, city, citizen, partner);
    city.marriagesToday += 1;
    count += 1;
    logEvent(world, `${citizen.name} dan ${partner.name} menikah di ${city.name}.`, 'good');
  }
}

function runBirths(world: WorldState, city: CityState, day: number): void {
  let count = 0;
  for (const mother of city.citizens) {
    if (count >= MAX_BIRTHS_PER_DAY) break;
    if (mother.sex !== 'female' || mother.maritalStatus !== 'married' || !mother.spouseId) continue;
    if (mother.age < FERTILITY_MIN_AGE || mother.age > FERTILITY_MAX_AGE) continue;
    if (mother.childrenIds.length >= MAX_CHILDREN_PER_HOUSEHOLD) continue;
    if (mother.pregnancyDueDay === null) {
      if (Math.random() < BIRTH_CHANCE_PER_DAY) {
        mother.pregnancyDueDay = day + PREGNANCY_DAYS;
      }
      continue;
    }
    if (day < mother.pregnancyDueDay) continue;
    mother.pregnancyDueDay = null;
    const father = city.citizens.find((c) => c.id === mother.spouseId) ?? null;
    const household = world.households[mother.householdId];
    const baby = createCitizen(city.id, Math.random, day, {
      sex: Math.random() > 0.5 ? 'female' : 'male',
      age: 0,
      familyName: father?.familyName ?? mother.familyName,
      householdId: mother.householdId,
      homeId: mother.homeId,
      parentIds: [mother.id, ...(father ? [father.id] : [])],
      birthDay: day,
      education: 'none',
    });
    baby.money = 0;
    baby.wage = 0;
    baby.student = false;
    city.citizens.push(baby);
    mother.childrenIds.push(baby.id);
    if (father) father.childrenIds.push(baby.id);
    if (household) household.memberIds.push(baby.id);
    city.birthsToday += 1;
    count += 1;
    logEvent(world, `${baby.name} lahir dari keluarga ${mother.familyName} di ${city.name}.`, 'good');
  }
}

function runDeaths(world: WorldState, city: CityState): void {
  const dead = city.citizens.filter((c) => c.age >= c.lifespan);
  for (const citizen of dead) {
    removeCitizen(world, city, citizen);
    city.deathsToday += 1;
    city.graveyard += 1;
    logEvent(world, `${citizen.name} meninggal dunia pada usia ${Math.round(citizen.age)} tahun.`, 'bad');
  }
}

function saveHouseholdIncome(world: WorldState, city: CityState): void {
  for (const household of Object.values(world.households)) {
    if (household.cityId !== city.id) continue;
    let income = 0;
    for (const id of household.memberIds) {
      const member = city.citizens.find((c) => c.id === id);
      if (!member || member.money <= 0) continue;
      const save = member.money * HOUSEHOLD_SAVINGS_RATE;
      member.money -= save;
      income += save;
    }
    household.savings += income;
    // car running costs
    const cars = household.vehicleIds.length;
    if (cars > 0) household.savings = Math.max(0, household.savings - cars * CAR_DAILY_COST);
  }
}

/** Runs once per game day: ageing, families, housing, vehicles and complaints. */
export function runDailySocial(world: WorldState, city: CityState): void {
  const day = gameDay(world);
  city.birthsToday = 0;
  city.deathsToday = 0;
  city.marriagesToday = 0;

  for (const citizen of city.citizens) {
    citizen.age += 1 / AGE_DAYS_PER_YEAR;
    updateEducation(world, city, citizen);
  }

  saveHouseholdIncome(world, city);
  runDeaths(world, city);
  runMarriages(world, city, day);
  runBirths(world, city, day);
  buyHomes(world, city);
  buyVehicles(world, city);
  raiseComplaints(world, city, day);

  // citizens who have a job keep their wage aligned with education
  for (const citizen of city.citizens) {
    if (!citizen.jobId || citizen.retired || citizen.student) continue;
    const building = city.buildings[citizen.jobId];
    if (!building) {
      citizen.jobId = null;
      continue;
    }
    const base = BUILDINGS[building.type].category;
    const bonus = citizen.education === 'university' ? 34 : citizen.education === 'vocational' ? 20 : citizen.education === 'secondary' ? 10 : 3;
    const sectorBase = base === 'agriculture' ? 62 : base === 'industry' ? 80 : base === 'commerce' ? 68 : base === 'civic' ? 72 : base === 'logistics' ? 64 : 70;
    citizen.wage = sectorBase + bonus;
  }
}

interface Plan {
  activity: Citizen['activity'];
  purpose: TravelPurpose;
  destinationId: string | null;
  reason: string;
}

function buildingName(city: CityState, id: string | null, fallback: string): string {
  if (!id) return fallback;
  return city.buildings[id]?.name ?? fallback;
}

function activityBuilding(city: CityState, citizen: Citizen, kind: 'market' | 'park' | 'government' | 'coffee'): string | null {
  const list = Object.values(city.buildings).filter((b) => b.type === kind && b.progress >= 1);
  if (!list.length) return null;
  if (!citizen.homeId) return list[0].id;
  const home = city.buildings[citizen.homeId];
  if (!home) return list[0].id;
  list.sort((a, b) => distanceInCells(home, a) - distanceInCells(home, b));
  return list[0].id;
}

function planFor(world: WorldState, city: CityState, citizen: Citizen): Plan {
  const hour = hourOf(world);
  const homeId = citizen.homeId;
  const homePlan: Plan = { activity: 'home', purpose: 'home', destinationId: homeId, reason: 'Beristirahat di rumah' };
  if (citizen.age < 3) return homePlan;

  if (citizen.student && citizen.schoolId) {
    const school = city.buildings[citizen.schoolId];
    const university = school?.type === 'university';
    const label = university ? 'kuliah' : 'sekolah';
    const schoolPlan: Plan = {
      activity: university ? 'college' : 'school',
      purpose: university ? 'college' : 'school',
      destinationId: citizen.schoolId,
      reason: `${university ? 'Kuliah' : 'Sekolah'} di ${school?.name ?? 'sekolah'}`,
    };
    if (hour >= 6.2 && hour < 7.4) {
      return { activity: 'travelling', purpose: schoolPlan.purpose, destinationId: citizen.schoolId, reason: `Berangkat ${label} ke ${school?.name ?? 'sekolah'}` };
    }
    if (hour >= 7.4 && hour < 12.6) return schoolPlan;
    if (hour >= 12.6 && hour < 13.6) {
      return { activity: 'travelling', purpose: 'home', destinationId: homeId, reason: 'Pulang dari sekolah' };
    }
    if (hour >= 15.8 && hour < 17.8 && citizen.age < 18) {
      const park = activityBuilding(city, citizen, 'park');
      if (park) return { activity: 'playing', purpose: 'play', destinationId: park, reason: `Bermain di ${buildingName(city, park, 'taman')}` };
    }
    return homePlan;
  }

  if (citizen.jobId) {
    const work = city.buildings[citizen.jobId];
    const workName = work?.name ?? 'tempat kerja';
    const workPlan: Plan = { activity: 'working', purpose: 'work', destinationId: citizen.jobId, reason: `Bekerja di ${workName}` };
    if (hour >= 6.2 && hour < 7.5) {
      return { activity: 'travelling', purpose: 'work', destinationId: citizen.jobId, reason: `Berangkat kerja ke ${workName}` };
    }
    if (hour >= 7.5 && hour < 16.4) return workPlan;
    if (hour >= 16.4 && hour < 17.4) {
      return { activity: 'travelling', purpose: 'home', destinationId: homeId, reason: 'Pulang kerja' };
    }
    if (hour >= 17.4 && hour < 20) {
      const shop = activityBuilding(city, citizen, citizen.money > 20 ? 'market' : 'park');
      if (shop) {
        return {
          activity: citizen.money > 20 ? 'shopping' : 'leisure',
          purpose: citizen.money > 20 ? 'shopping' : 'leisure',
          destinationId: shop,
          reason: `${citizen.money > 20 ? 'Berbelanja' : 'Bersantai'} di ${buildingName(city, shop, 'pusat kota')}`,
        };
      }
    }
    return homePlan;
  }

  if (isWorkingAge(citizen.age)) {
    const openComplaint = city.complaints.some((c) => c.citizenId === citizen.id && c.status === 'open');
    if (openComplaint && hour >= 8.5 && hour < 10.5) {
      const gov = activityBuilding(city, citizen, 'government');
      return { activity: 'reporting', purpose: 'report', destinationId: gov, reason: 'Melapor ke kantor pemerintah' };
    }
    if (hour >= 16 && hour < 19 && citizen.money > 20) {
      const shop = activityBuilding(city, citizen, 'market');
      if (shop) return { activity: 'shopping', purpose: 'shopping', destinationId: shop, reason: `Mencari kerja sambil berbelanja di ${buildingName(city, shop, 'pasar')}` };
    }
    const park = activityBuilding(city, citizen, 'park');
    if (park && hour >= 10 && hour < 15) {
      return { activity: 'leisure', purpose: 'leisure', destinationId: park, reason: `Bersantai di ${buildingName(city, park, 'taman')}` };
    }
    return homePlan;
  }

  if (citizen.retired) {
    const park = activityBuilding(city, citizen, 'park');
    if (park && ((hour >= 8 && hour < 10) || (hour >= 16 && hour < 18))) {
      return { activity: 'leisure', purpose: 'leisure', destinationId: park, reason: `Jalan pagi di ${buildingName(city, park, 'taman')}` };
    }
    return homePlan;
  }

  return homePlan;
}

function commuteFor(city: CityState, citizen: Citizen, destinationId: string | null): CommuteMode {
  if (citizen.vehicleId && citizen.age >= 18 && !citizen.student) return 'car';
  const home = citizen.homeId ? city.buildings[citizen.homeId] : null;
  const dest = destinationId ? city.buildings[destinationId] : null;
  if (home && dest && distanceInCells(home, dest) > LONG_COMMUTE_CELLS) return 'bus';
  return 'walk';
}

function travelHours(mode: CommuteMode, distance: number): number {
  const base = mode === 'car' ? 0.18 : mode === 'bus' ? 0.34 : 0.32;
  const factor = mode === 'car' ? 0.018 : mode === 'bus' ? 0.03 : 0.055;
  return clamp(base + distance * factor, 0.25, 1.6);
}

function applyPlan(world: WorldState, city: CityState, citizen: Citizen, plan: Plan): void {
  if (plan.activity === 'travelling') {
    if (citizen.activity === 'travelling' && citizen.destinationId === plan.destinationId && citizen.purpose === plan.purpose) return;
    const mode = commuteFor(city, citizen, plan.destinationId);
    const home = citizen.homeId ? city.buildings[citizen.homeId] : null;
    const dest = plan.destinationId ? city.buildings[plan.destinationId] : null;
    citizen.activity = 'travelling';
    citizen.purpose = plan.purpose;
    citizen.destinationId = plan.destinationId;
    citizen.commuteMode = mode;
    citizen.travelReason = plan.reason;
    citizen.travelUntil = world.time + travelHours(mode, distanceInCells(home, dest));
    return;
  }
  if (citizen.activity === plan.activity && citizen.destinationId === plan.destinationId) {
    citizen.purpose = plan.purpose;
    citizen.travelReason = plan.reason;
    return;
  }
  citizen.activity = plan.activity;
  citizen.purpose = plan.purpose;
  citizen.destinationId = plan.destinationId;
  citizen.commuteMode = 'walk';
  citizen.travelReason = plan.reason;
  citizen.travelUntil = 0;
}

/** Runs every simulation tick so every pedestrian has an intent and a destination. */
export function updateCitizenActivities(world: WorldState, city: CityState, _dt: number): void {
  for (const citizen of city.citizens) {
    const plan = planFor(world, city, citizen);
    applyPlan(world, city, citizen, plan);
  }
}

export function householdMembers(city: CityState, household: Household): Citizen[] {
  return household.memberIds
    .map((id) => city.citizens.find((c) => c.id === id))
    .filter((c): c is Citizen => Boolean(c));
}

export function householdName(world: WorldState, householdId: string): string {
  return world.households[householdId]?.familyName ?? 'Keluarga';
}

