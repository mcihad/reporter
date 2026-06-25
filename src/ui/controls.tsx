import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

// --- Button ----------------------------------------------------------------
export function Button({
  children,
  onClick,
  variant = 'default',
  size = 'md',
  disabled,
  title,
  active,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  disabled?: boolean;
  title?: string;
  active?: boolean;
}) {
  return (
    <button
      className={`btn btn-${variant} btn-${size}${active ? ' is-active' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
      type="button"
    >
      {children}
    </button>
  );
}

export function IconButton({
  icon,
  onClick,
  title,
  active,
  disabled,
  size = 16,
  danger,
}: {
  icon: IconName | string;
  onClick?: (e: React.MouseEvent) => void;
  title?: string;
  active?: boolean;
  disabled?: boolean;
  size?: number;
  danger?: boolean;
}) {
  return (
    <button
      className={`icon-btn${active ? ' is-active' : ''}${danger ? ' is-danger' : ''}`}
      onClick={onClick}
      title={title}
      disabled={disabled}
      type="button"
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

// --- Field row -------------------------------------------------------------
export function Field({ label, children, title }: { label: string; children: ReactNode; title?: string }) {
  return (
    <label className="field" title={title}>
      <span className="field-label">{label}</span>
      <div className="field-control">{children}</div>
    </label>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="field-row">{children}</div>;
}

// --- Number input with scrub -----------------------------------------------
export function NumberInput({
  value,
  onChange,
  onCommit,
  step = 1,
  min,
  max,
  suffix,
  precision = 2,
}: {
  value: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  precision?: number;
}) {
  const [text, setText] = useState(() => fmt(value, precision));
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(fmt(value, precision));
  }, [value, precision]);

  const clamp = (v: number) => {
    if (min != null) v = Math.max(min, v);
    if (max != null) v = Math.min(max, v);
    return v;
  };

  const startScrub = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const startVal = value;
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    let moved = false;
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (Math.abs(dx) > 2) moved = true;
      const next = clamp(startVal + Math.round(dx / 2) * step);
      onChange(next);
    };
    const up = () => {
      target.releasePointerCapture(e.pointerId);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (moved) onCommit?.(value);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="num-input">
      <span className="num-scrub" onPointerDown={startScrub} title="Drag to change">
        <Icon name="drag" size={11} />
      </span>
      <input
        className="num-field"
        value={text}
        inputMode="decimal"
        onFocus={() => (focused.current = true)}
        onChange={(e) => {
          setText(e.target.value);
          const n = parseFloat(e.target.value);
          if (!Number.isNaN(n)) onChange(clamp(n));
        }}
        onBlur={() => {
          focused.current = false;
          const n = parseFloat(text);
          const v = Number.isNaN(n) ? value : clamp(n);
          onChange(v);
          onCommit?.(v);
          setText(fmt(v, precision));
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            const v = clamp(value + step * (e.shiftKey ? 10 : 1));
            onChange(v);
            onCommit?.(v);
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            const v = clamp(value - step * (e.shiftKey ? 10 : 1));
            onChange(v);
            onCommit?.(v);
          }
        }}
      />
      {suffix && <span className="num-suffix">{suffix}</span>}
    </div>
  );
}

function fmt(v: number, precision: number): string {
  if (Number.isInteger(v)) return String(v);
  return String(Math.round(v * 10 ** precision) / 10 ** precision);
}

// --- Text input ------------------------------------------------------------
export function TextInput({
  value,
  onChange,
  onCommit,
  placeholder,
  mono,
}: {
  value: string;
  onChange: (v: string) => void;
  onCommit?: (v: string) => void;
  placeholder?: string;
  mono?: boolean;
}) {
  return (
    <input
      className={`text-input${mono ? ' mono' : ''}`}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={(e) => onCommit?.(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

// --- Select ----------------------------------------------------------------
export function Select<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div className="select-wrap">
      <select className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={13} className="select-arrow" />
    </div>
  );
}

// --- Color input -----------------------------------------------------------
export function ColorInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="color-input">
      <span className="color-swatch" style={{ background: value }}>
        <input type="color" value={normalizeColor(value)} onChange={(e) => onChange(e.target.value)} />
      </span>
      <input className="color-text mono" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function normalizeColor(c: string): string {
  if (/^#[0-9a-f]{6}$/i.test(c)) return c;
  if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).split('').map((x) => x + x).join('');
  return '#000000';
}

// --- Checkbox / Toggle -----------------------------------------------------
export function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label className="checkbox">
      <button
        type="button"
        className={`checkbox-box${checked ? ' is-checked' : ''}`}
        onClick={() => onChange(!checked)}
      >
        {checked && <Icon name="check" size={12} strokeWidth={2.4} />}
      </button>
      {label && <span>{label}</span>}
    </label>
  );
}

// --- Segmented control -----------------------------------------------------
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label?: string; icon?: IconName | string; title?: string }>;
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`seg-item${value === o.value ? ' is-active' : ''}`}
          onClick={() => onChange(o.value)}
          title={o.title}
        >
          {o.icon && <Icon name={o.icon} size={15} />}
          {o.label && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

// --- Section ---------------------------------------------------------------
export function Section({
  title,
  children,
  defaultOpen = true,
  right,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  right?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`section${open ? ' is-open' : ''}`}>
      <div className="section-head" onClick={() => setOpen(!open)}>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={13} />
        <span className="section-title">{title}</span>
        {right && <div className="section-right" onClick={(e) => e.stopPropagation()}>{right}</div>}
      </div>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

export function Divider() {
  return <div className="divider" />;
}
