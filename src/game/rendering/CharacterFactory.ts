import * as THREE from 'three';
import { boxGeo, capsuleGeo, coneGeo, matFor, sphereGeo } from './materials';

import type { LifeStage, Sex } from '../types';

const SKIN = ['#e8c29a', '#d9a878', '#b9825a', '#8d5f42', '#f0d0ae'];
const SHIRT = ['#4f7fa8', '#b8544a', '#5f9a6a', '#b8953f', '#7a5aa8', '#c96a8a', '#4a8f96', '#9a6b3f'];
const PANTS = ['#3d4a5c', '#5a5046', '#3f5a48', '#574152', '#465063'];
const HAIR = ['#2f2620', '#5a3a22', '#8a6a3a', '#1f1c1a', '#7b5a44', '#c9b184'];
const SHOES = ['#2c2c2c', '#4a3526', '#3d3a35'];

export interface CharacterVisualOpts {
  sex?: Sex;
  lifeStage?: LifeStage;
  isPlayer?: boolean;
}

export function scaleForLifeStage(stage: LifeStage): number {
  switch (stage) {
    case 'baby': return 0.42;
    case 'child': return 0.66;
    case 'teen': return 0.85;
    case 'elder': return 0.94;
    default: return 1.0;
  }
}

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(arr: T[], h: number, shift: number): T {
  return arr[(h >>> shift) % arr.length];
}

export class CharacterRig {
  root = new THREE.Group();
  body = new THREE.Group();
  torso = new THREE.Group();
  head = new THREE.Group();
  armL = new THREE.Group();
  armR = new THREE.Group();
  foreL = new THREE.Group();
  foreR = new THREE.Group();
  legL = new THREE.Group();
  legR = new THREE.Group();
  shinL = new THREE.Group();
  shinR = new THREE.Group();
  crate: THREE.Mesh;
  private hairMesh: THREE.Mesh;
  private bag: THREE.Object3D | null = null;
  readonly height = 1.85;

  constructor(seed: string, opts: CharacterVisualOpts = {}) {
    const h = hash(seed);
    const skin = pick(SKIN, h, 2);
    const shirt = opts.isPlayer ? '#f0b64b' : pick(SHIRT, h, 6);
    const pants = pick(PANTS, h, 10);
    const hair = opts.lifeStage === 'elder' ? '#cfd3da' : pick(HAIR, h, 14);
    const shoes = pick(SHOES, h, 18);

    const skinMat = matFor(skin, { roughness: 0.75 });
    const shirtMat = matFor(shirt, { roughness: 0.85 });
    const pantsMat = matFor(pants, { roughness: 0.9 });
    const hairMat = matFor(hair, { roughness: 0.95, flat: true });
    const shoeMat = matFor(shoes, { roughness: 0.85 });

    this.root.add(this.body);
    this.body.position.y = 0.82;

    // pelvis
    const pelvis = new THREE.Mesh(boxGeo(0.3, 0.16, 0.22), pantsMat);
    pelvis.position.y = 0.0;
    pelvis.castShadow = true;
    this.body.add(pelvis);

    // torso
    this.torso.position.y = 0.06;
    this.body.add(this.torso);
    const chest = new THREE.Mesh(capsuleGeo(0.17, 0.26, 3, 8), shirtMat);
    chest.position.y = 0.3;
    chest.scale.set(opts.sex === 'female' ? 1.02 : 1.12, 1, 0.82);
    chest.castShadow = true;
    this.torso.add(chest);
    const belt = new THREE.Mesh(boxGeo(0.3, 0.07, 0.23), matFor(opts.isPlayer ? '#f5d278' : '#3a3128'));
    belt.position.y = 0.04;
    this.torso.add(belt);

    // head
    this.head.position.y = 0.62;
    this.torso.add(this.head);
    const neck = new THREE.Mesh(capsuleGeo(0.055, 0.07, 2, 6), skinMat);
    neck.position.y = 0.02;
    this.head.add(neck);
    const skull = new THREE.Mesh(sphereGeo(0.155, 12, 10), skinMat);
    skull.position.y = 0.2;
    skull.scale.set(1, 1.06, 0.94);
    skull.castShadow = true;
    this.head.add(skull);
    const hairCap = new THREE.Mesh(sphereGeo(0.162, 10, 8), hairMat);
    hairCap.position.y = 0.245;
    hairCap.scale.set(1.03, 0.62, 0.99);
    hairCap.castShadow = true;
    this.head.add(hairCap);
    this.hairMesh = hairCap;

    if (opts.isPlayer) {
      const marker = new THREE.Mesh(
        coneGeo(0.1, 0.22, 6),
        matFor('#ffd36e', { emissive: '#f5b544', emissiveIntensity: 0.7 }),
      );
      marker.rotation.x = Math.PI;
      marker.position.set(0, 0.56, 0);
      this.head.add(marker);
    }

    const nose = new THREE.Mesh(coneGeo(0.028, 0.06, 5), skinMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 0.19, 0.152);
    this.head.add(nose);
    const eyeMat = matFor('#25201c', { roughness: 0.4 });
    for (const x of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(sphereGeo(0.019, 6, 5), eyeMat);
      eye.position.set(x, 0.215, 0.14);
      this.head.add(eye);
    }

    // arms
    const buildArm = (side: 'L' | 'R') => {
      const shoulder = side === 'L' ? this.armL : this.armR;
      const elbow = side === 'L' ? this.foreL : this.foreR;
      shoulder.position.set(side === 'L' ? 0.235 : -0.235, 0.5, 0);
      const upper = new THREE.Mesh(capsuleGeo(0.058, 0.19, 2, 6), shirtMat);
      upper.position.y = -0.14;
      upper.castShadow = true;
      shoulder.add(upper);
      elbow.position.y = -0.28;
      shoulder.add(elbow);
      const fore = new THREE.Mesh(capsuleGeo(0.052, 0.17, 2, 6), skinMat);
      fore.position.y = -0.13;
      fore.castShadow = true;
      elbow.add(fore);
      const hand = new THREE.Mesh(sphereGeo(0.056, 7, 5), skinMat);
      hand.position.y = -0.265;
      hand.scale.set(1, 0.9, 0.8);
      elbow.add(hand);
      this.torso.add(shoulder);
    };
    buildArm('L');
    buildArm('R');

    // legs
    const buildLeg = (side: 'L' | 'R') => {
      const hip = side === 'L' ? this.legL : this.legR;
      const knee = side === 'L' ? this.shinL : this.shinR;
      hip.position.set(side === 'L' ? 0.1 : -0.1, 0.02, 0);
      const thigh = new THREE.Mesh(capsuleGeo(0.075, 0.22, 2, 6), pantsMat);
      thigh.position.y = -0.2;
      thigh.castShadow = true;
      hip.add(thigh);
      knee.position.y = -0.4;
      hip.add(knee);
      const shin = new THREE.Mesh(capsuleGeo(0.062, 0.2, 2, 6), pantsMat);
      shin.position.y = -0.19;
      shin.castShadow = true;
      knee.add(shin);
      const shoe = new THREE.Mesh(boxGeo(0.14, 0.09, 0.24), shoeMat);
      shoe.position.set(0, -0.38, 0.04);
      shoe.castShadow = true;
      knee.add(shoe);
      this.body.add(hip);
    };
    buildLeg('L');
    buildLeg('R');

    // carried crate
    this.crate = new THREE.Mesh(boxGeo(0.34, 0.3, 0.34), matFor('#b98d55'));
    this.crate.position.set(0, 0.42, 0.36);
    this.crate.castShadow = true;
    this.crate.visible = false;
    this.torso.add(this.crate);

    // small satchel for visual variety
    if (h % 3 === 0 || opts.lifeStage === 'child' || opts.lifeStage === 'teen') {
      const bag = new THREE.Mesh(boxGeo(0.2, 0.22, 0.1), matFor(opts.lifeStage === 'child' ? '#4f7fa8' : '#7a5a3a'));
      bag.position.set(-0.2, 0.26, -0.16);
      bag.rotation.z = 0.2;
      this.torso.add(bag);
      this.bag = bag;
    }
  }

  setElderHair(elder: boolean): void {
    if (elder) {
      this.hairMesh.material = matFor('#cfd3da', { roughness: 0.95, flat: true });
    }
  }

  setCrateVisible(v: boolean): void {
    this.crate.visible = v;
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = false;
        m.receiveShadow = false;
      }
    });
    this.bag = null;
  }
}
