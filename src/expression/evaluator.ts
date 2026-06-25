import type { Node } from './ast';
import { makeSourceView, type EvalScope } from './context';
import { AGGREGATES, getFunction } from './functions';
import { parseExpression } from './parser';
import {
  compare,
  looseEquals,
  toBool,
  toNumber,
  toStr,
  type Value,
} from './values';

export class EvalError extends Error {}

const KEYWORDS: Record<string, Value> = {
  true: true,
  false: false,
  null: null,
  undefined: undefined,
  NaN: NaN,
  Infinity: Infinity,
};

/** Resolve a bare identifier against the scope chain. */
function resolveIdent(name: string, scope: EvalScope): Value {
  if (name in KEYWORDS) return KEYWORDS[name];

  switch (name) {
    case 'PageNumber': return scope.system.pageNumber;
    case 'TotalPages': return scope.system.totalPages;
    case 'RowNumber': return scope.system.rowNumber;
    case 'Now': return scope.system.now;
    case 'Today': {
      const d = scope.system.now;
      return new Date(d.getFullYear(), d.getMonth(), d.getDate());
    }
    case 'Date': return scope.system.now;
    case 'ReportName': return scope.system.reportName;
  }

  if (name in scope.parameters) return scope.parameters[name];
  if (name in scope.variables) return scope.variables[name];

  // Bare field from the active data source's current row.
  if (scope.activeSource) {
    const st = scope.sources.get(scope.activeSource);
    if (st && st.index >= 0) {
      const row = st.rows[st.index];
      if (row && name in row) return row[name];
    }
  }

  // A data source referenced by name -> a row/root view.
  const src = scope.sources.get(name);
  if (src) return makeSourceView(src);

  return undefined;
}

/** Find the data source referenced inside an aggregate argument, if any. */
function findSourceRef(node: Node, scope: EvalScope): string | undefined {
  let found: string | undefined;
  const visit = (n: Node) => {
    if (found) return;
    switch (n.kind) {
      case 'ident':
        if (scope.sources.has(n.name)) found = n.name;
        break;
      case 'member':
        visit(n.object);
        break;
      case 'index':
        visit(n.object);
        visit(n.index);
        break;
      case 'call':
        n.args.forEach(visit);
        visit(n.callee);
        break;
      case 'unary':
        visit(n.operand);
        break;
      case 'binary':
      case 'logical':
        visit(n.left);
        visit(n.right);
        break;
      case 'conditional':
        visit(n.test);
        visit(n.consequent);
        visit(n.alternate);
        break;
      case 'array':
        n.elements.forEach(visit);
        break;
      case 'object':
        n.entries.forEach((e) => visit(e.value));
        break;
    }
  };
  visit(node);
  return found;
}

/** Evaluate an aggregate (Sum/Avg/Count/...) over a data source's rows. */
function evalAggregate(name: string, args: Node[], scope: EvalScope): Value {
  const lname = name.toLowerCase();
  const argNode = args[0];
  // Optional explicit source as the last string-literal argument.
  let sourceId: string | undefined;
  const last = args[args.length - 1];
  if (args.length >= 2 && last.kind === 'str') sourceId = last.value;
  if (!sourceId && argNode) sourceId = findSourceRef(argNode, scope);
  if (!sourceId) sourceId = scope.activeSource;
  if (!sourceId) return lname === 'count' ? 0 : null;

  const st = scope.sources.get(sourceId);
  if (!st) return lname === 'count' ? 0 : null;

  const prevIndex = st.index;
  const values: Value[] = [];
  try {
    for (let i = 0; i < st.rows.length; i++) {
      st.index = i;
      values.push(argNode ? evalNode(argNode, scope) : 1);
    }
  } finally {
    st.index = prevIndex;
  }

  switch (lname) {
    case 'count':
      return values.length;
    case 'countdistinct':
      return new Set(values.map(toStr)).size;
    case 'sum':
      return values.reduce((s: number, v) => s + toNumber(v), 0);
    case 'avg':
    case 'average':
      return values.length ? values.reduce((s: number, v) => s + toNumber(v), 0) / values.length : 0;
    case 'min':
      return values.length ? values.reduce((m, v) => (compare(v, m) < 0 ? v : m)) : null;
    case 'max':
      return values.length ? values.reduce((m, v) => (compare(v, m) > 0 ? v : m)) : null;
    case 'first':
      return values[0] ?? null;
    case 'last':
      return values[values.length - 1] ?? null;
    default:
      return null;
  }
}

function evalNode(node: Node, scope: EvalScope): Value {
  switch (node.kind) {
    case 'num':
      return node.value;
    case 'str':
      return node.value;
    case 'ident':
      return resolveIdent(node.name, scope);

    case 'member': {
      const obj = evalNode(node.object, scope);
      if (obj == null) return undefined;
      return (obj as Record<string, unknown>)[node.property];
    }

    case 'index': {
      const obj = evalNode(node.object, scope);
      const idx = evalNode(node.index, scope);
      if (obj == null) return undefined;
      if (Array.isArray(obj)) return obj[toNumber(idx)];
      return (obj as Record<string, unknown>)[toStr(idx)];
    }

    case 'call': {
      if (node.callee.kind === 'ident') {
        const name = node.callee.name;
        if (AGGREGATES.has(name.toLowerCase())) return evalAggregate(name, node.args, scope);
        const fn = getFunction(name);
        if (fn) {
          const args = node.args.map((a) => evalNode(a, scope));
          return fn.impl(args);
        }
        throw new EvalError(`Unknown function '${name}'`);
      }
      // Method call on an object value.
      const target = node.callee.kind === 'member' ? evalNode(node.callee.object, scope) : undefined;
      const callee = evalNode(node.callee, scope);
      if (typeof callee !== 'function') throw new EvalError('Value is not callable');
      const args = node.args.map((a) => evalNode(a, scope));
      return (callee as (...a: Value[]) => Value).apply(target, args);
    }

    case 'unary': {
      const v = evalNode(node.operand, scope);
      if (node.op === '-') return -toNumber(v);
      if (node.op === '+') return toNumber(v);
      if (node.op === '!') return !toBool(v);
      return undefined;
    }

    case 'logical': {
      const left = evalNode(node.left, scope);
      if (node.op === '&&') return toBool(left) ? evalNode(node.right, scope) : left;
      if (node.op === '||') return toBool(left) ? left : evalNode(node.right, scope);
      // ?? nullish coalescing
      return left == null ? evalNode(node.right, scope) : left;
    }

    case 'binary': {
      const l = evalNode(node.left, scope);
      const r = evalNode(node.right, scope);
      switch (node.op) {
        case '+':
          // numeric add unless either side is a non-numeric string
          if (typeof l === 'string' || typeof r === 'string') {
            const ln = Number(l), rn = Number(r);
            if (!Number.isNaN(ln) && !Number.isNaN(rn) && l !== '' && r !== '') return ln + rn;
            return toStr(l) + toStr(r);
          }
          return toNumber(l) + toNumber(r);
        case '&':
          return toStr(l) + toStr(r);
        case '-':
          return toNumber(l) - toNumber(r);
        case '*':
          return toNumber(l) * toNumber(r);
        case '/':
          return toNumber(l) / toNumber(r);
        case '%':
          return toNumber(l) % toNumber(r);
        case '^':
          return Math.pow(toNumber(l), toNumber(r));
        case '==':
          return looseEquals(l, r);
        case '!=':
          return !looseEquals(l, r);
        case '<':
          return compare(l, r) < 0;
        case '<=':
          return compare(l, r) <= 0;
        case '>':
          return compare(l, r) > 0;
        case '>=':
          return compare(l, r) >= 0;
        default:
          throw new EvalError(`Unknown operator '${node.op}'`);
      }
    }

    case 'conditional':
      return toBool(evalNode(node.test, scope)) ? evalNode(node.consequent, scope) : evalNode(node.alternate, scope);

    case 'array':
      return node.elements.map((e) => evalNode(e, scope));

    case 'object': {
      const out: Record<string, Value> = {};
      for (const { key, value } of node.entries) out[key] = evalNode(value, scope);
      return out;
    }
  }
}

export interface EvalResult {
  value: Value;
  error?: string;
}

/** Evaluate a single expression string. Never throws — errors are captured. */
export function evaluate(expr: string, scope: EvalScope): EvalResult {
  try {
    const node = parseExpression(expr);
    return { value: evalNode(node, scope) };
  } catch (e) {
    return { value: undefined, error: (e as Error).message };
  }
}

const INTERP = /\[([^\][]*(?:\[[^\][]*\][^\][]*)*)\]/g;
const SENTINEL_LB = String.fromCharCode(1);
const SENTINEL_RB = String.fromCharCode(2);

/**
 * Interpolate a text template containing `[expression]` fragments.
 * `[[` and `]]` are literal brackets. Returns the joined string plus the raw
 * value when the template is a single expression (so number/date formats apply).
 */
export function interpolate(template: string, scope: EvalScope): { text: string; single?: Value } {
  if (!template.includes('[')) return { text: template };

  // Detect a template that is exactly one expression: "[expr]".
  const trimmed = template.trim();
  const singleMatch = /^\[([^\][]*(?:\[[^\][]*\][^\][]*)*)\]$/.exec(trimmed);
  if (singleMatch) {
    const res = evaluate(singleMatch[1], scope);
    return { text: res.error ? '#ERR' : toStr(res.value), single: res.value };
  }

  const text = template
    .split('[[').join(SENTINEL_LB)
    .split(']]').join(SENTINEL_RB)
    .replace(INTERP, (_m, expr) => {
      const res = evaluate(expr, scope);
      return res.error ? '#ERR' : toStr(res.value);
    })
    .split(SENTINEL_LB).join('[')
    .split(SENTINEL_RB).join(']');
  return { text };
}

/** List the field/source identifiers referenced by an expression (for analysis). */
export function referencedIdentifiers(expr: string): string[] {
  const out = new Set<string>();
  try {
    const collect = (n: Node) => {
      switch (n.kind) {
        case 'ident': out.add(n.name); break;
        case 'member': collect(n.object); break;
        case 'index': collect(n.object); collect(n.index); break;
        case 'call': n.args.forEach(collect); collect(n.callee); break;
        case 'unary': collect(n.operand); break;
        case 'binary': case 'logical': collect(n.left); collect(n.right); break;
        case 'conditional': collect(n.test); collect(n.consequent); collect(n.alternate); break;
        case 'array': n.elements.forEach(collect); break;
        case 'object': n.entries.forEach((e) => collect(e.value)); break;
      }
    };
    collect(parseExpression(expr));
  } catch { /* ignore parse errors */ }
  return [...out];
}
