import { useState } from 'react';
import { fromDots, toDots, UNITS, type Unit } from '../model/units';
import { FONT_FAMILIES, type Border, type BorderLine, type Fill } from '../model/style';
import { PAPER_SIZES, effectiveSize } from '../model/paper';
import { BAND_META } from '../model/types';
import type {
  Band,
  BarcodeObject,
  CheckBoxObject,
  ImageObject,
  LineObject,
  ReportObject,
  ReportPage,
  ShapeObject,
  TextFormat,
  TextObject,
} from '../model/types';
import { discoverFields } from '../data';
import { OBJECT_EVENTS } from '../script/events';
import { useStore } from '../store';
import { findObject } from '../store/helpers';
import { useResolvedData } from './useData';
import { useScriptEditor } from './scriptEditorHost';
import {
  Button,
  Checkbox,
  ColorInput,
  Field,
  IconButton,
  NumberInput,
  Row,
  Section,
  Segmented,
  Select,
  TextInput,
} from '../ui/controls';
import { Icon, type IconName } from '../ui/Icon';
import { ExpressionInput } from './ExpressionInput';

const OBJ_ICON: Record<string, IconName> = {
  text: 'text', image: 'image', line: 'line', shape: 'shape', table: 'table',
  barcode: 'barcode', checkbox: 'checkbox', richtext: 'richtext', chart: 'chart', subreport: 'subreport',
};

export function Inspector() {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];

  if (designer.selection.length > 0) {
    const loc = findObject(report, designer.selection[designer.selection.length - 1]);
    if (loc) return <ObjectInspector obj={loc.object} count={designer.selection.length} unit={designer.unit} />;
  }
  if (designer.selectedBandId) {
    const band = page.bands.find((b) => b.id === designer.selectedBandId);
    if (band) return <BandInspector band={band} page={page} unit={designer.unit} dataSources={report.dataSources.map((d) => ({ id: d.id, name: d.name }))} />;
  }
  return <PageInspector page={page} unit={designer.unit} />;
}

// --- Unit-aware number field -------------------------------------------------
function UnitNumber({ dots, onChange, unit, min }: { dots: number; onChange: (dots: number) => void; unit: Unit; min?: number }) {
  const info = UNITS[unit];
  return (
    <NumberInput
      value={fromDots(dots, unit)}
      precision={info.precision}
      step={unit === 'mm' ? 1 : unit === 'inch' ? 0.1 : unit === 'cm' ? 0.1 : 1}
      min={min != null ? fromDots(min, unit) : undefined}
      suffix={info.label}
      onChange={(v) => onChange(toDots(v, unit))}
    />
  );
}

// --- Object inspector --------------------------------------------------------
function ObjectInspector({ obj, count, unit }: { obj: ReportObject; count: number; unit: Unit }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<ReportObject>) => updateObject(obj.id, patch, true);

  return (
    <div className="inspector">
      <div className="inspector-head">
        <span className="obj-icon"><Icon name={OBJ_ICON[obj.type]} size={16} /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="inspector-title">{count > 1 ? `${count} objects` : obj.name}</div>
          <div className="inspector-sub">{obj.type}{count > 1 ? ' · editing primary' : ''}</div>
        </div>
        <IconButton icon={obj.locked ? 'lock' : 'unlock'} title="Lock" active={obj.locked} onClick={() => set({ locked: !obj.locked })} />
        <IconButton icon={obj.visible ? 'eye' : 'eyeOff'} title="Visible" onClick={() => set({ visible: !obj.visible })} />
      </div>

      <Section title="Layout">
        <Row>
          <Field label="X"><UnitNumber dots={obj.bounds.left} unit={unit} onChange={(v) => set({ bounds: { ...obj.bounds, left: v } })} /></Field>
          <Field label="Y"><UnitNumber dots={obj.bounds.top} unit={unit} onChange={(v) => set({ bounds: { ...obj.bounds, top: v } })} /></Field>
        </Row>
        <Row>
          <Field label="Width"><UnitNumber dots={obj.bounds.width} unit={unit} min={1} onChange={(v) => set({ bounds: { ...obj.bounds, width: v } })} /></Field>
          <Field label="Height"><UnitNumber dots={obj.bounds.height} unit={unit} min={0} onChange={(v) => set({ bounds: { ...obj.bounds, height: v } })} /></Field>
        </Row>
        <Row>
          <Field label="Rotation"><NumberInput value={obj.angle} suffix="°" min={-360} max={360} onChange={(v) => set({ angle: v })} /></Field>
          <Field label="Name"><TextInput value={obj.name} onChange={(v) => set({ name: v })} /></Field>
        </Row>
      </Section>

      {obj.type === 'text' && <TextProps obj={obj} unit={unit} />}
      {obj.type === 'image' && <ImageProps obj={obj} />}
      {obj.type === 'line' && <LineProps obj={obj} />}
      {obj.type === 'shape' && <ShapeProps obj={obj} />}
      {obj.type === 'barcode' && <BarcodeProps obj={obj} />}
      {obj.type === 'checkbox' && <CheckboxProps obj={obj} />}

      {obj.type !== 'line' && (
        <Section title="Appearance" defaultOpen={false}>
          <FillEditor fill={obj.fill} onChange={(fill) => set({ fill })} />
        </Section>
      )}
      <Section title="Border" defaultOpen={false}>
        <BorderEditor border={obj.border} onChange={(border) => set({ border })} />
      </Section>
      <Section title="Behavior" defaultOpen={false}>
        <Field label="Visible when (expression)">
          <ExpressionInput value={obj.visibleExpr ?? ''} wrapBrackets rows={1} placeholder="e.g. items.qty > 0" onChange={(v) => set({ visibleExpr: v || undefined })} />
        </Field>
        <Field label="Hyperlink">
          <ExpressionInput value={obj.hyperlink ?? ''} rows={1} onChange={(v) => set({ hyperlink: v || undefined })} placeholder="URL or [expression]" />
        </Field>
      </Section>
      <ObjectEvents obj={obj} />
    </div>
  );
}

function ObjectEvents({ obj }: { obj: ReportObject }) {
  const { open } = useScriptEditor();
  return (
    <Section title="Events" defaultOpen={false}>
      {OBJECT_EVENTS.map((ev) => (
        <div key={ev.name} className="evt-row" onClick={() => open({ kind: 'object', objectId: obj.id, event: ev.name })} style={{ cursor: 'pointer' }} title={ev.description}>
          <Icon name="code" size={13} />
          <span className="evt-name">{ev.name}</span>
          <span className={`evt-state${obj.events?.[ev.name]?.trim() ? ' on' : ''}`}>{obj.events?.[ev.name]?.trim() ? 'edit' : 'add'}</span>
        </div>
      ))}
    </Section>
  );
}

function TextProps({ obj, unit }: { obj: TextObject; unit: Unit }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<TextObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  void unit;
  return (
    <>
      <Section title="Content">
        <ExpressionInput value={obj.text} rows={2} onChange={(v) => set({ text: v })} placeholder="Text or [expression]" />
      </Section>
      <Section title="Font">
        <Field label="Family">
          <Select value={obj.font.family} onChange={(family) => set({ font: { ...obj.font, family } })} options={FONT_FAMILIES.map((f) => ({ value: f, label: f.split(',')[0] }))} />
        </Field>
        <Row>
          <Field label="Size"><NumberInput value={obj.font.size} suffix="pt" min={1} onChange={(v) => set({ font: { ...obj.font, size: v } })} /></Field>
          <Field label="Color"><ColorInput value={obj.color} onChange={(color) => set({ color })} /></Field>
        </Row>
        <Field label="Style">
          <div style={{ display: 'flex', gap: 4 }}>
            <IconButton icon="bold" active={obj.font.bold} onClick={() => set({ font: { ...obj.font, bold: !obj.font.bold } })} />
            <IconButton icon="italic" active={obj.font.italic} onClick={() => set({ font: { ...obj.font, italic: !obj.font.italic } })} />
            <IconButton icon="underline" active={obj.font.underline} onClick={() => set({ font: { ...obj.font, underline: !obj.font.underline } })} />
          </div>
        </Field>
      </Section>
      <Section title="Alignment">
        <Field label="Horizontal">
          <Segmented value={obj.hAlign} onChange={(hAlign) => set({ hAlign })} options={[
            { value: 'left', icon: 'alignLeft', title: 'Left' },
            { value: 'center', icon: 'alignCenterH', title: 'Center' },
            { value: 'right', icon: 'alignRight', title: 'Right' },
            { value: 'justify', icon: 'distH', title: 'Justify' },
          ]} />
        </Field>
        <Field label="Vertical">
          <Segmented value={obj.vAlign} onChange={(vAlign) => set({ vAlign })} options={[
            { value: 'top', icon: 'alignTop', title: 'Top' },
            { value: 'middle', icon: 'alignMiddleV', title: 'Middle' },
            { value: 'bottom', icon: 'alignBottom', title: 'Bottom' },
          ]} />
        </Field>
        <Row>
          <Field label="Line height"><NumberInput value={obj.lineHeight} step={0.05} min={0.5} onChange={(v) => set({ lineHeight: v })} /></Field>
          <Field label="Rotation">
            <Select value={String(obj.textRotation)} onChange={(v) => set({ textRotation: Number(v) as TextObject['textRotation'] })} options={[
              { value: '0', label: '0°' }, { value: '90', label: '90°' }, { value: '180', label: '180°' }, { value: '270', label: '270°' },
            ]} />
          </Field>
        </Row>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Checkbox checked={obj.wordWrap} onChange={(wordWrap) => set({ wordWrap })} label="Word wrap" />
          <Checkbox checked={obj.autoSize} onChange={(autoSize) => set({ autoSize })} label="Auto-grow height" />
          <Checkbox checked={obj.suppressRepeated} onChange={(suppressRepeated) => set({ suppressRepeated })} label="Suppress repeated values" />
          <Checkbox checked={obj.hideZeros} onChange={(hideZeros) => set({ hideZeros })} label="Hide zeros" />
        </div>
      </Section>
      <Section title="Format" defaultOpen={false}>
        <FormatEditor format={obj.format} onChange={(format) => set({ format })} />
      </Section>
    </>
  );
}

function ImageProps({ obj }: { obj: ImageObject }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<ImageObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  return (
    <Section title="Image">
      <Field label="Source (URL / data / [expr])"><ExpressionInput value={obj.src} rows={1} onChange={(src) => set({ src })} placeholder="https://… or [field]" /></Field>
      <Field label="Fit">
        <Select value={obj.fit} onChange={(fit) => set({ fit })} options={[
          { value: 'contain', label: 'Contain' }, { value: 'cover', label: 'Cover' }, { value: 'fill', label: 'Stretch' }, { value: 'none', label: 'None' }, { value: 'tile', label: 'Tile' },
        ]} />
      </Field>
      <Row>
        <Field label="Opacity"><NumberInput value={obj.opacity} step={0.05} min={0} max={1} onChange={(opacity) => set({ opacity })} /></Field>
        <Field label="Grayscale"><Checkbox checked={obj.grayscale} onChange={(grayscale) => set({ grayscale })} /></Field>
      </Row>
    </Section>
  );
}

function LineProps({ obj }: { obj: LineObject }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<LineObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  const line = obj.border.top;
  const setLine = (p: Partial<BorderLine>) => set({ border: { ...obj.border, top: { ...line, ...p } } });
  return (
    <Section title="Line">
      <Field label="Direction">
        <Select value={obj.direction} onChange={(direction) => set({ direction })} options={[
          { value: 'horizontal', label: 'Horizontal' }, { value: 'vertical', label: 'Vertical' }, { value: 'diagonalDown', label: 'Diagonal ↘' }, { value: 'diagonalUp', label: 'Diagonal ↗' },
        ]} />
      </Field>
      <Row>
        <Field label="Width"><NumberInput value={line.width} step={0.5} min={0.25} suffix="px" onChange={(v) => setLine({ width: v })} /></Field>
        <Field label="Color"><ColorInput value={line.color} onChange={(color) => setLine({ color })} /></Field>
      </Row>
      <Field label="Style">
        <Select value={line.style} onChange={(style) => setLine({ style })} options={[
          { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
        ]} />
      </Field>
      <Field label="Arrow end"><Checkbox checked={obj.endCap} onChange={(endCap) => set({ endCap })} label="Arrowhead" /></Field>
    </Section>
  );
}

function ShapeProps({ obj }: { obj: ShapeObject }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<ShapeObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  return (
    <Section title="Shape">
      <Field label="Type">
        <Select value={obj.shape} onChange={(shape) => set({ shape })} options={[
          { value: 'rectangle', label: 'Rectangle' }, { value: 'roundRect', label: 'Rounded' }, { value: 'ellipse', label: 'Ellipse' },
          { value: 'triangle', label: 'Triangle' }, { value: 'diamond', label: 'Diamond' }, { value: 'star', label: 'Star' }, { value: 'arrow', label: 'Arrow' },
        ]} />
      </Field>
    </Section>
  );
}

function BarcodeProps({ obj }: { obj: BarcodeObject }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<BarcodeObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  return (
    <Section title="Barcode">
      <Field label="Symbology">
        <Select value={obj.symbology} onChange={(symbology) => set({ symbology })} options={[
          { value: 'code128', label: 'Code 128' }, { value: 'code39', label: 'Code 39' }, { value: 'ean13', label: 'EAN-13' },
          { value: 'qr', label: 'QR Code' }, { value: 'datamatrix', label: 'DataMatrix' }, { value: 'pdf417', label: 'PDF417' },
        ]} />
      </Field>
      <Field label="Value / [expr]"><ExpressionInput value={obj.value} rows={1} onChange={(value) => set({ value })} placeholder="123456 or [field]" /></Field>
      <Row>
        <Field label="Color"><ColorInput value={obj.color} onChange={(color) => set({ color })} /></Field>
        <Field label="Show text"><Checkbox checked={obj.showText} onChange={(showText) => set({ showText })} /></Field>
      </Row>
    </Section>
  );
}

function CheckboxProps({ obj }: { obj: CheckBoxObject }) {
  const updateObject = useStore((s) => s.updateObject);
  const set = (patch: Partial<CheckBoxObject>) => updateObject(obj.id, patch as Partial<ReportObject>, true);
  return (
    <Section title="Checkbox">
      <Field label="Checked when"><ExpressionInput value={obj.checkedExpr} wrapBrackets rows={1} onChange={(checkedExpr) => set({ checkedExpr })} /></Field>
      <Field label="Check color"><ColorInput value={obj.checkColor} onChange={(checkColor) => set({ checkColor })} /></Field>
    </Section>
  );
}

// --- Shared editors ----------------------------------------------------------
function FillEditor({ fill, onChange }: { fill: Fill; onChange: (f: Fill) => void }) {
  return (
    <>
      <Field label="Fill type">
        <Select value={fill.kind} onChange={(kind) => onChange({ ...fill, kind })} options={[
          { value: 'none', label: 'None' }, { value: 'solid', label: 'Solid' }, { value: 'linear', label: 'Linear gradient' }, { value: 'radial', label: 'Radial gradient' }, { value: 'hatch', label: 'Hatch' },
        ]} />
      </Field>
      {fill.kind !== 'none' && (
        <Row>
          <Field label="Color"><ColorInput value={fill.color} onChange={(color) => onChange({ ...fill, color })} /></Field>
          {(fill.kind === 'linear' || fill.kind === 'radial' || fill.kind === 'hatch') && (
            <Field label="Color 2"><ColorInput value={fill.color2} onChange={(color2) => onChange({ ...fill, color2 })} /></Field>
          )}
        </Row>
      )}
      {(fill.kind === 'linear' || fill.kind === 'hatch') && (
        <Field label="Angle"><NumberInput value={fill.angle} suffix="°" onChange={(angle) => onChange({ ...fill, angle })} /></Field>
      )}
    </>
  );
}

function BorderEditor({ border, onChange }: { border: Border; onChange: (b: Border) => void }) {
  const sides: Array<keyof Pick<Border, 'left' | 'top' | 'right' | 'bottom'>> = ['top', 'right', 'bottom', 'left'];
  const setAll = (patch: Partial<BorderLine>) => {
    const next = { ...border };
    for (const s of sides) next[s] = { ...next[s], ...patch };
    onChange(next);
  };
  const ref = border.top;
  return (
    <>
      <Field label="Sides">
        <div style={{ display: 'flex', gap: 4 }}>
          {sides.map((s) => (
            <IconButton key={s} icon={s === 'top' ? 'alignTop' : s === 'bottom' ? 'alignBottom' : s === 'left' ? 'alignLeft' : 'alignRight'}
              active={border[s].style !== 'none'}
              title={s}
              onClick={() => onChange({ ...border, [s]: { ...border[s], style: border[s].style === 'none' ? 'solid' : 'none' } })}
            />
          ))}
          <IconButton icon="grid" title="All" onClick={() => setAll({ style: 'solid' })} />
          <IconButton icon="close" title="None" onClick={() => setAll({ style: 'none' })} />
        </div>
      </Field>
      <Row>
        <Field label="Width"><NumberInput value={ref.width} step={0.5} min={0.25} suffix="px" onChange={(v) => setAll({ width: v })} /></Field>
        <Field label="Color"><ColorInput value={ref.color} onChange={(color) => setAll({ color })} /></Field>
      </Row>
      <Row>
        <Field label="Style">
          <Select value={ref.style === 'none' ? 'solid' : ref.style} onChange={(style) => setAll({ style })} options={[
            { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' }, { value: 'double', label: 'Double' },
          ]} />
        </Field>
        <Field label="Radius"><NumberInput value={border.radius} min={0} suffix="px" onChange={(radius) => onChange({ ...border, radius })} /></Field>
      </Row>
      <Checkbox checked={border.shadow} onChange={(shadow) => onChange({ ...border, shadow })} label="Drop shadow" />
    </>
  );
}

function FormatEditor({ format, onChange }: { format: TextFormat; onChange: (f: TextFormat) => void }) {
  return (
    <>
      <Field label="Type">
        <Select value={format.kind} onChange={(kind) => onChange({ ...format, kind })} options={[
          { value: 'general', label: 'General' }, { value: 'number', label: 'Number' }, { value: 'currency', label: 'Currency' },
          { value: 'percent', label: 'Percent' }, { value: 'date', label: 'Date' }, { value: 'time', label: 'Time' }, { value: 'datetime', label: 'Date/Time' },
          { value: 'boolean', label: 'Boolean' }, { value: 'custom', label: 'Custom' },
        ]} />
      </Field>
      {(format.kind === 'number' || format.kind === 'currency' || format.kind === 'percent') && (
        <Row>
          <Field label="Decimals"><NumberInput value={format.decimals ?? 2} min={0} max={10} onChange={(decimals) => onChange({ ...format, decimals })} /></Field>
          {format.kind === 'currency' && <Field label="Symbol"><TextInput value={format.currency ?? '$'} onChange={(currency) => onChange({ ...format, currency })} /></Field>}
          {format.kind === 'number' && <Field label="Thousands"><Checkbox checked={format.useThousands ?? true} onChange={(useThousands) => onChange({ ...format, useThousands })} /></Field>}
        </Row>
      )}
      {(format.kind === 'date' || format.kind === 'time' || format.kind === 'datetime' || format.kind === 'custom') && (
        <Field label="Pattern"><TextInput value={format.pattern ?? ''} onChange={(pattern) => onChange({ ...format, pattern })} placeholder="dd.MM.yyyy" mono /></Field>
      )}
    </>
  );
}

// --- Band inspector ----------------------------------------------------------
function BandInspector({ band, page, unit, dataSources }: { band: Band; page: ReportPage; unit: Unit; dataSources: Array<{ id: string; name: string }> }) {
  const updateBand = useStore((s) => s.updateBand);
  const moveBand = useStore((s) => s.moveBand);
  const removeBand = useStore((s) => s.removeBand);
  const set = (patch: Partial<Band>) => updateBand(band.id, patch, true);
  return (
    <div className="inspector">
      <div className="inspector-head">
        <span className="obj-icon" style={{ background: BAND_META[band.type].color + '22', color: BAND_META[band.type].color }}>
          <Icon name="page" size={16} />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="inspector-title">{band.name}</div>
          <div className="inspector-sub">{BAND_META[band.type].label} band</div>
        </div>
        <IconButton icon="chevronUp" title="Move up" onClick={() => moveBand(band.id, 'up')} />
        <IconButton icon="chevronDown" title="Move down" onClick={() => moveBand(band.id, 'down')} />
        <IconButton icon={band.visible ? 'eye' : 'eyeOff'} title="Visible" onClick={() => set({ visible: !band.visible })} />
        <IconButton icon="trash" title="Delete band" danger onClick={() => removeBand(band.id)} />
      </div>
      <Section title="Band">
        <Field label="Name"><TextInput value={band.name} onChange={(name) => set({ name })} /></Field>
        <Field label="Height"><UnitNumber dots={band.height} unit={unit} min={8} onChange={(height) => set({ height })} /></Field>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Checkbox checked={band.canGrow} onChange={(canGrow) => set({ canGrow })} label="Can grow" />
          <Checkbox checked={band.canShrink} onChange={(canShrink) => set({ canShrink })} label="Can shrink" />
          <Checkbox checked={band.keepTogether} onChange={(keepTogether) => set({ keepTogether })} label="Keep together" />
          <Checkbox checked={band.startNewPage} onChange={(startNewPage) => set({ startNewPage })} label="Start new page" />
        </div>
      </Section>
      {band.type === 'Data' && (
        <Section title="Data">
          <Field label="Data source">
            <Select value={band.dataSource ?? ''} onChange={(v) => set({ dataSource: v || undefined })} options={[{ value: '', label: '— none —' }, ...dataSources.map((d) => ({ value: d.id, label: d.name }))]} />
          </Field>
          <Field label="Filter (expression)"><ExpressionInput value={band.filter ?? ''} wrapBrackets rows={1} onChange={(filter) => set({ filter: filter || undefined })} /></Field>
        </Section>
      )}
      {band.type === 'Data' && <GroupingSection band={band} page={page} />}
      {band.type === 'GroupHeader' && (
        <Section title="Group">
          <Field label="Group by (expression)"><ExpressionInput value={band.groupCondition ?? ''} wrapBrackets rows={1} onChange={(groupCondition) => set({ groupCondition })} /></Field>
        </Section>
      )}
      <Section title="Visibility" defaultOpen={false}>
        <Field label="Visible when"><ExpressionInput value={band.visibleExpr ?? ''} wrapBrackets rows={1} onChange={(v) => set({ visibleExpr: v || undefined })} /></Field>
      </Section>
      <Section title="Fill" defaultOpen={false}>
        <FillEditor fill={band.fill} onChange={(fill) => set({ fill })} />
      </Section>
    </div>
  );
}

// --- Grouping section --------------------------------------------------------
function GroupingSection({ band, page }: { band: Band; page: ReportPage }) {
  const report = useStore((s) => s.report);
  const addGroup = useStore((s) => s.addGroup);
  const removeGroup = useStore((s) => s.removeGroup);
  const { bundle } = useResolvedData();
  const [field, setField] = useState('');

  const groups = page.bands.filter((b) => b.type === 'GroupHeader' && b.groupId);
  const source = report.dataSources.find((d) => d.id === band.dataSource);
  const resolved = source ? bundle.get(source.id) : undefined;
  // Use the source's declared fields, else auto-discover from resolved rows
  // (REST sources like dummyjson often have no declared fields yet).
  const fields = source ? (source.fields.length ? source.fields : resolved ? discoverFields(resolved.rows) : []) : [];

  return (
    <Section title="Grouping">
      {groups.length === 0 && <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>No groups. Add one to break the data into sections.</div>}
      {groups.map((g) => (
        <div key={g.id} style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'var(--bg-sunken)', borderRadius: 6, padding: '5px 6px 5px 9px' }}>
          <Icon name="layers" size={13} />
          <span className="mono" style={{ flex: 1, minWidth: 0, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.groupCondition}</span>
          <IconButton icon="trash" size={13} danger title="Remove group" onClick={() => g.groupId && removeGroup(g.groupId)} />
        </div>
      ))}
      <Row>
        <Field label="Group by field">
          <Select value={field} onChange={setField} options={[{ value: '', label: source ? '— select field —' : 'bind a source first' }, ...fields.map((f) => ({ value: f.path, label: f.name }))]} />
        </Field>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <Button size="sm" variant="default" disabled={!field} onClick={() => { addGroup(page.id, band.id, field); setField(''); }}>
            <Icon name="plus" size={13} /> Add group
          </Button>
        </div>
      </Row>
      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Rows are sorted by group fields automatically.</div>
    </Section>
  );
}

// --- Page inspector ----------------------------------------------------------
function PageInspector({ page, unit }: { page: ReportPage; unit: Unit }) {
  const updatePage = useStore((s) => s.updatePage);
  const set = (patch: Partial<ReportPage>) => updatePage(page.id, patch, );
  const paper = page.paper;
  const size = effectiveSize(paper);
  return (
    <div className="inspector">
      <div className="inspector-head">
        <span className="obj-icon"><Icon name="page" size={16} /></span>
        <div style={{ flex: 1 }}>
          <div className="inspector-title">{page.name}</div>
          <div className="inspector-sub">Page setup</div>
        </div>
      </div>
      <Section title="Paper">
        <Field label="Size">
          <Select value={paper.sizeId} onChange={(sizeId) => {
            const ps = PAPER_SIZES.find((p) => p.id === sizeId);
            set({ paper: { ...paper, sizeId, width: ps?.width ?? paper.width, height: ps?.height ?? paper.height } });
          }} options={[...PAPER_SIZES.map((p) => ({ value: p.id, label: p.name })), { value: 'Custom', label: 'Custom' }]} />
        </Field>
        <Field label="Orientation">
          <Segmented value={paper.orientation} onChange={(orientation) => set({ paper: { ...paper, orientation } })} options={[
            { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' },
          ]} />
        </Field>
        <Row>
          <Field label="Width"><UnitNumber dots={size.width} unit={unit} min={20} onChange={(w) => set({ paper: { ...paper, sizeId: 'Custom', width: paper.orientation === 'landscape' ? paper.width : w, height: paper.orientation === 'landscape' ? w : paper.height } })} /></Field>
          <Field label="Height"><UnitNumber dots={size.height} unit={unit} min={20} onChange={(h) => set({ paper: { ...paper, sizeId: 'Custom', width: paper.orientation === 'landscape' ? h : paper.width, height: paper.orientation === 'landscape' ? paper.height : h } })} /></Field>
        </Row>
      </Section>
      <Section title="Margins">
        <Row>
          <Field label="Left"><UnitNumber dots={paper.margins.left} unit={unit} min={0} onChange={(v) => set({ paper: { ...paper, margins: { ...paper.margins, left: v } } })} /></Field>
          <Field label="Top"><UnitNumber dots={paper.margins.top} unit={unit} min={0} onChange={(v) => set({ paper: { ...paper, margins: { ...paper.margins, top: v } } })} /></Field>
        </Row>
        <Row>
          <Field label="Right"><UnitNumber dots={paper.margins.right} unit={unit} min={0} onChange={(v) => set({ paper: { ...paper, margins: { ...paper.margins, right: v } } })} /></Field>
          <Field label="Bottom"><UnitNumber dots={paper.margins.bottom} unit={unit} min={0} onChange={(v) => set({ paper: { ...paper, margins: { ...paper.margins, bottom: v } } })} /></Field>
        </Row>
      </Section>
      <Section title="Columns" defaultOpen={false}>
        <Row>
          <Field label="Count"><NumberInput value={page.columns} min={1} max={6} onChange={(columns) => set({ columns })} /></Field>
          <Field label="Gap"><UnitNumber dots={page.columnGap} unit={unit} min={0} onChange={(columnGap) => set({ columnGap })} /></Field>
        </Row>
      </Section>
      <Section title="Background" defaultOpen={false}>
        <FillEditor fill={page.background} onChange={(background) => set({ background })} />
      </Section>
    </div>
  );
}
