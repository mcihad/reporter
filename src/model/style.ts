/** Shared visual style primitives used by report objects. */

export interface Font {
  family: string;
  /** Size in points. */
  size: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeout: boolean;
}

export function defaultFont(): Font {
  return {
    family: 'Inter, Arial, sans-serif',
    size: 10,
    bold: false,
    italic: false,
    underline: false,
    strikeout: false,
  };
}

export const FONT_FAMILIES = [
  'Inter, Arial, sans-serif',
  'Arial, sans-serif',
  'Helvetica, Arial, sans-serif',
  'Times New Roman, serif',
  'Georgia, serif',
  'Courier New, monospace',
  'Roboto, sans-serif',
  'Tahoma, sans-serif',
  'Verdana, sans-serif',
  'Calibri, sans-serif',
];

export type HAlign = 'left' | 'center' | 'right' | 'justify';
export type VAlign = 'top' | 'middle' | 'bottom';

export type BorderStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'none';

export interface BorderLine {
  style: BorderStyle;
  /** Width in dots. */
  width: number;
  color: string;
}

export interface Border {
  left: BorderLine;
  top: BorderLine;
  right: BorderLine;
  bottom: BorderLine;
  /** Corner radius in dots (applies to shapes/frames). */
  radius: number;
  /** Drop shadow toggle and color. */
  shadow: boolean;
  shadowColor: string;
}

export function noLine(): BorderLine {
  return { style: 'none', width: 1, color: '#000000' };
}

export function solidLine(color = '#000000', width = 1): BorderLine {
  return { style: 'solid', width, color };
}

export function defaultBorder(): Border {
  return {
    left: noLine(),
    top: noLine(),
    right: noLine(),
    bottom: noLine(),
    radius: 0,
    shadow: false,
    shadowColor: 'rgba(0,0,0,0.25)',
  };
}

export function allBorders(color = '#000000', width = 1): Border {
  const l = solidLine(color, width);
  return { ...defaultBorder(), left: { ...l }, top: { ...l }, right: { ...l }, bottom: { ...l } };
}

export type FillKind = 'none' | 'solid' | 'linear' | 'radial' | 'hatch';

export interface Fill {
  kind: FillKind;
  color: string;
  /** Second color for gradients / hatch. */
  color2: string;
  /** Gradient angle in degrees. */
  angle: number;
}

export function noFill(): Fill {
  return { kind: 'none', color: '#ffffff', color2: '#cccccc', angle: 90 };
}

export function solidFill(color: string): Fill {
  return { kind: 'solid', color, color2: '#cccccc', angle: 90 };
}

export interface Padding {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function defaultPadding(): Padding {
  return { left: 2, top: 1, right: 2, bottom: 1 };
}

/** Convert a Fill into a CSS background value. */
export function fillToCss(fill: Fill): string {
  switch (fill.kind) {
    case 'none':
      return 'transparent';
    case 'solid':
      return fill.color;
    case 'linear':
      return `linear-gradient(${fill.angle}deg, ${fill.color}, ${fill.color2})`;
    case 'radial':
      return `radial-gradient(circle, ${fill.color}, ${fill.color2})`;
    case 'hatch':
      return `repeating-linear-gradient(${fill.angle}deg, ${fill.color}, ${fill.color} 3px, ${fill.color2} 3px, ${fill.color2} 6px)`;
  }
}

export function borderLineToCss(line: BorderLine): string {
  if (line.style === 'none') return 'none';
  const style = line.style === 'double' ? 'double' : line.style;
  return `${line.width}px ${style} ${line.color}`;
}
