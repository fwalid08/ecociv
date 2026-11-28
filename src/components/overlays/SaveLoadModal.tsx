import { useGameStore } from '../../store/gameStore';
import { Modal } from '../common/UI';
import type { SaveSlot } from '../../services/SaveService';
import { formatMoney } from '../../utils/format';

const SLOTS: Array<{ id: SaveSlot; label: string; desc: string }> = [
  { id: 'manual1', label: 'Slot 1', desc: 'Simpanan manual' },
  { id: 'manual2', label: 'Slot 2', desc: 'Simpanan manual' },
  { id: 'manual3', label: 'Slot 3', desc: 'Simpanan manual' },
  { id: 'auto', label: 'Autosave', desc: 'Otomatis setiap pergantian hari' },
];

export function SaveLoadModal() {
  const snap = useGameStore((s) => s.snap);
  const saves = useGameStore((s) => s.saves);
  const setShowSaveLoad = useGameStore((s) => s.setShowSaveLoad);
  const saveSlot = useGameStore((s) => s.saveSlot);
  const loadSlot = useGameStore((s) => s.loadSlot);
  if (!snap) return null;

  return (
    <Modal
      title="Simpan & Muat"
      subtitle="Data tersimpan di LocalStorage browser ini."
      onClose={() => setShowSaveLoad(false)}
    >
      <div className="save-current">
        <div>
          <span className="eyebrow">Permainan saat ini</span>
          <div className="save-current-title">
            Hari {snap.day} · {snap.activeCity.name}
          </div>
          <div className="save-current-sub">
            {snap.activeCity.population} warga di kota ini · kas {formatMoney(snap.player.cash)}
          </div>
        </div>
        <button className="btn primary" onClick={() => saveSlot('manual1')}>
          Simpan ke Slot 1
        </button>
      </div>

      <div className="save-list">
        {SLOTS.map((slot) => {
          const meta = saves.find((s) => s.slot === slot.id);
          return (
            <div className={`save-row ${meta ? 'filled' : ''}`} key={slot.id}>
              <div className="save-info">
                <div className="save-name">{slot.label} <span className="muted">· {slot.desc}</span></div>
                {meta ? (
                  <div className="save-meta">
                    Hari {meta.gameDay} · {meta.city} · {meta.population} warga · {formatMoney(meta.cash)} ·{' '}
                    {new Date(meta.savedAt).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}
                  </div>
                ) : (
                  <div className="save-meta muted">Kosong</div>
                )}
              </div>
              <div className="save-actions">
                {slot.id !== 'auto' && (
                  <button className="btn small" onClick={() => saveSlot(slot.id)}>
                    Simpan
                  </button>
                )}
                <button className="btn small primary" disabled={!meta} onClick={() => loadSlot(slot.id)}>
                  Muat
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <p className="hint">
        Muat permainan akan mengganti kondisi dunia saat ini. Autosave ditulis setiap pergantian hari
        sehingga progres tidak hilang saat halaman di-refresh.
      </p>
    </Modal>
  );
}
