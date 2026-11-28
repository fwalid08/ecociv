import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { PRODUCT_IDS, PRODUCTS } from '../../game/data/products';
import type { CityId, ProductId } from '../../game/types';
import { tradeRoute } from '../../game/data/economyConfig';
import { formatMoney, formatNumber, formatQty } from '../../utils/format';
import { Bar, Empty } from '../common/UI';

const CITY_KIND_ICON: Record<string, string> = {
  agriculture: '🌾',
  industry: '🏭',
  trade: '⚓',
};

export function TradePanel() {
  const snap = useGameStore((s) => s.snap);
  const ship = useGameStore((s) => s.ship);
  if (!snap) return null;
  const c = snap.activeCity;
  const [from, setFrom] = useState<CityId>(c.id);
  const [to, setTo] = useState<CityId>(snap.cities.find((x) => x.id !== c.id)?.id ?? 'ironvale');
  const [product, setProduct] = useState<ProductId>('wheat');
  const [qty, setQty] = useState(20);

  useEffect(() => {
    setFrom(c.id);
    const other = snap.cities.find((x) => x.id !== c.id);
    if (other) setTo(other.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  const source = snap.cities.find((x) => x.id === from)!;
  const dest = snap.cities.find((x) => x.id === to)!;
  const route = tradeRoute(from, to);
  const buyPrice = source.prices[product];
  const sellPrice = dest.prices[product];
  const unitCost = buyPrice + route.costPerUnit;
  const totalCost = unitCost * qty;
  const expected = sellPrice * qty;
  const projected = expected - totalCost;
  const stockOk = source.stock[product] >= qty;
  const cashOk = snap.player.cash >= totalCost;
  const shipments = snap.shipments.filter((s) => s.status === 'transit');

  return (
    <div className="panel-stack">
      <div className="panel-block">
        <div className="block-title">Buat pengiriman</div>
        <div className="form-grid">
          <label>
            <span>Dari</span>
            <select className="select" value={from} onChange={(e) => setFrom(e.target.value as CityId)}>
              {snap.cities.map((city) => (
                <option key={city.id} value={city.id}>{city.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Ke</span>
            <select className="select" value={to} onChange={(e) => setTo(e.target.value as CityId)}>
              {snap.cities.map((city) => (
                <option key={city.id} value={city.id}>{city.name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Barang</span>
            <select className="select" value={product} onChange={(e) => setProduct(e.target.value as ProductId)}>
              {PRODUCT_IDS.map((pid) => (
                <option key={pid} value={pid}>{PRODUCTS[pid].icon} {PRODUCTS[pid].name}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Jumlah</span>
            <input
              className="input"
              type="number"
              min={1}
              max={Math.max(1, Math.floor(source.stock[product]))}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
            />
          </label>
        </div>

        <div className="trade-summary">
          <div className="kv-row"><span>Harga beli {source.name}</span><strong>${formatNumber(buyPrice, 2)}</strong></div>
          <div className="kv-row"><span>Biaya transportasi / unit</span><strong>${formatNumber(route.costPerUnit, 2)}</strong></div>
          <div className="kv-row"><span>Total biaya</span><strong>{formatMoney(totalCost)}</strong></div>
          <div className="kv-row"><span>Estimasi nilai jual di {dest.name}</span><strong>${formatNumber(sellPrice, 2)}/unit</strong></div>
          <div className="kv-row"><span>Estimasi laba</span><strong className={projected >= 0 ? 'good' : 'bad'}>{formatMoney(projected)}</strong></div>
          <div className="kv-row"><span>Waktu tempuh</span><strong>{route.hours} jam · {route.km} km</strong></div>
        </div>

        <button
          className="btn primary full"
          disabled={from === to || !stockOk || !cashOk}
          onClick={() => ship(from, to, product, qty)}
        >
          {from === to ? 'Pilih kota tujuan berbeda' : !stockOk ? 'Stok kota asal kurang' : !cashOk ? 'Kas tidak cukup' : `Kirim ${qty} ${PRODUCTS[product].name}`}
        </button>
        <p className="hint">
          Truk kargo akan muncul di kota asal dan tujuan. Barang baru masuk ke stok kota tujuan setelah
          tiba. Laba nyata terbentuk saat barang terjual di pasar tujuan.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Pengiriman aktif <span className="block-title-sub">{shipments.length}</span></div>
        {shipments.length === 0 && <Empty>Belum ada pengiriman berjalan.</Empty>}
        {shipments.map((s) => {
          const duration = Math.max(0.1, s.arriveTime - s.departTime);
          const progress = Math.min(1, Math.max(0, (snap.time - s.departTime) / duration));
          const eta = Math.max(0, s.arriveTime - snap.time);
          return (
            <div className="shipment-row" key={s.id}>
              <span className="shipment-icon">{PRODUCTS[s.productId].icon}</span>
              <div className="shipment-copy">
                <div className="shipment-title">
                  {formatQty(s.qty)} {PRODUCTS[s.productId].name}
                  <span className="muted"> · {snap.cities.find((x) => x.id === s.from)?.name} → {snap.cities.find((x) => x.id === s.to)?.name}</span>
                </div>
                <Bar value={progress} right={eta > 0 ? `${Math.max(1, Math.round(eta))} jam lagi` : 'tiba'} tone="accent" height={6} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="panel-block">
        <div className="block-title">Perbandingan harga</div>
        <div className="compare-table">
          <div className="compare-head">
            <span>Barang</span>
            {snap.cities.map((city) => (
              <span key={city.id}>{CITY_KIND_ICON[city.kind]} {city.name.slice(0, 4)}.</span>
            ))}
          </div>
          {c.benchmark.map((pid) => {
            const prices = snap.cities.map((city) => city.prices[pid]);
            const min = Math.min(...prices);
            const max = Math.max(...prices);
            return (
              <div className="compare-row" key={pid}>
                <span>{PRODUCTS[pid].icon} {PRODUCTS[pid].name}</span>
                {snap.cities.map((city) => (
                  <span
                    key={city.id}
                    className={city.prices[pid] === max && max > min ? 'price-high' : city.prices[pid] === min && max > min ? 'price-low' : ''}
                  >
                    {formatNumber(city.prices[pid], 1)}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
        <p className="hint">Hijau = termurah, merah = termahal. Beli di kota murah, jual di kota mahal.</p>
      </div>
    </div>
  );
}
