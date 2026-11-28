import { useGameStore } from '../../store/gameStore';
import { PRODUCTS } from '../../game/data/products';
import { Bar, Change, ProgressCircle, Stat } from '../common/UI';
import { formatMoney, formatNumber, formatQty } from '../../utils/format';

const KIND_LABEL: Record<string, string> = {
  agriculture: 'Kota pertanian',
  industry: 'Kota industri',
  trade: 'Kota dagang',
};

export function OverviewPanel() {
  const snap = useGameStore((s) => s.snap);
  const setPanel = useGameStore((s) => s.setPanel);
  if (!snap) return null;
  const c = snap.activeCity;
  const occupancy = c.housingCapacity > 0 ? c.population / c.housingCapacity : 0;
  const gdp = c.buildings.reduce((sum, b) => sum + b.revenueToday, 0);
  const recent = snap.log.slice(0, 5);
  const jobGap = c.jobsTotal - c.jobsFilled;
  const isGov = snap.player.mode === 'government';
  const myCompanies = snap.companies.filter((co) => co.isPlayer).length;

  return (
    <div className="panel-stack">
      <div className="hero-card">
        <div className="hero-glow" />
        <div className="hero-row">
          <div>
            <div className="eyebrow">{KIND_LABEL[c.kind] ?? 'Kota'}</div>
            <div className="hero-title">{c.name}</div>
            <div className="hero-sub">{c.tagline}</div>
            <div className="chip-row">
              <span className="tag accent">{c.population} penduduk</span>
              <span className="tag">{c.buildingCount} bangunan</span>
              <span className="tag">{c.jobsFilled}/{c.jobsTotal} pekerjaan terisi</span>
            </div>
          </div>
          <div className="hero-satisfaction">
            <ProgressCircle value={c.satisfaction / 100} size={64} label={`${Math.round(c.satisfaction)}`} />
            <div className="hero-sat-label">kepuasan</div>
          </div>
        </div>
      </div>

      <div className="stat-grid">
        <Stat label="Populasi" value={c.population} sub={`${Math.round(occupancy * 100)}% hunian terpakai`} />
        <Stat label="Tingkat kerja" value={`${Math.round(c.employment * 100)}%`} sub={`${jobGap > 0 ? `${jobGap} lowongan` : 'tenaga kerja cukup'}`} />
        <Stat label="PDB harian" value={formatMoney(gdp, true)} sub="nilai produksi" />
        {isGov ? (
          <Stat label="Anggaran kota" value={formatMoney(c.budget, true)} sub={`pajak ${Math.round(c.taxRateResidential * 100)}% / ${Math.round(c.taxRateBusiness * 100)}%`} />
        ) : (
          <Stat label="Aset & usaha" value={formatMoney(snap.player.cash, true)} sub={`${snap.ownedBuildings.length} properti · ${myCompanies} usaha`} />
        )}
      </div>

      <div className="panel-block">
        <div className="block-title">Kesejahteraan warga</div>
        <Bar label="Kepuasan umum" right={`${Math.round(c.satisfaction)}%`} value={c.satisfaction / 100} tone="accent" />
        <Bar label="Pangan tersedia" right={`${Math.round(c.foodSatisfaction * 100)}%`} value={c.foodSatisfaction} tone={c.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Barang konsumsi" right={`${Math.round(c.goodsSatisfaction * 100)}%`} value={c.goodsSatisfaction} tone={c.goodsSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Kapasitas hunian" right={`${c.population}/${c.housingCapacity}`} value={occupancy} tone={occupancy > 1 ? 'bad' : 'muted'} />
        <Bar label="Tenaga kerja terpakai" right={`${c.jobsFilled}/${c.jobsTotal}`} value={c.jobsTotal ? c.jobsFilled / c.jobsTotal : 0} tone="muted" />
      </div>

      <div className="panel-block">
        <div className="block-title">Harga pasar utama</div>
        <div className="price-list">
          {c.benchmark.map((pid) => {
            const p = PRODUCTS[pid];
            return (
              <div className="price-row" key={pid}>
                <span className="prod-icon" style={{ background: `${p.color}22`, color: p.color }}>{p.icon}</span>
                <span className="prod-name">{p.name}</span>
                <span className="prod-stock">{formatQty(c.stock[pid])} stok</span>
                <span className="prod-price">${formatNumber(c.prices[pid], 2)}</span>
                <Change value={c.priceChange[pid]} />
              </div>
            );
          })}
        </div>
        <button className="link-btn" onClick={() => setPanel('market')}>Lihat semua harga →</button>
      </div>

      <div className="panel-block">
        <div className="block-title">Aktivitas terbaru</div>
        <div className="log-list">
          {recent.map((l) => (
            <div className={`log-item ${l.kind}`} key={l.id}>
              <span className="log-dot" />
              <span>{l.text}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
