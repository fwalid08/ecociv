import type { CityId, ProductId } from '../types';

/** real seconds per in-game hour at 1x speed */
export const HOURS_PER_SECOND = 0.05;
export const SIM_TICK_HOURS = 0.1;
export const DAY_HOURS = 24;
export const START_HOUR = 7;
export const SNAPSHOT_INTERVAL = 0.16;

export const BASE_WAGE = 75;
export const FOOD_PER_CAPITA_DAY = 1.7;
export const GOODS_PER_CAPITA_DAY = 0.18;

export const RETAIL_MARGIN = 0.24;
export const TRADE_LOGISTICS_FEE = 0.05;

export const STORAGE_BASE = 300;
export const WAREHOUSE_CAPACITY = 450;
export const OVER_CAPACITY_SPOIL = 0.03;

export const TAX_BASE_RESIDENTIAL = 0.12;
export const TAX_BASE_BUSINESS = 0.18;
export const GOV_SERVICE_COST_PER_CAPITA = 0.5; // per game day

export const HOUSING_RENT_PER_RESIDENT = 2.4; // per game day, paid to house owner

export const CITY_START_BUDGET = 140000;
export const PLAYER_START_CASH = 260000;
export const PLAYER_COMPANY_CASH = 90000;

export const LOAN_RATE_ANNUAL = 0.085;
export const LOAN_TERM_DAYS = 30;

export const TRADE_ROUTES: Record<string, { hours: number; costPerUnit: number; km: number }> = {
  'greenfield-ironvale': { hours: 6, costPerUnit: 2.4, km: 42 },
  'greenfield-porttown': { hours: 9, costPerUnit: 3.1, km: 65 },
  'ironvale-porttown': { hours: 5, costPerUnit: 2.0, km: 31 },
};

export function routeKey(a: CityId, b: CityId): string {
  return [a, b].sort().join('-');
}

export function tradeRoute(a: CityId, b: CityId) {
  return TRADE_ROUTES[routeKey(a, b)] ?? { hours: 8, costPerUnit: 3, km: 50 };
}

/** how strongly demand/supply shifts prices */
export const PRICE_ELASTICITY = 0.55;
export const PRICE_MIN_FACTOR = 0.55;
export const PRICE_MAX_FACTOR = 2.1;
export const PRICE_DAMP = 0.3;

export const FOOD_ORDER: ProductId[] = ['bread', 'vegetable', 'fish', 'milk', 'meat'];
export const GOODS_ORDER: ProductId[] = ['goods', 'tools'];

export const SAVE_KEY = 'ecociv.save.v1';
export const SAVE_META_KEY = 'ecociv.save.meta.v1';
