import { useState } from 'react';
import { Icon } from '../ui/Icon';

/** A collapsible JSON tree. Each node offers its path for binding. */
export function JsonTree({
  data,
  onPick,
  rootLabel = '$',
  pickMode = 'all',
}: {
  data: unknown;
  onPick?: (path: string, isArray: boolean) => void;
  rootLabel?: string;
  /** 'arrays' shows the pick action only on array nodes (e.g. choosing rows). */
  pickMode?: 'all' | 'arrays';
}) {
  return (
    <div className="jtree">
      <Node value={data} path="" label={rootLabel} depth={0} onPick={onPick} pickMode={pickMode} defaultOpen />
    </div>
  );
}

function typeOf(v: unknown): 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null' {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v as 'object' | 'string' | 'number' | 'boolean';
}

function Node({
  value,
  path,
  label,
  depth,
  onPick,
  pickMode = 'all',
  defaultOpen,
  isIndex,
}: {
  value: unknown;
  path: string;
  label: string;
  depth: number;
  onPick?: (path: string, isArray: boolean) => void;
  pickMode?: 'all' | 'arrays';
  defaultOpen?: boolean;
  isIndex?: boolean;
}) {
  const t = typeOf(value);
  const branch = t === 'object' || t === 'array';
  const [open, setOpen] = useState(depth < 1 || !!defaultOpen);

  const entries: Array<{ key: string; child: unknown; childPath: string; isIndex: boolean }> = [];
  if (t === 'object') {
    for (const [k, v] of Object.entries(value as object)) {
      entries.push({ key: k, child: v, childPath: path ? `${path}.${k}` : k, isIndex: false });
    }
  } else if (t === 'array') {
    const arr = value as unknown[];
    const limit = Math.min(arr.length, 50);
    for (let i = 0; i < limit; i++) {
      entries.push({ key: String(i), child: arr[i], childPath: `${path}[${i}]`, isIndex: true });
    }
  }

  return (
    <div>
      <div className="jtree-row" style={{ paddingLeft: depth * 14 }}>
        <span className="jtree-toggle" onClick={() => branch && setOpen((o) => !o)}>
          {branch ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={11} /> : null}
        </span>
        <span className={isIndex ? 'jtree-muted' : 'jtree-key'}>{label}</span>
        <span className="jtree-colon">:</span>
        {branch ? (
          <span className="jtree-muted">
            &nbsp;{t === 'array' ? `Array(${(value as unknown[]).length})` : `Object{${Object.keys(value as object).length}}`}
          </span>
        ) : (
          <span className={`jtree-${t}`}>&nbsp;{renderLeaf(value, t)}</span>
        )}
        {onPick && path && (pickMode === 'all' || t === 'array') && (
          <span className="jtree-use" onClick={() => onPick(path, t === 'array')} title={`Use ${path}`}>
            {t === 'array' ? 'set rows' : 'insert'}
          </span>
        )}
      </div>
      {branch && open && entries.map((e) => (
        <Node key={e.childPath} value={e.child} path={e.childPath} label={e.key} depth={depth + 1} onPick={onPick} pickMode={pickMode} isIndex={e.isIndex} />
      ))}
      {branch && open && t === 'array' && (value as unknown[]).length > 50 && (
        <div className="jtree-muted" style={{ paddingLeft: (depth + 1) * 14 + 17 }}>… {(value as unknown[]).length - 50} more</div>
      )}
    </div>
  );
}

function renderLeaf(v: unknown, t: string): string {
  if (t === 'string') return `"${String(v).slice(0, 80)}"`;
  if (t === 'null') return 'null';
  return String(v);
}
