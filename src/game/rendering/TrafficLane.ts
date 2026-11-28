export interface Vec2 {
  x: number;
  z: number;
}

export type TrafficAxis = 'ns' | 'ew';
export type SignalState = 'green' | 'yellow' | 'red';

export interface LaneRoute {
  points: Vec2[];
  /** distance along the lane where each route node is reached */
  nodeDistances: number[];
  length: number;
  closed: boolean;
}

const EPS = 0.02;

function dir(a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}

/** Right-hand side normal for a direction (x, z). */
function right(d: Vec2): Vec2 {
  return { x: -d.z, z: d.x };
}

function add(a: Vec2, b: Vec2, scale = 1): Vec2 {
  return { x: a.x + b.x * scale, z: a.z + b.z * scale };
}

function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function sameDirection(a: Vec2, b: Vec2): boolean {
  return Math.abs(a.x - b.x) < 0.01 && Math.abs(a.z - b.z) < 0.01;
}

/**
 * Builds a lane-following polyline for a sequence of intersection nodes.
 * Vehicles curve through the intersection; pedestrians round the outside
 * corner, keeping them on the sidewalk / zebra area.
 */
export function buildLaneRoute(
  nodes: Vec2[],
  offset: number,
  closed: boolean,
  corner: 'center' | 'outside' = 'center',
): LaneRoute {
  const pts: Vec2[] = [];
  const nodePointIndex: number[] = [];
  const n = nodes.length;

  const push = (p: Vec2) => {
    const last = pts[pts.length - 1];
    if (last && distance(last, p) < 0.04) return pts.length - 1;
    pts.push(p);
    return pts.length - 1;
  };

  if (n === 0) return { points: [], nodeDistances: [], length: 0, closed };
  if (n === 1) {
    const p = { x: nodes[0].x, z: nodes[0].z };
    return { points: [p], nodeDistances: [0], length: 0, closed };
  }

  for (let i = 0; i < n; i++) {
    const b = nodes[i];
    const hasPrev = closed || i > 0;
    const hasNext = closed || i < n - 1;
    const prev = nodes[(i - 1 + n) % n];
    const next = nodes[(i + 1) % n];

    if (!hasPrev) {
      const d = dir(b, next);
      nodePointIndex[i] = push(add(b, right(d), offset));
      continue;
    }
    if (!hasNext) {
      const d = dir(prev, b);
      nodePointIndex[i] = push(add(b, right(d), offset));
      continue;
    }

    const din = dir(prev, b);
    const dout = dir(b, next);
    const a = add(b, right(din), offset);
    const c = add(b, right(dout), offset);
    nodePointIndex[i] = push(a);

    if (sameDirection(din, dout)) continue;

    const control =
      corner === 'center'
        ? { x: b.x, z: b.z }
        : add(add(b, right(din), offset), right(dout), offset);

    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      push({
        x: mt * mt * a.x + 2 * mt * t * control.x + t * t * c.x,
        z: mt * mt * a.z + 2 * mt * t * control.z + t * t * c.z,
      });
    }
  }

  // cumulative lengths, including the closing segment for loops
  const cum: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cum[i] = cum[i - 1] + distance(pts[i - 1], pts[i]);
  }
  let length = cum[cum.length - 1] ?? 0;
  if (closed && pts.length > 1) length += distance(pts[pts.length - 1], pts[0]);

  const nodeDistances = nodePointIndex.map((idx) => cum[idx] ?? 0);
  return { points: pts, nodeDistances, length, closed };
}

/** Distance forward along a closed loop. */
export function forwardDistance(from: number, to: number, length: number): number {
  let d = to - from;
  if (length <= 0) return 0;
  d %= length;
  if (d < 0) d += length;
  return d;
}

export { distance as distance2d };
