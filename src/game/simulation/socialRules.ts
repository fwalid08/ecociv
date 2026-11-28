import type { EducationLevel, LifeStage } from '../types';
import {
  RETIREMENT_AGE, SCHOOL_END_AGE, SCHOOL_START_AGE, SECONDARY_END_AGE, UNIVERSITY_END_AGE,
} from '../data/socialConfig';

export function lifeStageOf(age: number): LifeStage {
  if (age < 3) return 'baby';
  if (age < 13) return 'child';
  if (age < 18) return 'teen';
  if (age < RETIREMENT_AGE) return 'adult';
  return 'elder';
}

export function isSchoolAge(age: number): boolean {
  return age >= SCHOOL_START_AGE && age < SECONDARY_END_AGE;
}

export function isUniversityAge(age: number): boolean {
  return age >= SECONDARY_END_AGE && age < UNIVERSITY_END_AGE;
}

export function isWorkingAge(age: number): boolean {
  return age >= SECONDARY_END_AGE && age < RETIREMENT_AGE;
}

export function educationForAge(age: number, rand: () => number): EducationLevel {
  if (age < SCHOOL_START_AGE) return 'none';
  if (age < SCHOOL_END_AGE) return 'primary';
  if (age < SECONDARY_END_AGE) return 'secondary';
  if (age < UNIVERSITY_END_AGE) {
    const roll = rand();
    if (roll < 0.3) return 'university';
    if (roll < 0.55) return 'vocational';
    return 'secondary';
  }
  const roll = rand();
  if (roll < 0.22) return 'university';
  if (roll < 0.45) return 'vocational';
  if (roll < 0.9) return 'secondary';
  return 'primary';
}

export function educationRank(level: EducationLevel): number {
  switch (level) {
    case 'university': return 4;
    case 'vocational': return 3;
    case 'secondary': return 2;
    case 'primary': return 1;
    default: return 0;
  }
}

export function educationWageBonus(level: EducationLevel): number {
  switch (level) {
    case 'university': return 34;
    case 'vocational': return 20;
    case 'secondary': return 10;
    case 'primary': return 3;
    default: return 0;
  }
}

export function educationLabel(level: EducationLevel): string {
  switch (level) {
    case 'university': return 'Sarjana';
    case 'vocational': return 'SMK';
    case 'secondary': return 'SMA';
    case 'primary': return 'SD';
    default: return 'Belum sekolah';
  }
}
