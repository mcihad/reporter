import type { Band, BandType, Rect, ReportObject } from '../model/types';
import type { Margins } from '../model/paper';
import type { Value } from '../expression/values';

/** A single placed object on a rendered page (absolute coordinates in dots). */
export interface RenderBox {
  object: ReportObject;
  /** Absolute bounds on the page. */
  bounds: Rect;
  /** Resolved display text (text/barcode/checkbox label). */
  text?: string;
  /** Raw evaluated value (for exporters needing typed cells). */
  value?: Value;
  /** Resolved image source. */
  src?: string;
  /** Whether the box is hidden by visibility/suppression (kept for hit-testing). */
  hidden?: boolean;
}

/** A band instance placed on a rendered page. */
export interface RenderBand {
  band: Band;
  type: BandType;
  /** Absolute bounds on the page. */
  bounds: Rect;
  boxes: RenderBox[];
  /** For data rows: zero-based row index and 1-based display number. */
  rowIndex?: number;
  rowNumber?: number;
  /** Alternating-row flag for zebra striping. */
  alt?: boolean;
}

export interface RenderedPage {
  index: number;
  width: number;
  height: number;
  margins: Margins;
  bands: RenderBand[];
  background?: string;
  watermark?: { text: string; color: string; opacity: number; angle: number; fontPx: number; family: string };
}

export interface RenderOutput {
  pages: RenderedPage[];
  /** Non-fatal diagnostics surfaced to the UI. */
  warnings: string[];
}

export interface RenderOptions {
  /** Pre-resolved data; if absent, only static content renders. */
  maxPages?: number;
  /** Show band/object even when data is empty (design-data fallback). */
  designMode?: boolean;
}
