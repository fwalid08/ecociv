/** One in-game year passes every three game days, so a full life is visible in a session. */
export const AGE_DAYS_PER_YEAR = 3;

export const SCHOOL_START_AGE = 6;
export const SCHOOL_END_AGE = 13;
export const SECONDARY_END_AGE = 18;
export const UNIVERSITY_END_AGE = 23;
export const RETIREMENT_AGE = 60;

export const MARRIAGE_MIN_AGE = 18;
export const MARRIAGE_MAX_AGE = 45;
export const FERTILITY_MIN_AGE = 18;
export const FERTILITY_MAX_AGE = 40;
export const MAX_CHILDREN_PER_HOUSEHOLD = 4;
export const PREGNANCY_DAYS = 2;
export const BIRTH_CHANCE_PER_DAY = 0.09;
export const MARRIAGE_CHANCE_PER_DAY = 0.16;

export const HOUSEHOLD_SAVINGS_RATE = 0.12;
export const HOUSE_PRICE_MARGIN = 1.32;
export const SOCIAL_HOUSE_DISCOUNT = 0.55;
export const CAR_PRICE = 18000;
export const CAR_DAILY_COST = 6;
export const CAR_OWNERSHIP_CHANCE = 0.42;
export const BUS_FARE = 2;
export const LONG_COMMUTE_CELLS = 5;
export const COMPLAINT_COOLDOWN_DAYS = 3;

export const COMPLAINT_COST: Record<string, number> = {
  housing: 12000,
  school: 30000,
  jobs: 22000,
  food: 7000,
  goods: 7000,
  safety: 9000,
};

export function ageStageLabel(stage: string): string {
  switch (stage) {
    case 'baby': return 'Bayi';
    case 'child': return 'Anak';
    case 'teen': return 'Remaja';
    case 'adult': return 'Dewasa';
    case 'elder': return 'Lanjut usia';
    default: return stage;
  }
}
