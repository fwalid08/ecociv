import { useMemo } from 'react';
import { useGameStore } from '../../store/gameStore';
import { Bar, Stat, Tag } from '../common/UI';
import { formatMoney } from '../../utils/format';

const ACTIVITY_LABEL: Record<string, string> = {
  home: 'Di rumah',
  travelling: 'Bepergian',
  working: 'Bekerja',
  shopping: 'Berbelanja',
  idle: 'Senggang',
};

export function PopulationPanel() {
  const snap = useGameStore((s) => s.snap);
  const select = useGameStore((s) => s.select);
  const c = snap?.activeCity;
  const buildingsById = useMemo(() => {
    const map = new Map<string, string>();
    if (c) for (const b of c.buildings) map.set(b.id, b.name);
    return map;
  }, [c]);
  if (!snap || !c) return null;

  const adults = c.citizens.filter((x) => x.age >= 18);
  const employed = c.citizens.filter((x) => x.jobId).length;
  const avgHappiness = c.citizens.length
    ? c.citizens.reduce((sum, x) => sum + x.happiness, 0) / c.citizens.length
    : 0;

  return (
    <div className="panel-stack">
      <div className="stat-grid">
        <Stat label="Populasi" value={c.population} sub={`${adults.length} dewasa`} />
        <Stat label="Bekerja" value={employed} sub={`${Math.round(c.employment * 100)}% angkatan kerja`} tone="good" />
        <Stat label="Pengangguran" value={`${Math.round(c.unemployment * 100)}%`} tone={c.unemployment > 0.2 ? 'bad' : undefined} />
        <Stat label="Rata-rata bahagia" value={Math.round(avgHappiness)} sub={`kepuasan kota ${Math.round(c.satisfaction)}%`} />
      </div>

      <div className="panel-block">
        <div className="block-title">Pemenuhan kebutuhan</div>
        <Bar label="Pangan" value={c.foodSatisfaction} right={`${Math.round(c.foodSatisfaction * 100)}%`} tone={c.foodSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Barang konsumsi" value={c.goodsSatisfaction} right={`${Math.round(c.goodsSatisfaction * 100)}%`} tone={c.goodsSatisfaction > 0.7 ? 'good' : 'bad'} />
        <Bar label="Hunian" value={c.housingCapacity ? Math.min(1, c.population / c.housingCapacity) : 0} right={`${c.population}/${c.housingCapacity}`} tone="muted" />
        <p className="hint">
          Warga membutuhkan makanan, hunian, dan barang konsumsi. Jika kebutuhan tidak terpenuhi, mereka
          akan pindah dan kota kehilangan tenaga kerja.
        </p>
      </div>

      <div className="panel-block">
        <div className="block-title">Daftar warga <span className="block-title-sub">{c.citizens.length} orang</span></div>
        <div className="citizen-list">
          <div className="citizen-row head">
            <span>Nama</span>
            <span>Usia</span>
            <span>Pekerjaan</span>
            <span>Aktivitas</span>
            <span>Bahagia</span>
          </div>
          {c.citizens.map((cit) => {
            const job = cit.jobId ? buildingsById.get(cit.jobId) : null;
            return (
              <button
                key={cit.id}
                className="citizen-row"
                onClick={() => select({ kind: 'citizen', id: cit.id })}
                title={`${formatMoney(cit.money)} · upah ${formatMoney(cit.wage)}/hari`}
              >
                <span className="cit-name">
                  {cit.name}
                  {cit.homeId === null && <Tag tone="bad">tanpa hunian</Tag>}
                </span>
                <span>{cit.age}</span>
                <span className={job ? '' : 'muted'}>{job ?? 'Pengangguran'}</span>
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
