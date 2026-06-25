import type { CSSProperties, ReactNode } from 'react';
import { Icon, type IconName } from '../ui/Icon';

export function Menu({ children, onClose, style }: { children: ReactNode; onClose: () => void; style?: CSSProperties }) {
  return (
    <>
      <div className="overlay-backdrop" onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div className="menu" style={style}>
        {children}
      </div>
    </>
  );
}

export function MenuItem({
  icon,
  label,
  kbd,
  onClick,
  danger,
}: {
  icon?: IconName | string;
  label: string;
  kbd?: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button className="menu-item" onClick={onClick} style={danger ? { color: 'var(--danger)' } : undefined}>
      {icon && <Icon name={icon} size={15} />}
      <span>{label}</span>
      {kbd && <span className="kbd">{kbd}</span>}
    </button>
  );
}

export function MenuSep() {
  return <div className="menu-sep" />;
}
