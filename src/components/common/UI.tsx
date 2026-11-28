import type { ReactNode } from 'react';
import { formatMoney, formatChange, clamp } from '../../utils/format';

export function Money({ value, compact = false, className = '' }: { value: number; compact?: boolean; className?: string }) {
  return <span className={`money ${className}`}>{formatMoney(value, compact)}</span>;
}

export function Stat({
  label,
  value,
  sub,
  tone,
  icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  tone?: 'good' | 'bad' | 'accent';
  icon?: string;
}) {
  return (
    <div className={`stat ${tone ?? ''}`}>
      <div className="stat-label">
        {icon && <span className="stat-icon">{icon}</span>}
        {label}
      </div>
      <div className="stat-value">{value}</div>
      {sub !== undefined && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Bar({
  value,
  max = 1,
  label,
  right,
  tone = 'accent',
  height,
}: {
  value: number;
  max?: number;
  label?: ReactNode;
  right?: ReactNode;
  tone?: 'accent' | 'good' | 'bad' | 'muted';
  height?: number;
}) {
  const pct = clamp((value / (max || 1)) * 100, 0, 100);
  return (
    <div className="bar-block">
      {(label || right) && (
        <div className="bar-head">
          <span>{label}</span>
          <span>{right}</span>
        </div>
      )}
      <div className="bar" style={height ? { height } : undefined}>
        <div className={`bar-fill ${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  color = '#f0b64b',
  width = 120,
  height = 32,
  fill = true,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
  fill?: boolean;
}) {
  if (!values.length) return <svg width={width} height={height} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width;
    const y = height - 3 - ((v - min) / span) * (height - 6);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  const id = `spark-${color.replace('#', '')}-${width}-${height}`;
  return (
    <svg width={width} height={height} className="sparkline" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && (
        <polygon
          points={`0,${height} ${pts.join(' ')} ${width},${height}`}
          fill={`url(#${id})`}
        />
      )}
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Change({ value }: { value: number }) {
  const up = value > 0.001;
  const down = value < -0.001;
  return (
    <span className={`change ${up ? 'up' : down ? 'down' : 'flat'}`}>
      {up ? '▲' : down ? '▼' : '•'} {formatChange(value)}
    </span>
  );
}

export function Modal({
  title,
  subtitle,
  onClose,
  children,
  wide,
  className = '',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  onClose?: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
}) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${wide ? 'wide' : ''} ${className}`}>
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <div className="modal-sub">{subtitle}</div>}
          </div>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="Tutup">
              ✕
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty-state">{children}</div>;
}

export function KeyValue({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="kv">
      <span className="kv-label">{label}</span>
      <span className="kv-value">{value}</span>
    </div>
  );
}

export function Tag({ children, tone }: { children: ReactNode; tone?: 'good' | 'bad' | 'accent' | 'muted' }) {
  return <span className={`tag ${tone ?? ''}`}>{children}</span>;
}

export function ProgressCircle({ value, size = 46, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 7) / 2;
  const c = 2 * Math.PI * r;
  const dash = c * clamp(value, 0, 1);
  return (
    <div className="progress-circle" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="4" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${dash} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <div className="progress-circle-label">{label ?? `${Math.round(value * 100)}%`}</div>
    </div>
  );
}
