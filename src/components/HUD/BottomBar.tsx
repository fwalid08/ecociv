import { useGameStore } from '../../store/gameStore';
import { BUILDINGS } from '../../game/data/buildings';
import type { BuildingType } from '../../game/types';
import { formatMoney } from '../../utils/format';

const QUICK_ENTREPRENEUR: BuildingType[] = ['house', 'shop', 'farm', 'warehouse'];
const QUICK_GOV: BuildingType[] = ['house', 'apartment', 'hospital', 'police'];

const KIND_ICON: Record<string, string> = {
  agriculture: '🌾',
  industry: '🏭',
  trade: '⚓',
};

export function BottomBar() {
  const snap = useGameStore((s) => s.snap);
  const setCity = useGameStore((s) => s.setCity);
  const buildType = useGameStore((s) => s.buildType);
  const setBuildType = useGameStore((s) => s.setBuildType);
  const cancelBuild = useGameStore((s) => s.cancelBuild);
  const togglePause = useGameStore((s) => s.togglePause);
  if (!snap) return null;
  const quickList = snap.player.mode === 'government' ? QUICK_GOV : QUICK_ENTREPRENEUR;

  return (
    <footer className="bottombar">
      <div className="city-switcher">
        {snap.cities.map((city) => (
          <button
            key={city.id}
            className={`city-tab ${snap.activeCityId === city.id ? 'active' : ''}`}
            onClick={() => setCity(city.id)}
            title={`Kunjungi ${city.name}`}
          >
            <span className="city-tab-icon">{KIND_ICON[city.kind]}</span>
            <span className="city-tab-copy">
              <span className="city-tab-name">{city.name}</span>
              <span className="city-tab-meta">
                {city.population} warga · {Math.round(city.satisfaction)}% puas
              </span>
            </span>
            <span className={`city-dot ${city.satisfaction > 62 ? 'good' : city.satisfaction > 42 ? '' : 'bad'}`} />
          </button>
        ))}
      </div>

      <div className="bottom-center">
        {buildType ? (
          <div className="build-banner">
            <span className="build-banner-icon">{BUILDINGS[buildType].icon}</span>
            <div>
              <strong>Menempatkan {BUILDINGS[buildType].name}</strong>
              <span className="build-banner-hint">
                Klik lahan kosong yang menghadap jalan · {formatMoney(BUILDINGS[buildType].cost)}
              </span>
            </div>
            <button className="btn small ghost" onClick={cancelBuild}>
              Batal (Esc)
            </button>
          </div>
        ) : (
          <div className="quick-build">
            <span className="quick-label">Bangun cepat</span>
            {quickList.map((type) => (
              <button
                key={type}
                className="quick-btn"
                onClick={() => setBuildType(type)}
                title={`${BUILDINGS[type].name} · ${formatMoney(BUILDINGS[type].cost)}`}
              >
                <span>{BUILDINGS[type].icon}</span>
                {BUILDINGS[type].name}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="bottom-right">
        <div className="hud-hint">
          <span className="key">Spasi</span> jeda
          <span className="key">M</span> peta
          <span className="key">Esc</span> batal
        </div>
        <div className={`fps-pill ${snap.paused ? 'paused' : ''}`}>
          {snap.paused ? 'PAUSED' : `${snap.speed}x`} · {snap.fps} FPS
        </div>
        <button className="btn small" onClick={togglePause}>
          {snap.paused ? 'Lanjutkan' : 'Jeda'}
        </button>
      </div>
    </footer>
  );
}
