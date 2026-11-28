import * as THREE from 'three';
import type { BuildingType, CityId, WorldState } from '../types';
import { CityView } from './CityView';
import { CameraController } from './CameraController';
import { setNightLighting } from './materials';
import { footprintDims, worldToCell } from '../world/grid';
import { canBuild } from '../actions';
import { BUILDINGS } from '../data/buildings';
import type { RendererHandle, VehiclePickInfo } from '../runtime';
import { WORLD_SCALE } from './scale';

export interface WorldCallbacks {
  onPick: (pick: { kind: string; id: string } | null) => void;
  onGroundClick: (cell: { gx: number; gz: number }) => void;
  onCancelBuild: () => void;
}

const DAY_SKY = new THREE.Color('#9fd0ea');
const NIGHT_FOG = new THREE.Color('#26324c');
const SUNSET = new THREE.Color('#f3a268');
const DAYLIGHT = new THREE.Color('#fff3d9');
const MOONLIGHT = new THREE.Color('#a9bfe8');

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export class WorldRenderer implements RendererHandle {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private controls: CameraController;
  private cityView: CityView;
  private world: WorldState;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private skyMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private fog: THREE.Fog;
  private buildType: BuildingType | null = null;
  private ghostCell: { gx: number; gz: number } | null = null;
  private hoverBuilding: string | null = null;
  private callbacks: WorldCallbacks;
  private animTime = 0;
  private nightFactor = 0;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.18);
  private pointerDown = { x: 0, y: 0, button: 0, dragging: false };
  private lastPointer = { x: 0, y: 0 };
  private resizeObserver: ResizeObserver;
  private disposed = false;
  readonly isSoftwareGl: boolean;

  constructor(container: HTMLElement, world: WorldState, callbacks: WorldCallbacks) {
    this.container = container;
    this.world = world;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    let glRenderer = '';
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      glRenderer = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) ?? '');
    } catch {
      glRenderer = '';
    }
    this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(glRenderer);

    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && world.settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.5,
      1600,
    );
    this.scene.background = DAY_SKY.clone();
    this.fog = new THREE.Fog(DAY_SKY.getHex(), 220, 620);
    this.scene.fog = this.fog;

    this.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x6f7f52, 0.85);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.4);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xfff2dc, 2.1);
    this.sun.position.set(80, 120, 60);
    this.sun.castShadow = !this.isSoftwareGl && world.settings.shadows;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 10;
    this.sun.shadow.camera.far = 460;
    this.sun.shadow.camera.left = -48 * WORLD_SCALE;
    this.sun.shadow.camera.right = 48 * WORLD_SCALE;
    this.sun.shadow.camera.top = 48 * WORLD_SCALE;
    this.sun.shadow.camera.bottom = -48 * WORLD_SCALE;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.045;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color('#7fb6dc') },
        uBottom: { value: new THREE.Color('#dcecf5') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3) },
        uSunStrength: { value: 0.6 },
        uNight: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uBottom;
        uniform vec3 uSunDir;
        uniform float uSunStrength;
        uniform float uNight;
        varying vec3 vWorld;
        void main() {
          vec3 dir = normalize(vWorld);
          float h = clamp(dir.y * 0.9 + 0.12, 0.0, 1.0);
          vec3 col = mix(uBottom, uTop, pow(h, 0.75));
          float sun = pow(max(0.0, dot(dir, normalize(uSunDir))), 48.0);
          col += vec3(1.0, 0.82, 0.55) * sun * uSunStrength;
          float glow = pow(max(0.0, dot(dir, normalize(uSunDir))), 5.0);
          col += vec3(1.0, 0.72, 0.45) * glow * 0.12 * (1.0 - uNight);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), this.skyMat);
    this.scene.add(sky);

    const starPositions: number[] = [];
    for (let i = 0; i < 420; i++) {
      const a = Math.random() * Math.PI * 2;
      const y = 0.15 + Math.random() * 0.85;
      const r = 285;
      const rr = Math.sqrt(1 - y * y);
      starPositions.push(Math.cos(a) * rr * r, y * r, Math.sin(a) * rr * r);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#dfe9ff', size: 1.6, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    );
    this.scene.add(this.stars);

    this.controls = new CameraController(this.camera);
    this.cityView = new CityView(world, world.cities[world.activeCityId]);
    this.scene.add(this.cityView.group);
    this.updateDayNight();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    dom.style.cursor = 'default';
  }

  private resize(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // ---------- pointer ----------
  private onContextMenu = (e: Event) => e.preventDefault();

  private setNdc(e: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private onPointerDown = (e: PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    this.pointerDown = { x: e.clientX, y: e.clientY, button: e.button, dragging: false };
    this.lastPointer = { x: e.clientX, y: e.clientY };
  };

  private onPointerMove = (e: PointerEvent) => {
    const dx = e.clientX - this.lastPointer.x;
    const dy = e.clientY - this.lastPointer.y;
    this.lastPointer = { x: e.clientX, y: e.clientY };
    if (e.buttons !== 0) {
      if (Math.abs(e.clientX - this.pointerDown.x) + Math.abs(e.clientY - this.pointerDown.y) > 4) {
        this.pointerDown.dragging = true;
      }
      if (e.buttons === 1 && !this.buildType) {
        this.controls.rotate(dx, dy);
      } else if (e.buttons === 2 || e.buttons === 4 || (e.buttons === 1 && this.buildType && this.pointerDown.dragging)) {
        this.controls.pan(dx, dy);
      }
      return;
    }
    this.setNdc(e);
    if (this.buildType) {
      this.updateGhost();
    } else {
      const pick = this.pickAt();
      const buildingId = pick && pick.kind === 'building' ? pick.id : null;
      if (buildingId !== this.hoverBuilding) {
        this.hoverBuilding = buildingId;
        this.cityView.setHover(buildingId);
      }
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 0 && !this.pointerDown.dragging) {
      this.setNdc(e);
      if (this.buildType) {
        if (this.ghostCell) this.callbacks.onGroundClick(this.ghostCell);
      } else {
        const pick = this.pickAt();
        if (pick) {
          this.callbacks.onPick(pick);
        } else {
          this.callbacks.onPick(null);
        }
      }
    }
    this.pointerDown.dragging = false;
  };

  private onPointerLeave = () => {
    this.hoverBuilding = null;
    this.cityView.setHover(null);
    if (this.buildType) {
      this.ghostCell = null;
      this.cityView.setGhostCell(null, null, false);
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.controls.zoom(e.deltaY);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.buildType) {
      this.callbacks.onCancelBuild();
      return;
    }
    this.controls.keyDown(e.key);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.controls.keyUp(e.key);
  };

  private pickAt(): { kind: string; id: string } | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const roots = this.cityView.getPickRoots();
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      let obj: THREE.Object3D | null = hit.object;
      while (obj) {
        const pick = obj.userData?.pick as { kind: string; id: string } | undefined;
        if (pick) return pick;
        obj = obj.parent;
      }
    }
    return null;
  }

  private cellUnderPointer(): { gx: number; gz: number } | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, point)) return null;
    const { gx, gz } = worldToCell(point.x / WORLD_SCALE, point.z / WORLD_SCALE);
    if (gx < 0 || gz < 0 || gx > 15 || gz > 15) return null;
    return { gx, gz };
  }

  private updateGhost(): void {
    const cell = this.cellUnderPointer();
    if (!cell) {
      this.ghostCell = null;
      this.cityView.setGhostCell(null, null, false);
      return;
    }
    this.ghostCell = cell;
    const dims = this.buildType ? footprintDims(this.buildType) : { w: 1, d: 1 };
    const valid = this.buildType
      ? canBuild(this.world, this.world.activeCityId, this.buildType, cell.gx, cell.gz).ok
      : false;
    this.cityView.setGhostCell(cell.gx, cell.gz, valid, dims.w, dims.d);
  }

  // ---------- public API ----------
  update(realDt: number, simDt: number): void {
    if (this.disposed) return;
    this.animTime += realDt;
    this.controls.update(realDt);
    this.updateDayNight();
    this.cityView.update(realDt, simDt, this.world, this.nightFactor);
    this.renderer.render(this.scene, this.camera);
  }

  setActiveCity(cityId: CityId): void {
    if (!this.world.cities[cityId]) return;
    if (this.cityView.city.id === cityId) return;
    this.scene.remove(this.cityView.group);
    this.cityView.dispose();
    this.cityView = new CityView(this.world, this.world.cities[cityId]);
    this.scene.add(this.cityView.group);
    this.controls.resetToOverview();
    this.ghostCell = null;
    this.hoverBuilding = null;
    this.cityView.setGhostCell(null, null, false);
  }

  setBuildMode(type: BuildingType | null): void {
    this.buildType = type;
    this.ghostCell = null;
    this.cityView.setGhostCell(null, null, false);
    this.renderer.domElement.style.cursor = type ? 'crosshair' : 'default';
  }

  setSelected(kind: string | null, id: string | null): void {
    this.cityView.setSelection(kind, id);
  }

  focusOn(kind: 'building' | 'citizen' | 'vehicle' | null, id: string | null): void {
    if (!kind || !id) return;
    const pos = this.cityView.positionOf(kind, id);
    if (pos) this.controls.focus(pos, kind === 'citizen' ? 20 : kind === 'vehicle' ? 22 : 26);
  }

  setShadows(enabled: boolean): void {
    const allow = !this.isSoftwareGl && enabled;
    this.renderer.shadowMap.enabled = allow;
    this.sun.castShadow = allow;
    this.renderer.shadowMap.needsUpdate = true;
  }

  setCameraSpeed(speed: number): void {
    this.controls.speedScale = Math.max(0.4, Math.min(2.5, speed));
  }

  getVehicleInfo(id: string): VehiclePickInfo | null {
    return this.cityView.getVehicleInfo(id);
  }

  private updateDayNight(): void {
    const hour = ((this.world.time % 24) + 24) % 24;
    const t = (hour - 6) / 12;
    const elevation = Math.sin(t * Math.PI);
    const day = smoothstep(-0.06, 0.26, elevation);
    const night = 1 - day;
    this.nightFactor = night;
    const theme = this.world.cities[this.world.activeCityId].layout.theme;

    const daySkyTop = new THREE.Color(theme.skyDay);
    const nightSkyTop = new THREE.Color(theme.skyNight);
    const horizon = new THREE.Color('#e7f3f8').lerp(new THREE.Color('#243348'), night);
    this.skyMat.uniforms.uTop.value.copy(nightSkyTop).lerp(daySkyTop, day);
    this.skyMat.uniforms.uBottom.value.copy(horizon);
    this.skyMat.uniforms.uNight.value = night;
    this.skyMat.uniforms.uSunStrength.value = 0.35 + day * 0.9;
    const sunDir = new THREE.Vector3(Math.cos(t * Math.PI) * 0.8, Math.max(-0.2, elevation) * 1.1 + 0.05, 0.35).normalize();
    this.skyMat.uniforms.uSunDir.value.copy(sunDir);

    // Keep the shadow-casting light high enough that silhouettes stay readable;
    // a low light makes building shadows stretch across whole blocks.
    const flat = new THREE.Vector2(sunDir.x, sunDir.z).normalize();
    const lightUp = Math.max(0.55, elevation);
    this.sun.position.set(flat.x * 58 * WORLD_SCALE, (lightUp * 85 + 14) * WORLD_SCALE, flat.y * 58 * WORLD_SCALE);
    this.sun.target.position.set(0, 0, 0);
    this.sun.castShadow = !this.isSoftwareGl && this.world.settings.shadows;
    this.sun.intensity = 0.7 + Math.max(0, elevation) * 1.85;
    this.sun.color
      .copy(MOONLIGHT)
      .lerp(SUNSET, smoothstep(-0.05, 0.18, elevation))
      .lerp(DAYLIGHT, smoothstep(0.18, 0.55, elevation));
    this.hemi.intensity = 1.02 + day * 0.28;
    this.hemi.color.copy(new THREE.Color('#6d80b4').lerp(new THREE.Color('#cfe6ff'), day));
    this.hemi.groundColor.copy(new THREE.Color('#404b62').lerp(new THREE.Color('#6f7f52'), day));
    this.ambient.intensity = 0.5 + day * 0.08;
    this.ambient.color.copy(new THREE.Color('#93a5c8').lerp(new THREE.Color('#ffffff'), day));

    const fogColor = new THREE.Color(theme.fog).lerp(NIGHT_FOG, night);
    this.fog.color.copy(fogColor);
    this.scene.background = fogColor.clone();
    this.fog.near = (95 - night * 20) * WORLD_SCALE;
    this.fog.far = 290 * WORLD_SCALE;
    setNightLighting(night);
    (this.stars.material as THREE.PointsMaterial).opacity = Math.pow(night, 1.6) * 0.9;
    this.stars.rotation.y = this.animTime * 0.004;

    this.renderer.toneMappingExposure = 1.18 - night * 0.02;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.cityView.dispose();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        // shared geometry/materials are cached across the app; only unique sky/star are disposed
        void mesh;
      }
    });
    this.skyMat.dispose();
    (this.stars.geometry as THREE.BufferGeometry).dispose();
    this.renderer.dispose();
    dom.remove();
  }
}
