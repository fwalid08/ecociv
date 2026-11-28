import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld } from '../data/initialWorld';
import { BUILDINGS } from '../data/buildings';
import { createBuilding, findPlacement } from '../entities/Factory';
import { syncHousingListings } from './GovernmentSystem';
import { zoneOfCell } from '../world/grid';
import {
  buildBuilding,
  buyPersonalCar,
  buyPersonalHome,
  createPlayerCompany,
  decidePermitAction,
  sellPersonalProperty,
  toggleRestrictedZoneAction,
  updateCityPolicyAction,
} from '../actions';
import {
  submitBuildingPermit,
  submitBusinessPermit,
  submitIdentityPermit,
  submitResidencePermit,
} from './permits';

describe('Government policies & permit workflow', () => {
  it('enforces restricted zones and industrial zoning rules on building placement', () => {
    const world = createInitialWorld('Wali Kota', 'Pemerintah Kota', { mode: 'government', layoutSeed: 4242 });
    const city = world.cities[world.activeCityId];

    // Pick a valid placement for a shop and restrict its zone
    const pos = findPlacement(city, 4, 4, BUILDINGS.shop.terrain, 'shop');
    assert.ok(pos, 'Should find valid placement for shop');
    const zone = zoneOfCell(pos.gx, pos.gz);

    toggleRestrictedZoneAction(world, zone.id);
    assert.ok(city.policies.restrictedZones.includes(zone.id));

    const blocked = buildBuilding(world, 'shop', pos.gx, pos.gz);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error ?? '', /ditutup/);

    // Re-open zone and test approval flow
    toggleRestrictedZoneAction(world, zone.id);
    city.permits = [];
    const req = submitBuildingPermit(world, city, {
      applicantName: 'PT Maju Bersama',
      ownerId: `co-${city.id}`,
      buildingType: 'shop',
      gx: pos.gx,
      gz: pos.gz,
    });
    assert.ok(req);
    const countBefore = Object.keys(city.buildings).length;
    const approved = decidePermitAction(world, req.id, 'approve');
    assert.equal(approved.ok, true);
    assert.equal(Object.keys(city.buildings).length, countBefore + 1);
  });

  it('handles business, identity, and residence permit approval & rejection accurately', () => {
    const world = createInitialWorld('Wali Kota', 'Pemerintah Kota', { mode: 'government', layoutSeed: 7777 });
    const city = world.cities[world.activeCityId];
    city.permits = [];

    // 1. Business permit approve vs reject
    const bizApprove = submitBusinessPermit(world, city, {
      applicantName: 'Budi Santoso',
      companyName: 'CV Nusantara Karya',
      sector: 'commerce',
      capital: 22000,
    });
    const bizReject = submitBusinessPermit(world, city, {
      applicantName: 'Andi Wijaya',
      companyName: 'PT Tolak Jaya',
      sector: 'industry',
      capital: 19000,
    });
    assert.ok(bizApprove && bizReject);
    const compBefore = Object.keys(world.companies).length;
    assert.equal(decidePermitAction(world, bizApprove.id, 'approve').ok, true);
    assert.equal(Object.keys(world.companies).length, compBefore + 1);
    assert.equal(decidePermitAction(world, bizReject.id, 'reject').ok, true);
    assert.equal(Object.keys(world.companies).length, compBefore + 1);

    // 2. Identity permit approval verifies citizen & assigns KTP number
    const targetCit = city.citizens[0];
    targetCit.idVerified = false;
    targetCit.idNumber = undefined;
    const idReq = submitIdentityPermit(world, city, targetCit);
    assert.ok(idReq);
    assert.equal(decidePermitAction(world, idReq.id, 'approve').ok, true);
    assert.equal(targetCit.idVerified, true);
    assert.match(targetCit.idNumber ?? '', /^KTP-/);

    // 3. Residence permit: approve adds citizen, closed immigration blocks approval
    const resReq = submitResidencePermit(world, city, {
      applicantName: 'Siti Rahma',
      familyName: 'Rahma',
      age: 27,
      sex: 'female',
      education: 'university',
      savings: 4500,
    });
    assert.ok(resReq);
    updateCityPolicyAction(world, { immigrationPolicy: 'closed' });
    const closedAttempt = decidePermitAction(world, resReq.id, 'approve');
    assert.equal(closedAttempt.ok, false);

    updateCityPolicyAction(world, { immigrationPolicy: 'review' });
    const popBefore = city.citizens.length;
    assert.equal(decidePermitAction(world, resReq.id, 'approve').ok, true);
    assert.equal(city.citizens.length, popBefore + 1);
  });

  it('queues entrepreneur company creation when city businessPermit policy is set to review', () => {
    const world = createInitialWorld('Wira', 'Usaha Uji', { mode: 'entrepreneur', tier: 'starter', layoutSeed: 5555 });
    const city = world.cities[world.activeCityId];
    city.policies.businessPermit = 'review';
    const res = createPlayerCompany(world, 'Usaha Uji', 'commerce');
    assert.equal(res.ok, true);
    assert.ok(city.permits.some((p) => p.kind === 'business' && p.companyName === 'Usaha Uji' && p.status === 'pending'));
  });

  it('enforces mode separation and supports personal property & car ownership for entrepreneurs', () => {
    const world = createInitialWorld('Bima', 'Usaha Bima', { mode: 'entrepreneur', tier: 'zero', layoutSeed: 8888 });
    const city = world.cities[world.activeCityId];

    // Entrepreneur cannot build municipal-only buildings or invoke government policy actions
    const policePos = findPlacement(city, 4, 4, BUILDINGS.police.terrain, 'police');
    assert.ok(policePos);
    const govOnly = buildBuilding(world, 'police', policePos.gx, policePos.gz);
    assert.equal(govOnly.ok, false);
    assert.match(govOnly.error ?? '', /Pemerintah/);

    const policyAttempt = updateCityPolicyAction(world, { buildingPermit: 'review' });
    assert.equal(policyAttempt.ok, false);

    // Zero-tier entrepreneur with sufficient cash can build or buy a personal house without a company
    world.player.cash = 80000;
    const housePos = findPlacement(city, 6, 6, BUILDINGS.house.terrain, 'house');
    assert.ok(housePos);
    const builtHome = buildBuilding(world, 'house', housePos.gx, housePos.gz);
    assert.equal(builtHome.ok, true);
    const personalHouse = Object.values(city.buildings).find((b) => b.ownerId === 'player-personal');
    assert.ok(personalHouse, 'Built house should belong to player-personal');

    // Listing a completed vacant owned house for sale
    personalHouse.progress = 1;
    personalHouse.householdId = null;
    const listed = sellPersonalProperty(world, personalHouse.id);
    assert.equal(listed.ok, true);
    assert.ok(city.housingListings.some((l) => l.buildingId === personalHouse.id));

    // Create a vacant city house, sync market listings, then buy home & car
    const cityHousePos = findPlacement(city, 8, 8, BUILDINGS.house.terrain, 'house');
    assert.ok(cityHousePos);
    createBuilding(city, 'house', cityHousePos.gx, cityHousePos.gz, 'city', { progress: 1 });
    syncHousingListings(world, city);
    const cityListing = city.housingListings.find((l) => l.sellerId === 'city') ?? city.housingListings[0];
    assert.ok(cityListing, 'City should have at least one housing listing');
    const bought = buyPersonalHome(world, cityListing.id);
    assert.equal(bought.ok, true);

    const boughtCar = buyPersonalCar(world);
    assert.equal(boughtCar.ok, true);
    const pc = city.citizens.find((c) => c.id === world.player.citizenId);
    assert.ok(pc?.vehicleId, 'Player citizen should now own a car');
  });
});
