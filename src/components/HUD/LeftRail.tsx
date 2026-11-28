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
  const mode = useGameStore((s) => s.snap?.player.mode ?? 'entrepreneur');
  const openComplaints = useGameStore((s) => s.snap?.activeCity.openComplaints ?? 0);
  const isGov = mode === 'government';
  const visiblePanels = PANELS.filter((p) => isGov || p.id !== 'government');

  return (
    <nav className="left-rail">
      {visiblePanels.map((p) => {
        const label = p.id === 'businesses' && !isGov ? 'Usaha' : p.label;
        return (
          <button
            key={p.id}
            className={`rail-btn ${panel === p.id ? 'active' : ''}`}
            onClick={() => setPanel(panel === p.id ? null : p.id)}
            title={p.id === 'businesses' && !isGov ? 'Usaha & Properti Pribadi' : label}
          >
            <span className="rail-icon">{p.icon}</span>
            <span className="rail-label">{label}</span>
            {p.id === 'government' && openComplaints > 0 && (
              <span className="rail-badge">{openComplaints > 9 ? '9+' : openComplaints}</span>
            )}
          </button>
        );
      })}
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
