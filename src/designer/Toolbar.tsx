import type { BandType, Rect } from '../model/types';
import { BAND_META } from '../model/types';
import type { Unit } from '../model/units';
import { useStore } from '../store';
import { bandTopOffset, findObjects } from '../store/helpers';
import { IconButton, Select } from '../ui/controls';
import { Dropdown } from '../ui/Dropdown';
import { MenuItem } from './Menu';

type AlignKind = 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom';

export function Toolbar() {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const setDesigner = useStore((s) => s.setDesigner);
  const reparentObjects = useStore((s) => s.reparentObjects);
  const reorderObject = useStore((s) => s.reorderObject);
  const removeObjects = useStore((s) => s.removeObjects);
  const duplicateObjects = useStore((s) => s.duplicateObjects);
  const addBand = useStore((s) => s.addBand);
  const addPage = useStore((s) => s.addPage);

  const sel = designer.selection;
  const hasSel = sel.length > 0;
  const multi = sel.length > 1;

  const pageRelRects = (): Array<{ id: string; rect: Rect; bandId: string }> => {
    const locs = findObjects(report, sel);
    return locs.map(({ page, band, object }) => ({
      id: object.id,
      bandId: band.id,
      rect: { left: object.bounds.left, top: bandTopOffset(page, band.id) + object.bounds.top, width: object.bounds.width, height: object.bounds.height },
    }));
  };

  const align = (kind: AlignKind) => {
    const items = pageRelRects();
    if (items.length < 2) return;
    const lefts = items.map((i) => i.rect.left);
    const rights = items.map((i) => i.rect.left + i.rect.width);
    const tops = items.map((i) => i.rect.top);
    const bottoms = items.map((i) => i.rect.top + i.rect.height);
    const minL = Math.min(...lefts), maxR = Math.max(...rights), minT = Math.min(...tops), maxB = Math.max(...bottoms);
    const cx = (minL + maxR) / 2, cy = (minT + maxB) / 2;

    const updates = items.map(({ id, bandId, rect }) => {
      const r = { ...rect };
      if (kind === 'left') r.left = minL;
      else if (kind === 'right') r.left = maxR - r.width;
      else if (kind === 'hcenter') r.left = cx - r.width / 2;
      else if (kind === 'top') r.top = minT;
      else if (kind === 'bottom') r.top = maxB - r.height;
      else if (kind === 'vmiddle') r.top = cy - r.height / 2;
      return { id, targetBandId: bandId, rect: r };
    });
    commit(updates);
  };

  const distribute = (axis: 'h' | 'v') => {
    const items = pageRelRects().sort((a, b) => (axis === 'h' ? a.rect.left - b.rect.left : a.rect.top - b.rect.top));
    if (items.length < 3) return;
    const first = items[0].rect;
    const last = items[items.length - 1].rect;
    const start = axis === 'h' ? first.left : first.top;
    const end = axis === 'h' ? last.left : last.top;
    const gap = (end - start) / (items.length - 1);
    const updates = items.map((it, i) => {
      const r = { ...it.rect };
      if (axis === 'h') r.left = start + gap * i;
      else r.top = start + gap * i;
      return { id: it.id, targetBandId: it.bandId, rect: r };
    });
    commit(updates);
  };

  const commit = (updates: Array<{ id: string; targetBandId: string; rect: Rect }>) => {
    // Convert page-relative back to band-relative via the active page band stack.
    const page = report.pages.find((p) => p.id === designer.activePageId)!;
    const final = updates.map((u) => {
      let top = 0;
      let bandId = u.targetBandId;
      for (const b of page.bands) {
        if (u.rect.top >= top && u.rect.top < top + b.height) { bandId = b.id; break; }
        top += b.height;
      }
      const bandTop = bandTopOffset(page, bandId);
      return { id: u.id, targetBandId: bandId, bounds: { left: Math.round(u.rect.left), top: Math.round(u.rect.top - bandTop), width: Math.round(u.rect.width), height: Math.round(u.rect.height) } };
    });
    reparentObjects(final, 'align');
  };

  return (
    <div className="toolbar">
      <div className="tool-group">
        <IconButton icon="pointer" title="Select tool" active={!designer.tool} onClick={() => setDesigner({ tool: undefined })} />
      </div>
      <div className="tool-sep" />

      <div className="tool-group">
        <IconButton icon="alignLeft" title="Align left" disabled={!multi} onClick={() => align('left')} />
        <IconButton icon="alignCenterH" title="Align center" disabled={!multi} onClick={() => align('hcenter')} />
        <IconButton icon="alignRight" title="Align right" disabled={!multi} onClick={() => align('right')} />
        <IconButton icon="alignTop" title="Align top" disabled={!multi} onClick={() => align('top')} />
        <IconButton icon="alignMiddleV" title="Align middle" disabled={!multi} onClick={() => align('vmiddle')} />
        <IconButton icon="alignBottom" title="Align bottom" disabled={!multi} onClick={() => align('bottom')} />
        <IconButton icon="distH" title="Distribute horizontally" disabled={sel.length < 3} onClick={() => distribute('h')} />
        <IconButton icon="distV" title="Distribute vertically" disabled={sel.length < 3} onClick={() => distribute('v')} />
      </div>
      <div className="tool-sep" />

      <div className="tool-group">
        <IconButton icon="bringFront" title="Bring to front" disabled={!hasSel} onClick={() => sel.forEach((id) => reorderObject(id, 'front'))} />
        <IconButton icon="layers" title="Send to back" disabled={!hasSel} onClick={() => sel.forEach((id) => reorderObject(id, 'back'))} />
        <IconButton icon="duplicate" title="Duplicate (⌘D)" disabled={!hasSel} onClick={() => duplicateObjects(sel)} />
        <IconButton icon="trash" title="Delete (Del)" disabled={!hasSel} danger onClick={() => removeObjects(sel)} />
      </div>
      <div className="tool-sep" />

      <div className="tool-group">
        <IconButton icon="grid" title="Show grid" active={designer.showGrid} onClick={() => setDesigner({ showGrid: !designer.showGrid })} />
        <IconButton icon="magnet" title="Snap to grid" active={designer.snapToGrid} onClick={() => setDesigner({ snapToGrid: !designer.snapToGrid })} />
        <IconButton icon="layers" title="Smart guides" active={designer.snapToObjects} onClick={() => setDesigner({ snapToObjects: !designer.snapToObjects })} />
      </div>
      <div className="tool-sep" />

      <div className="tool-group">
        <Dropdown
          minWidth={196}
          trigger={(open) => (
            <span className="icon-btn-wrap"><IconButton icon="plus" title="Add band" active={open} /></span>
          )}
        >
          {(close) => (
            <>
              <div className="menu-head">Add band</div>
              {(Object.keys(BAND_META) as BandType[]).map((t) => (
                <MenuItem
                  key={t}
                  label={BAND_META[t].label}
                  icon="page"
                  onClick={() => { addBand(designer.activePageId, t); close(); }}
                />
              ))}
            </>
          )}
        </Dropdown>
        <IconButton icon="pages" title="Add page" onClick={addPage} />
      </div>
      <div className="tool-sep" />
      <div className="tool-group">
        <IconButton icon="layers" title="Flow / data pipeline editor" onClick={() => setDesigner({ flowOpen: true })} />
      </div>

      <div className="topbar-spacer" />
      <div className="tool-group">
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Unit</span>
        <div style={{ width: 78 }}>
          <Select value={designer.unit} onChange={(unit: Unit) => setDesigner({ unit })} options={[
            { value: 'mm', label: 'mm' }, { value: 'cm', label: 'cm' }, { value: 'inch', label: 'inch' }, { value: 'pt', label: 'pt' }, { value: 'px', label: 'px' },
          ]} />
        </div>
      </div>
    </div>
  );
}
