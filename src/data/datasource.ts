import type { DataField, DataSourceDef } from '../model/types';
import { getByPath, inferType } from './path';

export interface ResolvedSource {
  id: string;
  name: string;
  root: unknown;
  rows: Record<string, unknown>[];
  error?: string;
  loading?: boolean;
}

export type DataBundle = Map<string, ResolvedSource>;

/** Extract the row array from a parsed document using `rowsPath`. */
export function extractRows(root: unknown, rowsPath?: string): Record<string, unknown>[] {
  let value: unknown = rowsPath ? getByPath(root, rowsPath) : root;
  if (value == null && Array.isArray(root)) value = root;
  if (Array.isArray(value)) return value as Record<string, unknown>[];
  if (value && typeof value === 'object') return [value as Record<string, unknown>];
  return [];
}

/** Resolve an inline JSON source synchronously. */
export function resolveInline(def: DataSourceDef): ResolvedSource {
  try {
    const text = def.config.inline ?? '[]';
    const root = JSON.parse(text);
    return { id: def.id, name: def.name, root, rows: extractRows(root, def.config.rowsPath) };
  } catch (e) {
    return { id: def.id, name: def.name, root: null, rows: [], error: (e as Error).message };
  }
}

/** Resolve a REST source by fetching its endpoint. */
export async function resolveRest(def: DataSourceDef): Promise<ResolvedSource> {
  const { url, method = 'GET', headers, body } = def.config;
  if (!url) return { id: def.id, name: def.name, root: null, rows: [], error: 'No URL configured' };
  try {
    const res = await fetch(url, {
      method,
      headers: { Accept: 'application/json', ...(headers ?? {}) },
      body: method === 'POST' ? body : undefined,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const root = await res.json();
    return { id: def.id, name: def.name, root, rows: extractRows(root, def.config.rowsPath) };
  } catch (e) {
    return { id: def.id, name: def.name, root: null, rows: [], error: (e as Error).message };
  }
}

export async function resolveSource(def: DataSourceDef): Promise<ResolvedSource> {
  if (def.kind === 'rest') return resolveRest(def);
  if (def.kind === 'csv') return resolveCsv(def);
  return resolveInline(def);
}

function resolveCsv(def: DataSourceDef): ResolvedSource {
  try {
    const text = (def.config.inline ?? '').trim();
    const lines = text.split(/\r?\n/);
    if (lines.length === 0) return { id: def.id, name: def.name, root: [], rows: [] };
    const headers = splitCsvLine(lines[0]);
    const rows = lines.slice(1).filter((l) => l.trim()).map((line) => {
      const cells = splitCsvLine(line);
      const obj: Record<string, unknown> = {};
      headers.forEach((h, i) => {
        const v = cells[i] ?? '';
        const num = Number(v);
        obj[h] = v !== '' && !Number.isNaN(num) ? num : v;
      });
      return obj;
    });
    return { id: def.id, name: def.name, root: rows, rows };
  } catch (e) {
    return { id: def.id, name: def.name, root: null, rows: [], error: (e as Error).message };
  }
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (inQuotes) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') inQuotes = false;
      else cur += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { out.push(cur); cur = ''; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/**
 * Discover the field schema of a source by walking a sample row up to a depth.
 * Nested objects are flattened with dotted names; arrays are reported as such.
 */
export function discoverFields(rows: Record<string, unknown>[], maxDepth = 3): DataField[] {
  const sample = rows.find((r) => r && typeof r === 'object');
  if (!sample) return [];
  const fields: DataField[] = [];
  const walk = (obj: Record<string, unknown>, prefix: string, depth: number) => {
    for (const [key, value] of Object.entries(obj)) {
      const name = prefix ? `${prefix}.${key}` : key;
      const type = inferType(value);
      fields.push({ name, path: name, type });
      if (type === 'object' && depth < maxDepth && value) {
        walk(value as Record<string, unknown>, name, depth + 1);
      }
    }
  };
  walk(sample, '', 1);
  return fields;
}

/** Re-derive a definition's `fields` from freshly resolved rows. */
export function syncFields(def: DataSourceDef, resolved: ResolvedSource): DataField[] {
  if (resolved.error || resolved.rows.length === 0) return def.fields;
  return discoverFields(resolved.rows);
}
