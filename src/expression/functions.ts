import { applyFormatSpec, formatDate, formatNumber } from './format';
import { compare, toBool, toDate, toNumber, toStr, type Value } from './values';

export type FnImpl = (args: Value[]) => Value;

export interface FnDef {
  name: string;
  impl: FnImpl;
  category: string;
  signature: string;
  description: string;
}

const registry = new Map<string, FnDef>();

/** Register (or override) a built-in / custom function. Case-insensitive. */
export function registerFunction(def: FnDef): void {
  registry.set(def.name.toLowerCase(), def);
}

export function getFunction(name: string): FnDef | undefined {
  return registry.get(name.toLowerCase());
}

export function allFunctions(): FnDef[] {
  return [...registry.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Aggregate function names handled specially by the evaluator. */
export const AGGREGATES = new Set(['sum', 'avg', 'average', 'count', 'countdistinct', 'min', 'max', 'first', 'last']);

function def(category: string, name: string, signature: string, description: string, impl: FnImpl) {
  registerFunction({ name, category, signature, description, impl });
}

// --- String ----------------------------------------------------------------
def('String', 'Upper', 'Upper(s)', 'Uppercase', (a) => toStr(a[0]).toUpperCase());
def('String', 'Lower', 'Lower(s)', 'Lowercase', (a) => toStr(a[0]).toLowerCase());
def('String', 'Trim', 'Trim(s)', 'Trim whitespace', (a) => toStr(a[0]).trim());
def('String', 'Length', 'Length(s)', 'String length', (a) => toStr(a[0]).length);
def('String', 'Substring', 'Substring(s, start, [len])', 'Extract substring', (a) => {
  const s = toStr(a[0]);
  const start = toNumber(a[1]);
  return a[2] == null ? s.substring(start) : s.substr(start, toNumber(a[2]));
});
def('String', 'Replace', 'Replace(s, find, repl)', 'Replace all', (a) =>
  toStr(a[0]).split(toStr(a[1])).join(toStr(a[2])),
);
def('String', 'Contains', 'Contains(s, sub)', 'Substring test', (a) => toStr(a[0]).includes(toStr(a[1])));
def('String', 'StartsWith', 'StartsWith(s, p)', 'Prefix test', (a) => toStr(a[0]).startsWith(toStr(a[1])));
def('String', 'EndsWith', 'EndsWith(s, p)', 'Suffix test', (a) => toStr(a[0]).endsWith(toStr(a[1])));
def('String', 'IndexOf', 'IndexOf(s, sub)', 'Find position', (a) => toStr(a[0]).indexOf(toStr(a[1])));
def('String', 'PadLeft', 'PadLeft(s, n, [ch])', 'Pad left', (a) =>
  toStr(a[0]).padStart(toNumber(a[1]), a[2] == null ? ' ' : toStr(a[2])),
);
def('String', 'PadRight', 'PadRight(s, n, [ch])', 'Pad right', (a) =>
  toStr(a[0]).padEnd(toNumber(a[1]), a[2] == null ? ' ' : toStr(a[2])),
);
def('String', 'Concat', 'Concat(...)', 'Join arguments', (a) => a.map(toStr).join(''));
def('String', 'Split', 'Split(s, sep)', 'Split to array', (a) => toStr(a[0]).split(toStr(a[1])));
def('String', 'Join', 'Join(arr, sep)', 'Join array', (a) =>
  (Array.isArray(a[0]) ? a[0] : []).map(toStr).join(toStr(a[1])),
);
def('String', 'Proper', 'Proper(s)', 'Title case', (a) =>
  toStr(a[0]).replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()),
);

// --- Math -------------------------------------------------------------------
def('Math', 'Abs', 'Abs(n)', 'Absolute value', (a) => Math.abs(toNumber(a[0])));
def('Math', 'Round', 'Round(n, [d])', 'Round', (a) => {
  const f = 10 ** (a[1] == null ? 0 : toNumber(a[1]));
  return Math.round(toNumber(a[0]) * f) / f;
});
def('Math', 'Ceiling', 'Ceiling(n)', 'Round up', (a) => Math.ceil(toNumber(a[0])));
def('Math', 'Floor', 'Floor(n)', 'Round down', (a) => Math.floor(toNumber(a[0])));
def('Math', 'Truncate', 'Truncate(n)', 'Towards zero', (a) => Math.trunc(toNumber(a[0])));
def('Math', 'Sqrt', 'Sqrt(n)', 'Square root', (a) => Math.sqrt(toNumber(a[0])));
def('Math', 'Pow', 'Pow(n, e)', 'Power', (a) => Math.pow(toNumber(a[0]), toNumber(a[1])));
def('Math', 'Mod', 'Mod(a, b)', 'Modulo', (a) => toNumber(a[0]) % toNumber(a[1]));
def('Math', 'Sign', 'Sign(n)', 'Sign', (a) => Math.sign(toNumber(a[0])));
def('Math', 'Random', 'Random([max])', 'Random number', (a) =>
  a[0] == null ? Math.random() : Math.floor(Math.random() * toNumber(a[0])),
);
def('Math', 'Pi', 'Pi()', 'π', () => Math.PI);

// --- Logic ------------------------------------------------------------------
def('Logic', 'If', 'If(cond, a, b)', 'Conditional', (a) => (toBool(a[0]) ? a[1] : a[2]));
def('Logic', 'Iif', 'Iif(cond, a, b)', 'Conditional', (a) => (toBool(a[0]) ? a[1] : a[2]));
def('Logic', 'IsNull', 'IsNull(v)', 'Null test', (a) => a[0] == null);
def('Logic', 'IsEmpty', 'IsEmpty(v)', 'Empty test', (a) => a[0] == null || a[0] === '' || (Array.isArray(a[0]) && a[0].length === 0));
def('Logic', 'Coalesce', 'Coalesce(...)', 'First non-null', (a) => a.find((v) => v != null) ?? null);
def('Logic', 'Switch', 'Switch(v, c1, r1, ..., [default])', 'Multi-branch', (a) => {
  const v = a[0];
  let i = 1;
  for (; i + 1 < a.length; i += 2) if (compare(v, a[i]) === 0) return a[i + 1];
  return i < a.length ? a[i] : null;
});
def('Logic', 'Choose', 'Choose(idx, ...)', 'Pick by 1-based index', (a) => a[toNumber(a[0])] ?? null);

// --- Date -------------------------------------------------------------------
def('Date', 'Now', 'Now()', 'Current datetime', () => new Date());
def('Date', 'Today', 'Today()', 'Current date', () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
});
def('Date', 'Year', 'Year(d)', 'Year', (a) => toDate(a[0])?.getFullYear() ?? 0);
def('Date', 'Month', 'Month(d)', 'Month 1-12', (a) => (toDate(a[0])?.getMonth() ?? -1) + 1);
def('Date', 'Day', 'Day(d)', 'Day of month', (a) => toDate(a[0])?.getDate() ?? 0);
def('Date', 'Hour', 'Hour(d)', 'Hour', (a) => toDate(a[0])?.getHours() ?? 0);
def('Date', 'Minute', 'Minute(d)', 'Minute', (a) => toDate(a[0])?.getMinutes() ?? 0);
def('Date', 'Second', 'Second(d)', 'Second', (a) => toDate(a[0])?.getSeconds() ?? 0);
def('Date', 'DayOfWeek', 'DayOfWeek(d)', 'Weekday 0-6', (a) => toDate(a[0])?.getDay() ?? 0);
def('Date', 'AddDays', 'AddDays(d, n)', 'Add days', (a) => {
  const d = toDate(a[0]); if (!d) return null;
  return new Date(d.getTime() + toNumber(a[1]) * 86400000);
});
def('Date', 'AddMonths', 'AddMonths(d, n)', 'Add months', (a) => {
  const d = toDate(a[0]); if (!d) return null;
  return new Date(d.getFullYear(), d.getMonth() + toNumber(a[1]), d.getDate());
});
def('Date', 'AddYears', 'AddYears(d, n)', 'Add years', (a) => {
  const d = toDate(a[0]); if (!d) return null;
  return new Date(d.getFullYear() + toNumber(a[1]), d.getMonth(), d.getDate());
});
def('Date', 'DateDiff', 'DateDiff(a, b, [unit])', 'Difference (days default)', (a) => {
  const d1 = toDate(a[0]); const d2 = toDate(a[1]);
  if (!d1 || !d2) return 0;
  const ms = d2.getTime() - d1.getTime();
  const unit = toStr(a[2] ?? 'days').toLowerCase();
  const div = unit.startsWith('sec') ? 1000 : unit.startsWith('min') ? 60000 : unit.startsWith('hour') ? 3600000 : 86400000;
  return Math.floor(ms / div);
});

// --- Format / convert -------------------------------------------------------
def('Format', 'Format', 'Format(v, spec)', 'Format value (.NET-style)', (a) => applyFormatSpec(a[0], toStr(a[1])));
def('Format', 'FormatNumber', 'FormatNumber(v, [dec])', 'Number with grouping', (a) =>
  formatNumber(toNumber(a[0]), a[1] == null ? 2 : toNumber(a[1]), true),
);
def('Format', 'FormatDate', 'FormatDate(v, pattern)', 'Format a date', (a) => {
  const d = toDate(a[0]);
  return d ? formatDate(d, toStr(a[1])) : '';
});
def('Format', 'FormatPercent', 'FormatPercent(v, [dec])', 'Percentage', (a) =>
  formatNumber(toNumber(a[0]) * 100, a[1] == null ? 1 : toNumber(a[1]), true) + '%',
);
def('Convert', 'ToNumber', 'ToNumber(v)', 'Parse number', (a) => toNumber(a[0]));
def('Convert', 'ToString', 'ToString(v)', 'To text', (a) => toStr(a[0]));
def('Convert', 'ToDate', 'ToDate(v)', 'Parse date', (a) => toDate(a[0]));
def('Convert', 'ToBool', 'ToBool(v)', 'To boolean', (a) => toBool(a[0]));

// --- Aggregate placeholders (the evaluator implements the real logic, but
//     these entries make them discoverable in the function browser). ---------
const aggDoc: Array<[string, string]> = [
  ['Sum', 'Sum of an expression over data band rows'],
  ['Avg', 'Average over rows'],
  ['Count', 'Row count'],
  ['CountDistinct', 'Distinct value count'],
  ['Min', 'Minimum over rows'],
  ['Max', 'Maximum over rows'],
  ['First', 'First row value'],
  ['Last', 'Last row value'],
];
for (const [name, desc] of aggDoc) {
  def('Aggregate', name, `${name}(expr, [source])`, desc, () => null);
}
