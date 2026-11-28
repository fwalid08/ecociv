import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { SaveService } from '../../services/SaveService';
import { formatMoney } from '../../utils/format';

const CITY_CARDS = [
  { name: 'Greenfield', icon: '🌾', desc: 'Gandum, sayur, susu, daging, roti', color: '#7fb069' },
  { name: 'Ironvale', icon: '🏭', desc: 'Biji besi, baja, kayu olahan, peralatan', color: '#8d939c' },
  { name: 'Porttown', icon: '⚓', desc: 'Ikan, gudang, pasar, distribusi', color: '#5fb6c9' },
];

export function MainMenu() {
  const screen = useGameStore((s) => s.menuScreen);
  const setMenuScreen = useGameStore((s) => s.setMenuScreen);
  const newGame = useGameStore((s) => s.newGame);
  const continueGame = useGameStore((s) => s.continueGame);
  const loadSlot = useGameStore((s) => s.loadSlot);
  const saves = useGameStore((s) => s.saves);
  const refreshSaves = useGameStore((s) => s.refreshSaves);
  const [playerName, setPlayerName] = useState('Wira Adhitama');
  const [companyName, setCompanyName] = useState('Nordwind Holdings');
  const latest = SaveService.latest();
  const hasSave = Boolean(latest) || SaveService.hasAny();

  useEffect(() => {
    refreshSaves();
  }, [refreshSaves]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && screen !== 'main') setMenuScreen('main');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, setMenuScreen]);

  return (
    <div className="menu-root">
      <div className="menu-bg" />
      <div className="menu-grad" />
      <div className="menu-grain" />

      <div className="menu-shell">
        <div className="menu-left">
          <div className="menu-brand">
            <div className="menu-logo-mark">E</div>
            <div>
              <div className="menu-title">ECOCIV</div>
              <div className="menu-tagline">Economic Civilization Simulator</div>
            </div>
          </div>

          {screen === 'main' && (
            <>
              <p className="menu-lead">
                Bangun kota, jalankan perusahaan, dan hubungkan tiga kota dalam satu ekonomi yang hidup.
                Setiap harga, warga, dan truk bergerak karena keputusan Anda.
              </p>
              <div className="menu-actions">
                <button className="menu-btn primary" onClick={() => setMenuScreen('newgame')}>
                  <span className="menu-btn-icon">▶</span>
                  <span>
                    <strong>New Game</strong>
                    <small>Mulai peradaban baru</small>
                  </span>
                </button>
                <button className="menu-btn" disabled={!hasSave} onClick={continueGame}>
                  <span className="menu-btn-icon">⏵</span>
                  <span>
                    <strong>Continue</strong>
                    <small>{latest ? `Hari ${latest.meta.gameDay} · ${latest.meta.city}` : 'Belum ada simpanan'}</small>
                  </span>
                </button>
                <button className="menu-btn" onClick={() => { refreshSaves(); setMenuScreen('load'); }}>
                  <span className="menu-btn-icon">📂</span>
                  <span>
                    <strong>Load Game</strong>
                    <small>{saves.length} slot tersedia</small>
                  </span>
                </button>
                <button className="menu-btn" onClick={() => setMenuScreen('settings')}>
                  <span className="menu-btn-icon">⚙</span>
                  <span>
                    <strong>Settings</strong>
                    <small>Kamera & grafis</small>
                  </span>
                </button>
              </div>
              <div className="menu-savehint">
                {latest ? (
                  <>Autosave terakhir: Hari {latest.meta.gameDay} di {latest.meta.city} · {formatMoney(latest.meta.cash)}</>
                ) : (
                  <>Tips: mulai dari Greenfield, bangun ladang, lalu ekspor gandum ke Ironvale.</>
                )}
              </div>
            </>
          )}

          {screen === 'newgame' && (
            <div className="menu-panel">
              <div className="menu-panel-head">
                <h2>Peradaban Baru</h2>
                <button className="link-btn" onClick={() => setMenuScreen('main')}>← Kembali</button>
              </div>
              <label className="field">
                <span>Nama pemain</span>
                <input className="input" value={playerName} maxLength={28} onChange={(e) => setPlayerName(e.target.value)} />
              </label>
              <label className="field">
                <span>Nama perusahaan awal</span>
                <input className="input" value={companyName} maxLength={28} onChange={(e) => setCompanyName(e.target.value)} />
              </label>
              <div className="start-summary">
                <div className="kv-row"><span>Kas pribadi</span><strong>$260.000</strong></div>
                <div className="kv-row"><span>Kas perusahaan</span><strong>$90.000</strong></div>
                <div className="kv-row"><span>Aset awal</span><strong>Ladang & toko roti di Greenfield</strong></div>
                <div className="kv-row"><span>Mulai di</span><strong>Greenfield · Hari 1, 07:00</strong></div>
              </div>
              <button className="btn primary full big" onClick={() => newGame(playerName, companyName)}>
                Mulai peradaban
              </button>
              <p className="hint">
                Anda dapat membangun di kota mana pun, mengambil pinjaman bank, dan bersaing dengan
                perusahaan AI. Data disimpan otomatis setiap pergantian hari.
              </p>
            </div>
          )}

          {screen === 'load' && (
            <div className="menu-panel">
              <div className="menu-panel-head">
                <h2>Muat Permainan</h2>
                <button className="link-btn" onClick={() => setMenuScreen('main')}>← Kembali</button>
              </div>
              <div className="menu-load-list">
                {saves.length === 0 && <div className="empty-state">Belum ada simpanan. Mulai permainan baru terlebih dahulu.</div>}
                {saves.map((s) => (
                  <div className="menu-load-row" key={s.slot}>
                    <div>
                      <div className="menu-load-title">{s.label} <span className="muted">· {s.city}</span></div>
                      <div className="menu-load-meta">
                        Hari {s.gameDay} · {s.population} warga · {formatMoney(s.cash)} ·{' '}
                        {new Date(s.savedAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                      </div>
                    </div>
                    <button className="btn small primary" onClick={() => loadSlot(s.slot)}>Muat</button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {screen === 'settings' && (
            <div className="menu-panel">
              <div className="menu-panel-head">
                <h2>Pengaturan</h2>
                <button className="link-btn" onClick={() => setMenuScreen('main')}>← Kembali</button>
              </div>
              <p className="hint">
                Pengaturan grafis dan kamera juga tersedia di dalam permainan. ECOCIV berjalan penuh di
                browser dengan LocalStorage; tidak ada server atau API eksternal.
              </p>
              <div className="kv-row"><span>Renderer</span><strong>Three.js · WebGL</strong></div>
              <div className="kv-row"><span>Simulasi</span><strong>Fixed timestep 6 menit game</strong></div>
              <div className="kv-row"><span>Penyimpanan</span><strong>LocalStorage (4 slot)</strong></div>
              <div className="kv-row"><span>Versi</span><strong>MVP 1.0</strong></div>
              <button className="btn full" onClick={() => setMenuScreen('main')}>Selesai</button>
            </div>
          )}
        </div>

        <div className="menu-right">
          <div className="menu-right-head">
            <span className="eyebrow">Dunia lembah</span>
            <h3>Kota-kota yang terhubung</h3>
          </div>
          <div className="city-cards">
            {CITY_CARDS.map((c) => (
              <div className="menu-city-card" key={c.name} style={{ borderColor: `${c.color}55` }}>
                <span className="menu-city-icon" style={{ background: `${c.color}22` }}>{c.icon}</span>
                <div>
                  <div className="menu-city-name">{c.name}</div>
                  <div className="menu-city-desc">{c.desc}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="menu-features">
            <div><strong>19</strong><span>jenis bangunan</span></div>
            <div><strong>13</strong><span>komoditas</span></div>
            <div><strong>3</strong><span>kota hidup</span></div>
            <div><strong>24 jam</strong><span>siklus siang-malam</span></div>
          </div>
          <div className="menu-tip">
            <span className="menu-tip-icon">💡</span>
            <p>
              Rantai produksi mengikuti ekonomi nyata: gandum → tepung → roti, bijih besi → baja →
              peralatan. Harga bergerak mengikuti stok dan permintaan setiap kota.
            </p>
          </div>
        </div>
      </div>

      <footer className="menu-footer">
        <span>ECOCIV — Economic Civilization Simulator</span>
        <span>React · Three.js · Zustand · LocalStorage</span>
      </footer>
    </div>
  );
}
