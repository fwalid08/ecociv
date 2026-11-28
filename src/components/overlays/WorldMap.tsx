import { useGameStore } from '../../store/gameStore';
import { Modal } from '../common/UI';
import { formatMoney, formatNumber } from '../../utils/format';
import { PRODUCTS } from '../../game/data/products';

const KIND_LABEL: Record<string, string> = {
  agriculture: 'Pertanian',
  industry: 'Industri',
  trade: 'Perdagangan',
};

const POSITIONS: Record<string, { x: number; y: number }> = {
  greenfield: { x: 19, y: 42 },
  ironvale: { x: 76, y: 31 },
  porttown: { x: 52, y: 79 },
};

const MAP_PRODUCTS = ['wheat', 'steel', 'fish', 'bread'] as const;

export function WorldMap() {
  const snap = useGameStore((s) => s.snap);
  const setShowMap = useGameStore((s) => s.setShowMap);
  const setCity = useGameStore((s) => s.setCity);
  if (!snap) return null;
  const routes: Array<{ a: string; b: string; label: string }> = [
    { a: 'greenfield', b: 'ironvale', label: '42 km · 6 jam' },
    { a: 'greenfield', b: 'porttown', label: '65 km · 9 jam' },
    { a: 'ironvale', b: 'porttown', label: '31 km · 5 jam' },
  ];

  return (
    <Modal
      title="Peta Dunia"
      subtitle="Tiga kota, satu jaringan ekonomi. Klik kota untuk berpindah."
      onClose={() => setShowMap(false)}
      wide
      className="map-modal"
    >
      <div className="world-map">
        <svg className="map-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
          {routes.map((r, i) => {
            const a = POSITIONS[r.a];
            const b = POSITIONS[r.b];
            return (
              <line
                key={i}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="rgba(240,182,75,0.5)"
                strokeWidth="0.35"
                strokeDasharray="1.4 1.2"
                className="map-route"
              />
            );
          })}
        </svg>
        {routes.map((r, i) => {
          const a = POSITIONS[r.a];
          const b = POSITIONS[r.b];
          return (
            <span
              key={i}
              className="map-route-label"
              style={{ left: `${(a.x + b.x) / 2}%`, top: `${(a.y + b.y) / 2}%` }}
            >
              {r.label}
            </span>
          );
        })}
        {snap.cities.map((city) => {
          const pos = POSITIONS[city.id];
          const isActive = snap.activeCityId === city.id;
          return (
            <button
              key={city.id}
              className={`map-city ${isActive ? 'active' : ''}`}
              style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
              onClick={() => {
                setCity(city.id);
                setShowMap(false);
              }}
            >
              <div className="map-city-head">
                <span className="map-city-badge">{KIND_LABEL[city.kind]}</span>
                {isActive && <span className="map-city-here">di sini</span>}
              </div>
              <div className="map-city-name">{city.name}</div>
              <div className="map-city-tagline">{city.tagline}</div>
              <div className="map-city-stats">
                <div><span>Populasi</span><strong>{city.population}</strong></div>
                <div><span>Kepuasan</span><strong>{Math.round(city.satisfaction)}%</strong></div>
                <div><span>Anggaran</span><strong>{formatMoney(city.budget, true)}</strong></div>
              </div>
              <div className="map-city-prices">
                {MAP_PRODUCTS.map((pid) => (
                  <span key={pid}>
                    {PRODUCTS[pid].icon} ${formatNumber(city.prices[pid], 1)}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>
      <div className="map-footer">
        <div className="map-legend">
          <span className="legend-dot green" /> Kota pertanian
          <span className="legend-dot rust" /> Kota industri
          <span className="legend-dot blue" /> Kota dagang
          <span className="legend-route" /> Jalur perdagangan
        </div>
        <div className="map-shipments">
          {snap.shipments.filter((s) => s.status === 'transit').length} pengiriman aktif
        </div>
      </div>
    </Modal>
  );
}
