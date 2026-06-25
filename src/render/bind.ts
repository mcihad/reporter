import { applyFormatSpec, formatDate, formatNumber } from '../expression/format';
import { interpolate, type EvalScope } from '../expression';
import { runHandler } from '../script/runtime';
import { toBool, toDate, toNumber, toStr, type Value } from '../expression/values';
import type { Band, ReportObject, TextFormat, TextObject } from '../model/types';
import { pt } from '../model/units';
import { textHeight, wrapText } from './measure';
import type { RenderBand, RenderBox } from './types';

/** Apply a typed TextFormat to a raw value. */
export function formatValue(value: Value, fmt: TextFormat): string {
  if (value == null || value === '') return '';
  switch (fmt.kind) {
    case 'number':
      return formatNumber(toNumber(value), fmt.decimals ?? 2, fmt.useThousands ?? true);
    case 'currency': {
      const body = formatNumber(Math.abs(toNumber(value)), fmt.decimals ?? 2, true);
      const sym = fmt.currency ?? '$';
      return (toNumber(value) < 0 ? '-' : '') + sym + body;
    }
    case 'percent':
      return formatNumber(toNumber(value) * 100, fmt.decimals ?? 1, true) + '%';
    case 'date': {
      const d = toDate(value);
      return d ? formatDate(d, fmt.pattern || 'dd.MM.yyyy') : toStr(value);
    }
    case 'time': {
      const d = toDate(value);
      return d ? formatDate(d, fmt.pattern || 'HH:mm') : toStr(value);
    }
    case 'datetime': {
      const d = toDate(value);
      return d ? formatDate(d, fmt.pattern || 'dd.MM.yyyy HH:mm') : toStr(value);
    }
    case 'boolean':
      return toBool(value) ? (fmt.pattern?.split('|')[0] ?? 'Yes') : (fmt.pattern?.split('|')[1] ?? 'No');
    case 'custom':
      return fmt.pattern ? applyFormatSpec(value, fmt.pattern, fmt.currency ?? '$') : toStr(value);
    case 'general':
    default:
      return toStr(value);
  }
}

/** Resolve a text object's display string and grown height. */
export function resolveText(obj: TextObject, scope: EvalScope): { text: string; value: Value; height: number } {
  const res = interpolate(obj.text, scope);
  let text = res.text;
  // Apply typed format when the box is a single expression with a raw value.
  if (res.single !== undefined && obj.format.kind !== 'general') {
    text = formatValue(res.single, obj.format);
  }
  if (obj.hideZeros && (text === '0' || toNumber(res.single) === 0)) text = '';

  let height = obj.bounds.height;
  if (obj.autoSize || obj.wordWrap) {
    const innerWidth = obj.bounds.width - obj.padding.left - obj.padding.right;
    const lines = wrapText(text, obj.font, innerWidth, obj.wordWrap);
    const needed = textHeight(lines.length, obj.font, obj.lineHeight) + obj.padding.top + obj.padding.bottom;
    if (obj.autoSize) height = Math.max(height, needed);
  }
  return { text, value: res.single, height };
}

/** Resolve any object into a placed box. Returns null when fully suppressed. */
export function resolveObject(
  obj: ReportObject,
  scope: EvalScope,
  absLeft: number,
  absTop: number,
  prevText?: Map<string, string>,
): { box: RenderBox; bottom: number } | null {
  if (!obj.visible) return null;
  if (obj.visibleExpr) {
    const vis = interpolate(`[${obj.visibleExpr}]`, scope);
    if (vis.single !== undefined && !toBool(vis.single)) return null;
  }

  const bounds = {
    left: absLeft + obj.bounds.left,
    top: absTop + obj.bounds.top,
    width: obj.bounds.width,
    height: obj.bounds.height,
  };
  const box: RenderBox = { object: obj, bounds };

  switch (obj.type) {
    case 'text': {
      const r = resolveText(obj, scope);
      if (obj.suppressRepeated && prevText) {
        const key = obj.id;
        if (prevText.get(key) === r.text && r.text !== '') {
          box.hidden = true;
        }
        prevText.set(key, r.text);
      }
      box.text = r.text;
      box.value = r.value;
      bounds.height = r.height;
      break;
    }
    case 'image': {
      const src = obj.src.includes('[') ? interpolate(obj.src, scope).text : obj.src;
      box.src = src;
      break;
    }
    case 'barcode': {
      box.text = interpolate(obj.value, scope).text;
      break;
    }
    case 'checkbox': {
      box.value = toBool(interpolate(`[${obj.checkedExpr}]`, scope).single);
      break;
    }
    case 'richtext': {
      box.text = interpolate(obj.html, scope).text;
      break;
    }
    default:
      break;
  }

  // Object event handlers (FastReport-style): AfterData / BeforePrint may set
  // e.value to override the displayed text or e.visible to hide the object.
  if (obj.events && (obj.events.AfterData || obj.events.BeforePrint)) {
    const st = scope.activeSource ? scope.sources.get(scope.activeSource) : undefined;
    const row = st && st.index >= 0 ? st.rows[st.index] : {};
    const e: Record<string, unknown> = {
      value: box.text ?? box.value,
      visible: true,
      row,
      rowNumber: scope.system.rowNumber,
      pageNumber: scope.system.pageNumber,
      totalPages: scope.system.totalPages,
      report: { name: scope.system.reportName },
    };
    runHandler(obj.events.AfterData, e);
    runHandler(obj.events.BeforePrint, e);
    if (e.visible === false) box.hidden = true;
    box.value = e.value;
    if (obj.type === 'text' || obj.type === 'barcode' || obj.type === 'richtext') {
      box.text = e.value == null ? '' : String(e.value);
    }
  }

  return { box, bottom: bounds.top + bounds.height };
}

/**
 * Lay out one band instance at an absolute position, returning placed boxes and
 * the (possibly grown) band height.
 */
export function layoutBand(
  band: Band,
  scope: EvalScope,
  absLeft: number,
  absTop: number,
  opts: { rowIndex?: number; rowNumber?: number; alt?: boolean; prevText?: Map<string, string> } = {},
): RenderBand {
  const boxes: RenderBox[] = [];
  let maxBottom = absTop + band.height;
  const ordered = [...band.objects].sort((a, b) => a.z - b.z);
  for (const obj of ordered) {
    const placed = resolveObject(obj, scope, absLeft, absTop, opts.prevText);
    if (!placed) continue;
    boxes.push(placed.box);
    if (band.canGrow) maxBottom = Math.max(maxBottom, placed.bottom);
  }
  let height = band.canGrow ? maxBottom - absTop : band.height;
  if (band.canShrink && !band.canGrow) {
    const contentBottom = boxes.reduce((m, b) => Math.max(m, b.bounds.top + b.bounds.height), absTop);
    height = Math.min(height, Math.max(pt(8), contentBottom - absTop));
  }
  return {
    band,
    type: band.type,
    bounds: { left: absLeft, top: absTop, width: 0, height },
    boxes,
    rowIndex: opts.rowIndex,
    rowNumber: opts.rowNumber,
    alt: opts.alt,
  };
}

/** Evaluate a band's visibility predicate. */
export function bandVisible(band: Band, scope: EvalScope): boolean {
  if (!band.visible) return false;
  if (band.visibleExpr) {
    const vis = interpolate(`[${band.visibleExpr}]`, scope);
    if (vis.single !== undefined) return toBool(vis.single);
  }
  return true;
}
