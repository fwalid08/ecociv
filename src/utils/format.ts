export function formatMoney(value: number, compact = false): string {
  if (!Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  if (compact && abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (compact && abs >= 1000) return `$${(value / 1000).toFixed(abs >= 10000 ? 0 : 1)}K`;
  return `$${Math.round(value).toLocaleString('id-ID')}`;
}

export function formatNumber(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('id-ID', { maximumFractionDigits: digits, minimumFractionDigits: digits });
}

export function formatPercent(value: number, digits = 0): string {
  if (!Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(digits)}%`;
}

export function formatChange(value: number): string {
  if (!Number.isFinite(value)) return '0%';
  const pct = value * 100;
  const sign = pct > 0.05 ? '+' : '';
  return `${sign}${pct.toFixed(1)}%`;
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return value >= 10 ? value.toFixed(0) : value.toFixed(1);
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function formatAge(age: number, withUnit = true): string {
  if (!Number.isFinite(age) || age < 0) return withUnit ? '0 thn' : '0';
  if (age < 1) {
    const months = Math.max(1, Math.round(age * 12));
    return withUnit ? `${months} bln` : `${months}b`;
  }
  const yrs = Math.floor(age);
  return withUnit ? `${yrs} thn` : `${yrs}`;
}
