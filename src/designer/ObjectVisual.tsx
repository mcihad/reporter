import { pt } from '../model/units';
import { fillToCss } from '../model/style';
import type {
  BarcodeObject,
  ChartObject,
  CheckBoxObject,
  ImageObject,
  LineObject,
  ReportObject,
  ShapeObject,
  TableObject,
  TextObject,
} from '../model/types';
import { encodeBarcode, is2D } from '../render/barcode';
import { textInnerStyle } from './objectStyle';
import { Icon } from '../ui/Icon';

export interface VisualContent {
  text?: string;
  value?: unknown;
  src?: string;
  checked?: boolean;
}

export function ObjectVisual({
  obj,
  scale,
  content,
  design,
}: {
  obj: ReportObject;
  scale: number;
  content: VisualContent;
  design?: boolean;
}) {
  switch (obj.type) {
    case 'text':
      return <TextVisual obj={obj} scale={scale} text={content.text ?? obj.text} design={design} />;
    case 'image':
      return <ImageVisual obj={obj} scale={scale} src={content.src ?? obj.src} />;
    case 'line':
      return <LineVisual obj={obj} scale={scale} />;
    case 'shape':
      return <ShapeVisual obj={obj} scale={scale} />;
    case 'barcode':
      return <BarcodeVisual obj={obj} scale={scale} value={content.text ?? obj.value} />;
    case 'checkbox':
      return <CheckBoxVisual obj={obj} scale={scale} checked={content.checked ?? false} />;
    case 'table':
      return <TableVisual obj={obj} scale={scale} />;
    case 'richtext':
      return <RichTextVisual obj={obj} scale={scale} html={content.text ?? obj.html} />;
    case 'chart':
      return <ChartVisual obj={obj} scale={scale} />;
    case 'subreport':
      return <SubreportVisual obj={obj} scale={scale} />;
  }
}

function TextVisual({ obj, scale, text, design }: { obj: TextObject; scale: number; text: string; design?: boolean }) {
  const isExpr = design && text.includes('[');
  return (
    <div className="robj-text" style={textInnerStyle(obj, scale)}>
      <span style={{ width: '100%', color: isExpr ? undefined : undefined }}>{text || (design ? '' : '')}</span>
    </div>
  );
}

function ImageVisual({ obj, scale, src }: { obj: ImageObject; scale: number; src: string }) {
  const fitMap: Record<string, React.CSSProperties['objectFit']> = {
    none: 'none', fill: 'fill', contain: 'contain', cover: 'cover', tile: 'none',
  };
  if (!src) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', background: 'var(--bg-sunken)' }}>
        <Icon name="image" size={Math.min(28, obj.bounds.width * scale * 0.4)} />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      style={{
        width: '100%',
        height: '100%',
        objectFit: fitMap[obj.fit],
        objectPosition: `${obj.hAlign} ${obj.vAlign === 'middle' ? 'center' : obj.vAlign}`,
        opacity: obj.opacity,
        filter: obj.grayscale ? 'grayscale(1)' : undefined,
        ...(obj.fit === 'tile' ? { objectFit: 'none' as const } : {}),
      }}
      draggable={false}
    />
  );
}

function LineVisual({ obj, scale }: { obj: LineObject; scale: number }) {
  const w = obj.bounds.width * scale;
  const h = obj.bounds.height * scale;
  const line = obj.border.top.style !== 'none' ? obj.border.top : obj.border.left;
  const stroke = line.color;
  const sw = Math.max(0.5, line.width * scale);
  let x1 = 0, y1 = 0, x2 = w, y2 = h;
  if (obj.direction === 'horizontal') { y1 = y2 = h / 2; }
  else if (obj.direction === 'vertical') { x1 = x2 = w / 2; }
  else if (obj.direction === 'diagonalUp') { y1 = h; y2 = 0; }
  const dash = line.style === 'dashed' ? `${sw * 3},${sw * 2}` : line.style === 'dotted' ? `${sw},${sw * 1.5}` : undefined;
  return (
    <svg width={Math.max(1, w)} height={Math.max(1, h)} style={{ overflow: 'visible' }}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={sw} strokeDasharray={dash} strokeLinecap="round" />
      {obj.endCap && <polygon points={`${x2},${y2} ${x2 - sw * 4},${y2 - sw * 2.5} ${x2 - sw * 4},${y2 + sw * 2.5}`} fill={stroke} />}
    </svg>
  );
}

function ShapeVisual({ obj, scale }: { obj: ShapeObject; scale: number }) {
  const w = obj.bounds.width * scale;
  const h = obj.bounds.height * scale;
  const fill = fillToCss(obj.fill);
  const line = obj.border.left.style !== 'none' ? obj.border.left : obj.border.top;
  const stroke = line.style === 'none' ? 'none' : line.color;
  const sw = line.style === 'none' ? 0 : Math.max(0.5, line.width * scale);
  const inset = sw / 2;
  const common = { fill, stroke, strokeWidth: sw };
  return (
    <svg width={Math.max(1, w)} height={Math.max(1, h)}>
      {obj.shape === 'rectangle' && <rect x={inset} y={inset} width={w - sw} height={h - sw} {...common} />}
      {obj.shape === 'roundRect' && <rect x={inset} y={inset} width={w - sw} height={h - sw} rx={Math.min(w, h) * 0.14} {...common} />}
      {obj.shape === 'ellipse' && <ellipse cx={w / 2} cy={h / 2} rx={(w - sw) / 2} ry={(h - sw) / 2} {...common} />}
      {obj.shape === 'triangle' && <polygon points={`${w / 2},${inset} ${w - inset},${h - inset} ${inset},${h - inset}`} {...common} />}
      {obj.shape === 'diamond' && <polygon points={`${w / 2},${inset} ${w - inset},${h / 2} ${w / 2},${h - inset} ${inset},${h / 2}`} {...common} />}
      {obj.shape === 'star' && <polygon points={starPoints(w, h)} {...common} />}
      {obj.shape === 'arrow' && <polygon points={`${inset},${h * 0.3} ${w * 0.6},${h * 0.3} ${w * 0.6},${inset} ${w - inset},${h / 2} ${w * 0.6},${h - inset} ${w * 0.6},${h * 0.7} ${inset},${h * 0.7}`} {...common} />}
    </svg>
  );
}

function starPoints(w: number, h: number): string {
  const cx = w / 2, cy = h / 2, outer = Math.min(w, h) / 2, inner = outer * 0.4;
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(`${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`);
  }
  return pts.join(' ');
}

function BarcodeVisual({ obj, scale, value }: { obj: BarcodeObject; scale: number; value: string }) {
  const w = obj.bounds.width * scale;
  const h = obj.bounds.height * scale;
  if (is2D(obj.symbology)) {
    return <Matrix2D value={value} size={Math.min(w, h)} color={obj.color} label={obj.showText ? value : ''} />;
  }
  const pat = encodeBarcode(obj.symbology, value);
  const textH = obj.showText ? 14 * scale : 0;
  const barsH = h - textH;
  if (!pat.ok) {
    return <div style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: 'var(--danger)', fontSize: 10 }}>invalid</div>;
  }
  const unit = w / pat.total;
  let x = 0;
  const rects: React.ReactElement[] = [];
  pat.modules.forEach((m, i) => {
    const bw = m * unit;
    if (i % 2 === 0) rects.push(<rect key={i} x={x} y={0} width={bw} height={barsH} fill={obj.color} />);
    x += bw;
  });
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#fff' }}>
      <svg width={w} height={barsH}>{rects}</svg>
      {obj.showText && (
        <div style={{ height: textH, textAlign: 'center', fontSize: 10 * scale, fontFamily: 'monospace', color: obj.color, letterSpacing: 2 * scale }}>
          {value}
        </div>
      )}
    </div>
  );
}

function Matrix2D({ value, size, color, label }: { value: string; size: number; color: string; label: string }) {
  // Deterministic pseudo-matrix so the same value always renders the same grid.
  const n = 21;
  const cells: React.ReactElement[] = [];
  let seed = 0;
  for (let i = 0; i < value.length; i++) seed = (seed * 31 + value.charCodeAt(i)) >>> 0;
  const cell = size / n;
  const rng = () => ((seed = (seed * 1103515245 + 12345) >>> 0) % 1000) / 1000;
  const finder = (r: number, c: number) => (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const on = finder(r, c) ? (r === 0 || c === 0 || r === 6 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4)) : rng() > 0.5;
      if (on) cells.push(<rect key={`${r}-${c}`} x={c * cell} y={r * cell} width={cell} height={cell} fill={color} />);
    }
  return (
    <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', background: '#fff' }} title={label}>
      <svg width={size} height={size}>{cells}</svg>
    </div>
  );
}

function CheckBoxVisual({ obj, scale, checked }: { obj: CheckBoxObject; scale: number; checked: boolean }) {
  const s = Math.min(obj.bounds.width, obj.bounds.height) * scale;
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${s} ${s}`} preserveAspectRatio="xMidYMid meet">
      <rect x={1.5} y={1.5} width={s - 3} height={s - 3} rx={2} fill="none" stroke={obj.border.left.color} strokeWidth={1.5} />
      {checked && <path d={`M${s * 0.22} ${s * 0.52} L${s * 0.42} ${s * 0.72} L${s * 0.78} ${s * 0.28}`} fill="none" stroke={obj.checkColor} strokeWidth={s * 0.12} strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

function TableVisual({ obj, scale }: { obj: TableObject; scale: number }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {obj.cells.map((row, r) => (
        <div key={r} style={{ display: 'flex', height: (obj.rowHeights[r] ?? 20) * scale }}>
          {row.map((cell, c) => {
            if (cell.mergedInto) return null;
            return (
              <div
                key={c}
                style={{
                  width: (obj.columnWidths[c] ?? 40) * scale,
                  borderRight: `1px solid ${cell.border.right.color}`,
                  borderBottom: `1px solid ${cell.border.bottom.color}`,
                  background: fillToCss(cell.fill),
                  color: cell.color,
                  fontSize: pt(cell.font.size) * scale,
                  fontWeight: cell.font.bold ? 700 : 400,
                  display: 'flex',
                  alignItems: cell.vAlign === 'middle' ? 'center' : cell.vAlign === 'bottom' ? 'flex-end' : 'flex-start',
                  justifyContent: cell.hAlign === 'center' ? 'center' : cell.hAlign === 'right' ? 'flex-end' : 'flex-start',
                  padding: `${cell.padding.top * scale}px ${cell.padding.right * scale}px`,
                  overflow: 'hidden',
                }}
              >
                {cell.text}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function RichTextVisual({ scale, html }: { obj: ReportObject; scale: number; html: string }) {
  return <div style={{ width: '100%', height: '100%', overflow: 'hidden', fontSize: 12 * scale }} dangerouslySetInnerHTML={{ __html: html }} />;
}

function ChartVisual({ obj, scale }: { obj: ChartObject; scale: number }) {
  const w = obj.bounds.width * scale;
  const h = obj.bounds.height * scale;
  const demo = [0.6, 0.85, 0.45, 0.95, 0.7, 0.55];
  const pad = 8 * scale;
  const cw = w - pad * 2;
  const ch = h - pad * 2 - 12 * scale;
  return (
    <div style={{ width: '100%', height: '100%', background: 'var(--bg-elevated)', overflow: 'hidden' }}>
      <div style={{ fontSize: 10 * scale, fontWeight: 600, padding: `${4 * scale}px ${pad}px 0`, color: 'var(--text-soft)' }}>{obj.title}</div>
      <svg width={w} height={h - 14 * scale}>
        {(obj.chartType === 'bar' || obj.chartType === 'column') &&
          demo.map((v, i) => {
            const bw = (cw / demo.length) * 0.62;
            const x = pad + (cw / demo.length) * i + (cw / demo.length) * 0.19;
            return <rect key={i} x={x} y={pad + ch * (1 - v)} width={bw} height={ch * v} rx={2} fill={obj.series[0]?.color ?? '#4f6bed'} />;
          })}
        {(obj.chartType === 'line' || obj.chartType === 'area') && (
          <polyline
            points={demo.map((v, i) => `${pad + (cw / (demo.length - 1)) * i},${pad + ch * (1 - v)}`).join(' ')}
            fill="none"
            stroke={obj.series[0]?.color ?? '#4f6bed'}
            strokeWidth={2 * scale}
          />
        )}
        {(obj.chartType === 'pie' || obj.chartType === 'donut') && <PieDemo cx={w / 2} cy={(h - 14 * scale) / 2} r={Math.min(cw, ch) / 2} donut={obj.chartType === 'donut'} />}
      </svg>
    </div>
  );
}

function PieDemo({ cx, cy, r, donut }: { cx: number; cy: number; r: number; donut: boolean }) {
  const data = [30, 25, 20, 15, 10];
  const colors = ['#4f6bed', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b'];
  let a0 = -Math.PI / 2;
  const total = data.reduce((s, v) => s + v, 0);
  return (
    <g>
      {data.map((v, i) => {
        const a1 = a0 + (v / total) * Math.PI * 2;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const d = `M${cx},${cy} L${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)} Z`;
        a0 = a1;
        return <path key={i} d={d} fill={colors[i]} />;
      })}
      {donut && <circle cx={cx} cy={cy} r={r * 0.55} fill="var(--bg-elevated)" />}
    </g>
  );
}

function SubreportVisual({ scale }: { obj: ReportObject; scale: number }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', gap: 4 * scale, background: 'repeating-linear-gradient(45deg, var(--bg-sunken), var(--bg-sunken) 6px, transparent 6px, transparent 12px)' }}>
      <Icon name="subreport" size={Math.min(24, 20 * scale)} />
    </div>
  );
}
