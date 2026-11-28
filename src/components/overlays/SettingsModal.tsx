import { useGameStore } from '../../store/gameStore';
import { Modal } from '../common/UI';

export function SettingsModal() {
  const snap = useGameStore((s) => s.snap);
  const setShowSettings = useGameStore((s) => s.setShowSettings);
  const setShadows = useGameStore((s) => s.setShadows);
  const setCameraSpeed = useGameStore((s) => s.setCameraSpeed);
  const quitToMenu = useGameStore((s) => s.quitToMenu);
  if (!snap) return null;
  return (
    <Modal title="Pengaturan" subtitle="Sesuaikan tampilan dan kontrol permainan." onClose={() => setShowSettings(false)}>
      <div className="setting-row">
        <div>
          <div className="setting-title">Bayangan dinamis</div>
          <div className="setting-sub">Matikan untuk performa lebih tinggi pada perangkat lemah.</div>
        </div>
        <button
          className={`switch ${snap.settings.shadows ? 'on' : ''}`}
          onClick={() => setShadows(!snap.settings.shadows)}
          aria-label="Bayangan"
        >
          <span />
        </button>
      </div>

      <div className="setting-row column">
        <div>
          <div className="setting-title">Kecepatan kamera</div>
          <div className="setting-sub">Kecepatan pan dengan WASD dan tombol panah.</div>
        </div>
        <input
          className="range"
          type="range"
          min={50}
          max={200}
          step={10}
          value={Math.round(snap.settings.cameraSpeed * 100)}
          onChange={(e) => setCameraSpeed(Number(e.target.value) / 100)}
        />
      </div>

      <div className="setting-row column">
        <div className="setting-title">Kontrol</div>
        <div className="controls-grid">
          <span><b>Seret kiri</b> orbit kamera</span>
          <span><b>Seret kanan</b> geser kamera</span>
          <span><b>Roda mouse</b> zoom</span>
          <span><b>WASD / panah</b> gerak kamera</span>
          <span><b>Spasi</b> jeda / lanjut</span>
          <span><b>1–4</b> kecepatan simulasi</span>
          <span><b>M</b> peta dunia</span>
          <span><b>Esc</b> batal / tutup</span>
        </div>
      </div>

      <div className="setting-danger">
        <div>
          <div className="setting-title">Kembali ke menu</div>
          <div className="setting-sub">Autosave tetap tersimpan dan bisa dimuat kembali.</div>
        </div>
        <button className="btn" onClick={() => { setShowSettings(false); quitToMenu(); }}>
          Ke menu utama
        </button>
      </div>
      <p className="hint">ECOCIV MVP · build 1.0 · React + Three.js</p>
    </Modal>
  );
}
