import { useEffect, useRef } from 'react';
import { fromDots, UNITS, type Unit } from '../model/units';

interface RulerProps {
  orientation: 'h' | 'v';
  /** Pixel length of the ruler track. */
  length: number;
  /** Page origin offset (px) within the ruler track (may be negative when scrolled). */
  origin: number;
  scale: number;
  unit: Unit;
  /** Selected object extent (dots) to highlight, [start,end] page-relative. */
  highlight?: [number, number];
}

export function Ruler({ orientation, length, origin, scale, unit, highlight }: RulerProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const thickness = 22;
    const w = orientation === 'h' ? length : thickness;
    const h = orientation === 'h' ? thickness : length;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    const css = getComputedStyle(canvas);
    const tick = css.getPropertyValue('--ruler-tick').trim() || '#aaa';
    const text = css.getPropertyValue('--ruler-text').trim() || '#888';
    const accent = css.getPropertyValue('--accent').trim() || '#4f6bed';

    ctx.clearRect(0, 0, w, h);

    const info = UNITS[unit];
    const stepDots = fromDots(0, unit); // unused, keep types happy
    void stepDots;
    // pixels between major ticks
    const majorDots = (info.step / fromDots(1, unit)); // dots per major unit-step
    const majorPx = majorDots * scale;
    if (majorPx <= 0 || !isFinite(majorPx)) return;

    const subdiv = unit === 'inch' ? 4 : 5;
    const minorPx = majorPx / subdiv;

    ctx.font = '9px Inter, sans-serif';
    ctx.fillStyle = text;
    ctx.strokeStyle = tick;
    ctx.lineWidth = 1;

    // Highlight selected extent.
    if (highlight) {
      ctx.fillStyle = accent + '33';
      const a = origin + highlight[0] * scale;
      const b = origin + highlight[1] * scale;
      if (orientation === 'h') ctx.fillRect(a, 0, b - a, thickness);
      else ctx.fillRect(0, a, thickness, b - a);
      ctx.fillStyle = text;
    }

    // Draw from origin both directions.
    const drawAt = (px: number, valueIndex: number) => {
      const major = true;
      void major;
      ctx.beginPath();
      if (orientation === 'h') {
        ctx.moveTo(px + 0.5, thickness);
        ctx.lineTo(px + 0.5, thickness - 9);
      } else {
        ctx.moveTo(thickness, px + 0.5);
        ctx.lineTo(thickness - 9, px + 0.5);
      }
      ctx.stroke();
      const label = String(Math.round(valueIndex * info.step));
      if (orientation === 'h') {
        ctx.fillText(label, px + 2, 9);
      } else {
        ctx.save();
        ctx.translate(9, px - 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(label, 0, 0);
        ctx.restore();
      }
    };

    const drawMinor = (px: number) => {
      ctx.beginPath();
      if (orientation === 'h') {
        ctx.moveTo(px + 0.5, thickness);
        ctx.lineTo(px + 0.5, thickness - 4);
      } else {
        ctx.moveTo(thickness, px + 0.5);
        ctx.lineTo(thickness - 4, px + 0.5);
      }
      ctx.stroke();
    };

    const end = orientation === 'h' ? w : h;
    let i = 0;
    // Forward
    for (let px = origin; px <= end; px += majorPx, i++) {
      drawAt(px, i);
      for (let s = 1; s < subdiv; s++) drawMinor(px + s * minorPx);
    }
    // Backward (negative indices, when page origin scrolled into view)
    i = -1;
    for (let px = origin - majorPx; px >= -majorPx; px -= majorPx, i--) {
      drawAt(px, i);
      for (let s = 1; s < subdiv; s++) drawMinor(px + s * minorPx);
    }
  }, [orientation, length, origin, scale, unit, highlight]);

  return <canvas ref={ref} className={`ruler-canvas`} />;
}
