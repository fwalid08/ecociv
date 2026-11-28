import type { WorldState } from '../types';
import { logEvent } from './helpers';

/** Settles company books once per game day, pays player dividends, resets counters. */
export function runDailyBusiness(world: WorldState): void {
  for (const company of Object.values(world.companies)) {
    const profit = company.revenueToday - company.expensesToday;
    company.profitToday = profit;
    if (company.isPlayer && profit > 0) {
      const dividend = Math.min(Math.max(0, company.cash), profit * 0.55);
      if (dividend > 0) {
        company.cash -= dividend;
        world.player.cash += dividend;
        world.player.totalProfit += dividend;
        world.player.xp += dividend / 4000;
        world.player.level = Math.max(1, 1 + Math.floor(world.player.xp / 10));
        if (dividend > 1500) {
          logEvent(world, `${company.name} membagikan dividen ${Math.round(dividend).toLocaleString('id-ID')} kepada pemilik.`, 'good');
        }
      }
    }
    company.revenueToday = 0;
    company.expensesToday = 0;
    company.profitToday = profit;
  }
}
