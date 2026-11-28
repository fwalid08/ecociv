import { DAY_HOURS } from '../data/economyConfig';

export function dayOf(time: number): number {
  return Math.floor(time / DAY_HOURS) + 1;
}

export function hourOf(time: number): number {
  return ((time % DAY_HOURS) + DAY_HOURS) % DAY_HOURS;
}

export function formatClock(time: number): string {
  const h = hourOf(time);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export function formatDate(time: number): string {
  const day = dayOf(time);
  const year = 1897 + Math.floor((day - 1) / 360);
  const dayOfYear = (day - 1) % 360;
  const month = Math.floor(dayOfYear / 30);
  const dom = (dayOfYear % 30) + 1;
  return `${dom} ${MONTHS[month]} ${year}`;
}

export function dayLabel(time: number): string {
  return `Hari ${dayOf(time)}`;
}

export function isNight(time: number): boolean {
  const h = hourOf(time);
  return h < 6.2 || h > 19.4;
}
