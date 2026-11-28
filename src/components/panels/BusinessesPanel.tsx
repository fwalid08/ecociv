import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import type { Company } from '../../game/types';
import { BUILDINGS, isHouse } from '../../game/data/buildings';
import { CAR_PRICE } from '../../game/data/socialConfig';
import { Bar, Stat, Tag } from '../common/UI';
import { formatMoney } from '../../utils/format';

export function BusinessesPanel() {
  const snap = useGameStore((s) => s.snap);
  const switchCompany = useGameStore((s) => s.switchCompany);
  const updatePricing = useGameStore((s) => s.updatePricing);
  const updateProduction = useGameStore((s) => s.updateProduction);
  const withdraw = useGameStore((s) => s.withdraw);
  const inject = useGameStore((s) => s.inject);
  const makeCompany = useGameStore((s) => s.makeCompany);
  const claimTender = useGameStore((s) => s.claimTender);
  const buyHome = useGameStore((s) => s.buyHome);
  const buyCar = useGameStore((s) => s.buyCar);
  const sellProperty = useGameStore((s) => s.sellProperty);
  const select = useGameStore((s) => s.select);
  const setCity = useGameStore((s) => s.setCity);
  const setPanel = useGameStore((s) => s.setPanel);
  const showToast = useGameStore((s) => s.showToast);
  const [newName, setNewName] = useState('');
  const [newSector, setNewSector] = useState<Company['sector']>('construction');

  if (!snap) return null;
  const mine = snap.companies.filter((c) => c.isPlayer);
  const others = snap.companies.filter((c) => !c.isPlayer);
  const active = snap.playerCompany;
  const player = snap.player;
  const isGov = player.mode === 'government';
  const foundingCost = !player.companyId ? 3500 : 25000;
  const hasContractor = mine.some((co) => co.sector === 'construction');
  const openTenders = snap.activeCity.contracts.filter((ctr) => ctr.status === 'open');
  const myTenders = snap.activeCity.contracts.filter((ctr) =>
    mine.some((m) => m.id === ctr.contractorId),
  );

  const pc = snap.playerCitizen;
  const pcCar = pc?.vehicleId ? snap.vehicles.find((v) => v.id === pc.vehicleId) : null;
  const pcHousehold = pc ? snap.households[pc.householdId] : null;
  const pcHome = pc?.homeId
    ? snap.activeCity.buildings.find((b) => b.id === pc.homeId) ??
      snap.ownedBuildings.find((b) => b.id === pc.homeId) ??
      null
    : null;
  const listings = snap.activeCity.housingListings;

  if (isGov) {
    return (
      <div className="panel-stack">
        <div className="notice-card">
          <strong>🏛 Anda sedang dalam Mode Pemerintahan</strong>
          <p>
            Perusahaan swasta dan mitra kontraktor berjalan otomatis melayani warga. Gunakan panel Pemerintah
            untuk mengatur kebijakan izin dan membuka tender perumahan.
          </p>
        </div>

        <div className="panel-block">
          <div className="block-title">Perusahaan swasta &amp; mitra kota</div>
          <div className="table">
            <div className="table-head">
              <span>Perusahaan</span>
              <span>Kas</span>
              <span>Laba/hari</span>
            </div>
            {others.map((co) => (
              <div className="table-row" key={co.id}>
                <span className="company-cell">
                  <span className="company-dot" style={{ background: co.color }} />
                  {co.name}
                </span>
                <span className={co.cash < 0 ? 'bad' : ''}>{formatMoney(co.cash, true)}</span>
                <span className={co.profitToday >= 0 ? 'good' : 'bad'}>{formatMoney(co.profitToday, true)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="panel-stack">
      <div className="panel-block">
        <div className="block-title">
          <span>🏠 Properti Pribadi &amp; Kendaraan</span>
          <span className="block-title-sub">Kas {formatMoney(player.cash, true)}</span>
        </div>

        {pc && (
          <>
            <div className="kv-row">
              <span>Status tempat tinggal</span>
              {pc.homeId ? (
                <button
                  type="button"
                  className="link-inline"
                  onClick={() => {
                    if (pc.cityId !== snap.activeCityId) setCity(pc.cityId);
                    select({ kind: 'building', id: pc.homeId! });
                  }}
                >
                  {pcHome?.name ?? 'Rumah Tinggal'} ({pcHousehold?.ownsHome ? 'Milik sendiri' : 'Sewa'})
                </button>
              ) : (
                <strong className="bad">Belum punya hunian</strong>
              )}
            </div>
            <div className="kv-row">
              <span>Kendaraan pribadi</span>
              {pc.vehicleId ? (
                <button
                  type="button"
                  className="link-inline"
                  onClick={() => {
                    if (pc.cityId !== snap.activeCityId) setCity(pc.cityId);
                    select({ kind: 'vehicle', id: pc.vehicleId! });
                  }}
                >
                  🚗 {pcCar?.plate ?? 'Terparkir di rumah'}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn small"
                  disabled={!pc.homeId || player.cash < CAR_PRICE}
                  onClick={buyCar}
                >
                  Beli Mobil ({formatMoney(CAR_PRICE, true)})
                </button>
              )}
            </div>
          </>
        )}

        <div className="inspector-section">
          <div className="inspector-section-title">
            Properti &amp; Aset Bangunan Anda ({snap.ownedBuildings.length})
          </div>
          {snap.ownedBuildings.length === 0 ? (
            <div className="empty-state">
              Belum ada bangunan atau rumah milik Anda. Beli rumah di bawah ini atau bangun properti di panel Bangun.
            </div>
          ) : (
            <div className="vacancy-list">
              {snap.ownedBuildings.map((ob) => {
                const def = BUILDINGS[ob.type];
                const canList = isHouse(ob.type) && ob.progress >= 1 && !ob.householdId && !ob.listed;
                return (
                  <div className="vacancy-row" key={ob.id}>
                    <div>
                      <button
                        type="button"
                        className="link-inline"
                        onClick={() => {
                          if (ob.cityId !== snap.activeCityId) setCity(ob.cityId);
                          select({ kind: 'building', id: ob.id });
                        }}
                      >
                        {def.icon} {ob.name}
                      </button>
                      <div className="vacancy-sub">
                        {ob.cityName} · {ob.ownerLabel} ·{' '}
                        {ob.progress < 1
                          ? `Konstruksi ${Math.round(ob.progress * 100)}%`
                          : isHouse(ob.type)
                            ? ob.householdId
                              ? 'Dihuni'
                              : ob.listed
                                ? 'Di pasar rumah'
                                : 'Kosong'
                            : `Laba ${formatMoney(ob.profitToday, true)}/hr`}
                      </div>
                    </div>
                    {canList && (
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => sellProperty(ob.id)}
                      >
                        Jual
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="inspector-section">
          <div className="inspector-section-title">
            Pasar Rumah {snap.activeCity.name} ({listings.length} unit tersedia)
          </div>
          {listings.length === 0 ? (
            <div className="empty-state">Tidak ada rumah dijual saat ini di {snap.activeCity.name}.</div>
          ) : (
            <div className="vacancy-list">
              {listings.slice(0, 5).map((l) => {
                const b = snap.activeCity.buildings.find((x) => x.id === l.buildingId);
                const def = b ? BUILDINGS[b.type] : BUILDINGS.house;
                const affordable = player.cash >= l.price;
                return (
                  <div className="vacancy-row" key={l.id}>
                    <div>
                      <div className="vacancy-title">{def.icon} {b?.name ?? 'Unit Rumah'}</div>
                      <div className="vacancy-sub">Harga {formatMoney(l.price)} · Kapasitas {def.housing} orang</div>
                    </div>
                    <button
                      type="button"
                      className={`btn small ${affordable ? 'primary' : ''}`}
                      disabled={!affordable}
                      onClick={() => buyHome(l.id)}
                    >
                      Beli
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {mine.length === 0 && (
        <div className="notice-card accent">
          <strong>🌱 Merintis Usaha dari Nol</strong>
          <p>
            Anda belum memiliki perusahaan. Lamar pekerjaan di kota terlebih dahulu agar kas pribadi mencapai{' '}
            <strong>{formatMoney(foundingCost)}</strong>, lalu dirikan perusahaan pertama Anda di bawah ini.
          </p>
          <Bar
            label="Tabungan menuju modal usaha"
            value={Math.min(1, player.cash / foundingCost)}
            right={`${formatMoney(player.cash)} / ${formatMoney(foundingCost)}`}
            tone={player.cash >= foundingCost ? 'good' : 'accent'}
          />
          <button className="btn small" onClick={() => setPanel('population')}>
            💼 Cari Lowongan Pekerjaan
          </button>
        </div>
      )}

      {mine.length > 0 && (
        <div className="panel-block">
          <div className="block-title">Semua perusahaan milik Anda ({mine.length})</div>
          <div className="company-list">
            {mine.map((co) => (
              <button
                key={co.id}
                className={`company-card ${active?.id === co.id ? 'active' : ''}`}
                onClick={() => switchCompany(co.id)}
              >
                <div className="company-head">
                  <span className="company-dot" style={{ background: co.color }} />
                  <span className="company-name">{co.name}</span>
                  {co.sector === 'construction' && <Tag tone="good">kontraktor</Tag>}
                  {active?.id === co.id && <Tag tone="accent">aktif</Tag>}
                </div>
                <div className="company-meta">
                  <span>{co.buildingCount} bangunan</span>
                  <span>{co.staff} pekerja</span>
                  <span className={co.profitToday >= 0 ? 'good' : 'bad'}>
                    {co.profitToday >= 0 ? '+' : ''}{formatMoney(co.profitToday, true)}/hari
                  </span>
                </div>
                <div className="company-cash">Kas {formatMoney(co.cash, true)}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {active && (
        <div className="panel-block">
          <div className="block-title">Strategi · {active.name}</div>
          <div className="stat-grid">
            <Stat label="Omzet hari ini" value={formatMoney(active.revenueToday, true)} />
            <Stat label="Biaya hari ini" value={formatMoney(active.expensesToday, true)} />
            <Stat label="Laba hari ini" value={formatMoney(active.profitToday, true)} tone={active.profitToday >= 0 ? 'good' : 'bad'} />
            <Stat label="Kas" value={formatMoney(active.cash, true)} />
          </div>

          <label className="slider-label">
            <span>Harga jual</span>
            <strong>{active.priceAdjust >= 0 ? '+' : ''}{Math.round(active.priceAdjust * 100)}%</strong>
          </label>
          <input
            className="range"
            type="range"
            min={-20}
            max={30}
            step={1}
            value={Math.round(active.priceAdjust * 100)}
            onChange={(e) => updatePricing(active.id, Number(e.target.value) / 100)}
          />

          <label className="slider-label">
            <span>Target produksi</span>
            <strong>{Math.round(active.productionTarget * 100)}%</strong>
          </label>
          <input
            className="range"
            type="range"
            min={50}
            max={150}
            step={5}
            value={Math.round(active.productionTarget * 100)}
            onChange={(e) => updateProduction(active.id, Number(e.target.value) / 100)}
          />
          <Bar label="Intensitas produksi" value={active.productionTarget} max={1.5} right={`${Math.round(active.productionTarget * 100)}%`} tone="muted" />

          <div className="btn-row">
            <button className="btn small primary" onClick={() => withdraw(active.id)}>Tarik dividen</button>
            <button className="btn small" onClick={() => inject(active.id, 10000)}>Suntik modal 10k</button>
          </div>
          <p className="hint">
            Produksi lebih tinggi memakai bahan baku dan tenaga kerja lebih cepat. Modal diambil dari kas pribadi Anda.
          </p>
        </div>
      )}

      <div className="panel-block">
        <div className="block-title">
          Dirikan perusahaan baru
          <span className="block-title-sub">biaya {formatMoney(foundingCost)}</span>
        </div>
        <div className="form-row">
          <input
            className="input"
            placeholder="Nama perusahaan"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <select className="select" value={newSector} onChange={(e) => setNewSector(e.target.value as Company['sector'])}>
            <option value="industry">Industri</option>
            <option value="agriculture">Pertanian</option>
            <option value="commerce">Perdagangan</option>
            <option value="logistics">Logistik</option>
            <option value="construction">Kontraktor</option>
            <option value="finance">Keuangan</option>
          </select>
        </div>
        <button
          className="btn primary full"
          disabled={player.cash < foundingCost}
          onClick={() => {
            if (!newName.trim()) {
              showToast('Isi nama perusahaan terlebih dahulu.', 'bad');
              return;
            }
            makeCompany(newName, newSector);
            setNewName('');
          }}
        >
          {player.cash < foundingCost
            ? `Butuh ${formatMoney(foundingCost)} kas pribadi`
            : `Dirikan perusahaan (${formatMoney(foundingCost)})`}
        </button>
      </div>

      {hasContractor && (
        <div className="panel-block">
          <div className="block-title">
            <span>🏗 Kontrak Mitra Konstruksi · {snap.activeCity.name}</span>
            <span className="block-title-sub">{openTenders.length} proyek</span>
          </div>
          {openTenders.length === 0 ? (
            <div className="empty-state">Belum ada proyek konstruksi terbuka di kota ini.</div>
          ) : (
            <div className="program-list">
              {openTenders.map((ctr) => {
                const netMargin = Math.round(ctr.budget * 0.45);
                return (
                  <div className="contract-card" key={ctr.id}>
                    <div className="program-head">
                      <span>🏠 {ctr.note}</span>
                      <strong>{formatMoney(ctr.budget)}</strong>
                    </div>
                    <p>Estimasi margin bersih kontraktor: <strong className="good">+{formatMoney(netMargin)}</strong></p>
                    <button
                      className="btn small primary full"
                      onClick={() => claimTender(ctr.id)}
                    >
                      Ambil Proyek Kontraktor
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          {myTenders.length > 0 && (
            <div className="inspector-section">
              <div className="inspector-section-title">Kontrak Anda ({myTenders.length})</div>
              {myTenders.slice(0, 4).map((ctr) => (
                <div className="kv-row" key={ctr.id}>
                  <span>{ctr.note}</span>
                  <Tag tone={ctr.status === 'done' ? 'good' : 'accent'}>
                    {ctr.status === 'done' ? 'Selesai' : 'Dikerjakan'}
                  </Tag>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
