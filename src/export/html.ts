import { borderLineToCss, fillToCss } from '../model/style';
import { pt } from '../model/units';
import { fontToCss } from '../render/measure';
import type { RenderedPage, RenderOutput } from '../render/types';
import type { ReportObject, TextObject } from '../model/types';
import { encodeBarcode, is2D } from '../render/barcode';

const ALIGN: Record<string, string> = { left: 'flex-start', center: 'center', right: 'flex-end', justify: 'space-between' };
const VALIGN: Record<string, string> = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };

/** Produce a self-contained HTML document for the rendered report. */
export function exportHtml(output: RenderOutput, title: string): string {
  const pages = output.pages.map(pageHtml).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; }
  body { background: #d8dbe2; font-family: Inter, Arial, sans-serif; padding: 24px; }
  .page { background: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.18); margin: 0 auto 24px; position: relative; overflow: hidden; }
  .rb { position: absolute; overflow: hidden; box-sizing: border-box; }
  @media print {
    body { background: #fff; padding: 0; }
    .page { box-shadow: none; margin: 0; page-break-after: always; }
  }
</style>
</head>
<body>
${pages}
</body>
</html>`;
}

function pageHtml(page: RenderedPage): string {
  const boxes = page.bands
    .flatMap((band) => {
      const bg = band.band.fill.kind !== 'none'
        ? `<div class="rb" style="left:${band.bounds.left}px;top:${band.bounds.top}px;width:${band.bounds.width}px;height:${band.bounds.height}px;background:${fillToCss(band.band.fill)}"></div>`
        : '';
      return [bg, ...band.boxes.filter((b) => !b.hidden).map((box) => objectHtml(box.object, box.bounds, box.text, box.src, box.value))];
    })
    .join('\n');
  const wm = page.watermark
    ? `<div style="position:absolute;inset:0;display:grid;place-items:center;pointer-events:none;color:${page.watermark.color};opacity:${page.watermark.opacity};font-size:${page.watermark.fontPx * 3}px;transform:rotate(${page.watermark.angle}deg);font-weight:700">${escapeHtml(page.watermark.text)}</div>`
    : '';
  return `<div class="page" style="width:${page.width}px;height:${page.height}px;background:${page.background ?? '#fff'}">${wm}${boxes}</div>`;
}

function boxStyle(obj: ReportObject, b: { left: number; top: number; width: number; height: number }): string {
  const bd = obj.border;
  const parts = [
    `left:${b.left}px`, `top:${b.top}px`, `width:${b.width}px`, `height:${b.height}px`,
    `background:${fillToCss(obj.fill)}`,
    `border-left:${borderLineToCss(bd.left)}`,
    `border-top:${borderLineToCss(bd.top)}`,
    `border-right:${borderLineToCss(bd.right)}`,
    `border-bottom:${borderLineToCss(bd.bottom)}`,
    `border-radius:${bd.radius}px`,
  ];
  if (obj.angle) parts.push(`transform:rotate(${obj.angle}deg)`);
  if (bd.shadow) parts.push(`box-shadow:2px 2px 4px ${bd.shadowColor}`);
  return parts.join(';');
}

function objectHtml(obj: ReportObject, bounds: { left: number; top: number; width: number; height: number }, text?: string, src?: string, value?: unknown): string {
  const base = `class="rb" style="${boxStyle(obj, bounds)}"`;
  switch (obj.type) {
    case 'text': {
      const t = obj as TextObject;
      const inner = `display:flex;flex-direction:column;width:100%;height:100%;justify-content:${ALIGN[t.hAlign]};align-items:${VALIGN[t.vAlign]};text-align:${t.hAlign};font:${fontToCss(t.font)};font-size:${pt(t.font.size)}px;color:${t.color};padding:${t.padding.top}px ${t.padding.right}px ${t.padding.bottom}px ${t.padding.left}px;line-height:${t.lineHeight};white-space:${t.wordWrap ? 'pre-wrap' : 'pre'};word-break:${t.wordWrap ? 'break-word' : 'normal'};${t.font.underline ? 'text-decoration:underline;' : ''}`;
      return `<div ${base}><div style="${inner}">${escapeHtml(text ?? t.text)}</div></div>`;
    }
    case 'image':
      return src
        ? `<div ${base}><img src="${escapeAttr(src)}" style="width:100%;height:100%;object-fit:${(obj as { fit: string }).fit === 'fill' ? 'fill' : 'contain'}"></div>`
        : `<div ${base}></div>`;
    case 'line': {
      const line = obj.border.top.style !== 'none' ? obj.border.top : obj.border.left;
      return `<div ${base}><svg width="${bounds.width}" height="${Math.max(1, bounds.height)}"><line x1="0" y1="${bounds.height / 2}" x2="${bounds.width}" y2="${bounds.height / 2}" stroke="${line.color}" stroke-width="${line.width}"/></svg></div>`;
    }
    case 'barcode':
      return `<div ${base}>${barcodeSvg(obj, bounds, text ?? '')}</div>`;
    case 'checkbox':
      return `<div ${base}><svg width="100%" height="100%" viewBox="0 0 20 20"><rect x="1.5" y="1.5" width="17" height="17" rx="2" fill="none" stroke="#1e293b" stroke-width="1.5"/>${value ? '<path d="M4.5 10.5 L8.5 14.5 L15.5 5.5" fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linecap="round"/>' : ''}</svg></div>`;
    default:
      return `<div ${base}>${escapeHtml(text ?? '')}</div>`;
  }
}

function barcodeSvg(obj: ReportObject, bounds: { width: number; height: number }, value: string): string {
  const o = obj as { symbology: string; color: string; showText: boolean };
  if (is2D(o.symbology)) return `<div style="display:grid;place-items:center;height:100%;font-family:monospace;font-size:9px">${escapeHtml(value)}</div>`;
  const pat = encodeBarcode(o.symbology, value);
  if (!pat.ok) return '';
  const unit = bounds.width / pat.total;
  let x = 0;
  let rects = '';
  pat.modules.forEach((m, i) => {
    if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${m * unit}" height="${bounds.height - (o.showText ? 12 : 0)}" fill="${o.color}"/>`;
    x += m * unit;
  });
  return `<svg width="${bounds.width}" height="${bounds.height}">${rects}${o.showText ? `<text x="${bounds.width / 2}" y="${bounds.height - 2}" text-anchor="middle" font-size="9" font-family="monospace" fill="${o.color}">${escapeHtml(value)}</text>` : ''}</svg>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
}
function escapeAttr(s: string): string {
  return s.replace(/"/g, '&quot;');
}
