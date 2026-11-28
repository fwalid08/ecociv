import type { Loan, WorldState } from '../types';
import { LOAN_RATE_ANNUAL, LOAN_TERM_DAYS } from '../data/economyConfig';
import { logEvent } from './helpers';

export function monthlyPayment(principal: number, rateAnnual: number, months: number): number {
  const r = rateAnnual / 12;
  return (principal * r) / (1 - Math.pow(1 + r, -months));
}

export function takeLoan(world: WorldState, amount: number, termMonths = 12): Loan | null {
  const loan: Loan = {
    id: `loan_${Date.now().toString(36)}`,
    principal: amount,
    remaining: amount,
    rateAnnual: LOAN_RATE_ANNUAL,
    payment: monthlyPayment(amount, LOAN_RATE_ANNUAL, termMonths),
    nextPayment: world.time + 30 * 24,
    termDays: LOAN_TERM_DAYS * termMonths,
    startedAt: world.time,
  };
  world.loans.push(loan);
  world.player.cash += amount;
  logEvent(world, `Pinjaman ${Math.round(amount).toLocaleString('id-ID')} disetujui bank.`, 'info');
  return loan;
}

export function repayLoan(world: WorldState, loanId: string): boolean {
  const loan = world.loans.find((l) => l.id === loanId);
  if (!loan) return false;
  if (world.player.cash < loan.remaining) return false;
  world.player.cash -= loan.remaining;
  world.loans = world.loans.filter((l) => l.id !== loanId);
  logEvent(world, 'Pinjaman dilunasi lebih awal.', 'good');
  return true;
}

/** Runs once per game day. */
export function runBanking(world: WorldState): void {
  for (const loan of world.loans) {
    if (world.time < loan.nextPayment) continue;
    const interest = loan.remaining * (loan.rateAnnual / 365) * 30;
    loan.nextPayment = world.time + 30 * 24;
    let paid = 0;
    if (world.player.cash >= loan.payment) {
      world.player.cash -= loan.payment;
      paid = loan.payment;
    } else {
      const company = world.companies[world.player.activeCompanyId];
      if (company && company.cash >= loan.payment) {
        company.cash -= loan.payment;
        paid = loan.payment;
      }
    }
    if (paid > 0) {
      loan.remaining = Math.max(0, loan.remaining - (paid - interest));
      logEvent(world, `Cicilan bank dibayar: ${Math.round(paid).toLocaleString('id-ID')}.`, 'info');
    } else {
      loan.remaining *= 1.015;
      logEvent(world, 'Cicilan gagal dibayar. Denda bunga ditambahkan.', 'bad');
    }
    if (loan.remaining < 100) {
      world.loans = world.loans.filter((l) => l.id !== loan.id);
      logEvent(world, 'Pinjaman telah lunas.', 'good');
    }
  }
}
