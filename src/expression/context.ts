import type { Value } from './values';

/** Per-source runtime state during evaluation. */
export interface SourceState {
  /** All rows of the source, in current (filtered/sorted) order. */
  rows: Record<string, unknown>[];
  /** The full parsed document root (for non-row references). */
  root: unknown;
  /** Index of the current row, or -1 when not iterating. */
  index: number;
}

/** System / page-level values available to every expression. */
export interface SystemContext {
  pageNumber: number;
  totalPages: number;
  /** 1-based index of the current row within its data band. */
  rowNumber: number;
  /** Generation timestamp. */
  now: Date;
  /** Report name. */
  reportName: string;
}

export interface EvalScope {
  /** Active data source id whose current row supplies bare field names. */
  activeSource?: string;
  /** Map of source id -> state. */
  sources: Map<string, SourceState>;
  /** Report variables (lazy expressions are pre-evaluated by the caller). */
  variables: Record<string, Value>;
  /** Report parameters. */
  parameters: Record<string, Value>;
  system: SystemContext;
}

/**
 * A view over a data source that resolves member access against the current
 * row first, then the document root. This makes both `items.qty` (row) and
 * `items.company.name` (root) work naturally.
 */
export function makeSourceView(state: SourceState): unknown {
  const handler: ProxyHandler<Record<string, unknown>> = {
    get(_t, prop: string | symbol) {
      if (typeof prop === 'symbol') return undefined;
      if (prop === 'rows') return state.rows;
      if (prop === 'count') return state.rows.length;
      if (prop === 'index') return state.index;
      if (prop === 'root') return state.root;
      if (prop === 'current') return state.rows[state.index];
      const row = state.index >= 0 ? state.rows[state.index] : undefined;
      if (row && prop in row) return row[prop];
      const root = state.root as Record<string, unknown> | null;
      if (root && typeof root === 'object' && prop in root) return root[prop];
      return undefined;
    },
    has(_t, prop) {
      const row = state.index >= 0 ? state.rows[state.index] : undefined;
      if (row && typeof prop === 'string' && prop in row) return true;
      const root = state.root as Record<string, unknown> | null;
      return !!(root && typeof prop === 'string' && prop in root);
    },
  };
  return new Proxy({}, handler);
}

export function emptyScope(): EvalScope {
  return {
    sources: new Map(),
    variables: {},
    parameters: {},
    system: {
      pageNumber: 1,
      totalPages: 1,
      rowNumber: 1,
      now: new Date(),
      reportName: '',
    },
  };
}
