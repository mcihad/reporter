import { toDate, toNumber, toStr, type Value } from './values';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_SHORT = MONTHS.map((m) => m.slice(0, 3));
const DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DAYS_SHORT = DAYS.map((d) => d.slice(0, 3));

const pad = (n: number, len = 2) => String(Math.abs(n)).padStart(len, '0');

/** Format a number with grouping and fixed decimals. */
export function formatNumber(value: number, decimals: number, useThousands: boolean): string {
  const neg = value < 0;
  const fixed = Math.abs(value).toFixed(decimals);
  let [int, frac] = fixed.split('.');
  if (useThousands) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + int + (frac ? '.' + frac : '');
}

/** Format a date using a date-fns-like pattern (subset). */
export function formatDate(date: Date, pattern: string): string {
  const map: Record<string, () => string> = {
    yyyy: () => pad(date.getFullYear(), 4),
    yy: () => pad(date.getFullYear() % 100),
    MMMM: () => MONTHS[date.getMonth()],
    MMM: () => MONTHS_SHORT[date.getMonth()],
    MM: () => pad(date.getMonth() + 1),
    M: () => String(date.getMonth() + 1),
    dd: () => pad(date.getDate()),
    d: () => String(date.getDate()),
    EEEE: () => DAYS[date.getDay()],
    EEE: () => DAYS_SHORT[date.getDay()],
    HH: () => pad(date.getHours()),
    H: () => String(date.getHours()),
    hh: () => pad(((date.getHours() + 11) % 12) + 1),
    h: () => String(((date.getHours() + 11) % 12) + 1),
    mm: () => pad(date.getMinutes()),
    ss: () => pad(date.getSeconds()),
    a: () => (date.getHours() < 12 ? 'AM' : 'PM'),
  };
  // Longest tokens first to avoid partial matches.
  const tokens = Object.keys(map).sort((a, b) => b.length - a.length);
  const re = new RegExp(tokens.join('|'), 'g');
  return pattern.replace(re, (t) => map[t]());
}

/**
 * .NET-style format spec interpreter used by `Format(value, spec)`.
 * Supports C/N/F/P/E numeric specs and d/D/t/T/g/G/date-pattern date specs.
 */
export function applyFormatSpec(value: Value, spec: string, currency = '$'): string {
  if (!spec) return toStr(value);
  const m = /^([A-Za-z])(\d*)$/.exec(spec);
  if (m) {
    const code = m[1];
    const digits = m[2] === '' ? undefined : parseInt(m[2], 10);
    switch (code) {
      case 'C': {
        const d = digits ?? 2;
        const n = toNumber(value);
        const body = formatNumber(Math.abs(n), d, true);
        return (n < 0 ? '-' : '') + currency + body;
      }
      case 'N':
        return formatNumber(toNumber(value), digits ?? 2, true);
      case 'F':
        return formatNumber(toNumber(value), digits ?? 2, false);
      case 'P':
        return formatNumber(toNumber(value) * 100, digits ?? 2, true) + '%';
      case 'E':
        return toNumber(value).toExponential(digits ?? 6);
      case 'X':
        return Math.round(toNumber(value)).toString(16).toUpperCase();
      case 'D': {
        const date = toDate(value);
        return date ? formatDate(date, 'dd.MM.yyyy') : toStr(value);
      }
      default:
        break;
    }
    // .NET single-letter date/time specs.
    const date = toDate(value);
    if (date) {
      switch (spec) {
        case 'd': return formatDate(date, 'dd.MM.yyyy');
        case 'D': return formatDate(date, 'EEEE, dd MMMM yyyy');
        case 't': return formatDate(date, 'HH:mm');
        case 'T': return formatDate(date, 'HH:mm:ss');
        case 'g': return formatDate(date, 'dd.MM.yyyy HH:mm');
        case 'G': return formatDate(date, 'dd.MM.yyyy HH:mm:ss');
      }
    }
  }
  // Fall back to a date pattern if the value is a date, else custom number.
  const date = toDate(value);
  if (date && /[yMdHhms]/.test(spec)) return formatDate(date, spec);
  return toStr(value);
}
