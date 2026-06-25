import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

/** A centered modal dialog rendered in a portal, with backdrop + Esc to close. */
export function Dialog({
  title,
  icon,
  onClose,
  children,
  footer,
  width = 920,
  height,
}: {
  title: string;
  icon?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  height?: number;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div className="dialog-overlay" onPointerDown={onClose}>
      <div
        className="dialog"
        style={{ width, height, maxWidth: '94vw', maxHeight: '92vh' }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="dialog-head">
          {icon && <span className="dialog-icon"><Icon name={icon} size={17} /></span>}
          <span className="dialog-title">{title}</span>
          <button className="icon-btn" onClick={onClose} title="Close (Esc)">
            <Icon name="close" size={17} />
          </button>
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
