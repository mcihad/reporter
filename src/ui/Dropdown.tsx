import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * A dropdown whose menu is rendered in a portal on <body> with fixed
 * positioning, so it always floats above toolbars regardless of stacking
 * contexts or `overflow` clipping on ancestors.
 */
export function Dropdown({
  trigger,
  children,
  align = 'left',
  minWidth = 190,
}: {
  trigger: (open: boolean) => ReactNode;
  children: (close: () => void) => ReactNode;
  align?: 'left' | 'right';
  minWidth?: number;
}) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 });

  useLayoutEffect(() => {
    if (!open || !anchorRef.current) return;
    const r = anchorRef.current.getBoundingClientRect();
    const left = align === 'right' ? r.right - minWidth : r.left;
    setPos({ left: Math.max(8, Math.min(left, window.innerWidth - minWidth - 8)), top: r.bottom + 5 });
  }, [open, align, minWidth]);

  const close = () => setOpen(false);

  return (
    <div ref={anchorRef} style={{ display: 'inline-flex' }} onClick={() => setOpen((v) => !v)}>
      {trigger(open)}
      {open &&
        createPortal(
          <>
            <div className="overlay-backdrop" onPointerDown={close} onContextMenu={(e) => { e.preventDefault(); close(); }} />
            <div className="menu" style={{ position: 'fixed', left: pos.left, top: pos.top, minWidth }} onClick={(e) => e.stopPropagation()}>
              {children(close)}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
