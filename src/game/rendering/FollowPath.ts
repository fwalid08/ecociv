import * as THREE from 'three';

export class FollowPath {
  curve: THREE.CatmullRomCurve3;
  length: number;

  constructor(points: Array<{ x: number; z: number }>, closed = false, tension = 0.4) {
    const vecs = points.map((p) => new THREE.Vector3(p.x, 0, p.z));
    if (vecs.length < 2) {
      this.curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, 0, 0.01)], closed, 'catmullrom', tension);
    } else {
      this.curve = new THREE.CatmullRomCurve3(vecs, closed, 'catmullrom', tension);
    }
    this.length = Math.max(0.001, this.curve.getLength());
  }

  pointAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.curve.getPointAt(Math.min(1, Math.max(0, t)), out);
  }

  tangentAt(t: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.curve.getTangentAt(Math.min(0.999, Math.max(0, t)), out);
  }
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let delta = target - current;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}
