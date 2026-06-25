import { useMemo, useRef, useState, type ReactNode } from 'react';
import { allFunctions, evaluate } from '../expression';
import { toStr, type Value } from '../expression/values';
import { useStore } from '../store';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { useDataScope } from './useData';

type SideTab = 'fields' | 'functions';

const OPERATORS = ['+', '-', '*', '/', '%', '(', ')', '==', '!=', '>', '<', '>=', '<=', '&&', '||', '!', '? :', '&'];

export function ExpressionEditor({
  value,
  mode,
  title,
  onApply,
  onClose,
}: {
  value: string;
  /** 'expression' = pure expression; 'template' = wrapped in [..] on apply. */
  mode: 'expression' | 'template';
  title?: string;
  onApply: (value: string) => void;
  onClose: () => void;
}) {
  const report = useStore((s) => s.report);
  const scope = useDataScope();

  const initial = mode === 'template' ? unwrap(value) : value;
  const [expr, setExpr] = useState(initial);
  const [tab, setTab] = useState<SideTab>('fields');
  const [search, setSearch] = useState('');
  const taRef = useRef<HTMLTextAreaElement>(null);

  const result = useMemo(() => {
    if (!scope) return { ok: true, text: '(no data loaded)', type: 'unknown' };
    if (!expr.trim()) return { ok: true, text: '', type: 'empty' };
    const r = evaluate(expr, scope);
    if (r.error) return { ok: false, text: r.error, type: 'error' };
    return { ok: true, text: previewValue(r.value), type: typeName(r.value) };
  }, [expr, scope]);

  const insert = (text: string, caretBack = 0) => {
    const ta = taRef.current;
    const start = ta?.selectionStart ?? expr.length;
    const end = ta?.selectionEnd ?? expr.length;
    const next = expr.slice(0, start) + text + expr.slice(end);
    setExpr(next);
    requestAnimationFrame(() => {
      ta?.focus();
      const pos = start + text.length - caretBack;
      ta?.setSelectionRange(pos, pos);
    });
  };

  const apply = () => {
    onApply(mode === 'template' ? `[${expr}]` : expr);
    onClose();
  };

  return (
    <Dialog
      title={title ?? 'Expression Editor'}
      icon="fx"
      onClose={onClose}
      width={860}
      height={620}
      footer={
        <>
          <span className="foot-left">
            <Icon name="fx" size={14} />
            {mode === 'template' ? 'Inserted as [expression] into the text' : 'Pure expression'}
          </span>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={apply}><Icon name="check" size={14} /> Apply</Button>
        </>
      }
    >
      <div className="expr-editor">
        <div className="expr-side">
          <div className="expr-side-tabs">
            <button className={`expr-side-tab${tab === 'fields' ? ' is-active' : ''}`} onClick={() => setTab('fields')}>Data & Fields</button>
            <button className={`expr-side-tab${tab === 'functions' ? ' is-active' : ''}`} onClick={() => setTab('functions')}>Functions</button>
          </div>
          <div className="expr-side-search">
            <div className="text-input" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 9px' }}>
              <Icon name="search" size={13} />
              <input
                style={{ border: 'none', background: 'transparent', outline: 'none', color: 'inherit', width: '100%', height: 26 }}
                placeholder={tab === 'fields' ? 'Search fields…' : 'Search functions…'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="expr-side-list">
            {tab === 'fields' ? <FieldsList report={report} search={search} onInsert={(t) => insert(t)} /> : <FunctionsList search={search} onInsert={insert} />}
          </div>
        </div>

        <div className="expr-main">
          <div className="expr-ops">
            {OPERATORS.map((op) => (
              <button key={op} className="expr-op" onClick={() => insert(` ${op.replace(' ', '')} `)} title={`Insert ${op}`}>
                {op}
              </button>
            ))}
          </div>
          <textarea
            ref={taRef}
            className="expr-code"
            spellCheck={false}
            value={expr}
            placeholder={'e.g.  Format(items.qty * items.price, "C2")'}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) apply(); }}
            autoFocus
          />
          <div className={`expr-result${result.ok ? '' : ' is-error'}`}>
            <div className="expr-result-label">
              <Icon name={result.ok ? 'check' : 'close'} size={12} />
              Result <span className="res-type">{result.type}</span>
            </div>
            <div className="expr-result-value">{result.text || '—'}</div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

// --- collapsible tree group --------------------------------------------------
function TreeGroup({ label, icon, color, count, children, defaultOpen = true, forceOpen }: { label: string; icon?: string; color?: string; count?: number; children: ReactNode; defaultOpen?: boolean; forceOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const isOpen = forceOpen ?? open;
  return (
    <div className="etree-group">
      <div className="etree-grouphead" onClick={() => setOpen((o) => !o)}>
        <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={12} />
        {icon && <span className="etree-gicon" style={{ color }}><Icon name={icon} size={13} /></span>}
        <span className="etree-glabel">{label}</span>
        {count != null && <span className="etree-gcount">{count}</span>}
      </div>
      {isOpen && <div className="etree-children">{children}</div>}
    </div>
  );
}

interface FNode { name: string; path: string; type?: string; children: FNode[] }

function buildFieldTree(fields: Array<{ path: string; type: string }>): FNode[] {
  const root: FNode[] = [];
  for (const f of fields) {
    const parts = f.path.split('.');
    let level = root;
    let acc = '';
    parts.forEach((part, i) => {
      acc = acc ? `${acc}.${part}` : part;
      let node = level.find((n) => n.name === part);
      if (!node) { node = { name: part, path: acc, children: [] }; level.push(node); }
      if (i === parts.length - 1) node.type = f.type;
      level = node.children;
    });
  }
  return root;
}

function FieldNode({ node, prefix, depth, onInsert }: { node: FNode; prefix: string; depth: number; onInsert: (t: string) => void }) {
  const [open, setOpen] = useState(depth < 2);
  const full = `${prefix}.${node.path}`;
  const branch = node.children.length > 0;
  return (
    <>
      <div className="etree-leaf" style={{ paddingLeft: 8 + depth * 13 }} onClick={() => (branch ? setOpen((o) => !o) : onInsert(full))}>
        <span className="etree-twist">{branch ? <Icon name={open ? 'chevronDown' : 'chevronRight'} size={11} /> : <span className="etree-dot" />}</span>
        <span className="etree-name">{node.name}</span>
        {node.type && <span className="etree-type">{node.type}</span>}
        {!branch && <span className="etree-ins" onClick={(e) => { e.stopPropagation(); onInsert(full); }}>insert</span>}
      </div>
      {branch && open && node.children.map((c) => <FieldNode key={c.path} node={c} prefix={prefix} depth={depth + 1} onInsert={onInsert} />)}
    </>
  );
}

function FieldsList({ report, search, onInsert }: { report: ReturnType<typeof useStore.getState>['report']; search: string; onInsert: (t: string) => void }) {
  const q = search.toLowerCase();
  const match = (s: string) => !q || s.toLowerCase().includes(q);
  const SYSTEM = ['PageNumber', 'TotalPages', 'RowNumber', 'Now', 'Today', 'ReportName'];

  return (
    <>
      {report.dataSources.map((ds) => {
        const filtered = ds.fields.filter((f) => match(f.name) || match(ds.name));
        if (filtered.length === 0 && !match(ds.name)) return null;
        const tree = buildFieldTree((filtered.length ? filtered : ds.fields).map((f) => ({ path: f.path, type: f.type })));
        return (
          <TreeGroup key={ds.id} label={ds.name} icon="database" color="var(--accent)" count={ds.fields.length} forceOpen={q ? true : undefined}>
            {tree.map((n) => <FieldNode key={n.path} node={n} prefix={ds.name} depth={0} onInsert={onInsert} />)}
          </TreeGroup>
        );
      })}
      {report.variables.some((v) => match(v.name)) && (
        <TreeGroup label="Variables" icon="fx" color="#8b5cf6" count={report.variables.length}>
          {report.variables.filter((v) => match(v.name)).map((v) => (
            <div key={v.id} className="etree-leaf" style={{ paddingLeft: 8 }} onClick={() => onInsert(v.name)}>
              <span className="etree-twist"><span className="etree-dot" /></span>
              <span className="etree-name">{v.name}</span>
              <span className="etree-desc">{v.expression}</span>
            </div>
          ))}
        </TreeGroup>
      )}
      {report.parameters.some((p) => match(p.name)) && (
        <TreeGroup label="Parameters" icon="settings" color="#0ea5e9" count={report.parameters.length}>
          {report.parameters.filter((p) => match(p.name)).map((p) => (
            <div key={p.id} className="etree-leaf" style={{ paddingLeft: 8 }} onClick={() => onInsert(p.name)}>
              <span className="etree-twist"><span className="etree-dot" /></span>
              <span className="etree-name">{p.name}</span><span className="etree-type">{p.type}</span>
            </div>
          ))}
        </TreeGroup>
      )}
      <TreeGroup label="System" icon="page" color="#64748b" count={SYSTEM.length}>
        {SYSTEM.filter(match).map((s) => (
          <div key={s} className="etree-leaf" style={{ paddingLeft: 8 }} onClick={() => onInsert(s)}>
            <span className="etree-twist"><span className="etree-dot" /></span>
            <span className="etree-name">{s}</span>
          </div>
        ))}
      </TreeGroup>
    </>
  );
}

function FunctionsList({ search, onInsert }: { search: string; onInsert: (t: string, caretBack?: number) => void }) {
  const q = search.toLowerCase();
  const groups = useMemo(() => {
    const byCat = new Map<string, ReturnType<typeof allFunctions>>();
    for (const f of allFunctions()) {
      if (q && !f.name.toLowerCase().includes(q) && !f.description.toLowerCase().includes(q)) continue;
      const arr = byCat.get(f.category) ?? [];
      arr.push(f);
      byCat.set(f.category, arr);
    }
    return [...byCat.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [q]);

  return (
    <>
      {groups.map(([cat, fns]) => (
        <TreeGroup key={cat} label={cat} icon="fx" color="var(--accent)" count={fns.length} forceOpen={q ? true : undefined}>
          {fns.map((f) => (
            <div key={f.name} className="etree-leaf etree-fn" onClick={() => onInsert(`${f.name}()`, 1)} title={f.signature} style={{ paddingLeft: 8 }}>
              <span className="etree-twist"><span className="etree-dot" /></span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="etree-sig">{f.signature}</div>
                <div className="etree-desc">{f.description}</div>
              </div>
            </div>
          ))}
        </TreeGroup>
      ))}
    </>
  );
}

function unwrap(v: string): string {
  const m = /^\s*\[([\s\S]*)\]\s*$/.exec(v);
  return m ? m[1] : v;
}

function typeName(v: Value): string {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return 'array';
  if (v instanceof Date) return 'date';
  return typeof v;
}

function previewValue(v: Value): string {
  if (v === null || v === undefined) return 'null';
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    try { return JSON.stringify(v, null, 2).slice(0, 600); } catch { return toStr(v); }
  }
  return toStr(v);
}
