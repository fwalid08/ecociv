import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { CITY_PLANS } from '../data/cities';
import { BUILDINGS } from '../data/buildings';
import { buildGrid, footprintCells, hasRoadNeighbor, hasWaterNeighbor, GRID } from './grid';
import { generateWorldPlans } from './layoutGenerator';

describe('generateWorldPlans', () => {
  it('generates distinct randomized city layouts across seeds with all 4 road types and 6 modern buildings', () => {
    const plansA = generateWorldPlans(CITY_PLANS, 10101);
    const plansB = generateWorldPlans(CITY_PLANS, 90909);

    assert.equal(plansA.length, 3);
    assert.equal(plansB.length, 3);

    let differs = false;
    const requiredModern = ['apartment', 'hospital', 'police', 'fire_station', 'military', 'power_substation'] as const;

    for (let idx = 0; idx < plansA.length; idx++) {
      const a = plansA[idx];
      const b = plansB[idx];

      // Distinct across seeds
      const sigA = `${a.layout.roadsX.join(',')}|${a.layout.roadsZ.join(',')}|${a.buildings.map((x) => `${x.type}@${x.gx},${x.gz}`).join(';')}`;
      const sigB = `${b.layout.roadsX.join(',')}|${b.layout.roadsZ.join(',')}|${b.buildings.map((x) => `${x.type}@${x.gx},${x.gz}`).join(';')}`;
      if (sigA !== sigB) differs = true;

      // All 4 road kinds must exist in every city
      const kinds = new Set([
        ...Object.values(a.layout.roadsXKinds ?? {}),
        ...Object.values(a.layout.roadsZKinds ?? {}),
      ]);
      assert.ok(kinds.has('dirt'), `${a.name} missing dirt road`);
      assert.ok(kinds.has('asphalt'), `${a.name} missing asphalt road`);
      assert.ok(kinds.has('freight'), `${a.name} missing freight route`);
      assert.ok(a.layout.overpass, `${a.name} missing overpass`);
      assert.equal(a.layout.overpass!.start, 0);
      assert.equal(a.layout.overpass!.end, GRID - 1);

      // All 6 modern buildings must exist
      const types = new Set(a.buildings.map((x) => x.type));
      for (const mod of requiredModern) {
        assert.ok(types.has(mod), `${a.name} missing modern building ${mod}`);
      }

      // Every placed building must be non-overlapping, in bounds, road-adjacent, and wateredge near water
      const grid = buildGrid(a.layout);
      const occupied = new Set<string>();
      for (const bp of a.buildings) {
        const cells = footprintCells(bp.type, bp.gx, bp.gz);
        for (const c of cells) {
          assert.ok(c.gx >= 0 && c.gz >= 0 && c.gx < GRID && c.gz < GRID, 'Out of bounds');
          assert.equal(grid[c.gz][c.gx], 'grass', `Cell (${c.gx},${c.gz}) not grass`);
          const k = `${c.gx},${c.gz}`;
          assert.ok(!occupied.has(k), `Overlapping building cell ${k}`);
          occupied.add(k);
        }
        assert.ok(hasRoadNeighbor({ grid }, bp.gx, bp.gz, bp.type), `${bp.type} not adjacent to road`);
        if (BUILDINGS[bp.type].terrain === 'wateredge') {
          assert.ok(hasWaterNeighbor({ grid }, bp.gx, bp.gz, bp.type), `${bp.type} not adjacent to water`);
        }
      }
    }

    assert.ok(differs, 'Layouts did not vary across different seeds');
  });

  it('separates freight truck routing from passenger car routing', async () => {
    const { RoadNetwork } = await import('./grid');
    const plans = generateWorldPlans(CITY_PLANS, 2026);
    const layout = plans[0].layout;
    const net = new RoadNetwork(layout);
    const start = net.nodes[0].id;
    const end = net.nodes[net.nodes.length - 1].id;
    const freightPath = net.pathBetweenNodes(start, end, 'freight');
    const passengerPath = net.pathBetweenNodes(start, end, 'passenger');
    assert.ok(freightPath.length >= 2);
    assert.ok(passengerPath.length >= 2);
    assert.notDeepEqual(freightPath, passengerPath, 'Freight trucks and passenger cars should choose distinct corridors across the city');
  });
});

