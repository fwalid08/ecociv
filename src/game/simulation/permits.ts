import type {
  BuildingType, Citizen, CityPolicies, CityState, Company, EducationLevel,
  PermitRequest, PlayMode, Sex, WorldState,
} from '../types';
import { BUILDINGS, isHouse } from '../data/buildings';
import { randomCitizenName, randomFamilyName } from '../data/names';
import { createBuilding, createCitizen, createCompany, createHousehold, findPlacement, sectorWage, uid } from '../entities/Factory';
import { adjacentRoadKind, placementError, zoneOfCell } from '../world/grid';
import { logEvent } from './helpers';
import { educationWageBonus } from './socialRules';

export function defaultCityPolicies(mode: PlayMode = 'entrepreneur'): CityPolicies {
  const reviewMode = mode === 'government' ? 'review' : 'auto';
  return {
    buildingPermit: reviewMode,
    businessPermit: reviewMode,
    identityPolicy: reviewMode,
    immigrationPolicy: mode === 'government' ? 'review' : 'open',
    allowIndustrialNearHomes: true,
    restrictedZones: [],
  };
}

export function formatIdNumber(cityId: CityState['id'], citizenId: string): string {
  const code = cityId === 'greenfield' ? 'GF' : cityId === 'ironvale' ? 'IV' : 'PT';
  const suffix = citizenId.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase();
  return `KTP-${code}-${suffix}`;
}

export function isBuildingZoneAllowed(
  city: CityState,
  type: BuildingType,
  gx: number,
  gz: number,
): { allowed: boolean; reason?: string; zoneId: string; zoneLabel: string } {
  const zone = zoneOfCell(gx, gz);
  if (city.policies.restrictedZones.includes(zone.id)) {
    return {
      allowed: false,
      reason: `${zone.label} sedang ditutup oleh kebijakan tata ruang pemerintah kota.`,
      zoneId: zone.id,
      zoneLabel: zone.label,
    };
  }
  const def = BUILDINGS[type];
  if (!city.policies.allowIndustrialNearHomes && (def.category === 'industry' || type === 'military')) {
    const nearHome = Object.values(city.buildings).some(
      (b) => isHouse(b.type) && Math.hypot(b.gx - gx, b.gz - gz) <= 2.5,
    );
    if (nearHome) {
      return {
        allowed: false,
        reason: `Zonasi melarang ${def.name} dibangun dekat kawasan permukiman warga.`,
        zoneId: zone.id,
        zoneLabel: zone.label,
      };
    }
  }
  return { allowed: true, zoneId: zone.id, zoneLabel: zone.label };
}

export function submitBuildingPermit(
  world: WorldState,
  city: CityState,
  opts: {
    applicantName: string;
    applicantId?: string;
    ownerId: string;
    buildingType: BuildingType;
    gx: number;
    gz: number;
  },
): PermitRequest | null {
  const duplicate = city.permits.some(
    (p) =>
      p.status === 'pending' &&
      p.kind === 'building' &&
      p.gx === opts.gx &&
      p.gz === opts.gz,
  );
  if (duplicate) return null;

  const def = BUILDINGS[opts.buildingType];
  const zone = zoneOfCell(opts.gx, opts.gz);
  const roadKind = adjacentRoadKind(city, opts.gx, opts.gz, opts.buildingType) ?? 'asphalt';
  const roadLabel =
    roadKind === 'freight'
      ? 'Jalan Rute Truk Kontainer'
      : roadKind === 'dirt'
        ? 'Jalan Tanah'
        : roadKind === 'overpass'
          ? 'Dekat Jalan Layang'
          : 'Jalan Aspal';
  const req: PermitRequest = {
    id: uid('prm'),
    cityId: city.id,
    kind: 'building',
    applicantName: opts.applicantName,
    applicantId: opts.applicantId,
    ownerId: opts.ownerId,
    buildingType: opts.buildingType,
    gx: opts.gx,
    gz: opts.gz,
    zoneId: zone.id,
    zoneName: zone.label,
    roadKind,
    title: `IMB ${def.icon} ${def.name} (${zone.label})`,
    detail: `Mengajukan izin membangun ${def.name} di petak (${opts.gx},${opts.gz}) · ${zone.label} (${roadLabel}).`,
    day: Math.floor(world.time / 24) + 1,
    status: 'pending',
  };
  city.permits.push(req);
  if (city.permits.length > 60) city.permits.splice(0, city.permits.length - 60);
  logEvent(world, `${opts.applicantName} mengajukan izin bangun ${def.name} di ${zone.label}, ${city.name}.`, 'info');
  return req;
}

export function submitBusinessPermit(
  world: WorldState,
  city: CityState,
  opts: {
    applicantName: string;
    applicantId?: string;
    companyName: string;
    sector: Company['sector'];
    capital: number;
  },
): PermitRequest | null {
  const duplicate = city.permits.some(
    (p) => p.status === 'pending' && p.kind === 'business' && p.companyName === opts.companyName,
  );
  if (duplicate) return null;
  const req: PermitRequest = {
    id: uid('prm'),
    cityId: city.id,
    kind: 'business',
    applicantName: opts.applicantName,
    applicantId: opts.applicantId,
    companyName: opts.companyName,
    sector: opts.sector,
    capital: opts.capital,
    title: `Izin Usaha · ${opts.companyName}`,
    detail: `Permohonan izin mendirikan usaha sektor ${opts.sector} dengan modal awal $${Math.round(opts.capital).toLocaleString('id-ID')}.`,
    day: Math.floor(world.time / 24) + 1,
    status: 'pending',
  };
  city.permits.push(req);
  if (city.permits.length > 60) city.permits.splice(0, city.permits.length - 60);
  logEvent(world, `${opts.applicantName} mengajukan izin usaha ${opts.companyName} (${opts.sector}).`, 'info');
  return req;
}

export function submitIdentityPermit(
  world: WorldState,
  city: CityState,
  citizen: Citizen,
): PermitRequest | null {
  const duplicate = city.permits.some(
    (p) => p.status === 'pending' && p.kind === 'identity' && p.applicantId === citizen.id,
  );
  if (duplicate) return null;
  const req: PermitRequest = {
    id: uid('prm'),
    cityId: city.id,
    kind: 'identity',
    applicantName: citizen.name,
    applicantId: citizen.id,
    citizenAge: Math.floor(citizen.age),
    citizenSex: citizen.sex,
    householdFamily: citizen.familyName,
    title: `Identitas / KTP · ${citizen.name}`,
    detail: `Mengajukan pendaftaran identitas resmi (${citizen.nasab}), usia ${Math.floor(citizen.age)} th.`,
    day: Math.floor(world.time / 24) + 1,
    status: 'pending',
  };
  city.permits.push(req);
  if (city.permits.length > 60) city.permits.splice(0, city.permits.length - 60);
  logEvent(world, `${citizen.name} mengajukan pembuatan identitas (KTP) di ${city.name}.`, 'info');
  return req;
}

export function submitResidencePermit(
  world: WorldState,
  city: CityState,
  candidate: {
    applicantName: string;
    familyName: string;
    age: number;
    sex: Sex;
    education: EducationLevel;
    savings: number;
  },
): PermitRequest | null {
  const duplicate = city.permits.some(
    (p) => p.status === 'pending' && p.kind === 'residence' && p.applicantName === candidate.applicantName,
  );
  if (duplicate) return null;
  const req: PermitRequest = {
    id: uid('prm'),
    cityId: city.id,
    kind: 'residence',
    applicantName: candidate.applicantName,
    householdFamily: candidate.familyName,
    citizenAge: candidate.age,
    citizenSex: candidate.sex,
    citizenEducation: candidate.education,
    citizenSavings: candidate.savings,
    title: `Izin Tinggal Warga Baru · ${candidate.applicantName}`,
    detail: `Pendatang usia ${candidate.age} th (${candidate.education}), tabungan $${Math.round(candidate.savings).toLocaleString('id-ID')} memohon izin tinggal di ${city.name}.`,
    day: Math.floor(world.time / 24) + 1,
    status: 'pending',
  };
  city.permits.push(req);
  if (city.permits.length > 60) city.permits.splice(0, city.permits.length - 60);
  logEvent(world, `Pendatang ${candidate.applicantName} mengajukan izin tinggal di ${city.name}.`, 'info');
  return req;
}

export function decidePermit(
  world: WorldState,
  city: CityState,
  permitId: string,
  decision: 'approve' | 'reject',
  note?: string,
): { ok: boolean; error?: string; message?: string } {
  const req = city.permits.find((p) => p.id === permitId);
  if (!req) return { ok: false, error: 'Permohonan izin tidak ditemukan.' };
  if (req.status !== 'pending') return { ok: false, error: 'Permohonan ini sudah diputuskan.' };

  if (decision === 'reject') {
    req.status = 'rejected';
    req.decisionNote = note ?? 'Ditolak oleh Wali Kota';
    if (req.kind === 'identity' && req.applicantId) {
      const cit = city.citizens.find((c) => c.id === req.applicantId);
      if (cit) cit.happiness = Math.max(5, cit.happiness - 8);
    }
    logEvent(world, `Izin ${req.title} di ${city.name} ditolak oleh Pemerintah Kota.`, 'bad');
    return { ok: true, message: `Permohonan ${req.applicantName} ditolak.` };
  }

  if (req.kind === 'building') {
    const type = req.buildingType;
    if (!type) return { ok: false, error: 'Tipe bangunan tidak valid.' };
    const def = BUILDINGS[type];
    let gx = req.gx ?? 0;
    let gz = req.gz ?? 0;
    const zoneCheck = isBuildingZoneAllowed(city, type, gx, gz);
    if (!zoneCheck.allowed) {
      return { ok: false, error: zoneCheck.reason };
    }
    if (placementError(city, gx, gz, def.terrain, type) !== null) {
      const fallback = findPlacement(city, gx, gz, def.terrain, type);
      if (!fallback) return { ok: false, error: 'Lahan bangunan sudah terisi atau tidak memenuhi syarat jalan.' };
      gx = fallback.gx;
      gz = fallback.gz;
    }
    const isPersonal = req.ownerId === 'player-personal';
    const ownerId = isPersonal
      ? 'player-personal'
      : req.ownerId && world.companies[req.ownerId]
        ? req.ownerId
        : `co-${city.id}`;
    const owner = isPersonal ? null : world.companies[ownerId];
    if (isPersonal || owner?.isPlayer) {
      if (world.player.cash < def.cost) return { ok: false, error: 'Dana pemohon belum mencukupi.' };
      world.player.cash -= def.cost;
    } else if (owner && !owner.isPlayer && owner.cash >= def.cost) {
      owner.cash -= def.cost;
    }
    const b = createBuilding(city, type, gx, gz, ownerId, { progress: 0 });
    req.status = 'approved';
    req.decisionNote = note ?? `Disetujui di (${gx},${gz})`;
    logEvent(world, `IMB disetujui: ${b.name} mulai dibangun oleh ${req.applicantName} di ${city.name}.`, 'good');
    return { ok: true, message: `Izin bangunan ${b.name} disetujui.` };
  }

  if (req.kind === 'business') {
    const id = uid('co_perm');
    const co = createCompany(
      id,
      req.companyName || `Usaha ${req.applicantName}`,
      city.id,
      req.sector ?? 'commerce',
      false,
      req.capital ?? 25000,
      '#6db3a8',
    );
    world.companies[id] = co;
    req.status = 'approved';
    req.decisionNote = note ?? 'Izin usaha diterbitkan';
    logEvent(world, `Izin usaha disetujui: ${co.name} (${co.sector}) resmi beroperasi di ${city.name}.`, 'good');
    return { ok: true, message: `Izin usaha ${co.name} disetujui.` };
  }

  if (req.kind === 'identity') {
    const cit = req.applicantId ? city.citizens.find((c) => c.id === req.applicantId) : null;
    if (cit) {
      cit.idVerified = true;
      cit.idNumber = cit.idNumber ?? formatIdNumber(city.id, cit.id);
      cit.happiness = Math.min(100, cit.happiness + 7);
    }
    req.status = 'approved';
    req.decisionNote = note ?? 'Identitas resmi diterbitkan';
    logEvent(world, `Identitas resmi (KTP) diterbitkan untuk ${req.applicantName} di ${city.name}.`, 'good');
    return { ok: true, message: `KTP untuk ${req.applicantName} diterbitkan.` };
  }

  // 'residence'
  if (city.policies.immigrationPolicy === 'closed') {
    return { ok: false, error: 'Kebijakan warga baru sedang ditutup. Ubah kebijakan dulu atau tolak permohonan.' };
  }
  const day = Math.floor(world.time / 24) + 1;
  const familyName = req.householdFamily ?? randomFamilyName(Math.random);
  const household = createHousehold(city.id, familyName, day);
  household.savings = req.citizenSavings ?? 1800;
  world.households[household.id] = household;

  const citizen = createCitizen(city.id, Math.random, day, {
    name: req.applicantName,
    familyName,
    age: req.citizenAge ?? 25,
    sex: req.citizenSex ?? 'male',
    education: req.citizenEducation ?? 'secondary',
    householdId: household.id,
  });
  citizen.money = Math.round((req.citizenSavings ?? 1800) * 0.25);
  citizen.idVerified = city.policies.identityPolicy === 'auto';
  citizen.idNumber = citizen.idVerified ? formatIdNumber(city.id, citizen.id) : undefined;
  household.memberIds.push(citizen.id);
  city.citizens.push(citizen);
  city.population = city.citizens.length;

  // Assign open job if available
  const openJob = Object.values(city.buildings).find(
    (b) => b.progress >= 1 && BUILDINGS[b.type].jobs > b.workers.length,
  );
  if (openJob) {
    citizen.jobId = openJob.id;
    openJob.workers.push(citizen.id);
    citizen.wage = sectorWage(BUILDINGS[openJob.type].category) + educationWageBonus(citizen.education);
  }

  req.status = 'approved';
  req.decisionNote = note ?? 'Izin tinggal disetujui';
  logEvent(world, `${citizen.name} resmi diizinkan tinggal di ${city.name}.`, 'good');

  if (!citizen.idVerified && city.policies.identityPolicy === 'review') {
    submitIdentityPermit(world, city, citizen);
  }
  return { ok: true, message: `Izin tinggal untuk ${citizen.name} disetujui.` };
}

export function setCityPolicy(world: WorldState, city: CityState, patch: Partial<CityPolicies>): void {
  city.policies = {
    ...city.policies,
    ...patch,
    restrictedZones: patch.restrictedZones ? [...patch.restrictedZones] : [...city.policies.restrictedZones],
  };
  logEvent(world, `Kebijakan pemerintahan ${city.name} diperbarui oleh Wali Kota.`, 'info');
}

export function toggleCityRestrictedZone(world: WorldState, city: CityState, zoneId: string): void {
  const exists = city.policies.restrictedZones.includes(zoneId);
  const next = exists
    ? city.policies.restrictedZones.filter((z) => z !== zoneId)
    : [...city.policies.restrictedZones, zoneId];
  setCityPolicy(world, city, { restrictedZones: next });
}

export function seedInitialGovernmentPermits(world: WorldState, city: CityState): void {
  if (world.player.mode !== 'government') return;
  const aiCo = world.companies[`co-${city.id}`];
  const sampleTypes: BuildingType[] = ['shop', 'house_mid', 'workshop', 'coffee'];
  for (const bt of sampleTypes) {
    const pos = findPlacement(city, 4, 4, BUILDINGS[bt].terrain, bt);
    if (pos) {
      submitBuildingPermit(world, city, {
        applicantName: aiCo?.name ?? `Pengembang ${city.name}`,
        ownerId: aiCo?.id ?? `co-${city.id}`,
        buildingType: bt,
        gx: pos.gx,
        gz: pos.gz,
      });
      break;
    }
  }

  const bizApplicant = city.citizens.find((c) => !c.isPlayerCharacter && c.age >= 22) ?? city.citizens[0];
  if (bizApplicant) {
    submitBusinessPermit(world, city, {
      applicantName: bizApplicant.name,
      applicantId: bizApplicant.id,
      companyName: `CV ${bizApplicant.familyName} Mandiri`,
      sector: city.kind === 'industry' ? 'industry' : city.kind === 'agriculture' ? 'agriculture' : 'commerce',
      capital: 28000,
    });
  }

  const idCitizen = city.citizens.find((c) => !c.isPlayerCharacter && c.age >= 17 && c.age <= 26);
  if (idCitizen) {
    idCitizen.idVerified = false;
    idCitizen.idNumber = undefined;
    submitIdentityPermit(world, city, idCitizen);
  }

  const familyName = randomFamilyName(Math.random);
  const sex: Sex = Math.random() > 0.5 ? 'male' : 'female';
  submitResidencePermit(world, city, {
    applicantName: randomCitizenName(Math.random, sex, familyName),
    familyName,
    age: 26,
    sex,
    education: 'vocational',
    savings: 3400,
  });
}

export function generateDailyPermits(world: WorldState, city: CityState): void {
  const pendingCount = city.permits.filter((p) => p.status === 'pending').length;
  if (pendingCount >= 10) return;

  // 1. Building permit from AI business or housing demand
  if (city.policies.buildingPermit === 'review' && Math.random() < 0.72) {
    const aiCo = world.companies[`co-${city.id}`];
    if (aiCo) {
      const candidates: BuildingType[] =
        city.citizens.length > 75
          ? ['house', 'house_mid', 'shop', 'coffee', 'apartment']
          : ['shop', 'bakery', 'warehouse', 'house'];
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const pos = findPlacement(
        city,
        Math.floor(Math.random() * 12) + 2,
        Math.floor(Math.random() * 12) + 2,
        BUILDINGS[chosen].terrain,
        chosen,
      );
      if (pos) {
        submitBuildingPermit(world, city, {
          applicantName: aiCo.name,
          ownerId: aiCo.id,
          buildingType: chosen,
          gx: pos.gx,
          gz: pos.gz,
        });
      }
    }
  }

  // 2. Business license application
  if (city.policies.businessPermit === 'review' && Math.random() < 0.45) {
    const citizen = city.citizens.find((c) => !c.isPlayerCharacter && c.age >= 22 && c.money > 150);
    if (citizen) {
      const sectors: Company['sector'][] = ['commerce', 'agriculture', 'industry', 'logistics', 'construction'];
      const sector = sectors[Math.floor(Math.random() * sectors.length)];
      submitBusinessPermit(world, city, {
        applicantName: citizen.name,
        applicantId: citizen.id,
        companyName: `PT ${citizen.familyName} Jaya`,
        sector,
        capital: 22000 + Math.round(Math.random() * 18000),
      });
    }
  }

  // 3. Identity card application for any unverified resident >= 17
  if (city.policies.identityPolicy === 'review') {
    const unverified = city.citizens.find((c) => !c.isPlayerCharacter && c.age >= 17 && !c.idVerified);
    if (unverified) submitIdentityPermit(world, city, unverified);
  }
}
