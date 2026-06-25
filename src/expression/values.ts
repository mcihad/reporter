/** Runtime value coercions shared by the evaluator and formatters. */

export type Value = unknown;

export function toNumber(v: Value): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v == null || v === '') return 0;
  if (v instanceof Date) return v.getTime();
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

export function toStr(v: Value): string {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return formatNumberPlain(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(toStr).join(', ');
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export function toBool(v: Value): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  if (typeof v === 'string') {
    const s = v.trim().toLowerCase();
    return s !== '' && s !== '0' && s !== 'false' && s !== 'no';
  }
  if (v == null) return false;
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

export function toDate(v: Value): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v === 'number') return new Date(v);
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function formatNumberPlain(n: number): string {
  if (Number.isInteger(n)) return String(n);
  // Avoid float dust like 0.1+0.2 in display.
  return String(Math.round(n * 1e10) / 1e10);
}

/** Loose equality used by == / != operators. */
export function looseEquals(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (a == null || b == null) return a == null && b == null;
  if (typeof a === 'number' || typeof b === 'number') return toNumber(a) === toNumber(b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return toBool(a) === toBool(b);
  return toStr(a) === toStr(b);
}

export function compare(a: Value, b: Value): number {
  if (typeof a === 'number' || typeof b === 'number') {
    const x = toNumber(a);
    const y = toNumber(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const da = a instanceof Date ? a.getTime() : null;
  const db = b instanceof Date ? b.getTime() : null;
  if (da != null && db != null) return da < db ? -1 : da > db ? 1 : 0;
  const sa = toStr(a);
  const sb = toStr(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}
