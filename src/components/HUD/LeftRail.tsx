import { useGameStore, type PanelId } from '../../store/gameStore';

const PANELS: Array<{ id: PanelId; icon: string; label: string }> = [
  { id: 'overview', icon: '🏙', label: 'Kota' },
  { id: 'population', icon: '👥', label: 'Penduduk' },
  { id: 'economy', icon: '📈', label: 'Ekonomi' },
  { id: 'businesses', icon: '🏢', label: 'Usaha' },
  { id: 'construction', icon: '🏗', label: 'Bangun' },
  { id: 'market', icon: '🛒', label: 'Pasar' },
  { id: 'trade', icon: '🚚', label: 'Dagang' },
  { id: 'finance', icon: '💰', label: 'Keuangan' },
  { id: 'government', icon: '🏛', label: 'Pemerintah' },
];

export function LeftRail() {
  const panel = useGameStore((s) => s.panel);
  const setPanel = useGameStore((s) => s.setPanel);
  const setShowMap = useGameStore((s) => s.setShowMap);
  const setShowSettings = useGameStore((s) => s.setShowSettings);

  return (
    <nav className="left-rail">
      {PANELS.map((p) => (
        <button
          key={p.id}
          className={`rail-btn ${panel === p.id ? 'active' : ''}`}
          onClick={() => setPanel(panel === p.id ? null : p.id)}
          title={p.label}
        >
          <span className="rail-icon">{p.icon}</span>
          <span className="rail-label">{p.label}</span>
        </button>
      ))}
      <div className="rail-spacer" />
      <button className="rail-btn" onClick={() => setShowMap(true)} title="Peta dunia">
        <span className="rail-icon">🗺</span>
        <span className="rail-label">Peta</span>
      </button>
      <button className="rail-btn" onClick={() => setShowSettings(true)} title="Pengaturan">
        <span className="rail-icon">⚙</span>
        <span className="rail-label">Setelan</span>
      </button>
    </nav>
  );
}
