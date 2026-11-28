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
  /** cap applied by the traffic manager (car ahead, yielding, pedestrian) */
  speedCap = Infinity;
  oneShot = false;
  offMapLoop = false;
  shipmentId?: string;
  parked = false;

  private points: Vec2[];
  private cum: number[] = [];
  private length = 1;
  private closed: boolean;
  private distance = 0;
  private speed: number;
  private heading = 0;
  private pitch = 0;
  private lastDistance = 0;
  private stops: LaneStop[] = [];
  private signalAt: ((nodeId: string, axis: TrafficAxis) => SignalState) | null = null;
  private blockedAt: ((nodeId: string) => boolean) | null = null;
  private heightAt: ((x: number, z: number) => number) | null = null;
  private tmp = new THREE.Vector3();
  private tmpTan = new THREE.Vector3();

  constructor(
    id: string,
    rig: VehicleRig,
    lane: LaneRoute,
    opts: {
      label: string;
      cruiseSpeed?: number;
      startAt?: number;
      shipmentId?: string;
      oneShot?: boolean;
      offMapLoop?: boolean;
      parked?: boolean;
    } = { label: 'Kendaraan' },
  ) {
    this.id = id;
    this.rig = rig;
    this.kind = rig.kind;
    this.label = opts.label;
    this.cruiseSpeed = opts.cruiseSpeed ?? (rig.kind === 'truck' ? 3.8 : rig.kind === 'bus' ? 4.2 : rig.kind === 'van' ? 4.6 : 5.4);
    this.speed = this.cruiseSpeed;
    this.oneShot = opts.oneShot ?? false;
    this.offMapLoop = opts.offMapLoop ?? false;
    this.shipmentId = opts.shipmentId;
    this.parked = opts.parked ?? false;
    this.points = lane.points.length >= 2 ? lane.points : [{ x: 0, z: 0 }, { x: 0.1, z: 0 }];
    this.closed = lane.closed && !this.oneShot && !this.offMapLoop;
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

  setRoute(lane: LaneRoute, stops: LaneStop[] = [], oneShot = true, preserveHeading = false): void {
    this.points = lane.points.length >= 2 ? lane.points : [{ x: 0, z: 0 }, { x: 0.1, z: 0 }];
    this.oneShot = oneShot;
    this.offMapLoop = false;
    this.closed = lane.closed && !oneShot;
    this.parked = false;
    this.stops = stops;
    this.buildCumulative();
    this.distance = 0;
    this.lastDistance = 0;
    this.speed = 0;
    if (!preserveHeading) {
      this.applyTransform(0);
    } else {
      const { pos } = this.sample(0);
      const y = this.heightAt ? this.heightAt(pos.x, pos.z) : 0.1;
      this.rig.group.position.set(pos.x, y, pos.z);
    }
  }

  parkAt(x: number, z: number, heading: number): void {
    this.parked = true;
    this.speed = 0;
    this.heading = heading;
    this.pitch = 0;
    this.rig.group.position.set(x, 0.1, z);
    this.rig.group.rotation.y = heading;
    this.rig.group.rotation.z = 0;
    this.rig.body.position.y = 0;
    this.rig.body.rotation.z = 0;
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

  setHeightProvider(fn: ((x: number, z: number) => number) | null): void {
    this.heightAt = fn;
    this.applyTransform(0);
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
    const y = this.heightAt ? this.heightAt(pos.x, pos.z) : 0.1;
    this.rig.group.position.set(pos.x, y, pos.z);
    const targetHeading = Math.atan2(-tangent.z, tangent.x);
    this.heading = dt > 0 ? dampAngle(this.heading, targetHeading, 10, dt) : targetHeading;
    this.rig.group.rotation.y = this.heading;
    if (this.heightAt) {
      const yAhead = this.heightAt(pos.x + tangent.x * 0.7, pos.z + tangent.z * 0.7);
      const yBehind = this.heightAt(pos.x - tangent.x * 0.7, pos.z - tangent.z * 0.7);
      const targetPitch = Math.atan2(yAhead - yBehind, 1.4);
      this.pitch = dt > 0 ? damp(this.pitch, targetPitch, 9, dt) : targetPitch;
      this.rig.group.rotation.z = this.pitch;
    } else {
      this.pitch = 0;
      this.rig.group.rotation.z = 0;
    }
    const bob = Math.sin(this.distance * 2.1) * 0.005 * Math.min(1, this.speed / 4);
    this.rig.body.position.y = bob;
    this.rig.body.rotation.z = Math.sin(this.distance * 1.5) * 0.008 * Math.min(1, this.speed / 4);
  }

  update(dt: number): void {
    if (dt <= 0 || this.parked) return;

    let targetSpeed = this.cruiseSpeed;
    let nearestGap = Infinity;
    let mustStop = false;

    for (const stop of this.stops) {
      const gap = this.closed
        ? forwardDistance(this.distance, stop.d, this.length)
        : stop.d - this.distance;
      if (gap < -0.5 || gap > 18) continue;
      if (gap >= nearestGap) continue;

      nearestGap = gap;
      const state = this.signalAt ? this.signalAt(stop.nodeId, stop.axis) : 'green';
      const pedestrian = this.blockedAt ? this.blockedAt(stop.nodeId) : false;
      mustStop = state === 'red' || pedestrian || (state === 'yellow' && gap > 3.2);
    }

    if (nearestGap < 11 && mustStop) {
      targetSpeed = Math.min(targetSpeed, Math.max(0, (nearestGap - 0.55) * 1.25));
    }

    if (this.oneShot) {
      const remaining = this.length - this.distance;
      if (remaining < 4.5) {
        // Decelerate smoothly down to a gentle pull-in creep so the vehicle finishes cleanly without stalling
        targetSpeed = Math.min(targetSpeed, Math.max(0.7, remaining * 1.15));
      }
    }

    targetSpeed = Math.min(targetSpeed, this.speedCap);
    this.speedCap = Infinity;
    this.speed = damp(this.speed, targetSpeed, targetSpeed < this.speed ? 5.6 : 2.3, dt);
    if (this.speed < 0.06 && targetSpeed < 0.06) this.speed = 0;

    let step = this.speed * dt;
    if (mustStop && nearestGap < 12) {
      const allowed = Math.max(0, nearestGap - 0.45);
      if (step > allowed) step = allowed;
    }

    if (this.offMapLoop) {
      this.distance += step;
      if (this.distance >= this.length) {
        this.distance %= this.length;
        this.lastDistance = this.distance;
        this.applyTransform(0);
        return;
      }
    } else if (this.oneShot) {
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
    return this.length > 0 ? this.distance / this.length : 1;
  }

  get forward(): { x: number; z: number } {
    return { x: Math.cos(this.heading), z: -Math.sin(this.heading) };
  }

  get currentSpeed(): number {
    return this.speed;
  }
}
