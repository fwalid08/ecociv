import { useGameStore } from '../../store/gameStore';
import { BUILDABLE_TYPES, BUILDINGS } from '../../game/data/buildings';
import { PRODUCTS } from '../../game/data/products';
import { Bar } from '../common/UI';
import { formatMoney, formatNumber } from '../../utils/format';
import type { ProductId } from '../../game/types';

const CATEGORY_LABEL: Record<string, string> = {
  residential: 'Hunian',
  agriculture: 'Pertanian',
  industry: 'Industri',
  commerce: 'Komersial',
  civic: 'Sipil',
  logistics: 'Logistik',
};

export function ConstructionPanel() {
  const snap = useGameStore((s) => s.snap);
  const buildType = useGameStore((s) => s.buildType);
  const setBuildType = useGameStore((s) => s.setBuildType);
  const cancelBuild = useGameStore((s) => s.cancelBuild);
  if (!snap) return null;
  const c = snap.activeCity;
  const queue = c.buildings.filter((b) => b.progress < 1);

  return (
    <div className="panel-stack">
      {buildType && (
        <div className="build-active">
          <div>
            <strong>{BUILDINGS[buildType].icon} Menempatkan {BUILDINGS[buildType].name}</strong>
            <p>Klik lahan kosong di kota yang menghadap jalan. Zona hijau berarti lokasi valid.</p>
          </div>
          <button className="btn small ghost" onClick={cancelBuild}>Batal</button>
        </div>
      )}

      {queue.length > 0 && (
        <div className="panel-block">
          <div className="block-title">Sedang dibangun <span className="block-title-sub">{queue.length} proyek</span></div>
          {queue.map((b) => (
            <div className="queue-row" key={b.id}>
              <span className="queue-icon">{BUILDINGS[b.type].icon}</span>
              <div className="queue-copy">
                <div className="queue-name">{b.name}</div>
                <Bar label={`${Math.round(b.progress * 100)}%`} right="progres" value={b.progress} tone="accent" height={6} />
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="panel-block">
        <div className="block-title">Katalog bangunan</div>
        <div className="build-grid">
          {BUILDABLE_TYPES.map((type) => {
            const def = BUILDINGS[type];
            const affordable = snap.player.cash >= def.cost;
            const recipe = def.recipe;
            return (
              <div className={`build-card ${buildType === type ? 'active' : ''} ${!affordable ? 'disabled' : ''}`} key={type}>
                <div className="build-card-head">
                  <span className="build-icon">{def.icon}</span>
                  <div>
                    <div className="build-name">{def.name}</div>
                    <div className="build-cat">{CATEGORY_LABEL[def.category] ?? def.category}</div>
                  </div>
                </div>
                <p className="build-desc">{def.desc}</p>
                <div className="build-meta">
                  <span className={affordable ? '' : 'bad'}>{formatMoney(def.cost)}</span>
                  {def.jobs > 0 && <span>{def.jobs} pekerjaan</span>}
                  {def.housing > 0 && <span>{def.housing} hunian</span>}
                  {type === 'warehouse' && <span>+kapasitas gudang</span>}
                  {type === 'fishery' && <span>butuh tepi air</span>}
                </div>
                {recipe && (
                  <div className="recipe-line">
                    {Object.entries(recipe.inputs).map(([pid, qty]) => (
                      <span key={pid} className="recipe-item">
                        {PRODUCTS[pid as ProductId].icon} {formatNumber(qty as number, 1)}/jam
                      </span>
                    ))}
                    {Object.keys(recipe.inputs).length > 0 && <span className="recipe-arrow">→</span>}
                    {Object.entries(recipe.outputs).map(([pid, qty]) => (
                      <span key={pid} className="recipe-item out">
                        {PRODUCTS[pid as ProductId].icon} {formatNumber(qty as number, 1)}/jam
                      </span>
                    ))}
                  </div>
                )}
                <button
                  className="btn small full"
                  disabled={!affordable}
                  onClick={() => setBuildType(type)}
                >
                  {affordable ? 'Bangun' : 'Dana kurang'}
                </button>
              </div>
            );
          })}
        </div>
        <p className="hint">
          Setiap bangunan memakan satu petak. Tidak boleh menimpa bangunan lain, harus berada di dalam
          batas kota, dan bersebelahan dengan jalan. Dana pembangunan diambil dari kas pribadi Anda.
        </p>
      </div>
    </div>
  );
}
