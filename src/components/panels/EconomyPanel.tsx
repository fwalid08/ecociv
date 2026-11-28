import { useGameStore } from '../../store/gameStore';
import { BUILDINGS } from '../../game/data/buildings';
import { Bar, Sparkline, Stat } from '../common/UI';
import { formatMoney, formatNumber } from '../../utils/format';

const CATEGORY_LABEL: Record<string, string> = {
  agriculture: 'Pertanian',
  industry: 'Industri',
  commerce: 'Perdagangan',
  logistics: 'Logistik',
  civic: 'Sipil',
  residential: 'Perumahan',
};

export function EconomyPanel() {
  const snap = useGameStore((s) => s.snap);
  const c = snap?.activeCity;
  if (!snap || !c) return null;
  const stockTotal = Object.values(c.stock).reduce((a, b) => a + b, 0);
  const gdp = c.buildings.reduce((sum, b) => sum + b.revenueToday, 0);
  const sectors = new Map<string, number>();
  for (const b of c.buildings) {
    const cat = BUILDINGS[b.type].category;
    sectors.set(cat, (sectors.get(cat) ?? 0) + b.revenueToday);
  }
  const maxSector = Math.max(1, ...sectors.values());
  const populationSeries = c.history.map((h) => h.population);
  const satisfactionSeries = c.history.map((h) => h.satisfaction);
  const gdpSeries = c.history.map((h) => h.gdp);
  const isGov = snap.player.mode === 'government';

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="PDB harian" value={formatMoney(gdp, true)} sub="nilai produksi bruto" />
        {isGov ? (
          <Stat label="Anggaran kota" value={formatMoney(c.budget, true)} tone={c.budget < 0 ? 'bad' : undefined} sub={`masuk ${formatMoney(c.taxIncomeToday, true)} · keluar ${formatMoney(c.taxExpenseToday, true)}`} />
        ) : (
          <Stat label="Kas pribadi" value={formatMoney(snap.player.cash, true)} sub={`${snap.ownedBuildings.length} properti dimiliki`} />
        )}
        <Stat label="Volume dagang" value={formatMoney(c.tradeVolume, true)} sub="sejak awal permainan" />
        <Stat label="Stok kota" value={formatNumber(stockTotal)} sub={`kapasitas ${formatNumber(c.warehouseCapacity)}`} />
      </div>

      <div className="panel-block">
        <div className="block-title">Gudang & kapasitas</div>
        <Bar
          label="Penggunaan gudang"
          right={`${Math.round((stockTotal / Math.max(1, c.warehouseCapacity)) * 100)}%`}
          value={stockTotal}
          max={c.warehouseCapacity}
          tone={stockTotal > c.warehouseCapacity * 0.9 ? 'bad' : 'accent'}
        />
        <p className="hint">
          Bangun gudang untuk menambah kapasitas. Jika stok melebihi kapasitas, sebagian barang rusak
          setiap jam.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Nilai produksi per sektor</div>
        {[...sectors.entries()].sort((a, b) => b[1] - a[1]).map(([cat, value]) => (
          <Bar key={cat} label={CATEGORY_LABEL[cat] ?? cat} right={formatMoney(value, true)} value={value} max={maxSector} tone="muted" />
        ))}
        {!sectors.size && <p className="hint">Belum ada aktivitas produksi.</p>}
      </div>

      <div className="panel-block">
        <div className="block-title">Tren kota</div>
        <div className="trend-grid">
          <div className="trend-card">
            <div className="trend-label">Populasi</div>
            <Sparkline values={populationSeries.length ? populationSeries : [c.population]} color="#5fc2ad" width={140} height={38} />
            <div className="trend-value">{c.population}</div>
          </div>
          <div className="trend-card">
            <div className="trend-label">Kepuasan</div>
            <Sparkline values={satisfactionSeries.length ? satisfactionSeries : [c.satisfaction]} color="#f0b64b" width={140} height={38} />
            <div className="trend-value">{Math.round(c.satisfaction)}%</div>
          </div>
          <div className="trend-card">
            <div className="trend-label">PDB harian</div>
            <Sparkline values={gdpSeries.length ? gdpSeries : [gdp]} color="#8ea9e0" width={140} height={38} />
            <div className="trend-value">{formatMoney(gdp, true)}</div>
          </div>
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">Pajak & redistribusi</div>
        <div className="kv-row">
          <span>Pajak penduduk</span>
          <strong>{Math.round(c.taxRateResidential * 100)}%</strong>
        </div>
        <div className="kv-row">
          <span>Pajak perusahaan</span>
          <strong>{Math.round(c.taxRateBusiness * 100)}%</strong>
        </div>
        <p className="hint">
          {isGov
            ? 'Pajak mengisi anggaran kota tetapi menurunkan kebahagiaan warga dan laba perusahaan. Atur di panel Pemerintah.'
            : 'Tarif pajak penduduk dan usaha ditetapkan oleh Pemerintah Kota dan memengaruhi laba bersih bisnis Anda.'}
        </p>
      </div>
    </div>
  );
}
