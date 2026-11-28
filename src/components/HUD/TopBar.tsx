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
}: {
  label: string;
  value: React.ReactNode;
  tone?: 'accent' | 'good' | 'bad';
  sub?: string;
}) {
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
  const saveSlot = useGameStore((s) => s.saveSlot);
  if (!snap) return null;
  const c = snap.activeCity;
  const profit = snap.playerCompany?.profitToday ?? 0;
  const avgChange = c.benchmark.reduce((sum, p) => sum + (c.priceChange[p] ?? 0), 0) / c.benchmark.length;

  return (
    <header className="topbar">
      <div className="brand">
        <div className="brand-mark">E</div>
        <div className="brand-copy">
          <div className="brand-name">ECOCIV</div>
          <div className="brand-sub">Economic Civilization</div>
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
        <Chip label="Kas Pribadi" value={<Money value={snap.player.cash} compact />} tone="accent" />
        <Chip
          label="Populasi"
          value={c.population}
          sub={`${Math.round(c.employment * 100)}% bekerja`}
        />
        <Chip
          label="Laba Usaha"
          value={<Money value={profit} compact />}
          tone={profit >= 0 ? 'good' : 'bad'}
        />
        <Chip
          label="Pasar"
          value={formatPercent(avgChange, 1)}
          tone={avgChange >= 0 ? 'good' : 'bad'}
          sub="indeks pangan"
        />
        <Chip label="Kas Kota" value={<Money value={c.budget} compact />} />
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
