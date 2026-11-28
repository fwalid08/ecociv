import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { PRODUCT_IDS, PRODUCTS } from '../../game/data/products';
import type { ProductId } from '../../game/types';
import { Change, Sparkline } from '../common/UI';
import { formatNumber, formatQty } from '../../utils/format';

type Filter = 'all' | 'food' | 'raw' | 'intermediate' | 'goods';
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'food', label: 'Pangan' },
  { id: 'raw', label: 'Bahan mentah' },
  { id: 'intermediate', label: 'Olahan' },
  { id: 'goods', label: 'Konsumen' },
];

export function MarketPanel() {
  const snap = useGameStore((s) => s.snap);
  const [filter, setFilter] = useState<Filter>('all');
  if (!snap) return null;
  const c = snap.activeCity;
  const list = PRODUCT_IDS.filter((pid) => filter === 'all' || PRODUCTS[pid].category === filter);
  const stockTotal = Object.values(c.stock).reduce((a, b) => a + b, 0);

  return (
    <div className="panel-stack">
      <div className="market-summary">
        <div>
          <span className="eyebrow">Pasar {c.name}</span>
          <div className="market-total">{formatQty(stockTotal)} <small>unit tersedia</small></div>
        </div>
        <div className="market-cap">
          kapasitas gudang
          <strong>{formatQty(c.warehouseCapacity)}</strong>
        </div>
      </div>

      <div className="filter-row">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            className={`filter-btn ${filter === f.id ? 'active' : ''}`}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="market-list">
        {list.map((pid) => {
          const p = PRODUCTS[pid];
          const history = c.priceHistory[pid] ?? [c.prices[pid]];
          return (
            <div className="market-row" key={pid}>
              <span className="prod-icon" style={{ background: `${p.color}22`, color: p.color }}>{p.icon}</span>
              <div className="market-name">
                <div>{p.name}</div>
                <div className="market-demand">permintaan {formatNumber(c.demand[pid], 1)}/hari</div>
              </div>
              <div className="market-spark">
                <Sparkline values={history} width={64} height={24} color={p.color} fill={false} />
              </div>
              <div className="market-num">
                <div className="prod-price">${formatNumber(c.prices[pid], 2)}</div>
                <Change value={c.priceChange[pid]} />
              </div>
              <div className={`market-stock ${c.stock[pid] < 5 ? 'bad' : ''}`}>
                {formatQty(c.stock[pid])}
                <span>stok</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel-block">
        <div className="block-title">Cara harga bekerja</div>
        <p className="hint">
          Harga bergerak mengikuti perbandingan stok dan permintaan. Jika stok menipis sementara
          permintaan tinggi, harga naik. Harga yang naik membuat biaya bahan baku produksi ikut naik.
          Bangun gudang agar stok tidak rusak saat melebihi kapasitas.
        </p>
        <div className="kv-row"><span>Barang termahal</span><strong>{(() => {
          const sorted = [...PRODUCT_IDS].sort((a, b) => c.prices[b] - c.prices[a]);
          return `${PRODUCTS[sorted[0]].icon} ${PRODUCTS[sorted[0]].name}`;
        })()}</strong></div>
        <div className="kv-row"><span>Stok terendah</span><strong>{(() => {
          const sorted = [...PRODUCT_IDS].sort((a, b) => c.stock[a] - c.stock[b]);
          return `${PRODUCTS[sorted[0]].icon} ${PRODUCTS[sorted[0]].name}`;
        })()}</strong></div>
      </div>
    </div>
  );
}
