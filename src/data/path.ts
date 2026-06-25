/**
 * A pragmatic JSONPath-style accessor used to bind report fields to nested
 * data. Supports:
 *   - dotted members:        data.items.name
 *   - bracket indices:       items[0].sku
 *   - bracket keys:          obj["weird key"]
 *   - leading $ root:        $.data.items
 *   - wildcard collect:      items[*].price   -> array of all prices
 */

export type PathSegment =
  | { kind: 'key'; key: string }
  | { kind: 'index'; index: number }
  | { kind: 'wildcard' };

export function parsePath(path: string): PathSegment[] {
  const segments: PathSegment[] = [];
  let i = 0;
  const n = path.length;
  const trimmed = path.trim();
  if (trimmed === '' || trimmed === '$') return [];

  while (i < n) {
    const c = path[i];
    if (c === '$') { i++; continue; }
    if (c === '.') { i++; continue; }
    if (c === '[') {
      i++;
      if (path[i] === '*') {
        segments.push({ kind: 'wildcard' });
        i++;
        while (i < n && path[i] !== ']') i++;
        i++;
        continue;
      }
      if (path[i] === '"' || path[i] === "'") {
        const q = path[i++];
        let key = '';
        while (i < n && path[i] !== q) key += path[i++];
        i++; // quote
        while (i < n && path[i] !== ']') i++;
        i++; // ]
        segments.push({ kind: 'key', key });
        continue;
      }
      let num = '';
      while (i < n && path[i] !== ']') num += path[i++];
      i++; // ]
      segments.push({ kind: 'index', index: parseInt(num, 10) });
      continue;
    }
    // bare key up to next . or [
    let key = '';
    while (i < n && path[i] !== '.' && path[i] !== '[') key += path[i++];
    if (key) segments.push({ kind: 'key', key });
  }
  return segments;
}

/** Resolve a path against a root object. Returns undefined on miss. */
export function getByPath(root: unknown, path: string): unknown {
  const segs = parsePath(path);
  return resolveSegments(root, segs);
}

function resolveSegments(value: unknown, segs: PathSegment[]): unknown {
  let current: unknown = value;
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    if (current == null) return undefined;
    if (seg.kind === 'wildcard') {
      if (!Array.isArray(current)) return undefined;
      const rest = segs.slice(s + 1);
      return current.map((item) => resolveSegments(item, rest));
    }
    if (seg.kind === 'index') {
      current = Array.isArray(current) ? current[seg.index] : undefined;
    } else {
      current = (current as Record<string, unknown>)[seg.key];
    }
  }
  return current;
}

/** Set a value at a path, creating intermediate objects/arrays as needed. */
export function setByPath(root: Record<string, unknown>, path: string, value: unknown): void {
  const segs = parsePath(path).filter((s) => s.kind !== 'wildcard');
  let cur: Record<string, unknown> | unknown[] = root;
  for (let i = 0; i < segs.length - 1; i++) {
    const seg = segs[i];
    const key = seg.kind === 'index' ? seg.index : seg.key;
    const next = segs[i + 1];
    if ((cur as Record<string | number, unknown>)[key as never] == null) {
      (cur as Record<string | number, unknown>)[key as never] = next.kind === 'index' ? [] : {};
    }
    cur = (cur as Record<string | number, unknown>)[key as never] as Record<string, unknown>;
  }
  const last = segs[segs.length - 1];
  if (last) (cur as Record<string | number, unknown>)[(last.kind === 'index' ? last.index : last.key) as never] = value;
}

/** Infer a column type from a sample value. */
export function inferType(value: unknown): 'string' | 'number' | 'boolean' | 'date' | 'object' | 'array' {
  if (Array.isArray(value)) return 'array';
  if (value === null || value === undefined) return 'string';
  switch (typeof value) {
    case 'number': return 'number';
    case 'boolean': return 'boolean';
    case 'object': return 'object';
    case 'string':
      return /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2})?/.test(value) ? 'date' : 'string';
    default: return 'string';
  }
}
