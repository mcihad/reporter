import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { UNITS } from '../model/units';
import { useStore } from '../store';
import { Canvas } from './Canvas';
import { Ruler } from './Rulers';

export function Center() {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const setZoom = useStore((s) => s.setZoom);
  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];

  const scrollRef = useRef<HTMLDivElement>(null);
  const [origin, setOrigin] = useState({ x: 40, y: 40 });
  const [size, setSize] = useState({ w: 0, h: 0 });

  const measure = useCallback(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const sr = scroll.getBoundingClientRect();
    setSize({ w: sr.width, h: sr.height });
    const pageEl = scroll.querySelector('.page-wrap') as HTMLElement | null;
    if (pageEl) {
      const pr = pageEl.getBoundingClientRect();
      setOrigin({ x: pr.left - sr.left, y: pr.top - sr.top });
    }
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, designer.zoom, designer.activePageId, page.bands]);

  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    const ro = new ResizeObserver(measure);
    ro.observe(scroll);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [measure]);

  // Ctrl/Cmd + wheel to zoom.
  const onWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(designer.zoom * (e.deltaY < 0 ? 1.08 : 0.926));
    }
  };

  return (
    <div className="center">
      <div className="ruler-corner">{UNITS[designer.unit].label}</div>
      <div className="ruler ruler-h">
        <Ruler orientation="h" length={size.w} origin={origin.x} scale={designer.zoom} unit={designer.unit} />
      </div>
      <div className="ruler ruler-v">
        <Ruler orientation="v" length={size.h} origin={origin.y} scale={designer.zoom} unit={designer.unit} />
      </div>
      <div className="canvas-scroll" ref={scrollRef} onScroll={measure} onWheel={onWheel}>
        <div className="canvas-stage">
          <Canvas page={page} />
        </div>
      </div>
    </div>
  );
}
