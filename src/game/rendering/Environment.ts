import * as THREE from 'three';
import type { CityState } from '../types';
import { CELL, GRID, cellToWorld, hasRoadNeighbor, mulberry32 } from '../world/grid';
import {
  LAMP_MAT, boxGeo, coneGeo, cylGeo, matFor, planeGeo, sphereGeo,
} from './materials';

export interface TreeRef {
  obj: THREE.Group;
  phase: number;
  amp: number;
}

export interface CloudRef {
  obj: THREE.Group;
  speed: number;
}

export class Environment {
  group = new THREE.Group();
  trees: TreeRef[] = [];
  clouds: CloudRef[] = [];
  waterMat: THREE.ShaderMaterial | null = null;
  private disposables: THREE.Material[] = [];

  constructor(city: CityState, occupied: Set<string>) {
    this.buildWater(city);
    this.buildTrees(city, occupied);
    this.buildLamps(city);
    this.buildClouds();
    this.buildProps(city, occupied);
  }

  private buildWater(city: CityState): void {
    if (!city.layout.water.length) return;
    const half = CELL / 2 + 0.04;
    const positions: number[] = [];
    const uvs: number[] = [];
    const normals: number[] = [];
    const indices: number[] = [];
    const waterSet = new Set(city.layout.water.map((w) => `${w.gx},${w.gz}`));
    city.layout.water.forEach((w) => {
      const p = cellToWorld(w.gx, w.gz);
      const base = positions.length / 3;
      positions.push(
        p.x - half, 0.17, p.z - half,
        p.x + half, 0.17, p.z - half,
        p.x + half, 0.17, p.z + half,
        p.x - half, 0.17, p.z + half,
      );
      uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let i = 0; i < 4; i++) normals.push(0, 1, 0);
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
      void waterSet;
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color(city.layout.theme.waterDeep) },
        uShallow: { value: new THREE.Color(city.layout.theme.waterShallow) },
        uNight: { value: 0 },
      },
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vWave;
        void main() {
          vUv = uv;
          vec4 world = modelMatrix * vec4(position, 1.0);
          float w = sin(world.x * 0.62 + uTime * 0.9) * 0.035
                  + sin(world.z * 0.81 - uTime * 1.3) * 0.03
                  + sin((world.x + world.z) * 0.4 + uTime * 0.5) * 0.018;
          world.y += w;
          vWave = w;
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform float uTime;
        uniform float uNight;
        varying vec2 vUv;
        varying vec3 vWorld;
        varying float vWave;
        void main() {
          float bands = sin(vWorld.x * 6.0 + vWorld.z * 2.0 + uTime * 0.8) * 0.5 + 0.5;
          float sparkle = pow(max(0.0, sin(vWorld.x * 3.0 - uTime * 1.2)), 14.0) * 0.12;
          vec3 col = mix(uDeep, uShallow, 0.38 + vWave * 4.0 + bands * 0.14);
          col += vec3(sparkle);
          col *= mix(1.0, 0.4, uNight);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.DoubleSide,
    });
    this.waterMat = mat;
    this.disposables.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = false;
    this.group.add(mesh);

    // shoreline stones and waterfront quay edging
    const rand = mulberry32(city.layout.seed + 91);
    const stoneMat = matFor('#8f8b7e', { flat: true, roughness: 1 });
    const quayMat = matFor('#9c9689', { roughness: 0.9 });
    for (const w of city.layout.water) {
      const p = cellToWorld(w.gx, w.gz);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = w.gx + dx;
        const nz = w.gz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID || nz >= GRID) continue;
        if (waterSet.has(`${nx},${nz}`)) continue;
        const isHorizontal = dx === 0;
        const quay = new THREE.Mesh(
          boxGeo(isHorizontal ? CELL + 0.04 : 0.28, 0.28, isHorizontal ? 0.28 : CELL + 0.04),
          quayMat,
        );
        quay.position.set(p.x + dx * (CELL / 2 - 0.14), 0.16, p.z + dz * (CELL / 2 - 0.14));
        quay.receiveShadow = true;
        this.group.add(quay);
      }
      if (rand() > 0.22) continue;
      const stone = new THREE.Mesh(sphereGeo(0.22 + rand() * 0.2, 6, 4), stoneMat);
      stone.position.set(p.x + (rand() - 0.5) * 3, 0.16, p.z + (rand() - 0.5) * 3);
      stone.scale.y = 0.6;
      stone.castShadow = true;
      this.group.add(stone);
    }
  }

  private makeTree(x: number, z: number, scale: number, rand: () => number, tone?: string, cast = true): void {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(cylGeo(0.07 * scale, 0.11 * scale, 0.9 * scale, 6), matFor('#785636', { roughness: 1 }));
    trunk.position.y = 0.45 * scale;
    trunk.castShadow = cast;
    g.add(trunk);
    const greens = ['#5f9a4b', '#6aa851', '#548c44', '#74b159'];
    const base = tone ?? greens[Math.floor(rand() * greens.length)];
    const foliage = new THREE.Mesh(sphereGeo(0.62 * scale, 7, 5), matFor(base, { flat: true, roughness: 0.95 }));
    foliage.position.y = 1.25 * scale;
    foliage.castShadow = cast;
    g.add(foliage);
    const foliage2 = new THREE.Mesh(sphereGeo(0.44 * scale, 6, 5), matFor(base, { flat: true, roughness: 0.95 }));
    foliage2.position.set(0.32 * scale, 1.62 * scale, 0.16 * scale);
    foliage2.castShadow = cast;
    g.add(foliage2);
    if (scale > 0.9) {
      const foliage3 = new THREE.Mesh(coneGeo(0.36 * scale, 0.7 * scale, 6), matFor(base, { flat: true }));
      foliage3.position.set(-0.22 * scale, 1.85 * scale, -0.1 * scale);
      foliage3.castShadow = cast;
      g.add(foliage3);
    }
    g.position.set(x, 0.15, z);
    g.rotation.y = rand() * Math.PI * 2;
    this.group.add(g);
    this.trees.push({ obj: g, phase: rand() * Math.PI * 2, amp: 0.6 + rand() * 0.8 });
  }

  private buildTrees(city: CityState, occupied: Set<string>): void {
    const rand = mulberry32(city.layout.seed + 3);
    for (let gz = 0; gz < GRID; gz++) {
      for (let gx = 0; gx < GRID; gx++) {
        const kind = city.grid[gz][gx];
        if (kind !== 'grass') continue;
        if (occupied.has(`${gx},${gz}`)) continue;
        if (hasRoadNeighbor(city, gx, gz)) continue;
        const p = cellToWorld(gx, gz);
        if (rand() < 0.62) {
          this.makeTree(p.x + (rand() - 0.5) * 2.4, p.z + (rand() - 0.5) * 2.4, 0.8 + rand() * 0.6, rand);
        }
        if (rand() < 0.45) {
          this.makeTree(p.x + (rand() - 0.5) * 3.2, p.z + (rand() - 0.5) * 3.2, 0.55 + rand() * 0.5, rand);
        }
      }
    }
    // decorative ring outside the grid
    for (let i = 0; i < 28; i++) {
      const a = rand() * Math.PI * 2;
      const r = 36 + rand() * 15;
      this.makeTree(Math.cos(a) * r, Math.sin(a) * r, 1.0 + rand() * 0.8, rand, undefined, false);
    }
    // a few bushes inside
    for (let i = 0; i < 42; i++) {
      const gx = Math.floor(rand() * GRID);
      const gz = Math.floor(rand() * GRID);
      if (city.grid[gz][gx] !== 'grass') continue;
      if (occupied.has(`${gx},${gz}`)) continue;
      const p = cellToWorld(gx, gz);
      const bush = new THREE.Mesh(sphereGeo(0.25 + rand() * 0.2, 6, 4), matFor('#5c8e46', { flat: true }));
      bush.position.set(p.x + (rand() - 0.5) * 3, 0.3, p.z + (rand() - 0.5) * 3);
      bush.scale.y = 0.7;
      bush.castShadow = false;
      this.group.add(bush);
    }
  }

  private buildLamps(city: CityState): void {
    const poleMat = matFor('#4c5157', { metalness: 0.35, roughness: 0.6 });
    const put = (x: number, z: number) => {
      const g = new THREE.Group();
      const pole = new THREE.Mesh(cylGeo(0.05, 0.07, 2.6, 6), poleMat);
      pole.position.y = 1.3;
      pole.castShadow = true;
      g.add(pole);
      const arm = new THREE.Mesh(boxGeo(0.5, 0.06, 0.06), poleMat);
      arm.position.set(0.22, 2.56, 0);
      g.add(arm);
      const globe = new THREE.Mesh(sphereGeo(0.12, 8, 6), LAMP_MAT);
      globe.position.set(0.45, 2.48, 0);
      g.add(globe);
      g.position.set(x, 0.18, z);
      this.group.add(g);
    };
    const cx = city.layout.roadsX;
    const cz = city.layout.roadsZ;
    for (const gx of cx) {
      const kx = city.layout.roadsXKinds?.[gx] ?? 'asphalt';
      for (const gz of cz) {
        const kz = city.layout.roadsZKinds?.[gz] ?? 'asphalt';
        if (kx === 'dirt' && kz === 'dirt') continue;
        const p = cellToWorld(gx, gz);
        put(p.x - 1.78, p.z - 1.78);
      }
    }
    for (const gx of cx) {
      if ((city.layout.roadsXKinds?.[gx] ?? 'asphalt') === 'dirt') continue;
      for (let gz = 1; gz < GRID; gz += 5) {
        if (cz.includes(gz)) continue;
        const p = cellToWorld(gx, gz);
        put(p.x - 1.68, p.z - 1.9);
      }
    }
    for (const gz of cz) {
      if ((city.layout.roadsZKinds?.[gz] ?? 'asphalt') === 'dirt') continue;
      for (let gx = 1; gx < GRID; gx += 5) {
        if (cx.includes(gx)) continue;
        const p = cellToWorld(gx, gz);
        put(p.x - 1.9, p.z - 1.68);
      }
    }
  }

  private buildClouds(): void {
    const rand = mulberry32(451);
    for (let i = 0; i < 9; i++) {
      const g = new THREE.Group();
      const puffs = 3 + Math.floor(rand() * 3);
      for (let p = 0; p < puffs; p++) {
        const mesh = new THREE.Mesh(
          sphereGeo(2.2 + rand() * 1.8, 8, 6),
          matFor('#f4f8fb', { roughness: 1, flat: false }),
        );
        mesh.position.set((rand() - 0.5) * 7, (rand() - 0.5) * 1.2, (rand() - 0.5) * 4);
        mesh.scale.y = 0.55;
        g.add(mesh);
      }
      g.position.set((rand() - 0.5) * 130, 30 + rand() * 14, (rand() - 0.5) * 130);
      this.group.add(g);
      this.clouds.push({ obj: g, speed: 0.35 + rand() * 0.4 });
    }
  }

  private buildProps(city: CityState, occupied: Set<string>): void {
    const rand = mulberry32(city.layout.seed + 77);
    for (const cell of city.layout.plaza) {
      const p = cellToWorld(cell.gx, cell.gz);
      if (rand() < 0.35) {
        const bench = new THREE.Group();
        const seat = new THREE.Mesh(boxGeo(0.9, 0.08, 0.3), matFor('#a37c4f'));
        seat.position.y = 0.34;
        seat.castShadow = true;
        bench.add(seat);
        const back = new THREE.Mesh(boxGeo(0.9, 0.3, 0.06), matFor('#a37c4f'));
        back.position.set(0, 0.5, -0.13);
        bench.add(back);
        for (const lx of [-0.32, 0.32]) {
          const leg = new THREE.Mesh(boxGeo(0.07, 0.3, 0.22), matFor('#5e5346'));
          leg.position.set(lx, 0.16, 0);
          bench.add(leg);
        }
        bench.position.set(p.x + (rand() - 0.5) * 2, 0.18, p.z + (rand() - 0.5) * 2);
        bench.rotation.y = rand() * Math.PI;
        this.group.add(bench);
      }
    }
    // planters along some roads
    for (let i = 0; i < 14; i++) {
      const gx = Math.floor(rand() * GRID);
      const gz = Math.floor(rand() * GRID);
      if (occupied.has(`${gx},${gz}`)) continue;
      if (city.grid[gz][gx] !== 'grass') continue;
      if (!hasRoadNeighbor(city, gx, gz)) continue;
      const p = cellToWorld(gx, gz);
      const planter = new THREE.Mesh(boxGeo(0.7, 0.28, 0.7), matFor('#9c8768'));
      planter.position.set(p.x + (rand() - 0.5) * 2.6, 0.3, p.z + (rand() - 0.5) * 2.6);
      planter.castShadow = true;
      this.group.add(planter);
      const flowers = new THREE.Mesh(sphereGeo(0.3, 6, 4), matFor(['#d4738c', '#e0b84e', '#b07cc9'][i % 3], { flat: true }));
      flowers.position.copy(planter.position);
      flowers.position.y = 0.48;
      flowers.scale.y = 0.6;
      flowers.castShadow = true;
      this.group.add(flowers);
    }
    void planeGeo;
    void occupied;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.disposables) m.dispose();
  }
}
