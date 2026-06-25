import { mm, inch, type Unit } from './units';

export type Orientation = 'portrait' | 'landscape';

export interface PaperSize {
  id: string;
  name: string;
  /** Width in dots, portrait orientation. */
  width: number;
  /** Height in dots, portrait orientation. */
  height: number;
}

/**
 * Standard paper sizes, stored portrait (width < height) in canonical dots.
 * Covers ISO A/B series, North American, and common label/receipt sizes so the
 * designer can target "her tür sayfa boyutu" (any page size).
 */
export const PAPER_SIZES: PaperSize[] = [
  { id: 'A3', name: 'A3', width: mm(297), height: mm(420) },
  { id: 'A4', name: 'A4', width: mm(210), height: mm(297) },
  { id: 'A5', name: 'A5', width: mm(148), height: mm(210) },
  { id: 'A6', name: 'A6', width: mm(105), height: mm(148) },
  { id: 'B4', name: 'B4 (ISO)', width: mm(250), height: mm(353) },
  { id: 'B5', name: 'B5 (ISO)', width: mm(176), height: mm(250) },
  { id: 'Letter', name: 'Letter', width: inch(8.5), height: inch(11) },
  { id: 'Legal', name: 'Legal', width: inch(8.5), height: inch(14) },
  { id: 'Tabloid', name: 'Tabloid', width: inch(11), height: inch(17) },
  { id: 'Executive', name: 'Executive', width: inch(7.25), height: inch(10.5) },
  { id: 'Receipt80', name: 'Receipt 80mm', width: mm(80), height: mm(297) },
  { id: 'Receipt58', name: 'Receipt 58mm', width: mm(58), height: mm(210) },
  { id: 'Label', name: 'Label 100×150', width: mm(100), height: mm(150) },
];

export const DEFAULT_PAPER = PAPER_SIZES.find((p) => p.id === 'A4')!;

export interface Margins {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PaperSettings {
  /** Paper size id, or 'Custom' for an explicit width/height. */
  sizeId: string;
  orientation: Orientation;
  /** Stored portrait; effective size flips with orientation. */
  width: number;
  height: number;
  margins: Margins;
  /** Display unit used by rulers / inspector for this page. */
  unit: Unit;
}

export function effectiveSize(p: PaperSettings): { width: number; height: number } {
  return p.orientation === 'landscape'
    ? { width: p.height, height: p.width }
    : { width: p.width, height: p.height };
}

/** The printable area inside the margins, in dots. */
export function contentArea(p: PaperSettings): { width: number; height: number } {
  const size = effectiveSize(p);
  return {
    width: size.width - p.margins.left - p.margins.right,
    height: size.height - p.margins.top - p.margins.bottom,
  };
}

export function defaultPaper(): PaperSettings {
  return {
    sizeId: DEFAULT_PAPER.id,
    orientation: 'portrait',
    width: DEFAULT_PAPER.width,
    height: DEFAULT_PAPER.height,
    margins: { left: mm(15), top: mm(15), right: mm(15), bottom: mm(15) },
    unit: 'mm',
  };
}
