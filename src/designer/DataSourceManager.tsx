import { useMemo, useState } from 'react';
import { discoverFields } from '../data';
import { buildScope } from '../render/scope';
import { evaluate } from '../expression';
import { toBool, toStr } from '../expression/values';
import type { DataSourceDef } from '../model/types';
import { useStore } from '../store';
import { Dialog } from '../ui/Dialog';
import { Button, Field, IconButton, Select, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { JsonTree } from './JsonTree';
import { useResolvedData } from './useData';

type Pane = 'structure' | 'preview' | 'fields';

export function DataSourceManager({ onClose }: { onClose: () => void }) {
  const report = useStore((s) => s.report);
  const updateDataSources = useStore((s) => s.updateDataSources);
  const { bundle, loading, refresh } = useResolvedData();

  const [selectedId, setSelectedId] = useState<string | null>(report.dataSources[0]?.id ?? null);
  const [pane, setPane] = useState<Pane>('structure');
  const [filter, setFilter] = useState('');

  const source = report.dataSources.find((d) => d.id === selectedId) ?? null;
  const resolved = source ? bundle.get(source.id) : undefined;

  const addSource = () => {
    const n = report.dataSources.length + 1;
    const def: DataSourceDef = {
      id: `ds${Date.now().toString(36)}`,
      name: `source${n}`,
      kind: 'json',
      config: { inline: '{\n  "items": [\n    { "id": 1, "name": "Sample", "price": 9.9 }\n  ]\n}', rowsPath: 'items' },
      fields: [],
    };
    updateDataSources([...report.dataSources, def]);
    setSelectedId(def.id);
  };

  const deleteSource = (id: string) => {
    const next = report.dataSources.filter((d) => d.id !== id);
    updateDataSources(next);
    if (selectedId === id) setSelectedId(next[0]?.id ?? null);
  };

  const update = (patch: Partial<DataSourceDef>) => {
    if (!source) return;
    updateDataSources(report.dataSources.map((d) => (d.id === source.id ? { ...d, ...patch } : d)));
  };
  const updateConfig = (patch: Partial<DataSourceDef['config']>) => {
    if (!source) return;
    update({ config: { ...source.config, ...patch } });
  };

  // Live preview rows with optional pre-filter.
  const previewRows = useMemo(() => {
    if (!source || !resolved || resolved.error) return { rows: [] as Record<string, unknown>[], total: 0 };
    let rows = resolved.rows;
    if (filter.trim()) {
      const scope = buildScope(report, bundle);
      scope.activeSource = source.id;
      const st = scope.sources.get(source.id);
      if (st) {
        rows = rows.filter((_, i) => {
          st.index = i;
          return toBool(evaluate(filter, scope).value);
        });
        st.index = -1;
      }
    }
    return { rows: rows.slice(0, 200), total: rows.length };
  }, [source, resolved, filter, report, bundle]);

  const fields = source ? (source.fields.length ? source.fields : resolved ? discoverFields(resolved.rows) : []) : [];

  return (
    <Dialog title="Data Source Manager" icon="database" onClose={onClose} width={1000} height={680}
      footer={
        <>
          <span className="foot-left">
            <Icon name="database" size={14} />
            {report.dataSources.length} source{report.dataSources.length !== 1 ? 's' : ''}
            {loading && ' · resolving…'}
          </span>
          <Button variant="ghost" onClick={refresh}><Icon name="redo" size={14} /> Refresh</Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="dsm">
        <div className="dsm-list">
          <div className="dsm-list-head">
            <span>Sources</span>
            <IconButton icon="plus" title="Add source" onClick={addSource} />
          </div>
          <div className="dsm-sources">
            {report.dataSources.map((d) => {
              const r = bundle.get(d.id);
              return (
                <div key={d.id} className={`dsm-src${selectedId === d.id ? ' is-active' : ''}`} onClick={() => setSelectedId(d.id)}>
                  <Icon name="database" size={15} style={{ color: r?.error ? 'var(--danger)' : 'var(--accent)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ds-name">{d.name}</div>
                    <div className="ds-meta">{d.kind} · {r?.error ? 'error' : `${r?.rows.length ?? 0} rows`}</div>
                  </div>
                  <span className="ds-del"><IconButton icon="trash" size={14} danger title="Delete source" onClick={(e) => { e.stopPropagation(); deleteSource(d.id); }} /></span>
                </div>
              );
            })}
            {report.dataSources.length === 0 && <p className="empty-hint">No sources. Click + to add one.</p>}
          </div>
        </div>

        {source ? (
          <div className="dsm-main">
            <div className="dsm-config">
              <div className="dsm-config-row">
                <Field label="Name"><TextInput value={source.name} onChange={(name) => update({ name })} /></Field>
                <Field label="Type">
                  <Select value={source.kind} onChange={(kind) => update({ kind })} options={[
                    { value: 'json', label: 'Inline JSON' }, { value: 'rest', label: 'REST API' }, { value: 'csv', label: 'CSV' },
                  ]} />
                </Field>
              </div>
              {source.kind === 'rest' ? (
                <>
                  <div className="dsm-config-row">
                    <Field label="Method">
                      <Select value={source.config.method ?? 'GET'} onChange={(method) => updateConfig({ method: method as 'GET' | 'POST' })} options={[{ value: 'GET', label: 'GET' }, { value: 'POST', label: 'POST' }]} />
                    </Field>
                    <Field label="Rows path"><TextInput value={source.config.rowsPath ?? ''} onChange={(rowsPath) => updateConfig({ rowsPath })} placeholder="data.items" mono /></Field>
                  </div>
                  <Field label="URL"><TextInput value={source.config.url ?? ''} onChange={(url) => updateConfig({ url })} placeholder="https://api.example.com/data" mono /></Field>
                  {source.config.method === 'POST' && (
                    <Field label="Body"><textarea className="expr-input" style={{ minHeight: 60 }} value={source.config.body ?? ''} onChange={(e) => updateConfig({ body: e.target.value })} /></Field>
                  )}
                </>
              ) : (
                <>
                  <Field label={source.kind === 'csv' ? 'CSV content' : 'JSON content'}>
                    <textarea className="expr-input" style={{ minHeight: 110, fontSize: 12 }} spellCheck={false}
                      value={source.config.inline ?? ''} onChange={(e) => updateConfig({ inline: e.target.value })} />
                  </Field>
                  {source.kind === 'json' && (
                    <Field label="Rows path (path to the array of rows)">
                      <TextInput value={source.config.rowsPath ?? ''} onChange={(rowsPath) => updateConfig({ rowsPath })} placeholder="(root array, or e.g. data.items)" mono />
                    </Field>
                  )}
                </>
              )}
              {resolved?.error && <div style={{ color: 'var(--danger)', fontSize: 12 }}><Icon name="close" size={12} /> {resolved.error}</div>}
            </div>

            <div className="dsm-tabs">
              <button className={`dsm-tab${pane === 'structure' ? ' is-active' : ''}`} onClick={() => setPane('structure')}><Icon name="layers" size={14} /> Structure</button>
              <button className={`dsm-tab${pane === 'preview' ? ' is-active' : ''}`} onClick={() => setPane('preview')}><Icon name="table" size={14} /> Preview</button>
              <button className={`dsm-tab${pane === 'fields' ? ' is-active' : ''}`} onClick={() => setPane('fields')}><Icon name="database" size={14} /> Fields</button>
              <div style={{ flex: 1 }} />
              <Button size="sm" variant="ghost" onClick={() => { if (resolved && !resolved.error) update({ fields: discoverFields(resolved.rows) }); }}>
                <Icon name="search" size={13} /> Auto-detect fields
              </Button>
            </div>

            <div className="dsm-pane">
              {pane === 'structure' && (
                resolved && !resolved.error ? (
                  <>
                    <div className="dsm-count">Auto-extracted structure — click <b>set rows</b> on an array to bind it as the row source.</div>
                    <JsonTree data={resolved.root} pickMode="arrays" onPick={(path) => updateConfig({ rowsPath: path })} />
                  </>
                ) : <p className="empty-hint">No data to inspect.</p>
              )}

              {pane === 'preview' && (
                <>
                  <Field label="Pre-filter (expression, e.g. price > 10)">
                    <TextInput value={filter} onChange={setFilter} placeholder="leave empty for all rows" mono />
                  </Field>
                  <div className="dsm-count">{previewRows.total} row{previewRows.total !== 1 ? 's' : ''}{filter.trim() ? ' (filtered)' : ''} · showing {previewRows.rows.length}</div>
                  <PreviewTable rows={previewRows.rows} />
                </>
              )}

              {pane === 'fields' && (
                <div className="jtree">
                  {fields.length === 0 ? <p className="empty-hint">No fields. Use Auto-detect.</p> : fields.map((f) => (
                    <div key={f.path} className="jtree-row" style={{ padding: '3px 4px' }}>
                      <span className="jtree-key" style={{ minWidth: 160, display: 'inline-block' }}>{f.path}</span>
                      <span className="jtree-muted">{f.type}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="dsm-main"><p className="empty-hint" style={{ marginTop: 60 }}>Select or add a data source.</p></div>
        )}
      </div>
    </Dialog>
  );
}

function PreviewTable({ rows }: { rows: Record<string, unknown>[] }) {
  if (rows.length === 0) return <p className="empty-hint">No rows.</p>;
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].slice(0, 16);
  return (
    <div className="dsm-preview" style={{ maxHeight: 280 }}>
      <table>
        <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c} title={cell(r[c])}>{cell(r[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function cell(v: unknown): string {
  if (v == null) return '';
  if (typeof v === 'object') return Array.isArray(v) ? `[${v.length}]` : '{…}';
  return toStr(v);
}
