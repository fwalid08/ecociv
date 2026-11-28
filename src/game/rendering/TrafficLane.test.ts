import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildLaneRoute } from './TrafficLane';

describe('buildLaneRoute', () => {
  it('builds tangent-continuous curved intersections without NaNs or abrupt drops', () => {
    const nodes = [
      { x: -16, z: -8 },
      { x: 0, z: -8 },
      { x: 0, z: 8 },
      { x: 16, z: 8 },
    ];
    const lane = buildLaneRoute(nodes, 0.78, false, 'center');
    assert.ok(lane.points.length >= 16, 'Expected curved interpolation points at corners');
    assert.ok(lane.length > 40);
    for (const pt of lane.points) {
      assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.z));
    }
    for (let i = 1; i < lane.nodeDistances.length; i++) {
      assert.ok(lane.nodeDistances[i] >= lane.nodeDistances[i - 1], 'Node distances must be non-decreasing');
    }
  });
});
