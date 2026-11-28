import { useGameStore } from '../../store/gameStore';
import { monthlyPayment } from '../../game/simulation/BankingSystem';
import { LOAN_RATE_ANNUAL } from '../../game/data/economyConfig';
import { Stat } from '../common/UI';
import { formatMoney } from '../../utils/format';

const OFFERS = [50000, 100000, 250000];

export function FinancePanel() {
  const snap = useGameStore((s) => s.snap);
  const borrow = useGameStore((s) => s.borrow);
  const repay = useGameStore((s) => s.repay);
  const withdraw = useGameStore((s) => s.withdraw);
  const inject = useGameStore((s) => s.inject);
  if (!snap) return null;
  const company = snap.playerCompany;
  const totalDebt = snap.loans.reduce((sum, l) => sum + l.remaining, 0);
  const hasBank = snap.activeCity.buildings.some((b) => b.type === 'bank' && b.progress >= 1);

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="Kas pribadi" value={formatMoney(snap.player.cash, true)} tone="accent" sub={`level ${snap.player.level}`} />
        <Stat label="Kas perusahaan" value={formatMoney(company?.cash ?? 0, true)} sub={company?.name ?? '—'} />
        <Stat label="Total utang" value={formatMoney(totalDebt, true)} tone={totalDebt > 0 ? 'bad' : undefined} />
        <Stat label="Total dividen" value={formatMoney(snap.player.totalProfit, true)} tone="good" />
      </div>

      <div className="panel-block">
        <div className="block-title">Pinjaman bank</div>
        <p className="hint">
          Bunga {Math.round(LOAN_RATE_ANNUAL * 100)}% per tahun, tenor 12 bulan. Cicilan dibayar otomatis
          setiap 30 hari. Dibutuhkan bank aktif di kota ini.
          {!hasBank && <strong className="bad"> Bank belum tersedia di {snap.activeCity.name}.</strong>}
        </p>
        <div className="loan-offers">
          {OFFERS.map((amount) => {
            const payment = monthlyPayment(amount, LOAN_RATE_ANNUAL, 12);
            return (
              <button
                key={amount}
                className="loan-card"
                onClick={() => borrow(amount)}
                disabled={!hasBank}
              >
                <div className="loan-amount">{formatMoney(amount, true)}</div>
                <div className="loan-sub">cicilan {formatMoney(payment)}/bulan</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">Pinjaman aktif <span className="block-title-sub">{snap.loans.length}</span></div>
        {snap.loans.length === 0 && <p className="hint">Tidak ada pinjaman aktif.</p>}
        {snap.loans.map((loan) => {
          const daysToPayment = Math.max(0, Math.ceil((loan.nextPayment - snap.time) / 24));
          const canRepay = snap.player.cash >= loan.remaining;
          return (
            <div className="loan-row" key={loan.id}>
              <div>
                <div className="loan-title">Sisa {formatMoney(loan.remaining)}</div>
                <div className="loan-meta">
                  Cicilan {formatMoney(loan.payment)} · jatuh tempo {daysToPayment} hari
                </div>
              </div>
              <button className="btn small" disabled={!canRepay} onClick={() => repay(loan.id)}>
                {canRepay ? 'Lunasi' : 'Dana kurang'}
              </button>
            </div>
          );
        })}
      </div>

      {company && (
        <div className="panel-block">
          <div className="block-title">Arus kas · {company.name}</div>
          <div className="kv-row"><span>Omzet hari ini</span><strong>{formatMoney(company.revenueToday)}</strong></div>
          <div className="kv-row"><span>Biaya hari ini</span><strong>{formatMoney(company.expensesToday)}</strong></div>
          <div className="kv-row">
            <span>Laba hari ini</span>
            <strong className={company.profitToday >= 0 ? 'good' : 'bad'}>{formatMoney(company.profitToday)}</strong>
          </div>
          <div className="btn-row">
            <button className="btn small" onClick={() => withdraw(company.id)}>Tarik ke kas pribadi</button>
            <button className="btn small" onClick={() => inject(company.id, 20000)}>Suntik 20k</button>
          </div>
          <p className="hint">
            Setiap pergantian hari, 55% laba positif otomatis dibagikan sebagai dividen. Penarikan manual
            mengambil sisa kas di atas $5.000.
          </p>
        </div>
      )}
    </div>
  );
}
