import * as THREE from 'three';
import { CELL, HALF_GRID } from '../world/grid';
import { WORLD_SCALE } from './scale';

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

const S = WORLD_SCALE;

export class CameraController {
  camera: THREE.PerspectiveCamera;
  target = new THREE.Vector3(0, 0, 0);
  goalTarget = new THREE.Vector3(0, 0, 0);
  distance = 58 * S;
  goalDistance = 58 * S;
  azimuth = -0.72;
  goalAzimuth = -0.72;
  polar = 0.86;
  goalPolar = 0.86;
  speedScale = 1;
  private keys = new Set<string>();
  private readonly bound = (HALF_GRID * CELL + 4) * S;

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
    this.apply(1);
  }

  resetToOverview(): void {
    this.goalTarget.set(0, 0, 0);
    this.goalDistance = 56 * S;
    this.goalAzimuth = -0.72;
    this.goalPolar = 0.86;
  }

  rotate(dx: number, dy: number): void {
    this.goalAzimuth -= dx * 0.0055;
    this.goalPolar = THREE.MathUtils.clamp(this.goalPolar + dy * 0.0042, 0.32, 1.32);
  }

  zoom(delta: number): void {
    this.goalDistance = THREE.MathUtils.clamp(this.goalDistance * Math.exp(delta * 0.0012), 15 * S, 88 * S);
  }

  pan(dx: number, dy: number): void {
    const factor = this.distance * 0.0016;
    const cos = Math.cos(this.azimuth);
    const sin = Math.sin(this.azimuth);
    this.goalTarget.x += (-dx * cos - dy * sin) * factor;
    this.goalTarget.z += (dx * sin - dy * cos) * factor;
    this.clampTarget();
  }

  moveKeys(dt: number): void {
    const speed = (8 + this.distance * 0.12) * this.speedScale * dt;
    let x = 0;
    let z = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) z -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) z += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    if (x === 0 && z === 0) return;
    const len = Math.hypot(x, z);
    const cos = Math.cos(this.azimuth);
    const sin = Math.sin(this.azimuth);
    this.goalTarget.x += ((x * cos - z * sin) / len) * speed;
    this.goalTarget.z += ((x * sin + z * cos) / len) * speed;
    this.clampTarget();
  }

  keyDown(key: string): void {
    this.keys.add(key.toLowerCase());
  }

  keyUp(key: string): void {
    this.keys.delete(key.toLowerCase());
  }

  clearKeys(): void {
    this.keys.clear();
  }

  /** pos is in logical (grid) units; the camera works in scaled world units. */
  focus(pos: { x: number; z: number }, distance = 26): void {
    this.goalTarget.set(pos.x * S, 0, pos.z * S);
    this.goalDistance = Math.min(this.goalDistance, distance * S);
  }

  private clampTarget(): void {
    this.goalTarget.x = THREE.MathUtils.clamp(this.goalTarget.x, -this.bound, this.bound);
    this.goalTarget.z = THREE.MathUtils.clamp(this.goalTarget.z, -this.bound, this.bound);
  }

  update(dt: number): void {
    this.moveKeys(dt);
    this.target.x = damp(this.target.x, this.goalTarget.x, 6, dt);
    this.target.z = damp(this.target.z, this.goalTarget.z, 6, dt);
    this.distance = damp(this.distance, this.goalDistance, 5, dt);
    this.azimuth = damp(this.azimuth, this.goalAzimuth, 7, dt);
    this.polar = damp(this.polar, this.goalPolar, 7, dt);
    this.apply(dt);
  }

  private apply(_dt: number): void {
    const sinP = Math.sin(this.polar);
    const x = this.target.x + this.distance * sinP * Math.sin(this.azimuth);
    const y = this.target.y + this.distance * Math.cos(this.polar);
    const z = this.target.z + this.distance * sinP * Math.cos(this.azimuth);
    this.camera.position.set(x, Math.max(4 * S, y), z);
    this.camera.lookAt(this.target.x, 0.8 * S, this.target.z);
  }
}
