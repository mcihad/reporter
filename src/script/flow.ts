import { evaluate, type EvalScope, type SourceState } from '../expression';
import { compare, toBool, toNumber, toStr } from '../expression/values';
import type { DataBundle } from '../data/datasource';
import type { FlowEdge, FlowNode, ReportFlow } from '../model/types';

export type Row = Record<string, unknown>;

export interface FlowNodeSpec {
  type: string;
  label: string;
  color: string;
  inputs: number;
  outputs: number;
  /** Default data payload for a new node of this type. */
  data: () => Record<string, unknown>;
  description: string;
}

/** Catalogue of flow node types — the building blocks of a data pipeline. */
export const FLOW_NODES: Record<string, FlowNodeSpec> = {
  source: { type: 'source', label: 'Source', color: '#0ea5e9', inputs: 0, outputs: 1, data: () => ({ sourceId: '' }), description: 'Reads rows from a data source' },
  filter: { type: 'filter', label: 'Filter', color: '#f59e0b', inputs: 1, outputs: 1, data: () => ({ expr: 'true' }), description: 'Keeps rows matching an expression' },
  sort: { type: 'sort', label: 'Sort', color: '#8b5cf6', inputs: 1, outputs: 1, data: () => ({ field: '', desc: false }), description: 'Orders rows by a field' },
  map: { type: 'map', label: 'Compute', color: '#10b981', inputs: 1, outputs: 1, data: () => ({ field: 'total', expr: 'qty * price' }), description: 'Adds a computed field to each row' },
  aggregate: { type: 'aggregate', label: 'Aggregate', color: '#ec4899', inputs: 1, outputs: 1, data: () => ({ groupBy: '', agg: 'sum', field: '', as: 'value' }), description: 'Groups rows and aggregates a field' },
  limit: { type: 'limit', label: 'Limit', color: '#64748b', inputs: 1, outputs: 1, data: () => ({ count: 10 }), description: 'Takes the first N rows' },
  output: { type: 'output', label: 'Output', color: '#22c55e', inputs: 1, outputs: 0, data: () => ({ name: 'result' }), description: 'Exposes the result as a named data set' },
};

function rowScope(row: Row): EvalScope {
  const state: SourceState = { rows: [row], root: row, index: 0 };
  return {
    sources: new Map([['_', state]]),
    activeSource: '_',
    variables: {},
    parameters: {},
    system: { pageNumber: 1, totalPages: 1, rowNumber: 1, now: new Date(), reportName: '' },
  };
}

function evalRow(expr: string, row: Row): unknown {
  return evaluate(expr, rowScope(row)).value;
}

/** Execute a single node, recursively resolving its inputs. */
export function executeNode(nodeId: string, flow: ReportFlow, bundle: DataBundle, seen = new Set<string>()): Row[] {
  if (seen.has(nodeId)) return [];
  seen.add(nodeId);
  const node = flow.nodes.find((n) => n.id === nodeId);
  if (!node) return [];

  const inputRows = (): Row[] => {
    const edge = flow.edges.find((e) => e.to === nodeId);
    return edge ? executeNode(edge.from, flow, bundle, seen) : [];
  };

  switch (node.type) {
    case 'source': {
      const src = bundle.get(String(node.data.sourceId));
      return src ? src.rows : [];
    }
    case 'filter':
      return inputRows().filter((r) => toBool(evalRow(String(node.data.expr || 'true'), r)));
    case 'sort': {
      const field = String(node.data.field);
      const desc = Boolean(node.data.desc);
      return [...inputRows()].sort((a, b) => (desc ? -1 : 1) * compare(a[field], b[field]));
    }
    case 'map': {
      const field = String(node.data.field || 'value');
      const expr = String(node.data.expr || '0');
      return inputRows().map((r) => ({ ...r, [field]: evalRow(expr, r) }));
    }
    case 'limit':
      return inputRows().slice(0, toNumber(node.data.count));
    case 'aggregate':
      return aggregate(inputRows(), node);
    case 'output':
      return inputRows();
    default:
      return inputRows();
  }
}

function aggregate(rows: Row[], node: FlowNode): Row[] {
  const groupBy = String(node.data.groupBy);
  const field = String(node.data.field);
  const agg = String(node.data.agg);
  const as = String(node.data.as || 'value');
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = groupBy ? toStr(r[groupBy]) : '__all__';
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(r);
  }
  const out: Row[] = [];
  for (const [key, items] of groups) {
    const values = items.map((r) => toNumber(r[field]));
    let result: number;
    switch (agg) {
      case 'count': result = items.length; break;
      case 'avg': result = values.reduce((s, v) => s + v, 0) / (values.length || 1); break;
      case 'min': result = Math.min(...values); break;
      case 'max': result = Math.max(...values); break;
      default: result = values.reduce((s, v) => s + v, 0);
    }
    out.push({ ...(groupBy ? { [groupBy]: key } : {}), [as]: result, _count: items.length });
  }
  return out;
}

/** Resolve the result of the first Output node, for preview. */
export function executeFlow(flow: ReportFlow, bundle: DataBundle): { name: string; rows: Row[] } | null {
  const output = flow.nodes.find((n) => n.type === 'output');
  if (!output) return null;
  return { name: String(output.data.name || 'result'), rows: executeNode(output.id, flow, bundle) };
}

export type { FlowEdge, FlowNode };
