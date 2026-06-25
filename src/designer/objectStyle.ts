import type { CSSProperties } from 'react';
import { pt } from '../model/units';
import { borderLineToCss, fillToCss } from '../model/style';
import type { ReportObject, TextObject } from '../model/types';
import { fontToCss } from '../render/measure';

/** Box-level CSS shared by every object kind (fill, border, shadow, rotation). */
export function objectBoxStyle(obj: ReportObject, scale: number): CSSProperties {
  const b = obj.border;
  const style: CSSProperties = {
    left: obj.bounds.left * scale,
    top: obj.bounds.top * scale,
    width: obj.bounds.width * scale,
    height: obj.bounds.height * scale,
    background: fillToCss(obj.fill),
    borderLeft: scaleBorder(borderLineToCss(b.left), scale),
    borderTop: scaleBorder(borderLineToCss(b.top), scale),
    borderRight: scaleBorder(borderLineToCss(b.right), scale),
    borderBottom: scaleBorder(borderLineToCss(b.bottom), scale),
    borderRadius: b.radius * scale,
  };
  if (obj.angle) style.transform = `rotate(${obj.angle}deg)`;
  if (b.shadow) style.boxShadow = `${2 * scale}px ${2 * scale}px ${4 * scale}px ${b.shadowColor}`;
  return style;
}

function scaleBorder(css: string, scale: number): string {
  if (css === 'none') return 'none';
  return css.replace(/^([\d.]+)px/, (_m, w) => `${Math.max(0.5, parseFloat(w) * scale)}px`);
}

const VALIGN: Record<string, string> = { top: 'flex-start', middle: 'center', bottom: 'flex-end' };

/** Inner text CSS for a text object. */
export function textInnerStyle(obj: TextObject, scale: number): CSSProperties {
  const css: CSSProperties = {
    font: fontToCss(obj.font),
    fontSize: pt(obj.font.size) * scale,
    color: obj.color,
    textDecoration: [obj.font.underline ? 'underline' : '', obj.font.strikeout ? 'line-through' : ''].filter(Boolean).join(' ') || undefined,
    // Column flex: main axis is vertical -> justifyContent = vAlign.
    // Horizontal alignment is handled by textAlign on the full-width inner span.
    justifyContent: VALIGN[obj.vAlign],
    alignItems: 'stretch',
    textAlign: obj.hAlign,
    flexDirection: 'column',
    paddingLeft: obj.padding.left * scale,
    paddingTop: obj.padding.top * scale,
    paddingRight: obj.padding.right * scale,
    paddingBottom: obj.padding.bottom * scale,
    lineHeight: obj.lineHeight,
    letterSpacing: obj.letterSpacing ? obj.letterSpacing * scale : undefined,
    whiteSpace: obj.wordWrap ? 'pre-wrap' : 'pre',
    wordBreak: obj.wordWrap ? 'break-word' : 'normal',
    overflow: 'hidden',
  };
  if (obj.textRotation) {
    css.transform = `rotate(${obj.textRotation === 180 ? 180 : obj.textRotation === 270 ? -90 : obj.textRotation}deg)`;
  }
  return css;
}

/** A single text alignment line wrapper to honor vAlign with column flex. */
export function textBlockStyle(obj: TextObject): CSSProperties {
  return { width: '100%', textAlign: obj.hAlign };
}

export { fillToCss };
