import { useGameStore } from '../../store/gameStore';
import { Bar, Stat } from '../common/UI';
import { formatMoney } from '../../utils/format';

export function GovernmentPanel() {
  const snap = useGameStore((s) => s.snap);
  const tax = useGameStore((s) => s.tax);
  const subsidize = useGameStore((s) => s.subsidize);
  const infrastructure = useGameStore((s) => s.infrastructure);
  if (!snap) return null;
  const c = snap.activeCity;
  const govBuildings = c.buildings.filter((b) => b.type === 'government');
  const monthlyTax = c.taxIncomeToday * 30;
  const monthlyCost = c.taxExpenseToday * 30;

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="Kas kota" value={formatMoney(c.budget, true)} tone={c.budget < 0 ? 'bad' : 'accent'} sub={c.budget < 0 ? 'defisit' : 'surplus'} />
        <Stat label="Pajak hari ini" value={formatMoney(c.taxIncomeToday, true)} tone="good" sub={`±${formatMoney(monthlyTax, true)}/bulan`} />
        <Stat label="Belanja layanan" value={formatMoney(c.taxExpenseToday, true)} sub={`±${formatMoney(monthlyCost, true)}/bulan`} />
        <Stat label="Kantor pemerintah" value={govBuildings.length} sub={govBuildings.length ? 'layanan aktif' : 'belum ada'} />
      </div>

      <div className="panel-block">
        <div className="block-title">Kebijakan pajak</div>
        <label className="slider-label">
          <span>Pajak penduduk</span>
          <strong>{Math.round(c.taxRateResidential * 100)}%</strong>
        </label>
        <input
          className="range"
          type="range"
          min={0}
          max={30}
          value={Math.round(c.taxRateResidential * 100)}
          onChange={(e) => tax('residential', Number(e.target.value) / 100)}
        />
        <label className="slider-label">
          <span>Pajak perusahaan</span>
          <strong>{Math.round(c.taxRateBusiness * 100)}%</strong>
        </label>
        <input
          className="range"
          type="range"
          min={0}
          max={40}
          value={Math.round(c.taxRateBusiness * 100)}
          onChange={(e) => tax('business', Number(e.target.value) / 100)}
        />
        <Bar label="Beban pajak warga" value={c.taxRateResidential} max={0.3} tone={c.taxRateResidential > 0.18 ? 'bad' : 'muted'} right={`${Math.round(c.taxRateResidential * 100)}%`} />
        <p className="hint">
          Pajak tinggi menambah anggaran tetapi menurunkan kebahagiaan warga (dan laba bersih
          perusahaan). Pajak rendah meningkatkan konsumsi dan pertumbuhan populasi.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Program kota</div>
        <div className="program-list">
          <div className="program-card">
            <div className="program-head">
              <span>🍞 Subsidi Pangan</span>
              <strong>$25.000</strong>
            </div>
            <p>Impor 70 unit pangan darurat dan naikkan kepuasan pangan kota.</p>
            <button className="btn small full" onClick={subsidize}>Jalankan program</button>
          </div>
          <div className="program-card">
            <div className="program-head">
              <span>🛠 Perbaikan Infrastruktur</span>
              <strong>$30.000</strong>
            </div>
            <p>Naikkan kebahagiaan warga secara langsung dan memperbaiki layanan.</p>
            <button className="btn small full" onClick={infrastructure}>Jalankan program</button>
          </div>
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">Kondisi layanan</div>
        <Bar label="Kepuasan warga" value={c.satisfaction / 100} right={`${Math.round(c.satisfaction)}%`} tone={c.satisfaction > 60 ? 'good' : 'bad'} />
        <Bar label="Ketersediaan pangan" value={c.foodSatisfaction} right={`${Math.round(c.foodSatisfaction * 100)}%`} tone={c.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Hunian terpakai" value={c.housingCapacity ? c.population / c.housingCapacity : 0} right={`${c.population}/${c.housingCapacity}`} tone="muted" />
        <p className="hint">
          Anggaran kota berasal dari pajak penduduk dan perusahaan, lalu dipakai untuk layanan publik.
          Anggaran negatif menurunkan kualitas layanan dan mempercepat warga pergi.
        </p>
      </div>
    </div>
  );
}
