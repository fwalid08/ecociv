import { useGameStore } from '../../store/gameStore';

export function Toasts() {
  const toast = useGameStore((s) => s.toast);
  if (!toast) return null;
  return (
    <div className={`toast ${toast.kind}`} key={toast.id}>
      <span className="toast-dot" />
      {toast.text}
    </div>
  );
}
