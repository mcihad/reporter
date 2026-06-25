import { pt } from '../model/units';
import type { Font } from '../model/style';

/**
 * Text measurement backed by a canvas 2D context. The same measurement is used
 * by the designer and the exporters so wrapping/auto-grow is identical (WYSIWYG).
 * Falls back to an estimator when no canvas is available (SSR/worker).
 */
let ctx: CanvasRenderingContext2D | null = null;

function getCtx(): CanvasRenderingContext2D | null {
  if (ctx) return ctx;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  ctx = canvas.getContext('2d');
  return ctx;
}

export function fontToCss(font: Font): string {
  const style = font.italic ? 'italic ' : '';
  const weight = font.bold ? '700 ' : '400 ';
  return `${style}${weight}${pt(font.size)}px ${font.family}`;
}

export function measureWidth(text: string, font: Font): number {
  const c = getCtx();
  if (c) {
    c.font = fontToCss(font);
    return c.measureText(text).width;
  }
  // Estimate ~0.52em average glyph advance.
  return text.length * pt(font.size) * 0.52;
}

export interface WrappedLine {
  text: string;
  width: number;
}

/**
 * Wrap `text` to fit `maxWidth` (dots). Honors explicit newlines, breaks on
 * spaces, and hard-breaks overly long words.
 */
export function wrapText(text: string, font: Font, maxWidth: number, wordWrap: boolean): WrappedLine[] {
  const c = getCtx();
  if (c) c.font = fontToCss(font);
  const measure = (s: string) => (c ? c.measureText(s).width : measureWidth(s, font));

  const lines: WrappedLine[] = [];
  const paragraphs = text.split('\n');

  for (const para of paragraphs) {
    if (!wordWrap || maxWidth <= 0) {
      lines.push({ text: para, width: measure(para) });
      continue;
    }
    const words = para.split(/(\s+)/); // keep separators
    let line = '';
    let lineWidth = 0;
    const flush = () => {
      lines.push({ text: line, width: lineWidth });
      line = '';
      lineWidth = 0;
    };
    for (const word of words) {
      const candidate = line + word;
      const w = measure(candidate);
      if (w <= maxWidth || line === '') {
        if (w > maxWidth && line === '' && word.trim() !== '') {
          // Hard-break a single long word.
          let chunk = '';
          for (const ch of word) {
            if (measure(chunk + ch) > maxWidth && chunk !== '') {
              lines.push({ text: chunk, width: measure(chunk) });
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          line = chunk;
          lineWidth = measure(chunk);
        } else {
          line = candidate;
          lineWidth = w;
        }
      } else {
        flush();
        line = word.replace(/^\s+/, '');
        lineWidth = measure(line);
      }
    }
    flush();
  }
  return lines;
}

/** Compute the rendered height (dots) of wrapped text given line spacing. */
export function textHeight(lineCount: number, font: Font, lineHeight: number): number {
  return Math.max(1, lineCount) * pt(font.size) * lineHeight;
}

/** Shrink a font size until the text fits within maxWidth on a single line. */
export function shrinkFontToFit(text: string, font: Font, maxWidth: number, minSize = 4): Font {
  let size = font.size;
  while (size > minSize && measureWidth(text, { ...font, size }) > maxWidth) size -= 0.5;
  return { ...font, size };
}
