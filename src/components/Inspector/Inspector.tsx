import { useGameStore } from '../../store/gameStore';
import { runtime } from '../../game/runtime';
import { BUILDINGS, isHouse } from '../../game/data/buildings';
import { PRODUCTS } from '../../game/data/products';
import type { ProductId } from '../../game/types';
import { zoneOfCell } from '../../game/world/grid';
import { Bar, Empty, KeyValue, Money, Tag } from '../common/UI';
import { formatAge, formatMoney, formatNumber, formatQty } from '../../utils/format';

const ACTIVITY_LABEL: Record<string, string> = {
  home: 'Beristirahat di rumah',
  travelling: 'Sedang dalam perjalanan',
  working: 'Bekerja',
  shopping: 'Berbelanja',
  idle: 'Senggang',
  school: 'Belajar di sekolah',
  college: 'Kuliah di kampus',
  playing: 'Bermain di taman',
  leisure: 'Bersantai / bersosialisasi',
  vacation: 'Berlibur',
  reporting: 'Melapor ke Kantor Pemerintah',
};

const PURPOSE_LABEL: Record<string, string> = {
  home: 'Pulang ke rumah',
  work: 'Berangkat kerja',
  school: 'Berangkat sekolah',
  college: 'Berangkat kuliah',
  shopping: 'Belanja kebutuhan',
  leisure: 'Jalan-jalan / santai',
  vacation: 'Liburan kota',
  play: 'Bermain',
  report: 'Melapor ke pemerintah',
};

const STAGE_LABEL: Record<string, string> = {
  baby: 'Bayi',
  child: 'Anak-anak',
  teen: 'Remaja',
  adult: 'Dewasa',
  elder: 'Lansia',
};

const EDU_LABEL: Record<string, string> = {
  none: 'Belum sekolah',
  primary: 'SD / Dasar',
  secondary: 'SMP / SMA',
  vocational: 'Vokasi / Kejuruan',
  university: 'Sarjana (S1)',
};

const MARITAL_LABEL: Record<string, string> = {
  single: 'Lajang',
  married: 'Menikah',
  widowed: 'Duda / Janda',
};

const TENURE_LABEL: Record<string, string> = {
  own: 'Milik sendiri',
  rent: 'Sewa',
  none: 'Belum punya rumah',
};

const COMMUTE_LABEL: Record<string, string> = {
  car: '🚗 Mobil pribadi',
  bus: '🚌 Bus kota',
  walk: '🚶 Jalan kaki',
};

const STATUS_LABEL: Record<string, string> = {
  construction: 'Sedang dibangun',
  operating: 'Beroperasi',
  idle: 'Menganggur',
};

function BuildingInspector({ id }: { id: string }) {
  const snap = useGameStore((s) => s.snap)!;
  const select = useGameStore((s) => s.select);
  const applyJob = useGameStore((s) => s.applyJob);
  const sellProperty = useGameStore((s) => s.sellProperty);
  const c = snap.activeCity;
  const b = c.buildings.find((x) => x.id === id);
  if (!b) return <Empty>Bangunan tidak ditemukan di kota ini.</Empty>;
  const def = BUILDINGS[b.type];
  const owner = snap.companies.find((co) => co.id === b.ownerId);
  const ownerName =
    b.ownerId === 'city'
      ? 'Pemerintah Kota'
      : b.ownerId === 'player-personal'
        ? `Pribadi · ${snap.player.name}`
        : owner?.name ?? 'Tidak diketahui';
  const isMyBuilding = b.ownerId === 'player-personal' || Boolean(owner?.isPlayer);
  const staff = def.jobs > 0 ? b.workers.length / def.jobs : 1;
  const profit = b.revenueToday - b.expensesToday;
  const status = b.progress < 1 ? 'construction' : b.status;
  const outputs = Object.entries(def.recipe?.outputs ?? {}) as Array<[ProductId, number]>;
  const inputs = Object.entries(def.recipe?.inputs ?? {}) as Array<[ProductId, number]>;

  const household = b.householdId ? snap.households[b.householdId] : undefined;
  const reservedHh = b.reservedHouseholdId ? snap.households[b.reservedHouseholdId] : undefined;
  const listing = c.housingListings.find((l) => l.buildingId === b.id);
  const workers = b.workers
    .map((wid) => c.citizens.find((cit) => cit.id === wid))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const pc = snap.playerCitizen;
  const canApplyHere =
    snap.player.mode === 'entrepreneur' &&
    Boolean(pc) &&
    pc?.cityId === c.id &&
    def.jobs > 0 &&
    b.progress >= 1;
  const alreadyWorkingHere = pc?.jobId === b.id;
  const slotsOpen = b.workers.length < def.jobs;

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

      {isHouse(b.type) && (
        <div className="inspector-section">
          <div className="inspector-section-title">Status Hunian</div>
          {household ? (
            <div className="kv-row">
              <span>Penghuni</span>
              <strong>🏠 Keluarga {household.familyName} ({household.ownsHome ? 'Milik' : 'Sewa'})</strong>
            </div>
          ) : reservedHh ? (
            <div className="kv-row">
              <span>Peruntukan</span>
              <strong>🔑 Khusus Keluarga {reservedHh.familyName}</strong>
            </div>
          ) : listing ? (
            <div className="kv-row">
              <span>Pasar Properti</span>
              <strong className="good">🏷 Dijual · {formatMoney(listing.price)}</strong>
            </div>
          ) : (
            <div className="kv-row"><span>Hunian</span><span className="muted">Unit tersedia</span></div>
          )}
          {snap.player.mode === 'entrepreneur' && isMyBuilding && b.progress >= 1 && !household && !listing && (
            <button type="button" className="btn small full" onClick={() => sellProperty(b.id)}>
              🏷 Tawarkan Jual ke Pasar Rumah
            </button>
          )}
        </div>
      )}

      <div className="inspector-grid">
        <KeyValue label="Pekerja" value={`${b.workers.length}/${def.jobs || 0}`} />
        <KeyValue label="Utilisasi" value={`${Math.round(b.utilization * 100)}%`} />
        <KeyValue label="Hunian" value={def.housing || '—'} />
        <KeyValue label="Wilayah" value={`${zoneOfCell(b.gx, b.gz).label} (${b.gx},${b.gz})`} />
        <KeyValue label="Biaya operasional" value={`${formatMoney(def.opexDay)}/hari`} />
      </div>

      {canApplyHere && (
        <button
          className={`btn small full ${alreadyWorkingHere ? '' : 'primary'}`}
          disabled={alreadyWorkingHere || !slotsOpen}
          onClick={() => applyJob(b.id)}
        >
          {alreadyWorkingHere
            ? '✅ Tempat Kerja Anda Saat Ini'
            : slotsOpen
              ? '💼 Lamar Kerja di Sini'
              : 'Lowongan Kerja Penuh'}
        </button>
      )}

      {def.jobs > 0 && (
        <Bar label="Ketenagakerjaan" value={staff} right={`${Math.round(staff * 100)}%`} tone={staff > 0.7 ? 'good' : 'bad'} />
      )}

      {workers.length > 0 && (
        <div className="inspector-section">
          <div className="inspector-section-title">Daftar Pekerja ({workers.length})</div>
          <div className="inspector-list">
            {workers.slice(0, 8).map((w) => (
              <button
                key={w.id}
                type="button"
                className="mini-chip-btn"
                onClick={() => select({ kind: 'citizen', id: w.id })}
              >
                {w.isPlayerCharacter ? '⭐ ' : ''}{w.name}
              </button>
            ))}
          </div>
        </div>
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
  const select = useGameStore((s) => s.select);
  const c = snap.activeCity;
  const citizen = c.citizens.find((x) => x.id === id);
  if (!citizen) return <Empty>Warga ini berada di kota lain atau telah meninggal/pindah.</Empty>;

  const job = c.buildings.find((b) => b.id === citizen.jobId);
  const home = c.buildings.find((b) => b.id === citizen.homeId);
  const school = citizen.schoolId ? c.buildings.find((b) => b.id === citizen.schoolId) : undefined;
  const dest = citizen.destinationId ? c.buildings.find((b) => b.id === citizen.destinationId) : undefined;
  const household = snap.households[citizen.householdId];
  const spouse = citizen.spouseId ? c.citizens.find((x) => x.id === citizen.spouseId) : undefined;
  const courting = citizen.courtingPartnerId ? c.citizens.find((x) => x.id === citizen.courtingPartnerId) : undefined;
  const parents = citizen.parentIds
    .map((pid) => c.citizens.find((x) => x.id === pid))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const children = citizen.childrenIds
    .map((cid) => c.citizens.find((x) => x.id === cid))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));
  const car = citizen.vehicleId ? snap.vehicles.find((v) => v.id === citizen.vehicleId) : undefined;
  const citizenComplaints = c.complaints.filter((cmp) => cmp.citizenId === citizen.id).slice(0, 3);

  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <span className="inspector-icon">
          {citizen.lifeStage === 'baby' ? '👶' : citizen.sex === 'female' ? '👩' : '👨'}
        </span>
        <div>
          <div className="inspector-title">
            {citizen.isPlayerCharacter && '⭐ '}
            {citizen.name}
          </div>
          <div className="inspector-sub">
            {formatAge(citizen.age, true)} · {citizen.sex === 'male' ? 'Laki-laki' : 'Perempuan'} · {STAGE_LABEL[citizen.lifeStage] ?? citizen.lifeStage}
          </div>
        </div>
        <Tag tone={citizen.happiness > 62 ? 'good' : citizen.happiness > 40 ? 'accent' : 'bad'}>
          {Math.round(citizen.happiness)} bahagia
        </Tag>
      </div>

      <div className="inspector-section">
        <div className="inspector-section-title">Identitas & Nasab</div>
        <div className="kv-row">
          <span>Nomor Identitas (KTP)</span>
          <strong>
            {citizen.idVerified ? (citizen.idNumber ?? 'Terdaftar') : 'Belum terdaftar (menunggu KTP)'}
          </strong>
        </div>
        <div className="kv-row"><span>Nasab</span><strong>{citizen.nasab}</strong></div>
        {(citizen.fatherName || citizen.motherName) && (
          <div className="kv-row">
            <span>Orang tua</span>
            <span>{[citizen.fatherName, citizen.motherName].filter(Boolean).join(' & ')}</span>
          </div>
        )}
        <div className="kv-row">
          <span>Pendidikan</span>
          <strong>
            {EDU_LABEL[citizen.education] ?? citizen.education}
            {citizen.student ? ' (aktif)' : ''}
          </strong>
        </div>
        {school && (
          <div className="kv-row">
            <span>Sekolah/Kampus</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: school.id })}>
              {school.name}
            </button>
          </div>
        )}
      </div>

      <div className="inspector-grid">
        <KeyValue
          label="Pekerjaan"
          value={
            job ? (
              <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: job.id })}>
                {job.name}
              </button>
            ) : citizen.retired ? 'Pensiun' : citizen.student ? 'Pelajar' : 'Pengangguran'
          }
        />
        <KeyValue
          label="Rumah"
          value={
            home ? (
              <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: home.id })}>
                {home.name}
              </button>
            ) : 'Tanpa hunian'
          }
        />
        <KeyValue label="Upah" value={`${formatMoney(citizen.wage)}/hari`} />
        <KeyValue label="Kas Pribadi" value={formatMoney(citizen.money)} />
      </div>

      <div className="inspector-section">
        <div className="inspector-section-title">Keluarga & Pernikahan</div>
        <div className="kv-row"><span>Keluarga</span><strong>{household?.familyName ?? citizen.familyName}</strong></div>
        <div className="kv-row"><span>Status rumah</span><strong>{TENURE_LABEL[citizen.homeTenure]}</strong></div>
        {household && <div className="kv-row"><span>Tabungan keluarga</span><strong>{formatMoney(household.savings)}</strong></div>}
        <div className="kv-row">
          <span>Status nikah</span>
          <strong>{MARITAL_LABEL[citizen.maritalStatus] ?? citizen.maritalStatus}</strong>
        </div>
        {spouse && (
          <div className="kv-row">
            <span>Pasangan</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'citizen', id: spouse.id })}>
              💍 {spouse.name}
            </button>
          </div>
        )}
        {!spouse && courting && (
          <div className="kv-row">
            <span>Kedekatan</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'citizen', id: courting.id })}>
              💞 {courting.name} ({citizen.courtingDays ?? 1} hr)
            </button>
          </div>
        )}
        {parents.length > 0 && (
          <div className="inspector-list">
            {parents.map((p) => (
              <button key={p.id} type="button" className="mini-chip-btn" onClick={() => select({ kind: 'citizen', id: p.id })}>
                👪 {p.name}
              </button>
            ))}
          </div>
        )}
        {children.length > 0 && (
          <div className="inspector-list">
            {children.map((ch) => (
              <button key={ch.id} type="button" className="mini-chip-btn" onClick={() => select({ kind: 'citizen', id: ch.id })}>
                🧒 {ch.name} ({formatAge(ch.age, false)})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="inspector-section">
        <div className="inspector-section-title">Transportasi & Tujuan</div>
        <div className="kv-row"><span>Moda komuter</span><strong>{COMMUTE_LABEL[citizen.commuteMode] ?? citizen.commuteMode}</strong></div>
        {car && (
          <div className="kv-row">
            <span>Kendaraan pribadi</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'vehicle', id: car.id })}>
              🚗 {car.plate} ({car.statusLabel ?? 'Siap'})
            </button>
          </div>
        )}
        <div className="kv-row"><span>Aktivitas</span><strong>{ACTIVITY_LABEL[citizen.activity] ?? citizen.activity}</strong></div>
        <div className="kv-row"><span>Maksud tujuan</span><strong>{citizen.travelReason || PURPOSE_LABEL[citizen.purpose] || citizen.purpose}</strong></div>
        {dest && (
          <div className="kv-row">
            <span>Lokasi tujuan</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: dest.id })}>
              📍 {dest.name}
            </button>
          </div>
        )}
      </div>

      <Bar label="Kepuasan pangan" value={citizen.foodSatisfaction} right={`${Math.round(citizen.foodSatisfaction * 100)}%`} tone={citizen.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
      <Bar label="Kepuasan barang" value={citizen.goodsSatisfaction} right={`${Math.round(citizen.goodsSatisfaction * 100)}%`} tone={citizen.goodsSatisfaction > 0.7 ? 'good' : 'bad'} />
      <Bar label="Kepuasan hunian" value={citizen.housingSatisfaction} right={`${Math.round(citizen.housingSatisfaction * 100)}%`} tone={citizen.housingSatisfaction > 0.6 ? 'good' : 'bad'} />

      {citizenComplaints.length > 0 && (
        <div className="inspector-section">
          <div className="inspector-section-title">Laporan ke Pemerintah</div>
          {citizenComplaints.map((cmp) => (
            <div className="kv-row" key={cmp.id}>
              <span>{cmp.text}</span>
              <Tag tone={cmp.status === 'open' ? 'bad' : 'good'}>{cmp.status}</Tag>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function VehicleInspector({ id }: { id: string }) {
  const snap = useGameStore((s) => s.snap)!;
  const select = useGameStore((s) => s.select);
  const c = snap.activeCity;
  const info = runtime.renderer?.getVehicleInfo?.(id);
  const v = snap.vehicles.find((x) => x.id === id);
  const kind = v?.kind ?? info?.kind ?? 'car';
  const shipment = info?.shipmentId ? snap.shipments.find((s) => s.id === info.shipmentId) : undefined;
  const driverId = v?.driverCitizenId ?? info?.driverCitizenId;
  const driver = driverId ? c.citizens.find((cit) => cit.id === driverId) : undefined;
  const destId = v?.destinationBuildingId ?? info?.destinationBuildingId;
  const dest = destId ? c.buildings.find((b) => b.id === destId) : undefined;
  const home = v?.homeBuildingId ? c.buildings.find((b) => b.id === v.homeBuildingId) : undefined;
  const passengerIds = v?.passengerIds ?? info?.passengerIds ?? [];
  const passengers = passengerIds
    .map((pid) => c.citizens.find((cit) => cit.id === pid))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const icon = kind === 'truck' ? '🚚' : kind === 'van' ? '🚐' : kind === 'bus' ? '🚌' : '🚗';
  const subtitle =
    kind === 'truck'
      ? 'Truk logistik antarkota'
      : kind === 'van'
        ? 'Van distribusi kota'
        : kind === 'bus'
          ? 'Transportasi umum · Bus Kota'
          : 'Kendaraan pribadi warga';

  return (
    <div className="inspector-body">
      <div className="inspector-head">
        <span className="inspector-icon">{icon}</span>
        <div>
          <div className="inspector-title">{v?.label ?? info?.label ?? 'Kendaraan'}</div>
          <div className="inspector-sub">
            {subtitle}{(v?.plate || info?.plate) ? ` · ${v?.plate ?? info?.plate}` : ''}
          </div>
        </div>
        <Tag tone="accent">{v?.purpose === 'parked' ? 'Parkir' : 'Aktif'}</Tag>
      </div>

      <div className="inspector-section">
        <div className="inspector-section-title">Operasional & Rute</div>
        <div className="kv-row">
          <span>Status</span>
          <strong>{v?.statusLabel ?? info?.statusLabel ?? 'Melaju di rute kota'}</strong>
        </div>
        {driver && (
          <div className="kv-row">
            <span>Pemilik / Pengemudi</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'citizen', id: driver.id })}>
              {driver.name}
            </button>
          </div>
        )}
        {home && (
          <div className="kv-row">
            <span>Garasi / Asal</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: home.id })}>
              {home.name}
            </button>
          </div>
        )}
        {dest && (
          <div className="kv-row">
            <span>Tujuan</span>
            <button type="button" className="link-inline" onClick={() => select({ kind: 'building', id: dest.id })}>
              📍 {dest.name}
            </button>
          </div>
        )}
      </div>

      {kind === 'bus' && (
        <div className="inspector-section">
          <div className="inspector-section-title">Penumpang Bus ({passengers.length})</div>
          {passengers.length === 0 ? (
            <span className="muted">Belum ada penumpang di halte saat ini.</span>
          ) : (
            <div className="inspector-list">
              {passengers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="mini-chip-btn"
                  onClick={() => select({ kind: 'citizen', id: p.id })}
                >
                  {p.name} ({p.purpose === 'work' ? 'Kerja' : p.purpose === 'school' ? 'Sekolah' : 'Kuliah'})
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {shipment && (
        <div className="inspector-section">
          <div className="inspector-section-title">Muatan Logistik</div>
          <div className="kv-row"><span>Barang</span><strong>{PRODUCTS[shipment.productId].icon} {PRODUCTS[shipment.productId].name}</strong></div>
          <div className="kv-row"><span>Jumlah</span><strong>{formatQty(shipment.qty)}</strong></div>
          <div className="kv-row"><span>Rute</span><strong>{snap.cities.find((ct) => ct.id === shipment.from)?.name} → {snap.cities.find((ct) => ct.id === shipment.to)?.name}</strong></div>
        </div>
      )}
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
