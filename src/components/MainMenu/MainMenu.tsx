import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { SaveService } from '../../services/SaveService';
import type { CityId, Company, EntrepreneurTier, PlayMode } from '../../game/types';
import { formatMoney } from '../../utils/format';

const CITY_CARDS: Array<{ id: CityId; name: string; icon: string; desc: string; color: string }> = [
  { id: 'greenfield', name: 'Greenfield', icon: '🌾', desc: 'Gandum, sayur, susu, daging, roti', color: '#7fb069' },
  { id: 'ironvale', name: 'Ironvale', icon: '🏭', desc: 'Biji besi, baja, kayu olahan, peralatan', color: '#8d939c' },
  { id: 'porttown', name: 'Porttown', icon: '⚓', desc: 'Ikan, gudang, pasar, distribusi', color: '#5fb6c9' },
];

const TIER_INFO: Record<EntrepreneurTier, { label: string; sub: string; cash: string; coCash: string; asset: string }> = {
  zero: {
    label: 'Dari Nol',
    sub: '$150 pribadi · cari kerja dulu',
    cash: '$150',
    coCash: 'Belum ada perusahaan',
    asset: 'Karakter warga di kota (tanpa usaha)',
  },
  starter: {
    label: 'Perintis',
    sub: '$65rb + PT rintisan',
    cash: '$65.000',
    coCash: '$30.000',
    asset: '1 perusahaan baru siap bangun',
  },
  tycoon: {
    label: 'Konglomerat',
    sub: '$260rb + Ladang & Roti',
    cash: '$260.000',
    coCash: '$90.000',
    asset: 'Ladang & Toko Roti operasional',
  },
};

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
  const [mode, setMode] = useState<PlayMode>('entrepreneur');
  const [tier, setTier] = useState<EntrepreneurTier>('starter');
  const [cityId, setCityId] = useState<CityId>('greenfield');
  const [companySector, setCompanySector] = useState<Company['sector']>('commerce');
  const [layoutSeed, setLayoutSeed] = useState(() => Math.floor(1000 + Math.random() * 90000));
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

  const cityMeta = CITY_CARDS.find((c) => c.id === cityId) ?? CITY_CARDS[0];
  const tierMeta = TIER_INFO[tier];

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
                Setiap harga, warga, dan kendaraan bergerak karena keputusan Anda.
              </p>
              <div className="menu-actions">
                <button className="menu-btn primary" onClick={() => setMenuScreen('newgame')}>
                  <span className="menu-btn-icon">▶</span>
                  <span>
                    <strong>New Game</strong>
                    <small>Pilih mode pengusaha atau pemerintahan</small>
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
                  <>Tips: coba mode Dari Nol untuk melamar kerja dulu, atau Kontraktor untuk menggarap proyek perumahan pemerintah.</>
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

              <div className="field">
                <span>Mode Bermain</span>
                <div className="choice-grid cols-2">
                  <button
                    type="button"
                    className={`choice-btn ${mode === 'entrepreneur' ? 'active' : ''}`}
                    onClick={() => setMode('entrepreneur')}
                  >
                    <strong>💼 Pengusaha</strong>
                    <small>Hidup sebagai warga, bangun bisnis & mitra tender</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-btn ${mode === 'government' ? 'active' : ''}`}
                    onClick={() => setMode('government')}
                  >
                    <strong>🏛 Pemerintahan</strong>
                    <small>Kelola kas kota, pajak, keluhan & tender rumah</small>
                  </button>
                </div>
              </div>

              <label className="field">
                <span>{mode === 'government' ? 'Nama Wali Kota' : 'Nama karakter pemain'}</span>
                <input className="input" value={playerName} maxLength={28} onChange={(e) => setPlayerName(e.target.value)} />
              </label>

              {mode === 'entrepreneur' && (
                <div className="field">
                  <span>Modal Awal & Status</span>
                  <div className="choice-grid cols-3">
                    {(['zero', 'starter', 'tycoon'] as EntrepreneurTier[]).map((t) => (
                      <button
                        type="button"
                        key={t}
                        className={`choice-btn ${tier === t ? 'active' : ''}`}
                        onClick={() => setTier(t)}
                      >
                        <strong>{TIER_INFO[t].label}</strong>
                        <small>{TIER_INFO[t].sub}</small>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mode === 'entrepreneur' && tier !== 'zero' && (
                <div className="field-row-2">
                  <label className="field">
                    <span>Nama perusahaan awal</span>
                    <input className="input" value={companyName} maxLength={28} onChange={(e) => setCompanyName(e.target.value)} />
                  </label>
                  <label className="field">
                    <span>Sektor usaha</span>
                    <select className="select" value={companySector} onChange={(e) => setCompanySector(e.target.value as Company['sector'])}>
                      <option value="commerce">Perdagangan</option>
                      <option value="construction">Kontraktor</option>
                      <option value="agriculture">Pertanian</option>
                      <option value="industry">Industri</option>
                      <option value="logistics">Logistik</option>
                      <option value="finance">Keuangan</option>
                    </select>
                  </label>
                </div>
              )}

              <div className="field">
                <span>Kota Awal</span>
                <div className="choice-grid cols-3">
                  {CITY_CARDS.map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      className={`choice-btn ${cityId === c.id ? 'active' : ''}`}
                      onClick={() => setCityId(c.id)}
                    >
                      <strong>{c.icon} {c.name}</strong>
                      <small>{c.id === 'greenfield' ? 'Agraris' : c.id === 'ironvale' ? 'Industri' : 'Niaga'}</small>
                    </button>
                  ))}
                </div>
              </div>

              <div className="start-summary">
                {mode === 'government' ? (
                  <>
                    <div className="kv-row"><span>Peran</span><strong>Wali Kota ({cityMeta.name})</strong></div>
                    <div className="kv-row"><span>Sumber dana</span><strong>Kas Pemerintah Kota</strong></div>
                    <div className="kv-row"><span>Wewenang</span><strong>Pajak, fasilitas publik, keluhan & tender</strong></div>
                  </>
                ) : (
                  <>
                    <div className="kv-row"><span>Kas pribadi</span><strong>{tierMeta.cash}</strong></div>
                    <div className="kv-row"><span>Kas perusahaan</span><strong>{tierMeta.coCash}</strong></div>
                    <div className="kv-row"><span>Aset awal</span><strong>{tierMeta.asset}</strong></div>
                    <div className="kv-row"><span>Domisili awal</span><strong>{cityMeta.name} · Hari 1, 07:00</strong></div>
                  </>
                )}
              </div>

              <div className="field">
                <span>Tata Letak Kota Acak (Jalan Tanah, Aspal, Truk &amp; Layang)</span>
                <button
                  type="button"
                  className="btn small"
                  onClick={() => setLayoutSeed(Math.floor(1000 + Math.random() * 90000))}
                >
                  🎲 Acak Peta (#{layoutSeed})
                </button>
              </div>

              <button
                className="btn primary full big"
                onClick={() => newGame(playerName, companyName, { mode, tier, cityId, companySector, layoutSeed })}
              >
                {mode === 'government' ? 'Mulai Menjabat Wali Kota' : 'Mulai Kehidupan & Ekonomi'}
              </button>
              <p className="hint">
                {mode === 'entrepreneur' && tier === 'zero'
                  ? 'Anda mulai sebagai warga biasa tanpa perusahaan. Lamar pekerjaan di kota untuk menabung lalu dirikan bisnis ($3.500).'
                  : mode === 'government'
                    ? 'Tanggapi laporan warga yang masuk ke Kantor Pemerintah dan buka tender perumahan untuk kontraktor swasta.'
                    : 'Anda dapat membangun usaha, bekerja, berkeluarga, atau mendirikan perusahaan Kontraktor untuk mengambil tender pemerintah.'}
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
            <div><strong>27</strong><span>jenis bangunan</span></div>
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
