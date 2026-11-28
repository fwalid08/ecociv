import * as THREE from 'three';
import { boxGeo, cylGeo, matFor, sphereGeo, WINDOW_MAT, LAMP_MAT } from './materials';

export type VehicleKind = 'car' | 'bus' | 'truck' | 'van';

const CAR_COLORS = ['#c9533f', '#4f7fa8', '#5f9a6a', '#d8b34a', '#8a6aa8', '#c9c4b8', '#3f6a7c'];
const VAN_COLORS = ['#e0dcd2', '#b8c4cc', '#d6c7a8'];
const BUS_COLORS = ['#2f7d8c', '#3b7f5a', '#d19234'];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class VehicleRig {
  group = new THREE.Group();
  body = new THREE.Group();
  wheels: THREE.Mesh[] = [];
  tailLights: THREE.Mesh[] = [];
  headLights: THREE.Mesh[] = [];
  wheelRadius = 0.24;
  kind: VehicleKind;
  color: string;

  constructor(seed: string, kind: VehicleKind, color?: string) {
    this.kind = kind;
    const h = hashSeed(seed);
    this.color =
      color ??
      (kind === 'bus'
        ? BUS_COLORS[h % BUS_COLORS.length]
        : kind === 'van'
          ? VAN_COLORS[h % VAN_COLORS.length]
          : CAR_COLORS[h % CAR_COLORS.length]);
    this.group.add(this.body);
    if (kind === 'car') this.buildCar();
    else if (kind === 'bus') this.buildBus();
    else if (kind === 'van') this.buildVan();
    else this.buildTruck();
  }

  private wheel(x: number, z: number, r = 0.24, width = 0.16): void {
    const geo = cylGeo(r, r, width, 10).clone();
    geo.rotateZ(Math.PI / 2);
    const w = new THREE.Mesh(geo, matFor('#2b2b2e', { roughness: 0.9 }));
    w.position.set(x, r, z);
    w.castShadow = true;
    this.body.add(w);
    this.wheels.push(w);
    const hubGeo = cylGeo(r * 0.45, r * 0.45, width + 0.01, 8).clone();
    hubGeo.rotateZ(Math.PI / 2);
    const hub = new THREE.Mesh(hubGeo, matFor('#9aa0a8', { metalness: 0.5, roughness: 0.4 }));
    hub.position.copy(w.position);
    this.body.add(hub);
    this.wheels.push(hub);
    this.wheelRadius = Math.max(this.wheelRadius, r);
  }

  private buildCar(): void {
    const c = matFor(this.color, { roughness: 0.55, metalness: 0.25 });
    const body = new THREE.Mesh(boxGeo(1.75, 0.4, 0.92), c);
    body.position.y = 0.46;
    body.castShadow = true;
    this.body.add(body);
    const lower = new THREE.Mesh(boxGeo(1.8, 0.14, 0.86), matFor('#2f3238'));
    lower.position.y = 0.28;
    this.body.add(lower);
    const cabin = new THREE.Mesh(boxGeo(0.95, 0.36, 0.82), c);
    cabin.position.set(-0.05, 0.82, 0);
    cabin.castShadow = true;
    this.body.add(cabin);
    const wind = new THREE.Mesh(boxGeo(0.44, 0.28, 0.84), WINDOW_MAT);
    wind.position.set(0.36, 0.84, 0);
    wind.castShadow = false;
    this.body.add(wind);
    const rear = new THREE.Mesh(boxGeo(0.4, 0.26, 0.84), WINDOW_MAT);
    rear.position.set(-0.48, 0.84, 0);
    rear.castShadow = false;
    this.body.add(rear);
    this.wheel(0.58, 0.46, 0.23, 0.16);
    this.wheel(0.58, -0.46, 0.23, 0.16);
    this.wheel(-0.58, 0.46, 0.23, 0.16);
    this.wheel(-0.58, -0.46, 0.23, 0.16);
    for (const z of [-0.28, 0.28]) {
      const head = new THREE.Mesh(sphereGeo(0.07, 6, 5), LAMP_MAT);
      head.position.set(0.88, 0.45, z);
      this.body.add(head);
      this.headLights.push(head);
      const tail = new THREE.Mesh(boxGeo(0.05, 0.1, 0.16), matFor('#d24a3f', { emissive: '#c22a1f', emissiveIntensity: 0.7 }));
      tail.position.set(-0.9, 0.47, z);
      this.body.add(tail);
      this.tailLights.push(tail);
    }
    const bumper = new THREE.Mesh(boxGeo(0.1, 0.12, 0.8), matFor('#8a8f96', { metalness: 0.4 }));
    bumper.position.set(0.9, 0.32, 0);
    this.body.add(bumper);
  }

  private buildBus(): void {
    const paint = matFor(this.color, { roughness: 0.55, metalness: 0.15 });
    const skirt = new THREE.Mesh(boxGeo(3.3, 0.22, 1.04), matFor('#2e3338'));
    skirt.position.y = 0.34;
    this.body.add(skirt);

    const hull = new THREE.Mesh(boxGeo(3.26, 0.96, 1.06), paint);
    hull.position.y = 0.9;
    hull.castShadow = true;
    this.body.add(hull);

    const roof = new THREE.Mesh(boxGeo(3.16, 0.12, 1.0), matFor('#e8e4da', { roughness: 0.7 }));
    roof.position.y = 1.42;
    this.body.add(roof);

    // Side passenger windows along both flanks
    const sideWin = new THREE.Mesh(boxGeo(2.55, 0.38, 1.08), WINDOW_MAT);
    sideWin.position.set(-0.08, 1.04, 0);
    this.body.add(sideWin);

    // Front panoramic windshield + destination marquee
    const windshield = new THREE.Mesh(boxGeo(0.08, 0.48, 0.92), WINDOW_MAT);
    windshield.position.set(1.62, 0.98, 0);
    this.body.add(windshield);

    const marquee = new THREE.Mesh(
      boxGeo(0.08, 0.14, 0.78),
      matFor('#ffd36e', { emissive: '#f5b544', emissiveIntensity: 0.85 }),
    );
    marquee.position.set(1.62, 1.32, 0);
    this.body.add(marquee);

    // Gold transit stripe
    const stripe = new THREE.Mesh(boxGeo(3.28, 0.1, 1.08), matFor('#f0b64b'));
    stripe.position.y = 0.64;
    this.body.add(stripe);

    // Roof AC pods
    for (const x of [-0.65, 0.55]) {
      const ac = new THREE.Mesh(boxGeo(0.55, 0.1, 0.56), matFor('#c6cbd2'));
      ac.position.set(x, 1.5, 0);
      this.body.add(ac);
    }

    this.wheel(1.05, 0.52, 0.28, 0.19);
    this.wheel(1.05, -0.52, 0.28, 0.19);
    this.wheel(-1.05, 0.52, 0.28, 0.19);
    this.wheel(-1.05, -0.52, 0.28, 0.19);

    for (const z of [-0.34, 0.34]) {
      const head = new THREE.Mesh(sphereGeo(0.08, 6, 5), LAMP_MAT);
      head.position.set(1.64, 0.48, z);
      this.body.add(head);
      this.headLights.push(head);
      const tail = new THREE.Mesh(boxGeo(0.05, 0.12, 0.18), matFor('#d24a3f', { emissive: '#c22a1f', emissiveIntensity: 0.7 }));
      tail.position.set(-1.64, 0.5, z);
      this.body.add(tail);
      this.tailLights.push(tail);
    }
  }

  private buildVan(): void {
    const c = matFor(this.color, { roughness: 0.6 });
    const body = new THREE.Mesh(boxGeo(2.1, 0.55, 0.95), c);
    body.position.y = 0.55;
    body.castShadow = true;
    this.body.add(body);
    const box = new THREE.Mesh(boxGeo(1.3, 0.62, 0.9), c);
    box.position.set(-0.32, 0.95, 0);
    box.castShadow = true;
    this.body.add(box);
    const windshield = new THREE.Mesh(boxGeo(0.06, 0.4, 0.82), WINDOW_MAT);
    windshield.position.set(0.35, 0.95, 0);
    this.body.add(windshield);
    const sideWin = new THREE.Mesh(boxGeo(0.5, 0.3, 0.92), WINDOW_MAT);
    sideWin.position.set(0.35, 0.98, 0);
    this.body.add(sideWin);
    this.wheel(0.68, 0.48, 0.25, 0.17);
    this.wheel(0.68, -0.48, 0.25, 0.17);
    this.wheel(-0.68, 0.48, 0.25, 0.17);
    this.wheel(-0.68, -0.48, 0.25, 0.17);
    for (const z of [-0.3, 0.3]) {
      const head = new THREE.Mesh(sphereGeo(0.07, 6, 5), LAMP_MAT);
      head.position.set(1.05, 0.5, z);
      this.body.add(head);
      this.headLights.push(head);
    }
  }

  private buildTruck(): void {
    const cab = matFor(this.color, { roughness: 0.55, metalness: 0.2 });
    const chassis = new THREE.Mesh(boxGeo(2.7, 0.18, 0.95), matFor('#34363b'));
    chassis.position.y = 0.3;
    this.body.add(chassis);
    const cabin = new THREE.Mesh(boxGeo(0.8, 0.85, 0.98), cab);
    cabin.position.set(0.85, 0.78, 0);
    cabin.castShadow = true;
    this.body.add(cabin);
    const windshield = new THREE.Mesh(boxGeo(0.06, 0.36, 0.86), WINDOW_MAT);
    windshield.position.set(1.25, 0.92, 0);
    this.body.add(windshield);
    const cargo = new THREE.Mesh(boxGeo(1.6, 1.0, 1.02), matFor('#d8d3c6', { roughness: 0.8 }));
    cargo.position.set(-0.45, 0.9, 0);
    cargo.castShadow = true;
    this.body.add(cargo);
    const stripe = new THREE.Mesh(boxGeo(1.62, 0.12, 1.04), matFor(this.color));
    stripe.position.set(-0.45, 0.72, 0);
    this.body.add(stripe);
    const top = new THREE.Mesh(boxGeo(1.55, 0.06, 0.98), matFor('#b9b3a5'));
    top.position.set(-0.45, 1.42, 0);
    this.body.add(top);
    this.wheel(0.9, 0.5, 0.28, 0.2);
    this.wheel(0.9, -0.5, 0.28, 0.2);
    this.wheel(-0.55, 0.5, 0.28, 0.2);
    this.wheel(-0.55, -0.5, 0.28, 0.2);
    this.wheel(-1.15, 0.5, 0.28, 0.2);
    this.wheel(-1.15, -0.5, 0.28, 0.2);
    for (const z of [-0.32, 0.32]) {
      const head = new THREE.Mesh(sphereGeo(0.08, 6, 5), LAMP_MAT);
      head.position.set(1.28, 0.55, z);
      this.body.add(head);
      this.headLights.push(head);
      const tail = new THREE.Mesh(boxGeo(0.05, 0.12, 0.18), matFor('#d24a3f', { emissive: '#c22a1f', emissiveIntensity: 0.7 }));
      tail.position.set(-1.26, 0.55, z);
      this.body.add(tail);
      this.tailLights.push(tail);
    }
  }
}
