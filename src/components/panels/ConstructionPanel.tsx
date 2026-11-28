import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { BUILDABLE_TYPES, BUILDINGS, isHouse, isMunicipalOnly } from '../../game/data/buildings';
import { PRODUCTS } from '../../game/data/products';
import { Bar } from '../common/UI';
import { formatMoney, formatNumber } from '../../utils/format';
import type { BuildingCategory, ProductId } from '../../game/types';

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
  const setPanel = useGameStore((s) => s.setPanel);
  const [catFilter, setCatFilter] = useState<'all' | BuildingCategory>('all');
  if (!snap) return null;
  const c = snap.activeCity;
  const isGov = snap.player.mode === 'government';
  const hasCompany = Boolean(snap.player.activeCompanyId);
  const availableFunds = isGov ? c.budget : snap.player.cash;
  const queue = c.buildings.filter((b) => b.progress < 1);
  const allowedTypes = BUILDABLE_TYPES.filter((type) => isGov || !isMunicipalOnly(type));
  const availableCategories = (Object.keys(CATEGORY_LABEL) as BuildingCategory[]).filter((cat) =>
    allowedTypes.some((type) => BUILDINGS[type].category === cat),
  );
  const visibleTypes = allowedTypes.filter((type) => catFilter === 'all' || BUILDINGS[type].category === catFilter);

  return (
    <div className="panel-stack">
      {!isGov && !hasCompany && (
        <div className="notice-card accent">
          <strong>🏠 Properti Pribadi & Usaha</strong>
          <p>
            Anda dapat membangun rumah pribadi langsung memakai dana pribadi, atau dirikan perusahaan di panel Usaha
            (butuh $3.500) untuk membangun toko, ladang, dan pabrik.
          </p>
          <button className="btn small primary" onClick={() => setPanel('businesses')}>
            Buka Panel Usaha &amp; Properti
          </button>
        </div>
      )}

      {isGov && (
        <div className="notice-card">
          <strong>🏛 Pembangunan Pemerintah Kota</strong>
          <p>
            Dana pembangunan diambil dari <strong>Kas Kota ({formatMoney(c.budget, true)})</strong>.
            Bangun apartemen, rumah sakit, kantor polisi, pemadam kebakaran, kantor militer, atau gardu listrik.
          </p>
        </div>
      )}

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
        <div className="block-title">
          <span>Katalog bangunan</span>
          <span className="block-title-sub">
            {isGov ? `Kas Kota ${formatMoney(c.budget, true)}` : `Kas Pribadi ${formatMoney(snap.player.cash, true)}`}
          </span>
        </div>
        <div className="filter-row">
          <button type="button" className={`filter-btn ${catFilter === 'all' ? 'active' : ''}`} onClick={() => setCatFilter('all')}>Semua</button>
          {availableCategories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`filter-btn ${catFilter === cat ? 'active' : ''}`}
              onClick={() => setCatFilter(cat)}
            >
              {CATEGORY_LABEL[cat]}
            </button>
          ))}
        </div>
        <div className="build-grid">
          {visibleTypes.map((type) => {
            const def = BUILDINGS[type];
            const canOwn = isGov || hasCompany || isHouse(type);
            const affordable = canOwn && availableFunds >= def.cost;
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
                  <span className={availableFunds >= def.cost ? '' : 'bad'}>{formatMoney(def.cost)}</span>
                  {def.jobs > 0 && <span>{def.jobs} pekerjaan</span>}
                  {def.housing > 0 && <span>{def.housing} hunian</span>}
                  {type === 'warehouse' && <span>+kapasitas gudang</span>}
                  {type === 'power_substation' && <span>+12% efisiensi industri</span>}
                  {type === 'hospital' && <span>+usia &amp; bahagia</span>}
                  {(type === 'police' || type === 'fire_station' || type === 'military') && <span>+keamanan kota</span>}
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
                  aria-label={`Bangun ${def.name}`}
                  onClick={() => setBuildType(type)}
                >
                  {!canOwn ? 'Butuh usaha' : affordable ? 'Bangun' : 'Dana kurang'}
                </button>
              </div>
            );
          })}
        </div>
        <p className="hint">
          {isGov
            ? 'Dana pembangunan diambil dari Kas Kota atas nama Pemerintah Kota. Lokasi mengikuti kebijakan zonasi.'
            : 'Dana pembangunan diambil dari kas pribadi Anda untuk perusahaan aktif (atau masuk loket IMB bila wajib izin).'}
        </p>
      </div>
    </div>
  );
}

