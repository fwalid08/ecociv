import * as THREE from 'three';
import type { Building } from '../types';
import { createBuildingModel, type BuildingModel } from '../rendering/BuildingFactory';
import { applyShadows } from '../rendering/materials';

const THRESHOLDS = [0, 0.16, 0.4, 0.64, 0.86];

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export class BuildingView {
  id: string;
  group = new THREE.Group();
  model: BuildingModel;
  private lastProgress = -1;

  constructor(b: Building) {
    this.id = b.id;
    this.model = createBuildingModel(b.type);
    this.group.add(this.model.root);
    this.group.userData.pick = { kind: 'building', id: b.id };
    applyShadows(this.model.root, true, true);
    this.model.root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && mesh.material && !(mesh.material as THREE.Material).transparent) {
        mesh.receiveShadow = true;
      }
    });
  }

  get modelRoot(): THREE.Group {
    return this.model.root;
  }

  update(dt: number, progress: number, time: number): void {
    const build = Math.min(1, Math.max(0, progress));
    if (Math.abs(build - this.lastProgress) > 0.0001) {
      this.lastProgress = build;
      for (let i = 0; i < this.model.stages.length; i++) {
        const t = Math.min(1, Math.max(0, (build - THRESHOLDS[i]) / 0.16));
        const eased = easeOutCubic(t);
        const g = this.model.stages[i];
        g.visible = eased > 0.001;
        if (i === 2) {
          g.scale.set(1, Math.max(0.001, eased), 1);
        } else {
          const s = Math.max(0.001, eased);
          g.scale.set(s, s, s);
        }
      }
      const constructing = build < 0.995 && build > 0.001;
      this.model.scaffolding.visible = constructing;
      if (constructing) {
        const s = Math.min(1, build * 1.6);
        this.model.scaffolding.scale.set(1, s, 1);
      }
    }

    // smoke
    for (const puff of this.model.smoke) {
      const t = (time * 0.22 + puff.phase) % 1;
      puff.mesh.position.y = puff.baseY + t * 1.5;
      puff.mesh.position.x += Math.sin(time * 0.5 + puff.phase * 6) * 0.0015;
      const s = 0.6 + t * 1.7;
      puff.mesh.scale.setScalar(s);
      puff.mesh.visible = build > 0.9;
    }
    // spinning parts
    for (const sp of this.model.spinners) {
      if (sp.axis === 'y') sp.obj.rotation.y += sp.speed * dt;
      else if (sp.axis === 'z') sp.obj.rotation.z += sp.speed * dt;
      else sp.obj.rotation.x += sp.speed * dt;
    }
    // flags wave
    for (let i = 0; i < this.model.flags.length; i++) {
      const f = this.model.flags[i];
      f.rotation.y = Math.sin(time * 2.2 + i * 1.7) * 0.4;
      f.rotation.z = Math.sin(time * 3.1 + i) * 0.08;
    }
    // boats bob
    for (const boat of this.model.bobbing) {
      boat.obj.position.y = boat.baseY + Math.sin(time * 1.3 + boat.phase) * 0.04;
      boat.obj.rotation.z = Math.sin(time * 0.9 + boat.phase) * 0.04;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
  }
}
