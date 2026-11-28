import type { Building, CityState, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { findPlacement } from '../entities/Factory';
import { cellAt, footprintCells, footprintDims } from './grid';

/**
 * Older saves were written before building footprints became rectangular.
 * Their coordinates were valid for a 1x1 footprint, so after the change a
 * factory or park can cover a road cell. Move any such building to the
 * nearest legal lot instead of letting it sit on the asphalt.
 */
export function migrateWorld(world: WorldState): number {
  let moved = 0;
  if (!world.player.mode) world.player.mode = 'entrepreneur';
  if (!world.player.startTier) world.player.startTier = 'tycoon';
  if (world.player.citizenId === undefined) world.player.citizenId = null;
  if (!world.player.cityId) world.player.cityId = world.activeCityId ?? 'greenfield';
  for (const city of Object.values(world.cities)) {
    if (!city.policies) {
      city.policies = {
        buildingPermit: world.player.mode === 'government' ? 'review' : 'auto',
        businessPermit: world.player.mode === 'government' ? 'review' : 'auto',
        identityPolicy: world.player.mode === 'government' ? 'review' : 'auto',
        immigrationPolicy: world.player.mode === 'government' ? 'review' : 'open',
        allowIndustrialNearHomes: true,
        restrictedZones: [],
      };
    }
    if (!city.permits) city.permits = [];
    moved += relocateInvalidBuildings(city);
    for (const c of city.citizens) {
      if (!c.nasab) {
        c.nasab = `${c.sex === 'male' ? 'bin' : 'binti'} ${c.fatherName ?? `Tetua ${c.familyName}`}`;
      }
      if (c.idVerified === undefined) {
        c.idVerified = c.age >= 17;
        const code = city.id === 'greenfield' ? 'GF' : city.id === 'ironvale' ? 'IV' : 'PT';
        if (c.idVerified && !c.idNumber) {
          c.idNumber = `KTP-${code}-${c.id.replace(/[^a-zA-Z0-9]/g, '').slice(-5).toUpperCase()}`;
        }
      }
    }
  }
  return moved;
}

function relocateInvalidBuildings(city: CityState): number {
  const list = Object.values(city.buildings);
  if (!list.length) return 0;

  const invalid: Building[] = [];
  for (const b of list) {
    const cells = footprintCells(b.type, b.gx, b.gz);
    let bad = false;
    for (const c of cells) {
      const kind = cellAt(city, c.gx, c.gz);
      if (kind !== 'grass') {
        bad = true;
        break;
      }
      let shared = false;
      for (const other of list) {
        if (other.id === b.id) continue;
        const others = footprintCells(other.type, other.gx, other.gz);
        if (others.some((o) => o.gx === c.gx && o.gz === c.gz)) {
          shared = true;
          break;
        }
      }
      if (shared) {
        bad = true;
        break;
      }
    }
    if (bad) invalid.push(b);
  }
  if (!invalid.length) return 0;

  invalid.sort((a, b) => {
    const da = footprintDims(a.type);
    const db = footprintDims(b.type);
    return db.w * db.d - da.w * da.d;
  });
  for (const b of invalid) delete city.buildings[b.id];

  let moved = 0;
  for (const b of invalid) {
    const def = BUILDINGS[b.type];
    const pos = findPlacement(city, b.gx, b.gz, def.terrain, b.type);
    if (pos) {
      b.gx = pos.gx;
      b.gz = pos.gz;
      moved += 1;
    }
    city.buildings[b.id] = b;
  }
  return moved;
}
