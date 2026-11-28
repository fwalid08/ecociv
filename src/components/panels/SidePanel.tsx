import { useGameStore, type PanelId } from '../../store/gameStore';
import { OverviewPanel } from './OverviewPanel';
import { PopulationPanel } from './PopulationPanel';
import { EconomyPanel } from './EconomyPanel';
import { BusinessesPanel } from './BusinessesPanel';
import { ConstructionPanel } from './ConstructionPanel';
import { MarketPanel } from './MarketPanel';
import { TradePanel } from './TradePanel';
import { FinancePanel } from './FinancePanel';
import { GovernmentPanel } from './GovernmentPanel';

const PANEL_META: Record<PanelId, { title: string; icon: string; sub: string }> = {
  overview: { title: 'Ringkasan Kota', icon: '🏙', sub: 'Kondisi kota secara keseluruhan' },
  population: { title: 'Penduduk', icon: '👥', sub: 'Warga, pekerjaan, dan kebutuhan' },
  economy: { title: 'Ekonomi', icon: '📈', sub: 'Produksi, anggaran, dan pertumbuhan' },
  businesses: { title: 'Perusahaan', icon: '🏢', sub: 'Kelola usaha dan strategi bisnis' },
  construction: { title: 'Pembangunan', icon: '🏗', sub: 'Dirikan bangunan baru di kota' },
  market: { title: 'Pasar', icon: '🛒', sub: 'Harga, stok, dan permintaan' },
  trade: { title: 'Perdagangan', icon: '🚚', sub: 'Kirim barang antarkota' },
  finance: { title: 'Keuangan', icon: '💰', sub: 'Kas, pinjaman, dan dividen' },
  government: { title: 'Pemerintah', icon: '🏛', sub: 'Pajak, anggaran, dan layanan' },
};

function PanelContent({ panel }: { panel: PanelId }) {
  switch (panel) {
    case 'overview': return <OverviewPanel />;
    case 'population': return <PopulationPanel />;
    case 'economy': return <EconomyPanel />;
    case 'businesses': return <BusinessesPanel />;
    case 'construction': return <ConstructionPanel />;
    case 'market': return <MarketPanel />;
    case 'trade': return <TradePanel />;
    case 'finance': return <FinancePanel />;
    case 'government': return <GovernmentPanel />;
    default: return null;
  }
}

export function SidePanel() {
  const panel = useGameStore((s) => s.panel);
  const setPanel = useGameStore((s) => s.setPanel);
  const mode = useGameStore((s) => s.snap?.player.mode ?? 'entrepreneur');
  if (!panel) return null;
  if (panel === 'government' && mode !== 'government') return null;
  const meta =
    panel === 'businesses' && mode !== 'government'
      ? { title: 'Usaha & Properti', icon: '🏢', sub: 'Properti pribadi dan semua usaha milik Anda' }
      : PANEL_META[panel];
  return (
    <aside className="side-panel" key={panel}>
      <div className="panel-head">
        <span className="panel-icon">{meta.icon}</span>
        <div className="panel-head-copy">
          <h2>{meta.title}</h2>
          <div className="panel-sub">{meta.sub}</div>
        </div>
        <button className="icon-btn" onClick={() => setPanel(null)} aria-label="Tutup panel">
          ✕
        </button>
      </div>
      <div className="panel-body">
        <PanelContent panel={panel} />
      </div>
    </aside>
  );
}
