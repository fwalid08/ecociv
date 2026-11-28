import * as THREE from 'three';
import type { VehicleKind, VehicleRig } from '../rendering/VehicleFactory';
import { dampAngle } from '../rendering/FollowPath';
import { forwardDistance, type LaneRoute, type SignalState, type TrafficAxis, type Vec2 } from '../rendering/TrafficLane';

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export interface LaneStop {
  /** distance along the lane at the stop line */
  d: number;
  nodeId: string;
  axis: TrafficAxis;
}

interface Sample {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
}

export class VehicleActor {
  id: string;
  rig: VehicleRig;
  kind: VehicleKind;
  label: string;
  cruiseSpeed: number;
  /** cap applied by the traffic manager (car ahead, pedestrian) */
  speedCap = Infinity;
  oneShot = false;
  shipmentId?: string;

  private points: Vec2[];
  private cum: number[] = [];
  private length = 1;
  private closed: boolean;
  private distance = 0;
  private speed: number;
  private heading = 0;
  private lastDistance = 0;
  private stops: LaneStop[] = [];
  private signalAt: ((nodeId: string, axis: TrafficAxis) => SignalState) | null = null;
  private blockedAt: ((nodeId: string) => boolean) | null = null;
  private tmp = new THREE.Vector3();
  private tmpTan = new THREE.Vector3();

  constructor(
    id: string,
    rig: VehicleRig,
    lane: LaneRoute,
    opts: { label: string; cruiseSpeed?: number; startAt?: number; shipmentId?: string; oneShot?: boolean } = { label: 'Kendaraan' },
  ) {
    this.id = id;
    this.rig = rig;
    this.kind = rig.kind;
    this.label = opts.label;
    this.cruiseSpeed = opts.cruiseSpeed ?? (rig.kind === 'truck' ? 3.8 : rig.kind === 'van' ? 4.6 : 5.4);
    this.speed = this.cruiseSpeed;
    this.oneShot = opts.oneShot ?? false;
    this.shipmentId = opts.shipmentId;
    this.points = lane.points.length >= 2 ? lane.points : [{ x: 0, z: 0 }, { x: 0.1, z: 0 }];
    this.closed = lane.closed && !this.oneShot;
    this.buildCumulative();
    this.distance = (opts.startAt ?? Math.random()) * this.length;
    if (this.closed) this.distance %= this.length;
    this.lastDistance = this.distance;
    this.rig.group.userData.pick = { kind: 'vehicle', id };
    this.applyTransform(0);
  }

  private buildCumulative(): void {
    this.cum = [0];
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i - 1];
      const b = this.points[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
    }
    let len = this.cum[this.cum.length - 1] ?? 0;
    if (this.closed && this.points.length > 1) {
      const a = this.points[this.points.length - 1];
      const b = this.points[0];
      len += Math.hypot(b.x - a.x, b.z - a.z);
    }
    this.length = Math.max(0.001, len);
  }

  setLaneStops(stops: LaneStop[]): void {
    this.stops = stops;
  }

  setSignalProvider(fn: (nodeId: string, axis: TrafficAxis) => SignalState): void {
    this.signalAt = fn;
  }

  setPedestrianProvider(fn: (nodeId: string) => boolean): void {
    this.blockedAt = fn;
  }

  private sample(d: number): Sample {
    let dist = d;
    if (this.closed) {
      dist %= this.length;
      if (dist < 0) dist += this.length;
    } else {
      dist = Math.max(0, Math.min(this.length, dist));
    }

    const lastIdx = this.points.length - 1;
    let i = 0;
    while (i < lastIdx && this.cum[i + 1] <= dist) i++;
    let a: Vec2;
    let b: Vec2;
    let segStart: number;
    let segLen: number;
    if (this.closed && i >= lastIdx) {
      // closing segment from the last point back to the first
      a = this.points[lastIdx];
      b = this.points[0];
      segStart = this.cum[lastIdx];
      segLen = this.length - this.cum[lastIdx];
    } else if (!this.closed && i >= lastIdx) {
      a = this.points[lastIdx - 1] ?? this.points[0];
      b = this.points[lastIdx] ?? this.points[0];
      segStart = this.cum[lastIdx - 1] ?? 0;
      segLen = (this.cum[lastIdx] ?? 0) - segStart;
    } else {
      a = this.points[i];
      b = this.points[i + 1];
      segStart = this.cum[i];
      segLen = this.cum[i + 1] - this.cum[i];
    }
    const t = segLen > 0.0001 ? Math.min(1, Math.max(0, (dist - segStart) / segLen)) : 0;
    this.tmp.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
    const tx = b.x - a.x;
    const tz = b.z - a.z;
    const tl = Math.hypot(tx, tz) || 1;
    this.tmpTan.set(tx / tl, 0, tz / tl);
    return { pos: this.tmp, tangent: this.tmpTan };
  }

  private applyTransform(dt: number): void {
    const { pos, tangent } = this.sample(this.distance);
    this.rig.group.position.set(pos.x, 0.1, pos.z);
    const targetHeading = Math.atan2(-tangent.z, tangent.x);
    this.heading = dt > 0 ? dampAngle(this.heading, targetHeading, 7, dt) : targetHeading;
    this.rig.group.rotation.y = this.heading;
    const bob = Math.sin(this.distance * 2.3) * 0.006 * Math.min(1, this.speed / 4);
    this.rig.body.position.y = bob;
    this.rig.body.rotation.z = Math.sin(this.distance * 1.7) * 0.01 * Math.min(1, this.speed / 4);
  }

  update(dt: number): void {
    if (dt <= 0) return;

    let targetSpeed = this.cruiseSpeed;
    let nearestGap = Infinity;
    let mustStop = false;

    for (const stop of this.stops) {
      const gap = this.closed
        ? forwardDistance(this.distance, stop.d, this.length)
        : stop.d - this.distance;
      if (gap < -0.6) continue;
      if (this.closed && gap > 18) continue;
      if (!this.closed && gap > 18) continue;
      if (gap >= nearestGap) continue;

      nearestGap = gap;
      const state = this.signalAt ? this.signalAt(stop.nodeId, stop.axis) : 'green';
      const pedestrian = this.blockedAt ? this.blockedAt(stop.nodeId) : false;
      mustStop = state === 'red' || pedestrian || (state === 'yellow' && gap > 3.2);
    }

    if (nearestGap < 11) {
      if (mustStop) {
        // approach the stop line smoothly and never roll through it
        targetSpeed = Math.min(targetSpeed, Math.max(0, (nearestGap - 0.55) * 1.25));
      } else if (nearestGap < 4) {
        targetSpeed = Math.min(targetSpeed, this.cruiseSpeed);
      }
    }

    if (this.oneShot) {
      const remaining = this.length - this.distance;
      targetSpeed = Math.min(targetSpeed, Math.max(0, remaining * 0.7));
    }

    targetSpeed = Math.min(targetSpeed, this.speedCap);
    this.speedCap = Infinity;
    this.speed = damp(this.speed, targetSpeed, targetSpeed < this.speed ? 5.2 : 2.1, dt);
    if (this.speed < 0.08) this.speed = 0;

    let step = this.speed * dt;
    if (mustStop && nearestGap < 12) {
      const allowed = Math.max(0, nearestGap - 0.45);
      if (step > allowed) step = allowed;
    }
    if (this.oneShot) {
      this.distance = Math.min(this.length, this.distance + step);
    } else if (this.closed) {
      this.distance = (this.distance + step) % this.length;
      if (this.distance < 0) this.distance += this.length;
    } else {
      this.distance = Math.min(this.length, this.distance + step);
    }

    let travelled = this.distance - this.lastDistance;
    if (this.closed && travelled < -this.length / 2) travelled += this.length;
    this.lastDistance = this.distance;
    const spin = Math.max(0, travelled) / this.rig.wheelRadius;
    for (const w of this.rig.wheels) w.rotation.x += spin;
    this.applyTransform(dt);
  }

  /** Shift backwards along the lane, used by the traffic manager to stop overlap. */
  retreat(amount: number): boolean {
    if (amount <= 0) return false;
    const before = this.distance;
    if (this.closed) {
      this.distance = (this.distance - amount + this.length) % this.length;
    } else {
      this.distance = Math.max(0, this.distance - amount);
    }
    const moved = Math.abs(this.distance - before) > 0.001;
    this.lastDistance = this.distance;
    this.applyTransform(0);
    return moved;
  }

  /** Shift forwards along the lane; used to unpin vehicles spawned on top of each other. */
  advance(amount: number): void {
    if (amount <= 0) return;
    if (this.closed) {
      this.distance = (this.distance + amount) % this.length;
    } else {
      this.distance = Math.min(this.length, this.distance + amount);
    }
    this.lastDistance = this.distance;
    this.applyTransform(0);
  }

  dispose(): void {
    this.rig.group.removeFromParent();
  }

  get position(): THREE.Vector3 {
    return this.rig.group.position;
  }

  get route(): Vec2[] {
    return this.points;
  }

  get progress(): number {
    return this.closed ? this.distance / this.length : this.distance / this.length;
  }

  get forward(): { x: number; z: number } {
    return { x: Math.cos(this.heading), z: -Math.sin(this.heading) };
  }

  get currentSpeed(): number {
    return this.speed;
  }
}
