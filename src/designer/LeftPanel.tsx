import { useState } from 'react';
import { BAND_META, type ObjectType, type ReportObject } from '../model/types';
import { useStore } from '../store';
import { Icon, type IconName } from '../ui/Icon';

interface ToolDef { type: ObjectType; icon: IconName; label: string; color: string }

const TOOL_GROUPS: Array<{ title: string; tools: ToolDef[] }> = [
  {
    title: 'Basic',
    tools: [
      { type: 'text', icon: 'text', label: 'Text', color: '#4f6bed' },
      { type: 'image', icon: 'image', label: 'Image', color: '#0ea5e9' },
      { type: 'line', icon: 'line', label: 'Line', color: '#64748b' },
      { type: 'shape', icon: 'shape', label: 'Shape', color: '#8b5cf6' },
      { type: 'checkbox', icon: 'checkbox', label: 'Check', color: '#10b981' },
      { type: 'richtext', icon: 'richtext', label: 'Rich Text', color: '#f59e0b' },
    ],
  },
  {
    title: 'Data',
    tools: [
      { type: 'table', icon: 'table', label: 'Table', color: '#06b6d4' },
      { type: 'barcode', icon: 'barcode', label: 'Barcode', color: '#1e293b' },
      { type: 'chart', icon: 'chart', label: 'Chart', color: '#ec4899' },
      { type: 'subreport', icon: 'subreport', label: 'Subreport', color: '#22c55e' },
    ],
  },
];

const OBJ_ICON: Record<ObjectType, IconName> = {
  text: 'text', image: 'image', line: 'line', shape: 'shape', table: 'table',
  barcode: 'barcode', checkbox: 'checkbox', richtext: 'richtext', chart: 'chart', subreport: 'subreport',
};

export function LeftPanel() {
  const leftTab = useStore((s) => s.designer.leftTab);
  const setDesigner = useStore((s) => s.setDesigner);
  return (
    <div className="panel panel-left">
      <div className="panel-tabs">
        <button className={`panel-tab${leftTab === 'objects' ? ' is-active' : ''}`} onClick={() => setDesigner({ leftTab: 'objects' })}>
          <Icon name="shape" size={15} /> Toolbox
        </button>
        <button className={`panel-tab${leftTab === 'tree' ? ' is-active' : ''}`} onClick={() => setDesigner({ leftTab: 'tree' })}>
          <Icon name="layers" size={15} /> Tree
        </button>
      </div>
      <div className="panel-scroll">{leftTab === 'objects' ? <Toolbox /> : <ObjectTree />}</div>
    </div>
  );
}

function Toolbox() {
  const tool = useStore((s) => s.designer.tool);
  const setDesigner = useStore((s) => s.setDesigner);
  return (
    <div className="toolbox">
      {TOOL_GROUPS.map((group) => (
        <div key={group.title}>
          <div className="toolbox-cat">{group.title}</div>
          <div className="toolbox-grid">
            {group.tools.map((t) => (
              <button
                key={t.type}
                className={`toolbox-item${tool === t.type ? ' is-active' : ''}`}
                style={{ ['--tb-color' as string]: t.color, ['--tb-tint' as string]: t.color + '1f' }}
                onClick={() => setDesigner({ tool: tool === t.type ? undefined : t.type })}
                title={`Insert ${t.label}`}
              >
                <span className="tb-icon"><Icon name={t.icon} size={14} /></span>
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="empty-hint" style={{ paddingBottom: 8 }}>
        Click a tool, then click the page to place it. Hold <b>Shift</b> to place several.
      </p>
    </div>
  );
}

function ObjectTree() {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];
  const select = useStore((s) => s.select);
  const selectBand = useStore((s) => s.selectBand);
  const updateObject = useStore((s) => s.updateObject);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const sel = new Set(designer.selection);

  return (
    <div className="tree">
      {page.bands.map((band) => {
        const meta = BAND_META[band.type];
        const isCol = collapsed.has(band.id);
        return (
          <div key={band.id}>
            <div
              className={`tree-node tree-band${designer.selectedBandId === band.id ? ' is-selected' : ''}`}
              onClick={() => selectBand(band.id)}
            >
              <span
                className="tree-toggle"
                onClick={(e) => {
                  e.stopPropagation();
                  setCollapsed((c) => {
                    const n = new Set(c);
                    n.has(band.id) ? n.delete(band.id) : n.add(band.id);
                    return n;
                  });
                }}
              >
                <Icon name={isCol ? 'chevronRight' : 'chevronDown'} size={12} />
              </span>
              <span className="tree-name">{band.name}</span>
              <span className="tree-tag" style={{ background: meta.color }}>{meta.tag}</span>
            </div>
            {!isCol &&
              [...band.objects]
                .sort((a, b) => b.z - a.z)
                .map((obj) => (
                  <div
                    key={obj.id}
                    className={`tree-node${sel.has(obj.id) ? ' is-selected' : ''}`}
                    onClick={(e) => select([obj.id], e.shiftKey || e.metaKey)}
                  >
                    <span className="tree-indent" />
                    <Icon name={OBJ_ICON[obj.type]} size={14} className="tree-icon" />
                    <span className="tree-name">{objLabel(obj)}</span>
                    <span
                      className="tree-vis"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateObject(obj.id, { visible: !obj.visible });
                      }}
                    >
                      <Icon name={obj.visible ? 'eye' : 'eyeOff'} size={13} />
                    </span>
                  </div>
                ))}
          </div>
        );
      })}
    </div>
  );
}

function objLabel(obj: ReportObject): string {
  if (obj.type === 'text') return obj.text.slice(0, 24) || obj.name;
  return obj.name;
}
