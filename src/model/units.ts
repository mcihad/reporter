/**
 * Unit system.
 *
 * The canonical model unit is the CSS pixel at 96 DPI ("dot"). Every geometric
 * value stored in the report model (positions, sizes, margins) is expressed in
 * this unit. This gives perfect WYSIWYG between the designer (CSS pixels) and
 * the rendered output, and converts cleanly to physical units for PDF/print.
 *
 *   1 inch = 96 dots = 72 points = 25.4 mm
 */

export const DPI = 96;

export type Unit = 'px' | 'mm' | 'cm' | 'inch' | 'pt';

const PER_INCH: Record<Unit, number> = {
  px: DPI,
  pt: 72,
  mm: 25.4,
  cm: 2.54,
  inch: 1,
};

/** Convert a value expressed in `unit` into canonical dots (px @ 96dpi). */
export function toDots(value: number, unit: Unit): number {
  return (value / PER_INCH[unit]) * DPI;
}

/** Convert canonical dots into the given display unit. */
export function fromDots(dots: number, unit: Unit): number {
  return (dots / DPI) * PER_INCH[unit];
}

export const mm = (v: number) => toDots(v, 'mm');
export const cm = (v: number) => toDots(v, 'cm');
export const inch = (v: number) => toDots(v, 'inch');
export const pt = (v: number) => toDots(v, 'pt');

/** Dots -> PDF points (the unit jsPDF/PDF use). */
export const dotsToPt = (dots: number) => fromDots(dots, 'pt');

export interface UnitInfo {
  unit: Unit;
  label: string;
  /** Sensible decimal places when displaying a value in this unit. */
  precision: number;
  /** Default minor-grid spacing in this unit (used by the ruler). */
  step: number;
}

export const UNITS: Record<Unit, UnitInfo> = {
  mm: { unit: 'mm', label: 'mm', precision: 1, step: 5 },
  cm: { unit: 'cm', label: 'cm', precision: 2, step: 1 },
  inch: { unit: 'inch', label: 'in', precision: 2, step: 0.25 },
  pt: { unit: 'pt', label: 'pt', precision: 0, step: 36 },
  px: { unit: 'px', label: 'px', precision: 0, step: 50 },
};

/** Format a dot value for display in the given unit, with its label. */
export function formatLength(dots: number, unit: Unit): string {
  const info = UNITS[unit];
  return `${fromDots(dots, unit).toFixed(info.precision)} ${info.label}`;
}

/** Round to a tidy number of decimals to avoid float dust in the model. */
export function tidy(v: number, decimals = 3): number {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
}
