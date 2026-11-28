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
  return a.x * b.x + a.z * b.z > 0.995;
}

/**
 * Builds a C1 tangent-continuous lane-following polyline for a sequence of intersection nodes.
 * Vehicles curve smoothly through intersections along right-hand lanes; pedestrians round
 * the outside sidewalk corner cleanly.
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

    const dPrev = distance(prev, b);
    const dNext = distance(b, next);
    const din = dir(prev, b);
    const dout = dir(b, next);
    const pIn = add(b, right(din), offset);
    const pOut = add(b, right(dout), offset);

    if (dPrev < 0.08 || dNext < 0.08 || sameDirection(din, dout)) {
      nodePointIndex[i] = push(pIn);
      continue;
    }

    const dot = din.x * dout.x + din.z * dout.z;
    if (dot < -0.92) {
      // Smooth rounded turnaround bulb if a route reverses along a street
      const apex = add(b, din, Math.max(0.5, Math.abs(offset) * 0.85));
      nodePointIndex[i] = push(pIn);
      const steps = 6;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        push({
          x: mt * mt * pIn.x + 2 * mt * t * apex.x + t * t * pOut.x,
          z: mt * mt * pIn.z + 2 * mt * t * apex.z + t * t * pOut.z,
        });
      }
      continue;
    }

    const det = din.x * dout.z - din.z * dout.x;
    const cornerCtrl =
      Math.abs(det) > 0.02
        ? (() => {
            const diffX = pOut.x - pIn.x;
            const diffZ = pOut.z - pIn.z;
            const t = (diffX * dout.z - diffZ * dout.x) / det;
            return { x: pIn.x + din.x * t, z: pIn.z + din.z * t };
          })()
        : corner === 'center'
          ? { x: b.x, z: b.z }
          : add(pIn, right(dout), offset);

    const maxR = corner === 'center' ? 1.55 : 0.9;
    const r = Math.max(0.25, Math.min(maxR, Math.min(dPrev, dNext) * 0.42 - Math.abs(offset) * 0.65));
    const entryPt = add(cornerCtrl, din, -r);
    const exitPt = add(cornerCtrl, dout, r);

    push(entryPt);
    const steps = 9;
    let midIdx = pts.length - 1;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      const idx = push({
        x: mt * mt * entryPt.x + 2 * mt * t * cornerCtrl.x + t * t * exitPt.x,
        z: mt * mt * entryPt.z + 2 * mt * t * cornerCtrl.z + t * t * exitPt.z,
      });
      if (s === Math.ceil(steps / 2)) midIdx = idx;
    }
    nodePointIndex[i] = midIdx;
  }

  // Cumulative lengths, including the closing segment for loops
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
