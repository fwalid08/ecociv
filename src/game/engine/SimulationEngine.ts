import type { BuildingType, CityState, WorldState } from '../types';
import { BUILDINGS } from '../data/buildings';
import { HOURS_PER_SECOND, SIM_TICK_HOURS } from '../data/economyConfig';
import { runProduction } from '../simulation/ProductionSystem';
import { runMarket } from '../simulation/MarketSystem';
import { runPopulation, runDailyPopulation, assignHomesAndJobs } from '../simulation/PopulationSystem';
import { runEconomy, runDailyEconomy } from '../simulation/EconomySystem';
import { runDailyBusiness } from '../simulation/BusinessSystem';
import { runBanking } from '../simulation/BankingSystem';
import { runGovernment, runDailyGovernment, allocateReservedHomes, listHouseForSale } from '../simulation/GovernmentSystem';
import { runDailySocial, updateCitizenActivities } from '../simulation/SocialSystem';
import { runTrade, runDailyAITrade } from '../simulation/TradeSystem';
import { logEvent } from '../simulation/helpers';
import { syncBuildingsCapacity } from '../entities/Factory';
import { dayOf } from './SimulationClock';

export class SimulationEngine {
  world: WorldState;
  paused = true;
  speed = 1;
  private acc = 0;
  private lastDay: number;
  private lastAutoSaveDay = 0;
  onDayPassed?: (world: WorldState) => void;

  constructor(world: WorldState) {
    this.world = world;
    this.lastDay = Math.floor(world.time / 24);
    this.lastAutoSaveDay = dayOf(world.time);
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.paused = false;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  togglePause(): void {
    this.paused = !this.paused;
  }

  update(dtReal: number): void {
    if (this.paused) return;
    const gameHours = dtReal * HOURS_PER_SECOND * this.speed;
    this.acc += gameHours;
    let steps = 0;
    while (this.acc >= SIM_TICK_HOURS && steps < 12) {
      this.tick(SIM_TICK_HOURS);
      this.acc -= SIM_TICK_HOURS;
      steps++;
    }
    if (steps === 12) this.acc = 0;
  }

  private tick(dt: number): void {
    const w = this.world;
    w.time += dt;
    for (const city of Object.values(w.cities)) {
      runProduction(w, city, dt);
      runEconomy(w, city, dt);
      runPopulation(w, city, dt);
      runMarket(w, city, dt);
      runGovernment(w, city, dt);
      updateCitizenActivities(w, city, dt);
    }
    runTrade(w, dt);
    this.updateConstruction(dt);

    const dayNow = Math.floor(w.time / 24);
    if (dayNow !== this.lastDay) {
      this.lastDay = dayNow;
      this.endOfDay();
    }
  }

  private endOfDay(): void {
    const w = this.world;
    const day = dayOf(w.time);
    for (const city of Object.values(w.cities)) {
      runDailySocial(w, city);
      runDailyGovernment(w, city);
      // record the day's GDP before runDailyEconomy resets the counters
      city.history.push({
        day,
        population: city.citizens.length,
        gdp: Math.round(city.gdpToday),
        satisfaction: Math.round(city.satisfaction),
      });
      if (city.history.length > 45) city.history.shift();
      runDailyEconomy(w, city);
      runDailyPopulation(w, city);
      city.openPrices = { ...city.prices };
    }
    runDailyBusiness(w);
    runBanking(w);
    runDailyAITrade(w);
    logEvent(w, `Hari ${day} dimulai di seluruh lembah.`, 'info');
    this.onDayPassed?.(w);
  }

  private updateConstruction(dt: number): void {
    const w = this.world;
    for (const city of Object.values(w.cities)) {
      let completed: CityState | null = null;
      for (const b of Object.values(city.buildings)) {
        if (b.progress >= 1) continue;
        const def = BUILDINGS[b.type];
        b.progress = Math.min(1, b.progress + dt / Math.max(1, def.constructionHours));
        if (b.progress >= 1) {
          b.status = 'operating';
          completed = city;
          logEvent(w, `${b.name} di ${city.name} selesai dibangun.`, 'good');
          syncBuildingsCapacity(city);
          const owner = w.companies[b.ownerId];
          if (owner && owner.sector === 'construction' && !b.reservedHouseholdId && (b.type === 'house' || b.type === 'house_mid' || b.type === 'house_high')) {
            listHouseForSale(w, city, b.id);
          }
          if (!b.reservedHouseholdId) {
            for (const ctr of city.contracts) {
              if (ctr.status === 'active' && ctr.buildingId === b.id) ctr.status = 'done';
            }
          }
        }
      }
      if (completed) {
        assignHomesAndJobs(w, completed);
        allocateReservedHomes(w, completed);
      }
    }
  }

  /** Instantly finish the active build queue (debug / quality-of-life). */
  fastForwardConstruction(city: CityState): void {
    for (const b of Object.values(city.buildings)) {
      if (b.progress < 1) b.progress = 1;
    }
    syncBuildingsCapacity(city);
    assignHomesAndJobs(this.world, city);
    allocateReservedHomes(this.world, city);
  }
}

export type { BuildingType };
