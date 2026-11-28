import { useGameStore } from '../../store/gameStore';
import { runtime } from '../../game/runtime';
import { BUILDINGS } from '../../game/data/buildings';
import { PRODUCTS } from '../../game/data/products';
import type { ProductId } from '../../game/types';
import { Bar, Empty, KeyValue, Money, Tag } from '../common/UI';
import { formatMoney, formatNumber, formatQty } from '../../utils/format';

const ACTIVITY_LABEL: Record<string, string> = {
  home: 'Beristirahat di rumah',
  travelling: 'Bepergian',
  working: 'Bekerja',
  shopping: 'Berbelanja',
  idle: 'Senggang',
};

const STATUS_LABEL: Record<string, string> = {
  construction: 'Sedang dibangun',
  operating: 'Beroperasi',
  idle: 'Menganggur',
};

function BuildingInspector({ id }: { id: string }) {
  const snap = useGameStore((s) => s.snap)!;
  const c = snap.activeCity;
  const b = c.buildings.find((x) => x.id === id);
  if (!b) return <Empty>Bangunan tidak ditemukan di kota ini.</Empty>;
  const def = BUILDINGS[b.type];
  const owner = snap.companies.find((co) => co.id === b.ownerId);
  const ownerName = b.ownerId === 'city' ? 'Pemerintah Kota' : owner?.name ?? 'Tidak diketahui';
  const staff = def.jobs > 0 ? b.workers.length / def.jobs : 1;
  const profit = b.revenueToday - b.expensesToday;
  const status = b.progress < 1 ? 'construction' : b.status;
  const outputs = Object.entries(def.recipe?.outputs ?? {}) as Array<[ProductId, number]>;
  const inputs = Object.entries(def.recipe?.inputs ?? {}) as Array<[ProductId, number]>;

  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <span className="inspector-icon">{def.icon}</span>
        <div>
          <div className="inspector-title">{b.name}</div>
          <div className="inspector-sub">{def.name} · {ownerName}</div>
        </div>
        <Tag tone={status === 'operating' ? 'good' : status === 'construction' ? 'accent' : 'bad'}>
          {STATUS_LABEL[status] ?? status}
        </Tag>
      </div>

      {b.progress < 1 && (
        <Bar
          label="Progres konstruksi"
          value={b.progress}
          right={`${Math.round(b.progress * 100)}%`}
          tone="accent"
        />
      )}

      <p className="inspector-desc">{def.desc}</p>

      <div className="inspector-grid">
        <KeyValue label="Pekerja" value={`${b.workers.length}/${def.jobs || 0}`} />
        <KeyValue label="Utilisasi" value={`${Math.round(b.utilization * 100)}%`} />
        <KeyValue label="Hunian" value={def.housing || '—'} />
        <KeyValue label="Biaya operasional" value={`${formatMoney(def.opexDay)}/hari`} />
      </div>

      {def.jobs > 0 && (
        <Bar label="Ketenagakerjaan" value={staff} right={`${Math.round(staff * 100)}%`} tone={staff > 0.7 ? 'good' : 'bad'} />
      )}

      {def.recipe && (
        <div className="inspector-section">
          <div className="inspector-section-title">Produksi per hari</div>
          <div className="recipe-block">
            <div>
              {inputs.length === 0 && <span className="muted">Tanpa bahan baku</span>}
              {inputs.map(([pid, rate]) => (
                <div className="recipe-row" key={pid}>
                  <span>{PRODUCTS[pid].icon} {PRODUCTS[pid].name}</span>
                  <span className="muted">−{formatNumber(rate * 24 * staff, 1)}</span>
                </div>
              ))}
            </div>
            <div>
              {outputs.map(([pid, rate]) => (
                <div className="recipe-row" key={pid}>
                  <span>{PRODUCTS[pid].icon} {PRODUCTS[pid].name}</span>
                  <span className="good">+{formatNumber(rate * 24 * staff, 1)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="inspector-section">
        <div className="inspector-section-title">Keuangan hari ini</div>
        <div className="kv-row"><span>Pendapatan produksi</span><strong>{formatMoney(b.revenueToday)}</strong></div>
        <div className="kv-row"><span>Biaya (input, upah, operasional)</span><strong>{formatMoney(b.expensesToday)}</strong></div>
        <div className="kv-row">
          <span>Laba / rugi</span>
          <strong className={profit >= 0 ? 'good' : 'bad'}>{formatMoney(profit)}</strong>
        </div>
        <div className="kv-row"><span>Total pendapatan</span><strong>{formatMoney(b.revenueTotal, true)}</strong></div>
      </div>

      {b.lastProduction && Object.keys(b.lastProduction).length > 0 && (
        <div className="inspector-section">
          <div className="inspector-section-title">Produksi terakhir</div>
          <div className="chip-row">
            {Object.entries(b.lastProduction).map(([pid, qty]) => (
              <span className="tag" key={pid}>
                {PRODUCTS[pid as ProductId].icon} {formatQty(qty as number)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CitizenInspector({ id }: { id: string }) {
  const snap = useGameStore((s) => s.snap)!;
  const c = snap.activeCity;
  const citizen = c.citizens.find((x) => x.id === id);
  if (!citizen) return <Empty>Warga ini berada di kota lain atau sudah pindah.</Empty>;
  const job = c.buildings.find((b) => b.id === citizen.jobId);
  const home = c.buildings.find((b) => b.id === citizen.homeId);
  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <span className="inspector-icon">👤</span>
        <div>
          <div className="inspector-title">{citizen.name}</div>
          <div className="inspector-sub">{citizen.age} tahun · warga {c.name}</div>
        </div>
        <Tag tone={citizen.happiness > 62 ? 'good' : citizen.happiness > 40 ? 'accent' : 'bad'}>
          {Math.round(citizen.happiness)} bahagia
        </Tag>
      </div>

      <div className="inspector-grid">
        <KeyValue label="Pekerjaan" value={job?.name ?? 'Pengangguran'} />
        <KeyValue label="Tempat tinggal" value={home?.name ?? 'Tidak punya'} />
        <KeyValue label="Upah" value={`${formatMoney(citizen.wage)}/hari`} />
        <KeyValue label="Uang" value={formatMoney(citizen.money)} />
      </div>

      <div className="kv-row"><span>Aktivitas</span><strong>{ACTIVITY_LABEL[citizen.activity] ?? citizen.activity}</strong></div>
      <Bar label="Kepuasan pangan" value={citizen.foodSatisfaction} right={`${Math.round(citizen.foodSatisfaction * 100)}%`} tone={citizen.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
      <Bar label="Kepuasan barang" value={citizen.goodsSatisfaction} right={`${Math.round(citizen.goodsSatisfaction * 100)}%`} tone={citizen.goodsSatisfaction > 0.7 ? 'good' : 'bad'} />
      <Bar label="Kepuasan hunian" value={citizen.housingSatisfaction} right={`${Math.round(citizen.housingSatisfaction * 100)}%`} tone="muted" />
      <p className="hint">
        Warga membelanjakan upahnya di pasar, membayar pajak, dan menabung. Warga yang tidak puas akan
        pindah setelah beberapa hari.
      </p>
    </div>
  );
}

function VehicleInspector({ id }: { id: string }) {
  const snap = useGameStore((s) => s.snap)!;
  const info = runtime.renderer?.getVehicleInfo?.(id);
  const shipment = info?.shipmentId ? snap.shipments.find((s) => s.id === info.shipmentId) : undefined;
  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <span className="inspector-icon">{info?.kind === 'truck' ? '🚚' : info?.kind === 'van' ? '🚐' : '🚗'}</span>
        <div>
          <div className="inspector-title">{info?.label ?? 'Kendaraan'}</div>
          <div className="inspector-sub">{info?.kind === 'truck' ? 'Truk logistik' : info?.kind === 'van' ? 'Van pengantar' : 'Mobil warga'}</div>
        </div>
      </div>
      <p className="hint">
        Kendaraan ini mengikuti jaringan jalan kota secara otomatis. Roda berputar sesuai kecepatan,
        arah berbelok bertahap, dan suspensi bergerak saat melaju.
      </p>
      {shipment && (
        <div className="inspector-section">
          <div className="inspector-section-title">Muatan</div>
          <div className="kv-row"><span>Barang</span><strong>{PRODUCTS[shipment.productId].icon} {PRODUCTS[shipment.productId].name}</strong></div>
          <div className="kv-row"><span>Jumlah</span><strong>{formatQty(shipment.qty)}</strong></div>
          <div className="kv-row"><span>Rute</span><strong>{snap.cities.find((c) => c.id === shipment.from)?.name} → {snap.cities.find((c) => c.id === shipment.to)?.name}</strong></div>
        </div>
      )}
      <div className="kv-row"><span>Status jalan</span><strong>Melaju di jalur kota</strong></div>
    </div>
  );
}

export function Inspector() {
  const snap = useGameStore((s) => s.snap);
  const selected = useGameStore((s) => s.selected);
  const select = useGameStore((s) => s.select);
  if (!snap || !selected) return null;
  return (
    <aside className="inspector">
      <button className="icon-btn inspector-close" onClick={() => select(null)} aria-label="Tutup">
        ✕
      </button>
      {selected.kind === 'building' && <BuildingInspector id={selected.id} />}
      {selected.kind === 'citizen' && <CitizenInspector id={selected.id} />}
      {selected.kind === 'vehicle' && <VehicleInspector id={selected.id} />}
      {selected.kind === 'city' && <Empty>Informasi kota tersedia di panel ringkasan.</Empty>}
      <div className="inspector-foot">
        <span className="muted">Klik objek lain untuk memeriksa</span>
        <Money value={snap.player.cash} compact />
      </div>
    </aside>
  );
}
