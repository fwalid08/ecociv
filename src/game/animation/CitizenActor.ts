import * as THREE from 'three';
import { CharacterRig, type CharacterVisualOpts } from '../rendering/CharacterFactory';
import { FollowPath, dampAngle } from '../rendering/FollowPath';
import { CharacterAnimator, type CharacterMode, type WorkStyle } from './CharacterAnimator';

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export class CitizenActor {
  id: string;
  rig: CharacterRig;
  animator = new CharacterAnimator();
  mode: CharacterMode = 'idle';
  style: WorkStyle = 'craft';
  walkSpeed = 1.55;
  private path: FollowPath | null = null;
  private u = 0;
  private speed = 0;
  private heading = 0;
  private carrying = false;

  constructor(id: string, opts?: CharacterVisualOpts) {
    this.id = id;
    this.rig = new CharacterRig(id, opts);
    this.rig.root.userData.pick = { kind: 'citizen', id };
    this.rig.root.position.y = 0.2;
  }

  get root(): THREE.Group {
    return this.rig.root;
  }

  get walking(): boolean {
    return this.path !== null;
  }

  setMode(mode: CharacterMode): void {
    this.mode = mode;
  }

  setStyle(style: WorkStyle): void {
    this.style = style;
  }

  setCarrying(v: boolean): void {
    this.carrying = v;
  }

  walkTo(points: Array<{ x: number; z: number }> | null): void {
    if (!points || points.length < 2) {
      this.stop();
      return;
    }
    this.path = new FollowPath(points, false, 0.3);
    this.u = 0;
  }

  teleport(x: number, z: number, heading = 0): void {
    this.rig.root.position.set(x, 0.2, z);
    this.heading = heading;
    this.rig.root.rotation.y = heading;
    this.path = null;
    this.speed = 0;
  }

  stop(): void {
    this.path = null;
    this.u = 0;
  }

  update(dt: number): void {
    if (dt <= 0) {
      this.animator.update(this.rig, dt, 0, this.path ? (this.carrying ? 'carry' : 'walk') : this.mode, this.style);
      return;
    }
    if (this.path) {
      const remaining = (1 - this.u) * this.path.length;
      const desired = remaining < 1.2 ? Math.max(0.35, remaining * 1.1) : this.walkSpeed;
      this.speed = damp(this.speed, desired, 5, dt);
      this.u += (this.speed * dt) / this.path.length;
      const pos = this.path.pointAt(Math.min(1, this.u));
      const tan = this.path.tangentAt(Math.min(1, this.u));
      const targetHeading = Math.atan2(tan.x, tan.z);
      this.heading = dampAngle(this.heading, targetHeading, 8, dt);
      this.rig.root.position.set(pos.x, 0.2, pos.z);
      this.rig.root.rotation.y = this.heading;
      if (this.u >= 1) {
        this.path = null;
        this.speed = 0;
      }
    } else {
      this.speed = damp(this.speed, 0, 8, dt);
    }
    const moving = this.path !== null && this.speed > 0.15;
    const mode: CharacterMode = moving ? (this.carrying ? 'carry' : 'walk') : this.mode;
    this.animator.update(this.rig, dt, moving ? this.speed : 0, mode, this.style);
  }

  get position(): THREE.Vector3 {
    return this.rig.root.position;
  }

  dispose(): void {
    this.rig.dispose();
    this.rig.root.removeFromParent();
  }
}
