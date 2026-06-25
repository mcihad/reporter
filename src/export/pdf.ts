import { jsPDF } from 'jspdf';
import { dotsToPt, pt as ptOf } from '../model/units';
import { fillToCss } from '../model/style';
import { wrapText } from '../render/measure';
import { encodeBarcode, is2D } from '../render/barcode';
import type { RenderedPage, RenderOutput } from '../render/types';
import type { BorderLine } from '../model/style';
import type { BarcodeObject, ShapeObject, TextObject } from '../model/types';
import { preloadImages } from './canvas';

/** Export a vector PDF where text remains selectable. */
export async function exportPdf(output: RenderOutput, baseName: string): Promise<void> {
  if (output.pages.length === 0) return;
  const images = await preloadImages(output.pages);

  const first = output.pages[0];
  const doc = new jsPDF({
    unit: 'pt',
    format: [dotsToPt(first.width), dotsToPt(first.height)],
    orientation: first.width > first.height ? 'landscape' : 'portrait',
  });

  output.pages.forEach((page, i) => {
    if (i > 0) doc.addPage([dotsToPt(page.width), dotsToPt(page.height)], page.width > page.height ? 'landscape' : 'portrait');
    drawPdfPage(doc, page, images);
  });

  doc.save(`${baseName}.pdf`);
}

function drawPdfPage(doc: jsPDF, page: RenderedPage, images: Map<string, HTMLImageElement>) {
  const P = dotsToPt;

  if (page.background) {
    setFill(doc, page.background);
    doc.rect(0, 0, P(page.width), P(page.height), 'F');
  }

  for (const band of page.bands) {
    if (band.band.fill.kind !== 'none') {
      setFill(doc, solid(fillToCss(band.band.fill)));
      doc.rect(P(band.bounds.left), P(band.bounds.top), P(band.bounds.width), P(band.bounds.height), 'F');
    }
  }

  for (const band of page.bands) {
    for (const box of band.boxes) {
      if (box.hidden) continue;
      const obj = box.object;
      const b = box.bounds;

      if (obj.fill.kind !== 'none' && obj.type !== 'shape' && obj.type !== 'line') {
        setFill(doc, solid(fillToCss(obj.fill)));
        doc.rect(P(b.left), P(b.top), P(b.width), P(b.height), 'F');
      }

      switch (obj.type) {
        case 'text':
          drawPdfText(doc, obj as TextObject, b, box.text ?? '');
          break;
        case 'image': {
          const img = box.src ? images.get(box.src) : undefined;
          if (img) {
            try { doc.addImage(img, 'PNG', P(b.left), P(b.top), P(b.width), P(b.height)); } catch { /* unsupported */ }
          }
          break;
        }
        case 'line': {
          const line = obj.border.top.style !== 'none' ? obj.border.top : obj.border.left;
          strokeLine(doc, line, P(b.left), P(b.top + b.height / 2), P(b.left + b.width), P(b.top + b.height / 2));
          break;
        }
        case 'shape':
          drawPdfShape(doc, obj as ShapeObject, b);
          break;
        case 'barcode':
          drawPdfBarcode(doc, obj as BarcodeObject, b, box.text ?? '');
          break;
        case 'checkbox': {
          const s = Math.min(b.width, b.height);
          setDraw(doc, obj.border.left.color, 1.5);
          doc.rect(P(b.left + 1), P(b.top + 1), P(s - 2), P(s - 2), 'S');
          if (box.value) {
            setDraw(doc, (obj as { checkColor: string }).checkColor, ptOf(0) + s * 0.12 * 0.75);
            doc.lines([[P(s * 0.2), P(s * 0.2)], [P(s * 0.36), P(-s * 0.44)]], P(b.left + s * 0.22), P(b.top + s * 0.52));
          }
          break;
        }
        default:
          if (box.text) {
            doc.setFontSize(9);
            doc.setTextColor(30, 41, 59);
            doc.text(box.text, P(b.left + 2), P(b.top + 2), { baseline: 'top' });
          }
          break;
      }

      drawPdfBorders(doc, obj.border, b);
    }
  }
}

function drawPdfText(doc: jsPDF, obj: TextObject, b: { left: number; top: number; width: number; height: number }, text: string) {
  const P = dotsToPt;
  const sizePt = obj.font.size; // points already
  const style = `${obj.font.bold ? 'bold' : ''}${obj.font.italic ? 'italic' : ''}` || 'normal';
  doc.setFont(mapFont(obj.font.family), style);
  doc.setFontSize(sizePt);
  doc.setTextColor(...hexToRgb(obj.color));

  const innerW = b.width - obj.padding.left - obj.padding.right;
  const lines = wrapText(text, obj.font, innerW, obj.wordWrap);
  const lineH = ptOf(obj.font.size) * obj.lineHeight; // in dots
  const totalH = lines.length * lineH;
  let yDots = b.top + obj.padding.top;
  if (obj.vAlign === 'middle') yDots = b.top + (b.height - totalH) / 2;
  else if (obj.vAlign === 'bottom') yDots = b.top + b.height - totalH - obj.padding.bottom;

  for (const line of lines) {
    let xDots = b.left + obj.padding.left;
    let align: 'left' | 'center' | 'right' = 'left';
    if (obj.hAlign === 'center') { xDots = b.left + b.width / 2; align = 'center'; }
    else if (obj.hAlign === 'right') { xDots = b.left + b.width - obj.padding.right; align = 'right'; }
    doc.text(line.text, P(xDots), P(yDots), { baseline: 'top', align });
    yDots += lineH;
  }
}

function drawPdfShape(doc: jsPDF, obj: ShapeObject, b: { left: number; top: number; width: number; height: number }) {
  const P = dotsToPt;
  const line = obj.border.left.style !== 'none' ? obj.border.left : obj.border.top;
  const hasFill = obj.fill.kind !== 'none';
  const hasStroke = line.style !== 'none';
  if (hasFill) setFill(doc, solid(fillToCss(obj.fill)));
  if (hasStroke) setDraw(doc, line.color, line.width);
  const mode = hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'S';
  const x = P(b.left), y = P(b.top), w = P(b.width), h = P(b.height);
  if (obj.shape === 'ellipse') {
    doc.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, mode);
  } else if (obj.shape === 'roundRect') {
    doc.roundedRect(x, y, w, h, Math.min(w, h) * 0.14, Math.min(w, h) * 0.14, mode);
  } else if (obj.shape === 'triangle') {
    doc.lines([[w / 2, h], [-w, 0], [w / 2, -h]], x, y, [1, 1], mode, true);
  } else if (obj.shape === 'diamond') {
    doc.lines([[w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2], [w / 2, -h / 2]], x + w / 2, y, [1, 1], mode, true);
  } else {
    doc.rect(x, y, w, h, mode);
  }
}

function drawPdfBarcode(doc: jsPDF, obj: BarcodeObject, b: { left: number; top: number; width: number; height: number }, value: string) {
  const P = dotsToPt;
  doc.setFillColor(255, 255, 255);
  doc.rect(P(b.left), P(b.top), P(b.width), P(b.height), 'F');
  if (is2D(obj.symbology)) {
    doc.setFontSize(8);
    doc.text(value, P(b.left + 4), P(b.top + b.height / 2));
    return;
  }
  const pat = encodeBarcode(obj.symbology, value);
  if (!pat.ok) return;
  const textH = obj.showText ? 12 : 0;
  const unit = b.width / pat.total;
  let x = b.left;
  doc.setFillColor(...hexToRgb(obj.color));
  pat.modules.forEach((m, i) => {
    if (i % 2 === 0) doc.rect(P(x), P(b.top), P(m * unit), P(b.height - textH), 'F');
    x += m * unit;
  });
  if (obj.showText) {
    doc.setFontSize(9);
    doc.setTextColor(...hexToRgb(obj.color));
    doc.text(value, P(b.left + b.width / 2), P(b.top + b.height - 2), { align: 'center' });
  }
}

function drawPdfBorders(doc: jsPDF, border: { left: BorderLine; top: BorderLine; right: BorderLine; bottom: BorderLine }, b: { left: number; top: number; width: number; height: number }) {
  const P = dotsToPt;
  strokeLine(doc, border.top, P(b.left), P(b.top), P(b.left + b.width), P(b.top));
  strokeLine(doc, border.bottom, P(b.left), P(b.top + b.height), P(b.left + b.width), P(b.top + b.height));
  strokeLine(doc, border.left, P(b.left), P(b.top), P(b.left), P(b.top + b.height));
  strokeLine(doc, border.right, P(b.left + b.width), P(b.top), P(b.left + b.width), P(b.top + b.height));
}

function strokeLine(doc: jsPDF, line: BorderLine, x1: number, y1: number, x2: number, y2: number) {
  if (line.style === 'none') return;
  setDraw(doc, line.color, line.width);
  if (line.style === 'dashed') doc.setLineDashPattern([line.width * 3, line.width * 2], 0);
  else if (line.style === 'dotted') doc.setLineDashPattern([line.width, line.width * 1.5], 0);
  doc.line(x1, y1, x2, y2);
  doc.setLineDashPattern([], 0);
}

function setFill(doc: jsPDF, color: string) { doc.setFillColor(...hexToRgb(color)); }
function setDraw(doc: jsPDF, color: string, width: number) { doc.setDrawColor(...hexToRgb(color)); doc.setLineWidth(width); }

function mapFont(family: string): string {
  const f = family.toLowerCase();
  if (f.includes('times') || f.includes('georgia') || f.includes('serif')) return 'times';
  if (f.includes('courier') || f.includes('mono')) return 'courier';
  return 'helvetica';
}

function hexToRgb(color: string): [number, number, number] {
  let c = color.trim();
  const rgbMatch = /rgba?\(([^)]+)\)/.exec(c);
  if (rgbMatch) {
    const [r, g, b] = rgbMatch[1].split(',').map((v) => parseFloat(v));
    return [r, g, b];
  }
  if (c[0] === '#') c = c.slice(1);
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const n = parseInt(c.slice(0, 6), 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function solid(css: string): string {
  if (css.startsWith('linear') || css.startsWith('radial') || css.startsWith('repeating')) {
    const m = /#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)/.exec(css);
    return m ? m[0] : '#cccccc';
  }
  return css === 'transparent' ? '#ffffff' : css;
}
