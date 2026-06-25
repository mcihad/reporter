import { fillToCss } from '../model/style';
import { pt } from '../model/units';
import { fontToCss, wrapText } from '../render/measure';
import { encodeBarcode, is2D } from '../render/barcode';
import type { RenderedPage } from '../render/types';
import type { BarcodeObject, ShapeObject, TextObject } from '../model/types';

/** Preload all image sources referenced by a set of pages. */
export async function preloadImages(pages: RenderedPage[]): Promise<Map<string, HTMLImageElement>> {
  const srcs = new Set<string>();
  for (const page of pages) for (const band of page.bands) for (const box of band.boxes) if (box.src) srcs.add(box.src);
  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    [...srcs].map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => { map.set(src, img); resolve(); };
          img.onerror = () => resolve();
          img.src = src;
        }),
    ),
  );
  return map;
}

/** Draw a rendered page onto a 2D canvas context at the given scale (origin 0,0). */
export function drawPage(ctx: CanvasRenderingContext2D, page: RenderedPage, scale: number, images: Map<string, HTMLImageElement>) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = page.background ?? '#ffffff';
  ctx.fillRect(0, 0, page.width, page.height);

  for (const band of page.bands) {
    if (band.band.fill.kind !== 'none') {
      ctx.fillStyle = solid(fillToCss(band.band.fill));
      ctx.fillRect(band.bounds.left, band.bounds.top, band.bounds.width, band.bounds.height);
    }
  }

  for (const band of page.bands) {
    for (const box of band.boxes) {
      if (box.hidden) continue;
      const obj = box.object;
      const b = box.bounds;

      // Fill
      if (obj.fill.kind !== 'none' && obj.type !== 'shape' && obj.type !== 'line') {
        ctx.fillStyle = solid(fillToCss(obj.fill));
        ctx.fillRect(b.left, b.top, b.width, b.height);
      }

      switch (obj.type) {
        case 'text':
          drawText(ctx, obj as TextObject, b, box.text ?? '');
          break;
        case 'image': {
          const img = box.src ? images.get(box.src) : undefined;
          if (img) ctx.drawImage(img, b.left, b.top, b.width, b.height);
          break;
        }
        case 'line': {
          const line = obj.border.top.style !== 'none' ? obj.border.top : obj.border.left;
          ctx.strokeStyle = line.color;
          ctx.lineWidth = line.width;
          ctx.beginPath();
          ctx.moveTo(b.left, b.top + b.height / 2);
          ctx.lineTo(b.left + b.width, b.top + b.height / 2);
          ctx.stroke();
          break;
        }
        case 'shape':
          drawShape(ctx, obj as ShapeObject, b);
          break;
        case 'barcode':
          drawBarcode(ctx, obj as BarcodeObject, b, box.text ?? '');
          break;
        case 'checkbox':
          ctx.strokeStyle = obj.border.left.color;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(b.left + 1, b.top + 1, Math.min(b.width, b.height) - 2, Math.min(b.width, b.height) - 2);
          if (box.value) {
            const s = Math.min(b.width, b.height);
            ctx.strokeStyle = (obj as { checkColor: string }).checkColor;
            ctx.lineWidth = s * 0.12;
            ctx.beginPath();
            ctx.moveTo(b.left + s * 0.22, b.top + s * 0.52);
            ctx.lineTo(b.left + s * 0.42, b.top + s * 0.72);
            ctx.lineTo(b.left + s * 0.78, b.top + s * 0.28);
            ctx.stroke();
          }
          break;
        default:
          if (box.text) drawText(ctx, defaultText(obj.id), b, box.text);
          break;
      }

      drawBorders(ctx, obj.border, b);
    }
  }
  ctx.restore();
}

function drawText(ctx: CanvasRenderingContext2D, obj: TextObject, b: { left: number; top: number; width: number; height: number }, text: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.left, b.top, b.width, b.height);
  ctx.clip();
  ctx.font = fontToCss(obj.font);
  ctx.fillStyle = obj.color;
  ctx.textBaseline = 'top';
  const innerW = b.width - obj.padding.left - obj.padding.right;
  const lines = wrapText(text, obj.font, innerW, obj.wordWrap);
  const lineH = pt(obj.font.size) * obj.lineHeight;
  const totalH = lines.length * lineH;
  let y = b.top + obj.padding.top;
  if (obj.vAlign === 'middle') y = b.top + (b.height - totalH) / 2;
  else if (obj.vAlign === 'bottom') y = b.top + b.height - totalH - obj.padding.bottom;
  for (const line of lines) {
    let x = b.left + obj.padding.left;
    if (obj.hAlign === 'center') x = b.left + (b.width - line.width) / 2;
    else if (obj.hAlign === 'right') x = b.left + b.width - line.width - obj.padding.right;
    ctx.fillText(line.text, x, y);
    y += lineH;
  }
  ctx.restore();
}

function drawShape(ctx: CanvasRenderingContext2D, obj: ShapeObject, b: { left: number; top: number; width: number; height: number }) {
  const line = obj.border.left.style !== 'none' ? obj.border.left : obj.border.top;
  ctx.fillStyle = obj.fill.kind !== 'none' ? solid(fillToCss(obj.fill)) : 'transparent';
  ctx.strokeStyle = line.style !== 'none' ? line.color : 'transparent';
  ctx.lineWidth = line.width;
  const { left: x, top: y, width: w, height: h } = b;
  ctx.beginPath();
  if (obj.shape === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else if (obj.shape === 'triangle') {
    ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h); ctx.closePath();
  } else if (obj.shape === 'diamond') {
    ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w, y + h / 2); ctx.lineTo(x + w / 2, y + h); ctx.lineTo(x, y + h / 2); ctx.closePath();
  } else {
    const r = obj.shape === 'roundRect' ? Math.min(w, h) * 0.14 : 0;
    roundRect(ctx, x, y, w, h, r);
  }
  if (obj.fill.kind !== 'none') ctx.fill();
  if (line.style !== 'none') ctx.stroke();
}

function drawBarcode(ctx: CanvasRenderingContext2D, obj: BarcodeObject, b: { left: number; top: number; width: number; height: number }, value: string) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(b.left, b.top, b.width, b.height);
  if (is2D(obj.symbology)) {
    ctx.fillStyle = obj.color;
    ctx.font = '9px monospace';
    ctx.fillText(value, b.left + 4, b.top + b.height / 2);
    return;
  }
  const pat = encodeBarcode(obj.symbology, value);
  if (!pat.ok) return;
  const textH = obj.showText ? 12 : 0;
  const unit = b.width / pat.total;
  let x = b.left;
  ctx.fillStyle = obj.color;
  pat.modules.forEach((m, i) => {
    if (i % 2 === 0) ctx.fillRect(x, b.top, m * unit, b.height - textH);
    x += m * unit;
  });
  if (obj.showText) {
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(value, b.left + b.width / 2, b.top + b.height - 2);
    ctx.textAlign = 'left';
  }
}

function drawBorders(ctx: CanvasRenderingContext2D, border: { left: { style: string; width: number; color: string }; top: { style: string; width: number; color: string }; right: { style: string; width: number; color: string }; bottom: { style: string; width: number; color: string } }, b: { left: number; top: number; width: number; height: number }) {
  const side = (line: { style: string; width: number; color: string }, x1: number, y1: number, x2: number, y2: number) => {
    if (line.style === 'none') return;
    ctx.strokeStyle = line.color;
    ctx.lineWidth = line.width;
    ctx.setLineDash(line.style === 'dashed' ? [line.width * 3, line.width * 2] : line.style === 'dotted' ? [line.width, line.width * 1.5] : []);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  side(border.top, b.left, b.top, b.left + b.width, b.top);
  side(border.bottom, b.left, b.top + b.height, b.left + b.width, b.top + b.height);
  side(border.left, b.left, b.top, b.left, b.top + b.height);
  side(border.right, b.left + b.width, b.top, b.left + b.width, b.top + b.height);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function solid(css: string): string {
  if (css.startsWith('linear') || css.startsWith('radial') || css.startsWith('repeating')) {
    const m = /#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/.exec(css);
    return m ? m[0] : '#cccccc';
  }
  return css === 'transparent' ? 'rgba(0,0,0,0)' : css;
}

function defaultText(id: string): TextObject {
  // Minimal text object for fallback rendering of unknown box kinds.
  return {
    id, type: 'text', name: '', bounds: { left: 0, top: 0, width: 0, height: 0 }, visible: true, angle: 0, z: 0, locked: false,
    border: { left: { style: 'none', width: 1, color: '#000' }, top: { style: 'none', width: 1, color: '#000' }, right: { style: 'none', width: 1, color: '#000' }, bottom: { style: 'none', width: 1, color: '#000' }, radius: 0, shadow: false, shadowColor: '' },
    fill: { kind: 'none', color: '#fff', color2: '#ccc', angle: 90 },
    text: '', font: { family: 'Inter, sans-serif', size: 9, bold: false, italic: false, underline: false, strikeout: false },
    color: '#000', hAlign: 'left', vAlign: 'top', padding: { left: 2, top: 1, right: 2, bottom: 1 }, wordWrap: true, autoSize: false, autoShrink: false,
    lineHeight: 1.2, letterSpacing: 0, format: { kind: 'general' }, allowHtml: false, hideZeros: false, suppressRepeated: false, textRotation: 0,
  };
}
