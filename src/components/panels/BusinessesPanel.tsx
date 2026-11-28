import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import type { Company } from '../../game/types';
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
  const showToast = useGameStore((s) => s.showToast);
  const [newName, setNewName] = useState('');
  const [newSector, setNewSector] = useState<Company['sector']>('industry');

  if (!snap) return null;
  const mine = snap.companies.filter((c) => c.isPlayer);
  const others = snap.companies.filter((c) => !c.isPlayer);
  const active = snap.playerCompany;
  const player = snap.player;

  return (
    <div className="panel-stack">
      <div className="panel-block">
        <div className="block-title">Portofolio perusahaan</div>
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
          <p className="hint">
            Harga lebih tinggi menambah margin tetapi menurunkan jumlah pembeli. Harga lebih rendah
            mempercepat penjualan stok.
          </p>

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
            Produksi lebih tinggi memakai bahan baku dan tenaga kerja lebih cepat. Modal diambil dari kas
            pribadi Anda.
          </p>
        </div>
      )}

      <div className="panel-block">
        <div className="block-title">Dirikan perusahaan baru <span className="block-title-sub">biaya $25.000</span></div>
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
            <option value="finance">Keuangan</option>
          </select>
        </div>
        <button
          className="btn primary full"
          onClick={() => {
            if (!newName.trim()) {
              showToast('Isi nama perusahaan terlebih dahulu.', 'bad');
              return;
            }
            makeCompany(newName, newSector);
            setNewName('');
          }}
        >
          Dirikan perusahaan
        </button>
        <p className="hint">
          Bangunan baru akan dimiliki perusahaan aktif. Gunakan pengalih perusahaan di atas untuk
          berpindah portofolio.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Pesaing</div>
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

      <div className="panel-block compact">
        <div className="kv-row"><span>Kas pribadi</span><strong>{formatMoney(player.cash)}</strong></div>
        <div className="kv-row"><span>Level pengusaha</span><strong>{player.level} · {Math.round(player.xp)} XP</strong></div>
      </div>
    </div>
  );
}
