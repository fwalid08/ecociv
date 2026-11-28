import { useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { CITY_ZONES } from '../../game/world/grid';
import type { ComplaintKind, PermitKind } from '../../game/types';
import { Bar, Stat, Tag } from '../common/UI';
import { formatMoney } from '../../utils/format';

const COMPLAINT_META: Record<ComplaintKind, { icon: string; label: string }> = {
  food: { icon: '🍞', label: 'Pangan' },
  goods: { icon: '📦', label: 'Barang' },
  housing: { icon: '🏠', label: 'Hunian' },
  jobs: { icon: '💼', label: 'Pekerjaan' },
  school: { icon: '🎓', label: 'Sekolah' },
  safety: { icon: '🛡', label: 'Layanan' },
};

const PERMIT_META: Record<PermitKind, { icon: string; label: string }> = {
  building: { icon: '🏗', label: 'IMB Bangunan' },
  business: { icon: '🏢', label: 'Izin Usaha' },
  identity: { icon: '🪪', label: 'Identitas KTP' },
  residence: { icon: '🏡', label: 'Izin Tinggal' },
};

export function GovernmentPanel() {
  const snap = useGameStore((s) => s.snap);
  const tax = useGameStore((s) => s.tax);
  const subsidize = useGameStore((s) => s.subsidize);
  const infrastructure = useGameStore((s) => s.infrastructure);
  const handleComplaint = useGameStore((s) => s.handleComplaint);
  const handleAllComplaints = useGameStore((s) => s.handleAllComplaints);
  const openSocialHousingTender = useGameStore((s) => s.openSocialHousingTender);
  const createHousingTenderFor = useGameStore((s) => s.createHousingTenderFor);
  const submitComplaint = useGameStore((s) => s.submitComplaint);
  const updatePolicy = useGameStore((s) => s.updatePolicy);
  const toggleRestrictedZone = useGameStore((s) => s.toggleRestrictedZone);
  const decidePermit = useGameStore((s) => s.decidePermit);
  const select = useGameStore((s) => s.select);
  const [cmpKind, setCmpKind] = useState<ComplaintKind>('housing');
  const [cmpText, setCmpText] = useState('');
  const [permitFilter, setPermitFilter] = useState<'all' | PermitKind>('all');

  if (!snap) return null;
  const c = snap.activeCity;
  const isGov = snap.player.mode === 'government';
  const govBuildings = c.buildings.filter((b) => b.type === 'government');
  const monthlyTax = c.taxIncomeToday * 30;
  const monthlyCost = c.taxExpenseToday * 30;
  const openComplaints = c.complaints.filter((cmp) => cmp.status === 'open');
  const homelessHouseholds = Object.values(snap.households).filter((h) => h.cityId === c.id && !h.homeId);
  const visiblePermits = c.permits.filter((p) => permitFilter === 'all' || p.kind === permitFilter);

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="Kas kota" value={formatMoney(c.budget, true)} tone={c.budget < 0 ? 'bad' : 'accent'} sub={c.budget < 0 ? 'defisit' : 'surplus'} />
        <Stat label="Pajak hari ini" value={formatMoney(c.taxIncomeToday, true)} tone="good" sub={`±${formatMoney(monthlyTax, true)}/bulan`} />
        <Stat label="Belanja layanan" value={formatMoney(c.taxExpenseToday, true)} sub={`±${formatMoney(monthlyCost, true)}/bulan`} />
        <Stat label="Izin menunggu" value={c.pendingPermits} tone={c.pendingPermits > 0 ? 'accent' : 'good'} sub={`${openComplaints.length} aduan · ${govBuildings.length} Pemda`} />
      </div>

      {!isGov && (
        <div className="notice-card">
          <strong>🏛 Pemerintah Kota ({c.name})</strong>
          <p>
            Kebijakan izin, zonasi wilayah, pajak, dan anggaran dijalankan Wali Kota. Sebagai warga/pengusaha,
            Anda dapat mengirim laporan keluhan atau mengambil tender perumahan pemerintah di panel Usaha.
          </p>
          {snap.playerCitizen && snap.playerCitizen.cityId === c.id && (
            <div className="complaint-form">
              <select className="select" value={cmpKind} onChange={(e) => setCmpKind(e.target.value as ComplaintKind)}>
                <option value="housing">🏠 Hunian</option>
                <option value="food">🍞 Pangan</option>
                <option value="goods">📦 Barang</option>
                <option value="jobs">💼 Lowongan Kerja</option>
                <option value="school">🎓 Pendidikan</option>
                <option value="safety">🛡 Layanan Kota</option>
              </select>
              <input
                className="input"
                placeholder="Tulis aspirasi / keluhan ke Pemda..."
                value={cmpText}
                onChange={(e) => setCmpText(e.target.value)}
              />
              <button
                className="btn small primary"
                onClick={() => {
                  submitComplaint(cmpKind, cmpText);
                  setCmpText('');
                }}
              >
                Kirim Laporan
              </button>
            </div>
          )}
        </div>
      )}

      <div className="panel-block">
        <div className="block-title">
          <span>📋 Loket Perizinan &amp; Kependudukan</span>
          <Tag tone={c.pendingPermits > 0 ? 'accent' : 'good'}>
            {c.pendingPermits} menunggu
          </Tag>
        </div>
        <div className="filter-row">
          {(
            [
              ['all', 'Semua'],
              ['building', 'Bangunan'],
              ['business', 'Usaha'],
              ['identity', 'Identitas'],
              ['residence', 'Tinggal'],
            ] as Array<['all' | PermitKind, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`filter-btn ${permitFilter === k ? 'active' : ''}`}
              onClick={() => setPermitFilter(k)}
            >
              {label}
            </button>
          ))}
        </div>
        {visiblePermits.length === 0 ? (
          <div className="empty-state">Belum ada permohonan izin pada kategori ini.</div>
        ) : (
          <div className="program-list">
            {visiblePermits.slice(0, 10).map((p) => {
              const meta = PERMIT_META[p.kind];
              const citizen = p.applicantId ? c.citizens.find((x) => x.id === p.applicantId) : null;
              return (
                <div className="permit-card" key={p.id}>
                  <div className="program-head">
                    <span>{meta.icon} {p.title}</span>
                    <Tag tone={p.status === 'pending' ? 'accent' : p.status === 'approved' ? 'good' : 'bad'}>
                      {p.status === 'pending' ? 'menunggu' : p.status === 'approved' ? 'diizinkan' : 'ditolak'}
                    </Tag>
                  </div>
                  <p>{p.detail}</p>
                  <div className="complaint-foot">
                    {citizen ? (
                      <button type="button" className="link-inline" onClick={() => select({ kind: 'citizen', id: citizen.id })}>
                        Pemohon: {p.applicantName} · Hari {p.day}
                      </button>
                    ) : (
                      <span className="muted">Pemohon: {p.applicantName} · Hari {p.day}</span>
                    )}
                    {isGov && p.status === 'pending' && (
                      <div className="permit-actions">
                        <button
                          type="button"
                          className="btn small primary"
                          aria-label={`Izinkan ${p.title}`}
                          onClick={() => decidePermit(p.id, 'approve')}
                        >
                          Izinkan
                        </button>
                        <button
                          type="button"
                          className="btn small"
                          aria-label={`Tolak ${p.title}`}
                          onClick={() => decidePermit(p.id, 'reject')}
                        >
                          Tolak
                        </button>
                      </div>
                    )}
                  </div>
                  {p.decisionNote && p.status !== 'pending' && (
                    <div className="muted">{p.decisionNote}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel-block">
        <div className="block-title">
          <span>📜 Kebijakan Kota &amp; Zonasi Tata Ruang</span>
          <span className="block-title-sub">{isGov ? 'Wewenang Wali Kota' : 'Hanya Wali Kota'}</span>
        </div>
        <div className="policy-grid">
          <div className="policy-row">
            <span>Izin Mendirikan Bangunan (IMB)</span>
            <div className="policy-toggle-group">
              <button
                type="button"
                className={`filter-btn ${c.policies.buildingPermit === 'auto' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ buildingPermit: 'auto' })}
              >
                Otomatis
              </button>
              <button
                type="button"
                className={`filter-btn ${c.policies.buildingPermit === 'review' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ buildingPermit: 'review' })}
              >
                Wajib Izin IMB
              </button>
            </div>
          </div>
          <div className="policy-row">
            <span>Izin Buka Usaha Baru</span>
            <div className="policy-toggle-group">
              <button
                type="button"
                className={`filter-btn ${c.policies.businessPermit === 'auto' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ businessPermit: 'auto' })}
              >
                Otomatis
              </button>
              <button
                type="button"
                className={`filter-btn ${c.policies.businessPermit === 'review' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ businessPermit: 'review' })}
              >
                Wajib Izin Usaha
              </button>
            </div>
          </div>
          <div className="policy-row">
            <span>Penerbitan Identitas (KTP)</span>
            <div className="policy-toggle-group">
              <button
                type="button"
                className={`filter-btn ${c.policies.identityPolicy === 'auto' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ identityPolicy: 'auto' })}
              >
                Otomatis
              </button>
              <button
                type="button"
                className={`filter-btn ${c.policies.identityPolicy === 'review' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ identityPolicy: 'review' })}
              >
                Wajib Verifikasi
              </button>
            </div>
          </div>
          <div className="policy-row">
            <span>Izin Tinggal Warga Baru</span>
            <div className="policy-toggle-group">
              <button
                type="button"
                className={`filter-btn ${c.policies.immigrationPolicy === 'open' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ immigrationPolicy: 'open' })}
              >
                Terbuka
              </button>
              <button
                type="button"
                className={`filter-btn ${c.policies.immigrationPolicy === 'review' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ immigrationPolicy: 'review' })}
              >
                Seleksi Izin
              </button>
              <button
                type="button"
                className={`filter-btn ${c.policies.immigrationPolicy === 'closed' ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ immigrationPolicy: 'closed' })}
              >
                Tutup Pendatang
              </button>
            </div>
          </div>
          <div className="policy-row">
            <span>Industri Berat Dekat Hunian</span>
            <div className="policy-toggle-group">
              <button
                type="button"
                className={`filter-btn ${c.policies.allowIndustrialNearHomes ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ allowIndustrialNearHomes: true })}
              >
                Diizinkan
              </button>
              <button
                type="button"
                className={`filter-btn ${!c.policies.allowIndustrialNearHomes ? 'active' : ''}`}
                disabled={!isGov}
                onClick={() => updatePolicy({ allowIndustrialNearHomes: false })}
              >
                Dilarang
              </button>
            </div>
          </div>
        </div>

        <div className="block-title">
          <span>Wilayah Terlarang Bangun (Zonasi)</span>
          <span className="block-title-sub">{c.policies.restrictedZones.length} zona terkunci</span>
        </div>
        <div className="zone-grid">
          {CITY_ZONES.map((z) => {
            const restricted = c.policies.restrictedZones.includes(z.id);
            return (
              <button
                key={z.id}
                type="button"
                disabled={!isGov}
                className={`zone-chip ${restricted ? 'restricted' : ''}`}
                onClick={() => toggleRestrictedZone(z.id)}
              >
                <span>{z.label}</span>
                <strong>{restricted ? 'Dilarang' : 'Bebas'}</strong>
              </button>
            );
          })}
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">
          <span>🛣 Infrastruktur Jalan Kota</span>
          <span className="block-title-sub">Peta #{c.layoutSeed}</span>
        </div>
        <div className="road-summary-grid">
          <div className="road-summary-item"><span>Jalan Tanah</span><strong>{c.roadCounts.dirt} ruas</strong></div>
          <div className="road-summary-item"><span>Jalan Aspal</span><strong>{c.roadCounts.asphalt} ruas</strong></div>
          <div className="road-summary-item"><span>Rute Truk Kontainer</span><strong>{c.roadCounts.freight} koridor</strong></div>
          <div className="road-summary-item"><span>Jalan Layang</span><strong>{c.roadCounts.overpass} viaduk</strong></div>
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">
          <span>📣 Pengaduan warga ke Kantor Pemerintah</span>
          {isGov && openComplaints.length > 0 && (
            <button className="btn small primary" onClick={handleAllComplaints}>
              Akomodasi Semua ({openComplaints.length})
            </button>
          )}
        </div>
        {c.complaints.length === 0 ? (
          <div className="empty-state">Belum ada pengaduan warga yang masuk.</div>
        ) : (
          <div className="program-list">
            {c.complaints.slice(0, 8).map((cmp) => {
              const cit = c.citizens.find((x) => x.id === cmp.citizenId);
              const meta = COMPLAINT_META[cmp.kind] ?? COMPLAINT_META.safety;
              return (
                <div className="complaint-card" key={cmp.id}>
                  <div className="program-head">
                    <span>{meta.icon} {meta.label} · Hari {cmp.day}</span>
                    <Tag tone={cmp.status === 'open' ? 'bad' : 'good'}>
                      {cmp.status === 'open' ? 'terbuka' : 'diakomodasi'}
                    </Tag>
                  </div>
                  <p>{cmp.text}</p>
                  <div className="complaint-foot">
                    {cit ? (
                      <button type="button" className="link-inline" onClick={() => select({ kind: 'citizen', id: cit.id })}>
                        Pelapor: {cit.name}
                      </button>
                    ) : (
                      <span className="muted">Pelapor warga kota</span>
                    )}
                    {isGov && cmp.status === 'open' && (
                      <button className="btn small primary" onClick={() => handleComplaint(cmp.id)}>
                        Akomodasi
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="panel-block">
        <div className="block-title">
          <span>🏘 Keluarga tanpa rumah &amp; Tender Kontraktor</span>
          <span className="block-title-sub">{homelessHouseholds.length} keluarga</span>
        </div>
        {isGov && (
          <button
            className="btn small primary full"
            disabled={homelessHouseholds.length === 0}
            onClick={openSocialHousingTender}
          >
            Buka Tender Rumah Subsidi untuk Mitra Kontraktor
          </button>
        )}
        {homelessHouseholds.length > 0 && (
          <div className="vacancy-list">
            {homelessHouseholds.slice(0, 5).map((hh) => (
              <div className="vacancy-row" key={hh.id}>
                <div>
                  <div className="vacancy-title">Keluarga {hh.familyName}</div>
                  <div className="vacancy-sub">{hh.memberIds.length} anggota · Tabungan {formatMoney(hh.savings)}</div>
                </div>
                {isGov && (
                  <button className="btn small" onClick={() => createHousingTenderFor(hh.id)}>
                    Tender ($14k)
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="kv-row"><span>Rumah dijual di pasar</span><strong>{c.housingListings.length} unit</strong></div>
        <div className="kv-row"><span>Tender kontraktor aktif/terbuka</span><strong>{c.contracts.filter((x) => x.status !== 'done').length} kontrak</strong></div>
      </div>

      <div className="panel-block">
        <div className="block-title">Kebijakan pajak {isGov ? '' : '(hanya Wali Kota)'}</div>
        <label className="slider-label">
          <span>Pajak penduduk</span>
          <strong>{Math.round(c.taxRateResidential * 100)}%</strong>
        </label>
        <input
          className="range"
          type="range"
          min={0}
          max={30}
          disabled={!isGov}
          value={Math.round(c.taxRateResidential * 100)}
          onChange={(e) => tax('residential', Number(e.target.value) / 100)}
        />
        <label className="slider-label">
          <span>Pajak perusahaan</span>
          <strong>{Math.round(c.taxRateBusiness * 100)}%</strong>
        </label>
        <input
          className="range"
          type="range"
          min={0}
          max={40}
          disabled={!isGov}
          value={Math.round(c.taxRateBusiness * 100)}
          onChange={(e) => tax('business', Number(e.target.value) / 100)}
        />
        <Bar label="Beban pajak warga" value={c.taxRateResidential} max={0.3} tone={c.taxRateResidential > 0.18 ? 'bad' : 'muted'} right={`${Math.round(c.taxRateResidential * 100)}%`} />
        <p className="hint">
          Pajak tinggi menambah anggaran tetapi menurunkan kebahagiaan warga (dan laba bersih
          perusahaan). Pajak rendah meningkatkan konsumsi dan pertumbuhan populasi.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Program kota</div>
        <div className="program-list">
          <div className="program-card">
            <div className="program-head">
              <span>🍞 Subsidi Pangan</span>
              <strong>$25.000</strong>
            </div>
            <p>Impor 70 unit pangan darurat dan naikkan kepuasan pangan kota.</p>
            <button className="btn small full" disabled={!isGov} onClick={subsidize}>
              {isGov ? 'Jalankan program' : 'Wewenang Wali Kota'}
            </button>
          </div>
          <div className="program-card">
            <div className="program-head">
              <span>🛠 Perbaikan Infrastruktur</span>
              <strong>$30.000</strong>
            </div>
            <p>Naikkan kebahagiaan warga secara langsung dan memperbaiki layanan.</p>
            <button className="btn small full" disabled={!isGov} onClick={infrastructure}>
              {isGov ? 'Jalankan program' : 'Wewenang Wali Kota'}
            </button>
          </div>
        </div>
      </div>

      <div className="panel-block">
        <div className="block-title">Kondisi layanan</div>
        <Bar label="Kepuasan warga" value={c.satisfaction / 100} right={`${Math.round(c.satisfaction)}%`} tone={c.satisfaction > 60 ? 'good' : 'bad'} />
        <Bar label="Ketersediaan pangan" value={c.foodSatisfaction} right={`${Math.round(c.foodSatisfaction * 100)}%`} tone={c.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Hunian terpakai" value={c.housingCapacity ? c.population / c.housingCapacity : 0} right={`${c.population}/${c.housingCapacity}`} tone="muted" />
      </div>
    </div>
  );
}

