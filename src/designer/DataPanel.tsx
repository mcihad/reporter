import { useState } from 'react';
import { mm } from '../model/units';
import { createText } from '../model/factory';
import type { DataField, DataSourceDef } from '../model/types';
import { discoverFields } from '../data';
import { useStore } from '../store';
import { Button, IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { DataSourceManager } from './DataSourceManager';
import { useResolvedData } from './useData';

const TYPE_COLOR: Record<string, string> = {
  string: '#0ea5e9', number: '#22c55e', boolean: '#f59e0b', date: '#8b5cf6', object: '#94a3b8', array: '#ec4899',
};

export function DataPanel() {
  const report = useStore((s) => s.report);
  const updateDataSources = useStore((s) => s.updateDataSources);
  const designer = useStore((s) => s.designer);
  const addObject = useStore((s) => s.addObject);
  const { bundle, loading, refresh } = useResolvedData();
  const [manager, setManager] = useState(false);

  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];
  const dataBand = page.bands.find((b) => b.type === 'Data');

  const addSource = () => {
    const def: DataSourceDef = {
      id: `ds${Date.now().toString(36)}`,
      name: `source${report.dataSources.length + 1}`,
      kind: 'json',
      config: { inline: '{\n  "items": [\n    { "id": 1, "name": "Sample" }\n  ]\n}', rowsPath: 'items' },
      fields: [],
    };
    updateDataSources([...report.dataSources, def]);
    setManager(true);
  };

  const deleteSource = (id: string) => updateDataSources(report.dataSources.filter((d) => d.id !== id));

  const updateBand = useStore((s) => s.updateBand);

  const dropField = (source: DataSourceDef, field: DataField) => {
    const band = dataBand ?? page.bands.find((b) => b.type !== 'PageFooter') ?? page.bands[0];
    const t = createText({ left: mm(10), top: mm(2), width: mm(45), height: mm(7) }, `[${source.name}.${field.path}]`);
    t.name = field.name;
    addObject(band.id, t);
    // Bind the Data band to this source so the field iterates rows in preview.
    if (band.type === 'Data' && !band.dataSource) updateBand(band.id, { dataSource: source.id });
  };

  return (
    <div className="panel-scroll">
      <div style={{ display: 'flex', gap: 8, padding: '10px 10px 6px' }}>
        <Button variant="primary" size="sm" onClick={() => setManager(true)}><Icon name="database" size={14} /> Manage sources</Button>
        <Button variant="ghost" size="sm" onClick={refresh} title="Re-resolve data"><Icon name="redo" size={14} /> {loading ? '…' : 'Refresh'}</Button>
      </div>

      {report.dataSources.length === 0 && (
        <p className="empty-hint">
          No data sources yet.<br />
          <Button variant="default" size="sm" onClick={addSource}><Icon name="plus" size={13} /> Add a source</Button>
        </p>
      )}

      {report.dataSources.map((source) => {
        const resolved = bundle.get(source.id);
        const fields = source.fields.length ? source.fields : resolved ? discoverFields(resolved.rows) : [];
        return (
          <div className="data-source" key={source.id}>
            <div className="data-source-head">
              <Icon name="database" size={15} className="ds-icon" />
              <span>{source.name}</span>
              <span style={{ marginLeft: 'auto', fontSize: 10.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                {resolved?.error ? <span style={{ color: 'var(--danger)' }}>error</span> : `${resolved?.rows.length ?? 0} rows`}
              </span>
              <IconButton icon="settings" size={14} title="Edit in manager" onClick={() => setManager(true)} />
              <IconButton icon="trash" size={14} danger title="Delete source" onClick={() => deleteSource(source.id)} />
            </div>
            {fields.length === 0 && <p className="empty-hint" style={{ padding: '12px' }}>No fields detected. Open the manager.</p>}
            {fields.map((f) => (
              <div
                key={f.path}
                className="data-field"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'copy';
                  e.dataTransfer.setData(
                    'application/x-reporter-field',
                    JSON.stringify({ sourceId: source.id, sourceName: source.name, path: f.path, name: f.name, type: f.type }),
                  );
                }}
                onClick={() => dropField(source, f)}
                title="Click or drag onto the page to add this field"
              >
                <span className="df-dot" style={{ background: TYPE_COLOR[f.type] ?? '#94a3b8' }} />
                <span>{f.name}</span>
                <span className="df-type">{f.type}</span>
              </div>
            ))}
          </div>
        );
      })}

      {manager && <DataSourceManager onClose={() => setManager(false)} />}
    </div>
  );
}
