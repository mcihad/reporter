import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { FlowEdge, FlowNode } from '../model/types';
import { useStore } from '../store';
import { executeFlow, FLOW_NODES } from '../script/flow';
import { useResolvedData } from './useData';
import { IconButton, Select, TextInput } from '../ui/controls';
import { Icon } from '../ui/Icon';

const NODE_W = 200;

export function FlowEditor({ onClose }: { onClose: () => void }) {
  const report = useStore((s) => s.report);
  const setFlow = useStore((s) => s.setFlow);
  const flow = report.flow;
  const { bundle } = useResolvedData();

  const canvasRef = useRef<HTMLDivElement>(null);
  const [pendingFrom, setPendingFrom] = useState<string | null>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [selected, setSelected] = useState<string | null>(null);

  const result = useMemo(() => {
    try { return executeFlow(flow, bundle); } catch { return null; }
  }, [flow, bundle]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const addNode = (type: string) => {
    const spec = FLOW_NODES[type];
    const node: FlowNode = {
      id: Math.random().toString(36).slice(2, 10),
      type,
      label: spec.label,
      x: 70 + (flow.nodes.length % 4) * 230,
      y: 90 + Math.floor(flow.nodes.length / 4) * 160,
      data: spec.data(),
    };
    setFlow({ ...flow, nodes: [...flow.nodes, node] });
    setSelected(node.id);
  };

  const updateNode = (id: string, patch: Partial<FlowNode>) => setFlow({ ...flow, nodes: flow.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
  const updateData = (id: string, data: Record<string, unknown>) => setFlow({ ...flow, nodes: flow.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...data } } : n)) });
  const deleteNode = (id: string) => {
    setFlow({ nodes: flow.nodes.filter((n) => n.id !== id), edges: flow.edges.filter((e) => e.from !== id && e.to !== id) });
    setSelected(null);
  };

  const startDrag = (e: ReactPointerEvent, node: FlowNode) => {
    if ((e.target as HTMLElement).closest('.flow-port, input, select, button')) return;
    e.stopPropagation();
    setSelected(node.id);
    const startX = e.clientX, startY = e.clientY;
    const ox = node.x, oy = node.y;
    const move = (ev: PointerEvent) => updateNode(node.id, { x: Math.max(0, ox + (ev.clientX - startX)), y: Math.max(0, oy + (ev.clientY - startY)) });
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const onCanvasMove = (e: ReactPointerEvent) => {
    if (!pendingFrom) return;
    const r = canvasRef.current!.getBoundingClientRect();
    setPointer({ x: e.clientX - r.left + canvasRef.current!.scrollLeft, y: e.clientY - r.top + canvasRef.current!.scrollTop });
  };
  const clickOutput = (e: ReactPointerEvent, nodeId: string) => { e.stopPropagation(); setPendingFrom(nodeId); };
  const clickInput = (e: ReactPointerEvent, nodeId: string) => {
    e.stopPropagation();
    if (pendingFrom && pendingFrom !== nodeId) {
      const edge: FlowEdge = { id: Math.random().toString(36).slice(2, 10), from: pendingFrom, to: nodeId };
      setFlow({ ...flow, edges: [...flow.edges.filter((ed) => ed.to !== nodeId), edge] });
    }
    setPendingFrom(null);
  };

  const nodeById = (id: string) => flow.nodes.find((n) => n.id === id);
  const outPos = (n: FlowNode) => ({ x: n.x + NODE_W, y: n.y + 29 });
  const inPos = (n: FlowNode) => ({ x: n.x, y: n.y + 29 });

  return (
    <div className="preview-overlay" style={{ gridTemplateRows: '52px 1fr' }}>
      <div className="preview-bar flow-bar">
        <span className="preview-title"><Icon name="layers" size={18} /> Flow / Data Pipeline</span>
        <div className="tool-sep" />
        <div className="flow-palette">
          {Object.values(FLOW_NODES).map((spec) => (
            <button key={spec.type} className="flow-chip" style={{ ['--cc' as string]: spec.color }} onClick={() => addNode(spec.type)} title={spec.description}>
              <span className="cc-dot" /> {spec.label}
            </button>
          ))}
        </div>
        <div className="topbar-spacer" />
        <button className="btn btn-ghost btn-sm" onClick={onClose}><Icon name="close" size={16} /></button>
      </div>

      <div className="flow-body">
        <div
          className="flow-canvas"
          ref={canvasRef}
          onPointerMove={onCanvasMove}
          onPointerDown={() => { setPendingFrom(null); setSelected(null); }}
        >
          <svg style={{ position: 'absolute', inset: 0, width: 4000, height: 3000, pointerEvents: 'none' }}>
            <defs>
              <marker id="flow-arrow" markerWidth="10" markerHeight="10" refX="7" refY="3" orient="auto" markerUnits="strokeWidth">
                <path d="M0,0 L7,3 L0,6 Z" fill="var(--accent)" />
              </marker>
            </defs>
            {flow.edges.map((e) => {
              const a = nodeById(e.from), b = nodeById(e.to);
              if (!a || !b) return null;
              return <path key={e.id} className="flow-edge" markerEnd="url(#flow-arrow)" d={bezier(outPos(a), inPos(b))} />;
            })}
            {pendingFrom && nodeById(pendingFrom) && (
              <path className="flow-edge-pending" d={bezier(outPos(nodeById(pendingFrom)!), pointer)} />
            )}
          </svg>

          {flow.nodes.map((node) => (
            <FlowNodeCard
              key={node.id}
              node={node}
              selected={selected === node.id}
              sources={report.dataSources.map((d) => d.id)}
              onDragStart={(e) => startDrag(e, node)}
              onOutput={(e) => clickOutput(e, node.id)}
              onInput={(e) => clickInput(e, node.id)}
              onChange={(data) => updateData(node.id, data)}
              onDelete={() => deleteNode(node.id)}
            />
          ))}

          {flow.nodes.length === 0 && (
            <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: 14, textAlign: 'center', lineHeight: 1.7 }}>
              Build a data pipeline.<br />Add nodes above and connect <b>Source → transforms → Output</b>.
            </div>
          )}
        </div>

        <div className="flow-result">
          <div className="flow-result-head">
            <Icon name="table" size={16} />
            <span className="frh-title">Result preview</span>
            {result && <span className="frh-badge">{result.name} · {result.rows.length}</span>}
          </div>
          <div className="flow-result-body">
            {result && result.rows.length > 0 ? (
              <FlowTable rows={result.rows.slice(0, 80)} />
            ) : (
              <p className="empty-hint">Connect an <b>Output</b> node to a pipeline to preview the result set.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FlowNodeCard({
  node, selected, sources, onDragStart, onOutput, onInput, onChange, onDelete,
}: {
  node: FlowNode;
  selected: boolean;
  sources: string[];
  onDragStart: (e: ReactPointerEvent) => void;
  onOutput: (e: ReactPointerEvent) => void;
  onInput: (e: ReactPointerEvent) => void;
  onChange: (data: Record<string, unknown>) => void;
  onDelete: () => void;
}) {
  const spec = FLOW_NODES[node.type];
  return (
    <div
      className={`flow-node${selected ? ' is-selected' : ''}`}
      style={{ left: node.x, top: node.y, ['--nc' as string]: spec.color }}
      onPointerDown={onDragStart}
    >
      <div className="flow-node-head">
        <span className="flow-node-dot" />
        <span className="flow-node-title">{spec.label}</span>
        <IconButton icon="trash" size={13} danger onClick={onDelete} />
      </div>
      <div className="flow-node-body">
        <FlowNodeParams node={node} sources={sources} onChange={onChange} />
      </div>
      {spec.inputs > 0 && <div className="flow-port flow-port-in" onPointerDown={onInput} title="Input" />}
      {spec.outputs > 0 && <div className="flow-port flow-port-out" onPointerDown={onOutput} title="Output" />}
    </div>
  );
}

function FlowNodeParams({ node, sources, onChange }: { node: FlowNode; sources: string[]; onChange: (d: Record<string, unknown>) => void }) {
  const d = node.data;
  const L = (s: string) => <div className="flow-node-lbl">{s}</div>;
  switch (node.type) {
    case 'source':
      return <><span>{L('source')}</span><Select value={String(d.sourceId || '')} onChange={(sourceId) => onChange({ sourceId })} options={[{ value: '', label: '— select —' }, ...sources.map((s) => ({ value: s, label: s }))]} /></>;
    case 'filter':
      return <><span>{L('keep where')}</span><TextInput value={String(d.expr || '')} onChange={(expr) => onChange({ expr })} placeholder="qty > 1" mono /></>;
    case 'map':
      return (<>
        {L('new field')}<TextInput value={String(d.field || '')} onChange={(field) => onChange({ field })} placeholder="total" mono />
        {L('= expression')}<TextInput value={String(d.expr || '')} onChange={(expr) => onChange({ expr })} placeholder="qty * price" mono />
      </>);
    case 'sort':
      return (<>
        {L('by field')}<TextInput value={String(d.field || '')} onChange={(field) => onChange({ field })} placeholder="price" mono />
        <Select value={String(d.desc)} onChange={(v) => onChange({ desc: v === 'true' })} options={[{ value: 'false', label: 'Ascending ↑' }, { value: 'true', label: 'Descending ↓' }]} />
      </>);
    case 'limit':
      return <><span>{L('first N rows')}</span><TextInput value={String(d.count)} onChange={(v) => onChange({ count: Number(v) || 0 })} mono /></>;
    case 'aggregate':
      return (<>
        {L('group by')}<TextInput value={String(d.groupBy || '')} onChange={(groupBy) => onChange({ groupBy })} placeholder="category" mono />
        {L('aggregate')}<Select value={String(d.agg)} onChange={(agg) => onChange({ agg })} options={['sum', 'avg', 'count', 'min', 'max'].map((a) => ({ value: a, label: a }))} />
        {L('of field')}<TextInput value={String(d.field || '')} onChange={(field) => onChange({ field })} placeholder="price" mono />
        {L('as')}<TextInput value={String(d.as || '')} onChange={(as) => onChange({ as })} placeholder="total" mono />
      </>);
    case 'output':
      return <><span>{L('result name')}</span><TextInput value={String(d.name || '')} onChange={(name) => onChange({ name })} placeholder="result" mono /></>;
    default:
      return null;
  }
}

function FlowTable({ rows }: { rows: Array<Record<string, unknown>> }) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((c) => c !== '_count').slice(0, 6);
  return (
    <div className="flow-table">
      <table>
        <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c}>{format(r[c])}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function format(v: unknown): string {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  if (v == null) return '';
  return String(v);
}

function bezier(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const dx = Math.max(45, Math.abs(b.x - a.x) / 2);
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y}, ${b.x - dx} ${b.y}, ${b.x} ${b.y}`;
}
