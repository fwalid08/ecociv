import type { CharacterRig } from '../rendering/CharacterFactory';

export type CharacterMode = 'idle' | 'walk' | 'work' | 'carry';
export type WorkStyle = 'chop' | 'craft' | 'retail';

interface Pose {
  thighL: number;
  thighR: number;
  shinL: number;
  shinR: number;
  armL: number;
  armR: number;
  foreL: number;
  foreR: number;
  bodyY: number;
  bodyRx: number;
  bodyRz: number;
  bodyRy: number;
  torsoRy: number;
  headRy: number;
  headRx: number;
  armSpread: number;
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export class CharacterAnimator {
  private phase = Math.random() * Math.PI * 2;
  private workPhase = Math.random() * Math.PI * 2;
  private time = Math.random() * 10;
  private pose: Pose = {
    thighL: 0, thighR: 0, shinL: 0, shinR: 0,
    armL: 0, armR: 0, foreL: 0, foreR: 0,
    bodyY: 0.82, bodyRx: 0, bodyRz: 0, bodyRy: 0,
    torsoRy: 0, headRy: 0, headRx: 0, armSpread: 0,
  };
  mode: CharacterMode = 'idle';
  style: WorkStyle = 'craft';

  update(rig: CharacterRig, dt: number, speed: number, mode: CharacterMode, style: WorkStyle): void {
    this.mode = mode;
    this.style = style;
    this.time += dt;
    const walkAmount = Math.min(1, speed / 1.5);
    if (mode === 'walk' || mode === 'carry') {
      this.phase += dt * (2.6 + speed * 2.2);
    }
    this.workPhase += dt * (style === 'craft' ? 7.5 : 4.2);

    const p = this.pose;
    const sinA = Math.sin(this.phase);
    const sinB = Math.sin(this.phase + Math.PI);
    const target: Pose = { ...p };
    target.bodyY = 0.82;
    target.bodyRx = 0;
    target.bodyRz = 0;
    target.bodyRy = 0;
    target.torsoRy = 0;
    target.headRy = 0;
    target.headRx = 0;
    target.armSpread = 0;

    if (mode === 'walk') {
      target.thighL = -sinA * 0.62 * walkAmount;
      target.thighR = -sinB * 0.62 * walkAmount;
      target.shinL = 0.08 + Math.max(0, Math.sin(this.phase - 0.9)) * 0.95 * walkAmount;
      target.shinR = 0.08 + Math.max(0, Math.sin(this.phase + Math.PI - 0.9)) * 0.95 * walkAmount;
      target.armL = sinA * 0.5 * walkAmount;
      target.armR = sinB * 0.5 * walkAmount;
      target.foreL = -0.22 - Math.max(0, sinA) * 0.25;
      target.foreR = -0.22 - Math.max(0, sinB) * 0.25;
      target.bodyY = 0.82 + Math.abs(Math.sin(this.phase * 2)) * 0.035 * walkAmount;
      target.bodyRx = 0.055 * walkAmount;
      target.bodyRz = sinA * 0.025 * walkAmount;
      target.torsoRy = -sinA * 0.09 * walkAmount;
      target.headRy = sinA * 0.06 * walkAmount;
      target.headRx = -0.03;
      target.armSpread = 0.02;
    } else if (mode === 'carry') {
      target.thighL = -sinA * 0.5 * Math.max(0.35, walkAmount);
      target.thighR = -sinB * 0.5 * Math.max(0.35, walkAmount);
      target.shinL = 0.1 + Math.max(0, Math.sin(this.phase - 0.9)) * 0.7;
      target.shinR = 0.1 + Math.max(0, Math.sin(this.phase + Math.PI - 0.9)) * 0.7;
      target.armL = -1.15;
      target.armR = -1.15;
      target.foreL = -0.75;
      target.foreR = -0.75;
      target.bodyY = 0.82 + Math.abs(Math.sin(this.phase * 2)) * 0.02;
      target.bodyRx = -0.03;
      target.headRx = 0.08;
      target.headRy = sinA * 0.04;
      target.armSpread = 0.24;
    } else if (mode === 'work') {
      if (style === 'chop') {
        const swing = Math.sin(this.workPhase);
        target.armL = -1.15 + swing * 0.85;
        target.armR = -1.15 + swing * 0.85;
        target.foreL = -0.55 - Math.max(0, swing) * 0.4;
        target.foreR = -0.55 - Math.max(0, swing) * 0.4;
        target.bodyRx = 0.22 + swing * 0.08;
        target.bodyY = 0.79 + Math.max(0, -swing) * 0.04;
        target.thighL = -0.12;
        target.thighR = 0.12;
        target.shinL = 0.2;
        target.shinR = 0.2;
        target.headRx = 0.16;
        target.armSpread = 0.16;
      } else if (style === 'craft') {
        const swing = Math.sin(this.workPhase);
        target.armR = -0.75 + swing * 0.45;
        target.foreR = -0.9 - Math.max(0, swing) * 0.35;
        target.armL = -0.5 + Math.sin(this.workPhase * 0.5) * 0.08;
        target.foreL = -0.7;
        target.bodyRx = 0.14;
        target.bodyRy = swing * 0.05;
        target.bodyY = 0.81 + Math.abs(swing) * 0.012;
        target.headRx = 0.2;
        target.armSpread = 0.12;
      } else {
        const wave = Math.sin(this.workPhase * 0.55);
        target.armR = -0.9 + wave * 0.35;
        target.foreR = -0.5 - wave * 0.25;
        target.armL = -0.15;
        target.foreL = -0.3;
        target.headRy = wave * 0.18;
        target.bodyRy = wave * 0.05;
        target.bodyRx = 0.02;
      }
    } else {
      const breathe = Math.sin(this.time * 1.5);
      target.thighL = 0.02;
      target.thighR = -0.02;
      target.shinL = 0.06;
      target.shinR = 0.06;
      target.armL = 0.03 + breathe * 0.035;
      target.armR = -0.03 - breathe * 0.035;
      target.foreL = -0.18;
      target.foreR = -0.18;
      target.bodyY = 0.82 + breathe * 0.006;
      target.bodyRx = 0.01;
      target.headRy = Math.sin(this.time * 0.42) * 0.12;
      target.headRx = breathe * 0.02;
      target.bodyRy = Math.sin(this.time * 0.28) * 0.03;
      target.armSpread = 0.02;
    }

    const lambda = mode === 'walk' ? 16 : 10;
    p.thighL = damp(p.thighL, target.thighL, lambda, dt);
    p.thighR = damp(p.thighR, target.thighR, lambda, dt);
    p.shinL = damp(p.shinL, target.shinL, lambda, dt);
    p.shinR = damp(p.shinR, target.shinR, lambda, dt);
    p.armL = damp(p.armL, target.armL, lambda, dt);
    p.armR = damp(p.armR, target.armR, lambda, dt);
    p.foreL = damp(p.foreL, target.foreL, lambda, dt);
    p.foreR = damp(p.foreR, target.foreR, lambda, dt);
    p.bodyY = damp(p.bodyY, target.bodyY, lambda, dt);
    p.bodyRx = damp(p.bodyRx, target.bodyRx, lambda, dt);
    p.bodyRz = damp(p.bodyRz, target.bodyRz, lambda, dt);
    p.bodyRy = damp(p.bodyRy, target.bodyRy, lambda, dt);
    p.torsoRy = damp(p.torsoRy, target.torsoRy, lambda, dt);
    p.headRy = damp(p.headRy, target.headRy, lambda, dt);
    p.headRx = damp(p.headRx, target.headRx, lambda, dt);
    p.armSpread = damp(p.armSpread, target.armSpread, lambda, dt);

    rig.legL.rotation.x = p.thighL;
    rig.legR.rotation.x = p.thighR;
    rig.shinL.rotation.x = p.shinL;
    rig.shinR.rotation.x = p.shinR;
    rig.armL.rotation.x = p.armL;
    rig.armR.rotation.x = p.armR;
    rig.armL.rotation.z = p.armSpread;
    rig.armR.rotation.z = -p.armSpread;
    rig.foreL.rotation.x = p.foreL;
    rig.foreR.rotation.x = p.foreR;
    rig.body.position.y = p.bodyY;
    rig.body.rotation.x = p.bodyRx;
    rig.body.rotation.z = p.bodyRz;
    rig.body.rotation.y = p.bodyRy;
    rig.torso.rotation.y = p.torsoRy;
    rig.head.rotation.y = p.headRy;
    rig.head.rotation.x = p.headRx;
    rig.setCrateVisible(mode === 'carry');
  }
}
