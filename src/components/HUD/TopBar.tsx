import { useGameStore } from '../../store/gameStore';
import { Money } from '../common/UI';
import { formatPercent } from '../../utils/format';

const KIND_ICON: Record<string, string> = {
  agriculture: '🌾',
  industry: '🏭',
  trade: '⚓',
};

function Chip({
  label,
  value,
  tone,
  sub,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'accent' | 'good' | 'bad';
  sub?: string;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button type="button" className={`hud-chip clickable ${tone ?? ''}`} onClick={onClick}>
        <div className="hud-chip-label">{label}</div>
        <div className="hud-chip-value">{value}</div>
        {sub && <div className="hud-chip-sub">{sub}</div>}
      </button>
    );
  }
  return (
    <div className={`hud-chip ${tone ?? ''}`}>
      <div className="hud-chip-label">{label}</div>
      <div className="hud-chip-value">{value}</div>
      {sub && <div className="hud-chip-sub">{sub}</div>}
    </div>
  );
}

export function TopBar() {
  const snap = useGameStore((s) => s.snap);
  const togglePause = useGameStore((s) => s.togglePause);
  const setSpeed = useGameStore((s) => s.setSpeed);
  const setShowMap = useGameStore((s) => s.setShowMap);
  const setShowSaveLoad = useGameStore((s) => s.setShowSaveLoad);
  const setShowSettings = useGameStore((s) => s.setShowSettings);
  const select = useGameStore((s) => s.select);
  const setPanel = useGameStore((s) => s.setPanel);
  const setCity = useGameStore((s) => s.setCity);
  const saveSlot = useGameStore((s) => s.saveSlot);
  if (!snap) return null;
  const c = snap.activeCity;
  const isGov = snap.player.mode === 'government';
  const pc = snap.playerCitizen;
  const pcJob = pc?.jobId
    ? c.buildings.find((b) => b.id === pc.jobId)?.name ?? 'Bekerja'
    : null;
  const profit = snap.playerCompany?.profitToday ?? 0;
  const avgChange = c.benchmark.reduce((sum, p) => sum + (c.priceChange[p] ?? 0), 0) / c.benchmark.length;

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">E</div>
        <div className="brand-copy">
          <div className="brand-name">ECOCIV</div>
          <div className="brand-sub">{isGov ? '🏛 Mode Wali Kota' : '💼 Mode Pengusaha'}</div>
        </div>
      </div>

      <div className="topbar-city">
        <span className="city-icon">{KIND_ICON[c.kind]}</span>
        <div>
          <div className="topbar-city-name">{c.name}</div>
          <div className="topbar-city-sub">{c.tagline}</div>
        </div>
      </div>

      <div className="clock">
        <div className="clock-time">
          {snap.clock}
          <span className="clock-day">Hari {snap.day}</span>
        </div>
        <div className="clock-date">{snap.date}</div>
      </div>

      <div className="topbar-stats">
        {isGov ? (
          <>
            <Chip
              label="Kas Kota"
              value={<Money value={c.budget} compact />}
              tone={c.budget >= 0 ? 'accent' : 'bad'}
              sub="Anggaran Wali Kota"
            />
            <Chip
              label="Pengaduan"
              value={c.openComplaints}
              tone={c.openComplaints > 0 ? 'bad' : 'good'}
              sub={c.openComplaints > 0 ? 'Klik tangani' : 'Semua aman'}
              onClick={() => setPanel('government')}
            />
          </>
        ) : (
          <>
            <Chip label="Kas Pribadi" value={<Money value={snap.player.cash} compact />} tone="accent" />
            {pc && (
              <Chip
                label="Karakter Anda"
                value={pc.name.split(' ')[0]}
                tone={pcJob ? 'good' : 'bad'}
                sub={pcJob ?? 'Cari Kerja!'}
                onClick={() => {
                  if (pc.cityId !== snap.activeCityId) setCity(pc.cityId);
                  select({ kind: 'citizen', id: pc.id });
                }}
              />
            )}
          </>
        )}
        <Chip
          label="Populasi"
          value={c.population}
          sub={`${Math.round(c.employment * 100)}% bekerja`}
        />
        {!isGov && (
          <Chip
            label={snap.playerCompany ? 'Laba Usaha' : 'Properti'}
            value={snap.playerCompany ? <Money value={profit} compact /> : `${snap.ownedBuildings.length} aset`}
            tone={snap.playerCompany ? (profit >= 0 ? 'good' : 'bad') : 'accent'}
            sub={snap.playerCompany ? `${snap.ownedBuildings.length} aset · ${snap.playerCompany.name}` : `Lvl ${snap.player.level} · Kelola`}
            onClick={() => setPanel('businesses')}
          />
        )}
        <Chip
          label="Pasar"
          value={formatPercent(avgChange, 1)}
          tone={avgChange >= 0 ? 'good' : 'bad'}
          sub="indeks pangan"
          onClick={() => setPanel('market')}
        />
      </div>

      <div className="topbar-actions">
        <div className="speed-group">
          <button
            className={`speed-btn ${snap.paused ? 'active' : ''}`}
            onClick={togglePause}
            title="Jeda / lanjutkan (Spasi)"
          >
            {snap.paused ? '▶' : '❚❚'}
          </button>
          {[1, 2, 4].map((v) => (
            <button
              key={v}
              className={`speed-btn ${!snap.paused && snap.speed === v ? 'active' : ''}`}
              onClick={() => setSpeed(v)}
              title={`Kecepatan ${v}x`}
            >
              {v}x
            </button>
          ))}
        </div>
        <button className="hud-icon-btn" onClick={() => setShowMap(true)} title="Peta dunia (M)">
          🗺
        </button>
        <button className="hud-icon-btn" onClick={() => setShowSaveLoad(true)} title="Simpan / muat">
          💾
        </button>
        <button
          className="hud-icon-btn"
          onClick={() => {
            saveSlot('manual1');
          }}
          title="Simpan cepat"
        >
          ⚡
        </button>
        <button className="hud-icon-btn" onClick={() => setShowSettings(true)} title="Pengaturan">
          ⚙
        </button>
      </div>
    </header>
  );
}
