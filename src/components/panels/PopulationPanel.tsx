import { useMemo, useState } from 'react';
import { useGameStore } from '../../store/gameStore';
import { BUILDINGS } from '../../game/data/buildings';
import { Bar, Stat, Tag } from '../common/UI';
import { formatAge, formatMoney } from '../../utils/format';

const ACTIVITY_LABEL: Record<string, string> = {
  home: 'Di rumah',
  travelling: 'Perjalanan',
  working: 'Bekerja',
  shopping: 'Belanja',
  idle: 'Senggang',
  school: 'Sekolah',
  college: 'Kuliah',
  playing: 'Bermain',
  leisure: 'Santai',
  vacation: 'Liburan',
  reporting: 'Lapor Pemda',
};

type CitizenFilter = 'all' | 'workers' | 'students' | 'unemployed' | 'homeless' | 'cars';

export function PopulationPanel() {
  const snap = useGameStore((s) => s.snap);
  const select = useGameStore((s) => s.select);
  const applyJob = useGameStore((s) => s.applyJob);
  const leaveJob = useGameStore((s) => s.leaveJob);
  const setCity = useGameStore((s) => s.setCity);
  const [filter, setFilter] = useState<CitizenFilter>('all');
  const c = snap?.activeCity;

  const buildingsById = useMemo(() => {
    const map = new Map<string, string>();
    if (c) for (const b of c.buildings) map.set(b.id, b.name);
    return map;
  }, [c]);

  if (!snap || !c) return null;

  const pc = snap.playerCitizen;
  const pcHomeCity = pc && pc.cityId !== snap.activeCityId ? snap.cities.find((x) => x.id === pc.cityId) : null;
  const pcJobBuilding = pc?.jobId ? c.buildings.find((b) => b.id === pc.jobId) : null;

  const stages = {
    baby: c.citizens.filter((x) => x.lifeStage === 'baby').length,
    child: c.citizens.filter((x) => x.lifeStage === 'child').length,
    teen: c.citizens.filter((x) => x.lifeStage === 'teen').length,
    adult: c.citizens.filter((x) => x.lifeStage === 'adult').length,
    elder: c.citizens.filter((x) => x.lifeStage === 'elder').length,
  };
  const employed = c.citizens.filter((x) => x.jobId).length;
  const married = c.citizens.filter((x) => x.maritalStatus === 'married').length;
  const cityHouseholds = Object.values(snap.households).filter((h) => h.cityId === c.id).length;
  const privateCars = snap.vehicles.filter((v) => v.kind === 'car').length;
  const avgHappiness = c.citizens.length
    ? c.citizens.reduce((sum, x) => sum + x.happiness, 0) / c.citizens.length
    : 0;

  const vacancies = c.buildings
    .filter((b) => b.progress >= 1 && BUILDINGS[b.type].jobs > b.workers.length)
    .slice(0, 6);

  const filtered = c.citizens.filter((cit) => {
    if (filter === 'workers') return Boolean(cit.jobId);
    if (filter === 'students') return cit.student;
    if (filter === 'unemployed') return !cit.jobId && !cit.student && !cit.retired && cit.age >= 18;
    if (filter === 'homeless') return cit.homeId === null;
    if (filter === 'cars') return Boolean(cit.vehicleId);
    return true;
  });

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="Populasi" value={c.population} sub={`${cityHouseholds} keluarga · ${Math.floor(married / 2)} pasutri`} />
        <Stat label="Bekerja" value={employed} sub={`${Math.round(c.employment * 100)}% angkatan kerja`} tone="good" />
        <Stat label="Pengangguran" value={`${Math.round(c.unemployment * 100)}%`} tone={c.unemployment > 0.2 ? 'bad' : undefined} />
        <Stat label="Rata-rata bahagia" value={Math.round(avgHappiness)} sub={`${privateCars} mobil · +${c.birthsToday} lahir`} />
      </div>

      <div className="stage-pills">
        <span>👶 Bayi {stages.baby}</span>
        <span>🧒 Anak {stages.child}</span>
        <span>🧑 Remaja {stages.teen}</span>
        <span>👨 Dewasa {stages.adult}</span>
        <span>👴 Lansia {stages.elder}</span>
      </div>

      {snap.player.mode === 'entrepreneur' && pc && (
        <div className="panel-block">
          <div className="block-title">
            <span>⭐ Karakter Anda · {pc.name}</span>
            <button
              type="button"
              className="link-inline"
              onClick={() => {
                if (pc.cityId !== snap.activeCityId) setCity(pc.cityId);
                select({ kind: 'citizen', id: pc.id });
              }}
            >
              Lihat profil
            </button>
          </div>
          {pcHomeCity ? (
            <p className="hint">
              Karakter Anda berdomisili di <strong>{pcHomeCity.name}</strong>. Pindah ke kota tersebut untuk melamar kerja lokal.
            </p>
          ) : (
            <>
              <div className="kv-row">
                <span>Pekerjaan saat ini</span>
                <strong>{pcJobBuilding ? `${pcJobBuilding.name} (${formatMoney(pc.wage)}/hari)` : 'Belum bekerja'}</strong>
              </div>
              {pcJobBuilding && (
                <button className="btn small" onClick={leaveJob}>Berhenti Kerja</button>
              )}
              {!snap.player.companyId && (
                <p className="hint">
                  Lamar pekerjaan dulu untuk mengumpulkan tabungan hingga <strong>$3.500</strong> sebelum mendirikan usaha pertama.
                </p>
              )}
              <div className="block-title">
                <span>Lowongan kerja di {c.name}</span>
                <span className="block-title-sub">{vacancies.length} tempat terbuka</span>
              </div>
              {vacancies.length === 0 ? (
                <p className="hint">Belum ada lowongan kerja kosong di kota ini.</p>
              ) : (
                <div className="vacancy-list">
                  {vacancies.map((b) => {
                    const def = BUILDINGS[b.type];
                    const isHere = pc.jobId === b.id;
                    return (
                      <div className="vacancy-row" key={b.id}>
                        <div>
                          <div className="vacancy-title">{def.icon} {b.name}</div>
                          <div className="vacancy-sub">Terisi {b.workers.length}/{def.jobs}</div>
                        </div>
                        <button
                          className={`btn small ${isHere ? '' : 'primary'}`}
                          disabled={isHere}
                          onClick={() => applyJob(b.id)}
                        >
                          {isHere ? 'Aktif' : 'Lamar'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="panel-block">
        <div className="block-title">Pemenuhan kebutuhan</div>
        <Bar label="Pangan" value={c.foodSatisfaction} right={`${Math.round(c.foodSatisfaction * 100)}%`} tone={c.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Barang konsumsi" value={c.goodsSatisfaction} right={`${Math.round(c.goodsSatisfaction * 100)}%`} tone={c.goodsSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Hunian" value={c.housingCapacity ? Math.min(1, c.population / c.housingCapacity) : 0} right={`${c.population}/${c.housingCapacity}`} tone="muted" />
        <p className="hint">
          Warga tumbuh dari bayi hingga lansia, menikah, membangun keluarga, dan melapor ke Kantor Pemerintah bila kebutuhan tidak terpenuhi.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Daftar warga <span className="block-title-sub">{filtered.length}/{c.citizens.length} orang</span></div>
        <div className="filter-row">
          {(
            [
              ['all', 'Semua'],
              ['workers', 'Pekerja'],
              ['students', 'Pelajar'],
              ['unemployed', 'Menganggur'],
              ['homeless', 'Tanpa Hunian'],
              ['cars', 'Pemilik Mobil'],
            ] as Array<[CitizenFilter, string]>
          ).map(([k, label]) => (
            <button
              key={k}
              className={`filter-btn ${filter === k ? 'active' : ''}`}
              onClick={() => setFilter(k)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="citizen-list">
          <div className="citizen-row head">
            <span>Nama</span>
            <span>Usia</span>
            <span>Pekerjaan</span>
            <span>Aktivitas</span>
            <span>Bahagia</span>
          </div>
          {filtered.map((cit) => {
            const job = cit.jobId ? buildingsById.get(cit.jobId) : null;
            return (
              <button
                key={cit.id}
                className="citizen-row"
                onClick={() => select({ kind: 'citizen', id: cit.id })}
                title={`${cit.nasab} · ${cit.idVerified ? `KTP: ${cit.idNumber}` : 'Belum punya KTP'} · ${formatMoney(cit.money)} · ${cit.travelReason}`}
              >
                <span className="cit-name">
                  {cit.isPlayerCharacter && '⭐ '}
                  {cit.name}
                  {cit.homeId === null && <Tag tone="bad">tanpa hunian</Tag>}
                  {!cit.idVerified && cit.age >= 17 && <Tag tone="accent">belum KTP</Tag>}
                </span>
                <span>{formatAge(cit.age, false)}</span>
                <span className={job ? '' : 'muted'}>
                  {job ?? (cit.student ? 'Pelajar' : cit.retired ? 'Pensiun' : cit.age < 6 ? 'Balita' : 'Pengangguran')}
                </span>
                <span className="muted">{ACTIVITY_LABEL[cit.activity] ?? cit.activity}</span>
                <span className={`happiness ${cit.happiness > 62 ? 'good' : cit.happiness > 40 ? '' : 'bad'}`}>
                  {Math.round(cit.happiness)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
