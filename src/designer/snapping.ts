import type { Rect } from '../model/types';

export interface SnapLine {
  axis: 'x' | 'y';
  pos: number;
  /** Source kind for styling/labels. */
  kind: 'object' | 'margin' | 'page' | 'band';
}

export interface SnapResult {
  dx: number;
  dy: number;
  guides: SnapLine[];
}

const DEFAULT_THRESHOLD = 6;

/** Round to the grid. */
export function snapToGrid(value: number, grid: number): number {
  return Math.round(value / grid) * grid;
}

/**
 * Compute a snap adjustment for a moving rect against candidate lines.
 * Considers the rect's left/center/right (X) and top/middle/bottom (Y).
 */
export function computeSnap(
  rect: Rect,
  linesX: SnapLine[],
  linesY: SnapLine[],
  opts: { threshold?: number; scale: number },
): SnapResult {
  const threshold = (opts.threshold ?? DEFAULT_THRESHOLD) / opts.scale;
  const guides: SnapLine[] = [];

  const xCandidates = [rect.left, rect.left + rect.width / 2, rect.left + rect.width];
  const yCandidates = [rect.top, rect.top + rect.height / 2, rect.top + rect.height];

  let bestX: { delta: number; line: SnapLine } | null = null;
  for (const cand of xCandidates) {
    for (const line of linesX) {
      const delta = line.pos - cand;
      if (Math.abs(delta) <= threshold && (!bestX || Math.abs(delta) < Math.abs(bestX.delta))) {
        bestX = { delta, line };
      }
    }
  }

  let bestY: { delta: number; line: SnapLine } | null = null;
  for (const cand of yCandidates) {
    for (const line of linesY) {
      const delta = line.pos - cand;
      if (Math.abs(delta) <= threshold && (!bestY || Math.abs(delta) < Math.abs(bestY.delta))) {
        bestY = { delta, line };
      }
    }
  }

  if (bestX) guides.push(bestX.line);
  if (bestY) guides.push(bestY.line);

  return { dx: bestX?.delta ?? 0, dy: bestY?.delta ?? 0, guides };
}

/** Build the static snap lines from sibling rects, margins and page edges. */
export function buildSnapLines(
  siblings: Rect[],
  pageWidth: number,
  pageHeight: number,
  margins: { left: number; top: number; right: number; bottom: number },
): { linesX: SnapLine[]; linesY: SnapLine[] } {
  const linesX: SnapLine[] = [
    { axis: 'x', pos: margins.left, kind: 'margin' },
    { axis: 'x', pos: pageWidth - margins.right, kind: 'margin' },
    { axis: 'x', pos: pageWidth / 2, kind: 'page' },
  ];
  const linesY: SnapLine[] = [
    { axis: 'y', pos: margins.top, kind: 'margin' },
    { axis: 'y', pos: pageHeight - margins.bottom, kind: 'margin' },
  ];
  for (const r of siblings) {
    linesX.push(
      { axis: 'x', pos: r.left, kind: 'object' },
      { axis: 'x', pos: r.left + r.width / 2, kind: 'object' },
      { axis: 'x', pos: r.left + r.width, kind: 'object' },
    );
    linesY.push(
      { axis: 'y', pos: r.top, kind: 'object' },
      { axis: 'y', pos: r.top + r.height / 2, kind: 'object' },
      { axis: 'y', pos: r.top + r.height, kind: 'object' },
    );
  }
  return { linesX, linesY };
}
