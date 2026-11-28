import type { BuildingType, CityId, WorldState } from './types';
import { createInitialWorld, type NewGameOptions } from './data/initialWorld';
import { SimulationEngine } from './engine/SimulationEngine';
import { GameLoop } from './engine/GameLoop';
import { buildSnapshot, type GameSnapshot } from './snapshot';
import { SNAPSHOT_INTERVAL } from './data/economyConfig';
import { SaveService } from '../services/SaveService';

export interface VehiclePickInfo {
  label: string;
  kind: string;
  shipmentId?: string;
  plate?: string;
  driverCitizenId?: string | null;
  passengerIds?: string[];
  statusLabel?: string;
  destinationBuildingId?: string | null;
  purpose?: string;
}

export interface RendererHandle {
  isSoftwareGl?: boolean;
  update(realDt: number, simDt: number): void;
  setActiveCity(cityId: CityId): void;
  setBuildMode(type: BuildingType | null): void;
  setSelected(kind: string | null, id: string | null): void;
  focusOn(kind: 'building' | 'citizen' | 'vehicle' | null, id: string | null): void;
  setShadows(enabled: boolean): void;
  setCameraSpeed(speed: number): void;
  getVehicleInfo?(id: string): VehiclePickInfo | null;
  dispose(): void;
}

class GameRuntime {
  engine: SimulationEngine | null = null;
  renderer: RendererHandle | null = null;
  sink: ((snap: GameSnapshot) => void) | null = null;
  fps = 60;
  private snapTimer = 0;
  private loop: GameLoop;

  constructor() {
    this.loop = new GameLoop((dt) => this.frame(dt));
    this.loop.start();
  }

  get world(): WorldState | null {
    return this.engine?.world ?? null;
  }

  setRenderer(renderer: RendererHandle | null): void {
    this.renderer = renderer;
    this.loop.setSoftwareGl(Boolean(renderer?.isSoftwareGl));
    if (renderer && this.world) {
      renderer.setShadows(this.world.settings.shadows);
      renderer.setCameraSpeed(this.world.settings.cameraSpeed);
    }
  }

  startNewGame(playerName: string, companyName: string, opts?: NewGameOptions): void {
    const world = createInitialWorld(playerName, companyName, opts);
    this.attachWorld(world);
    this.pushSnapshot();
  }

  attachWorld(world: WorldState): void {
    const engine = new SimulationEngine(world);
    engine.onDayPassed = (w) => {
      SaveService.save(w, 'auto');
      this.pushSnapshot();
    };
    engine.paused = false;
    this.engine = engine;
    this.renderer?.setActiveCity(world.activeCityId);
    this.renderer?.setShadows(world.settings.shadows);
  }

  loadWorld(world: WorldState): void {
    this.attachWorld(world);
    this.pushSnapshot();
  }

  setCity(cityId: CityId): void {
    if (!this.engine) return;
    if (!this.engine.world.cities[cityId]) return;
    this.engine.world.activeCityId = cityId;
    this.renderer?.setActiveCity(cityId);
    this.pushSnapshot();
  }

  setSpeed(speed: number): void {
    this.engine?.setSpeed(speed);
    this.pushSnapshot();
  }

  togglePause(): void {
    this.engine?.togglePause();
    this.pushSnapshot();
  }

  setPaused(paused: boolean): void {
    this.engine?.setPaused(paused);
    this.pushSnapshot();
  }

  setBuildMode(type: BuildingType | null): void {
    this.renderer?.setBuildMode(type);
  }

  setSelected(kind: string | null, id: string | null): void {
    this.renderer?.setSelected(kind, id);
  }

  focusOn(kind: 'building' | 'citizen' | 'vehicle' | null, id: string | null): void {
    this.renderer?.focusOn(kind, id);
  }

  applySettings(): void {
    if (!this.world) return;
    this.renderer?.setShadows(this.world.settings.shadows);
    this.renderer?.setCameraSpeed(this.world.settings.cameraSpeed);
  }

  save(slot: 'auto' | 'manual1' | 'manual2' | 'manual3' = 'manual1') {
    if (!this.world) return null;
    return SaveService.save(this.world, slot);
  }

  pushSnapshot(): void {
    if (!this.engine || !this.sink) return;
    this.sink(
      buildSnapshot(this.engine.world, {
        speed: this.engine.speed,
        paused: this.engine.paused,
        fps: this.fps,
      }),
    );
  }

  private frame(dt: number): void {
    if (dt > 0) this.fps = this.fps * 0.92 + (1 / dt) * 0.08;
    if (!this.engine) return;
    this.engine.update(dt);
    const paused = this.engine.paused;
    this.renderer?.update(dt, paused ? 0 : dt);
    this.snapTimer += dt;
    if (this.snapTimer >= SNAPSHOT_INTERVAL) {
      this.snapTimer = 0;
      this.pushSnapshot();
    }
  }
}

export const runtime = new GameRuntime();
