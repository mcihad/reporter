import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { effectiveSize } from '../model/paper';
import { fillToCss } from '../model/style';
import { BAND_META, type Band, type Rect, type ReportObject, type ReportPage } from '../model/types';
import { createObjectOfType, createText } from '../model/factory';
import { fromDots, mm } from '../model/units';
import { useStore } from '../store';
import { ObjectVisual } from './ObjectVisual';
import { objectBoxStyle } from './objectStyle';
import { buildSnapLines, computeSnap, snapToGrid, type SnapLine } from './snapping';
import { interpolate } from '../expression';
import { useDataScope } from './useData';

interface BandLayout {
  band: Band;
  top: number;
}

type DragState =
  | { mode: 'none' }
  | { mode: 'move'; startX: number; startY: number; origin: Map<string, Rect> }
  | { mode: 'resize'; startX: number; startY: number; handle: string; id: string; orig: Rect }
  | { mode: 'marquee'; startX: number; startY: number }
  | { mode: 'band'; bandId: string; startY: number; origHeight: number };

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;

export function Canvas({ page }: { page: ReportPage }) {
  const designer = useStore((s) => s.designer);
  const select = useStore((s) => s.select);
  const selectBand = useStore((s) => s.selectBand);
  const reparentObjects = useStore((s) => s.reparentObjects);
  const updateObject = useStore((s) => s.updateObject);
  const updateBand = useStore((s) => s.updateBand);
  const addObject = useStore((s) => s.addObject);
  const moveBand = useStore((s) => s.moveBand);
  const removeBand = useStore((s) => s.removeBand);
  const setDesigner = useStore((s) => s.setDesigner);

  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; bandId: string } | null>(null);

  const scale = designer.zoom;
  const size = effectiveSize(page.paper);
  const pageRef = useRef<HTMLDivElement>(null);

  // Margins — bands live inside the printable area, exactly like the renderer,
  // so the designer is pixel-identical to the exported output (true WYSIWYG).
  const m = page.paper.margins;
  const contentW = size.width - m.left - m.right;

  const scope = useDataScope();

  const bands: BandLayout[] = useMemo(() => {
    let top = 0;
    return page.bands.map((band) => {
      const item = { band, top };
      top += band.height;
      return item;
    });
  }, [page.bands]);
  const totalBands = bands.reduce((h, b) => h + b.band.height, 0);
  // The visible page is the real paper height (or taller if the bands overflow).
  const pageHeight = Math.max(size.height, m.top + totalBands + m.bottom);

  const [drag, setDrag] = useState<DragState>({ mode: 'none' });
  const [drafts, setDrafts] = useState<Map<string, Rect>>(new Map());
  const [guides, setGuides] = useState<SnapLine[]>([]);
  const [marquee, setMarquee] = useState<Rect | null>(null);

  const allObjects = useMemo(() => {
    const list: Array<{ obj: ReportObject; bandTop: number; band: Band }> = [];
    for (const { band, top } of bands) for (const obj of band.objects) list.push({ obj, bandTop: top, band });
    return list;
  }, [bands]);

  // Page-absolute rect of an object, including the page margins.
  const pageRel = (obj: ReportObject, bandTop: number): Rect => ({
    left: m.left + obj.bounds.left,
    top: m.top + bandTop + obj.bounds.top,
    width: obj.bounds.width,
    height: obj.bounds.height,
  });

  const toPage = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = pageRef.current!.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
  };

  // Find the band containing a page-absolute Y (accounting for the top margin).
  const bandAt = (y: number): BandLayout => {
    const local = y - m.top;
    for (const bl of bands) if (local >= bl.top && local < bl.top + bl.band.height) return bl;
    return bands[bands.length - 1];
  };

  // ---- object pointer down (select + move) --------------------------------
  function onObjectDown(e: ReactPointerEvent, obj: ReportObject) {
    if (designer.tool) return;
    e.stopPropagation();
    // Drop focus from any inspector input so keyboard shortcuts (Delete, nudge) work.
    (document.activeElement as HTMLElement | null)?.blur?.();
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    let selection = designer.selection;
    if (!selection.includes(obj.id)) {
      selection = additive ? [...selection, obj.id] : [obj.id];
      select(selection, false);
    }
    if (obj.locked) return;
    const origin = new Map<string, Rect>();
    for (const { obj: o, bandTop } of allObjects) {
      if (selection.includes(o.id)) origin.set(o.id, pageRel(o, bandTop));
    }
    const p = toPage(e);
    setDrag({ mode: 'move', startX: p.x, startY: p.y, origin });
    pageRef.current?.setPointerCapture(e.pointerId);
  }

  // ---- resize handle down --------------------------------------------------
  function onHandleDown(e: ReactPointerEvent, id: string, handle: string, rect: Rect) {
    e.stopPropagation();
    const p = toPage(e);
    setDrag({ mode: 'resize', startX: p.x, startY: p.y, handle, id, orig: rect });
    pageRef.current?.setPointerCapture(e.pointerId);
  }

  // ---- canvas background down (marquee / insert) --------------------------
  function onCanvasDown(e: ReactPointerEvent) {
    (document.activeElement as HTMLElement | null)?.blur?.();
    const p = toPage(e);
    if (designer.tool) {
      const bl = bandAt(p.y);
      const localX = snapToGrid(Math.max(0, p.x - m.left), designer.gridSize);
      const localY = snapToGrid(Math.max(0, p.y - m.top - bl.top), designer.gridSize);
      const obj = createObjectOfType(designer.tool, localX, localY);
      addObject(bl.band.id, obj);
      if (!e.shiftKey) setDesigner({ tool: undefined });
      return;
    }
    select([]);
    setDrag({ mode: 'marquee', startX: p.x, startY: p.y });
    setMarquee({ left: p.x, top: p.y, width: 0, height: 0 });
    pageRef.current?.setPointerCapture(e.pointerId);
  }

  // ---- pointer move --------------------------------------------------------
  function onPointerMove(e: ReactPointerEvent) {
    if (drag.mode === 'none') return;
    const p = toPage(e);

    if (drag.mode === 'move') {
      let dx = p.x - drag.startX;
      let dy = p.y - drag.startY;
      const ids = [...drag.origin.keys()];
      const lead = drag.origin.get(ids[0])!;

      let snapGuides: SnapLine[] = [];
      let snappedX = false;
      let snappedY = false;

      // Smart alignment guides take priority — they show whenever an edge/center
      // lines up with another object, a margin, or the page centre.
      if (designer.snapToObjects && !e.altKey) {
        const siblings = allObjects.filter((o) => !drag.origin.has(o.obj.id)).map((o) => pageRel(o.obj, o.bandTop));
        const { linesX, linesY } = buildSnapLines(siblings, size.width, size.height, page.paper.margins);
        const res = computeSnap({ left: lead.left + dx, top: lead.top + dy, width: lead.width, height: lead.height }, linesX, linesY, { scale });
        dx += res.dx;
        dy += res.dy;
        snapGuides = res.guides;
        snappedX = res.guides.some((g) => g.axis === 'x');
        snappedY = res.guides.some((g) => g.axis === 'y');
      }

      // Grid snap fills in whichever axis the smart guides didn't catch.
      if (designer.snapToGrid && !e.altKey) {
        if (!snappedX) dx = snapToGrid(lead.left + dx, designer.gridSize) - lead.left;
        if (!snappedY) dy = snapToGrid(lead.top + dy, designer.gridSize) - lead.top;
      }

      const next = new Map<string, Rect>();
      for (const [id, r] of drag.origin) next.set(id, { ...r, left: r.left + dx, top: r.top + dy });
      setDrafts(next);
      setGuides(snapGuides);
    } else if (drag.mode === 'resize') {
      const r = resizeRect(drag.orig, drag.handle, p.x - drag.startX, p.y - drag.startY, e.shiftKey);
      if (designer.snapToGrid && !e.altKey) {
        r.left = snapToGrid(r.left, designer.gridSize);
        r.top = snapToGrid(r.top, designer.gridSize);
        r.width = Math.max(4, snapToGrid(r.width, designer.gridSize));
        r.height = Math.max(0, snapToGrid(r.height, designer.gridSize));
      }
      setDrafts(new Map([[drag.id, r]]));
    } else if (drag.mode === 'marquee') {
      const m: Rect = {
        left: Math.min(drag.startX, p.x),
        top: Math.min(drag.startY, p.y),
        width: Math.abs(p.x - drag.startX),
        height: Math.abs(p.y - drag.startY),
      };
      setMarquee(m);
      const hit = allObjects
        .filter(({ obj, bandTop }) => intersects(pageRel(obj, bandTop), m))
        .map((o) => o.obj.id);
      select(hit);
    } else if (drag.mode === 'band') {
      const dh = p.y - drag.startY;
      updateBand(drag.bandId, { height: Math.max(8, snapToGrid(drag.origHeight + dh, designer.snapToGrid ? designer.gridSize : 1)) }, true);
    }
  }

  // ---- pointer up ----------------------------------------------------------
  function onPointerUp() {
    if (drag.mode === 'move' && drafts.size) {
      const updates = [...drafts].map(([id, rect]) => {
        const bl = bandAt(rect.top + 1);
        return { id, targetBandId: bl.band.id, bounds: { left: Math.round(rect.left - m.left), top: Math.round(rect.top - m.top - bl.top), width: Math.round(rect.width), height: Math.round(rect.height) } };
      });
      reparentObjects(updates);
    } else if (drag.mode === 'resize' && drafts.size) {
      const [id, rect] = [...drafts][0];
      const found = allObjects.find((o) => o.obj.id === id);
      if (found) {
        const bl = bandAt(rect.top + 1);
        updateObject(id, { bounds: { left: Math.round(rect.left - m.left), top: Math.round(rect.top - m.top - bl.top), width: Math.round(rect.width), height: Math.round(rect.height) } } as Partial<ReportObject>);
      }
    }
    setDrag({ mode: 'none' });
    setDrafts(new Map());
    setGuides([]);
    setMarquee(null);
  }

  // ---- field drag-and-drop from the Data panel ----------------------------
  const FIELD_MIME = 'application/x-reporter-field';
  function onDragOver(e: React.DragEvent) {
    if (e.dataTransfer.types.includes(FIELD_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  }
  function onDrop(e: React.DragEvent) {
    const json = e.dataTransfer.getData(FIELD_MIME);
    if (!json) return;
    e.preventDefault();
    let f: { sourceId: string; sourceName: string; path: string; name: string };
    try { f = JSON.parse(json); } catch { return; }
    const p = toPage(e);
    const bl = bandAt(p.y);
    const localX = snapToGrid(Math.max(0, p.x - m.left), designer.gridSize);
    const localY = snapToGrid(Math.max(0, p.y - m.top - bl.top), designer.gridSize);
    const t = createText({ left: localX, top: localY, width: mm(45), height: mm(7) }, `[${f.sourceName}.${f.path}]`);
    t.name = f.name;
    t.vAlign = 'middle';
    addObject(bl.band.id, t);
    if (bl.band.type === 'Data' && !bl.band.dataSource) updateBand(bl.band.id, { dataSource: f.sourceId });
  }

  const selection = new Set(designer.selection);

  return (
    <div
      className="page-wrap"
      ref={pageRef}
      style={{ width: size.width * scale, height: pageHeight * scale }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div
        className="page"
        style={{ width: size.width * scale, height: pageHeight * scale, background: page.background.kind !== 'none' ? fillToCss(page.background) : undefined }}
        onPointerDown={onCanvasDown}
      >
        {designer.showGrid && <GridOverlay width={size.width} height={pageHeight} scale={scale} grid={designer.gridSize} />}

        {/* margins */}
        <div
          className="page-margin"
          style={{
            left: page.paper.margins.left * scale,
            top: page.paper.margins.top * scale,
            width: (size.width - page.paper.margins.left - page.paper.margins.right) * scale,
            height: (pageHeight - page.paper.margins.top - page.paper.margins.bottom) * scale,
          }}
        />

        {/* bands */}
        {bands.map(({ band, top }) => (
          <BandView
            key={band.id}
            band={band}
            left={m.left}
            top={m.top + top}
            width={contentW}
            scale={scale}
            selectedBand={designer.selectedBandId === band.id}
            onSelectBand={() => selectBand(band.id)}
            onContextMenu={(e) => { e.preventDefault(); selectBand(band.id); setCtxMenu({ x: e.clientX, y: e.clientY, bandId: band.id }); }}
            onResizeStart={(e) => {
              const p = toPage(e);
              setDrag({ mode: 'band', bandId: band.id, startY: p.y, origHeight: band.height });
              pageRef.current?.setPointerCapture(e.pointerId);
            }}
          >
            {band.objects
              .filter((o) => !drafts.has(o.id) || drag.mode === 'resize' || drag.mode === 'band')
              .filter((o) => o.visible)
              .sort((a, b) => a.z - b.z)
              .map((obj) => {
                const draft = drafts.get(obj.id);
                const bounds = draft ? { ...obj.bounds, left: draft.left - m.left, top: draft.top - m.top - top, width: draft.width, height: draft.height } : obj.bounds;
                return (
                  <ObjectNode
                    key={obj.id}
                    obj={draft ? { ...obj, bounds } : obj}
                    scale={scale}
                    selected={selection.has(obj.id)}
                    scope={scope}
                    onPointerDown={(e) => onObjectDown(e, obj)}
                  />
                );
              })}
          </BandView>
        ))}

        {/* dragging ghosts (page-relative overlay) */}
        {drag.mode === 'move' &&
          [...drafts].map(([id, rect]) => {
            const found = allObjects.find((o) => o.obj.id === id);
            if (!found) return null;
            return (
              <div key={id} style={{ position: 'absolute', left: rect.left * scale, top: rect.top * scale, width: rect.width * scale, height: rect.height * scale, opacity: 0.95, pointerEvents: 'none' }}>
                <div className="robject" style={{ position: 'absolute', inset: 0, ...objectBoxStyle({ ...found.obj, bounds: { ...found.obj.bounds, left: 0, top: 0 } }, scale) }}>
                  <ObjectVisual obj={found.obj} scale={scale} content={contentFor(found.obj, scope)} design />
                </div>
              </div>
            );
          })}

        {/* selection overlay */}
        <SelectionLayer
          objects={allObjects}
          drafts={drafts}
          selection={selection}
          scale={scale}
          pageRel={pageRel}
          dragging={drag.mode === 'move'}
          onHandleDown={onHandleDown}
        />

        {/* snap guides */}
        {guides.map((g, i) =>
          g.axis === 'x' ? (
            <div key={i} className="snap-guide v" style={{ left: g.pos * scale }} />
          ) : (
            <div key={i} className="snap-guide h" style={{ top: g.pos * scale }} />
          ),
        )}

        {/* marquee */}
        {marquee && (
          <div className="marquee" style={{ left: marquee.left * scale, top: marquee.top * scale, width: marquee.width * scale, height: marquee.height * scale }} />
        )}
      </div>

      {ctxMenu && createPortal(
        <>
          <div className="overlay-backdrop" onPointerDown={() => setCtxMenu(null)} onContextMenu={(e) => { e.preventDefault(); setCtxMenu(null); }} />
          <div className="menu" style={{ position: 'fixed', left: Math.min(ctxMenu.x, window.innerWidth - 200), top: Math.min(ctxMenu.y, window.innerHeight - 180) }} onPointerDown={(e) => e.stopPropagation()}>
            <div className="menu-head">{BAND_META[bands.find((b) => b.band.id === ctxMenu.bandId)?.band.type ?? 'Data'].label}</div>
            <button className="menu-item" onClick={() => { moveBand(ctxMenu.bandId, 'up'); setCtxMenu(null); }}>Move up</button>
            <button className="menu-item" onClick={() => { moveBand(ctxMenu.bandId, 'down'); setCtxMenu(null); }}>Move down</button>
            <div className="menu-sep" />
            <button className="menu-item" style={{ color: 'var(--danger)' }} onClick={() => { removeBand(ctxMenu.bandId); setCtxMenu(null); }}>Delete band</button>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}

// --- Sub-components ----------------------------------------------------------

function BandView({
  band,
  left,
  top,
  width,
  scale,
  children,
  selectedBand,
  onSelectBand,
  onContextMenu,
  onResizeStart,
}: {
  band: Band;
  left: number;
  top: number;
  width: number;
  scale: number;
  children: React.ReactNode;
  selectedBand: boolean;
  onSelectBand: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onResizeStart: (e: ReactPointerEvent) => void;
}) {
  const meta = BAND_META[band.type];
  return (
    <div
      className={`band${selectedBand ? ' is-selected' : ''}`}
      style={{ left: left * scale, top: top * scale, width: width * scale, right: 'auto', height: band.height * scale, background: band.fill.kind !== 'none' ? fillToCss(band.fill) : undefined }}
      onContextMenu={onContextMenu}
    >
      <div className="band-gutter" style={{ background: meta.color }} onPointerDown={(e) => { e.stopPropagation(); onSelectBand(); }} title={meta.label}>
        {meta.tag}
      </div>
      <span className="band-label">{meta.label}</span>
      {children}
      <div className="band-resize" onPointerDown={(e) => { e.stopPropagation(); onResizeStart(e); }} />
    </div>
  );
}

function ObjectNode({
  obj,
  scale,
  selected,
  scope,
  onPointerDown,
}: {
  obj: ReportObject;
  scale: number;
  selected: boolean;
  scope: ReturnType<typeof useDataScope>;
  onPointerDown: (e: ReactPointerEvent) => void;
}) {
  return (
    <div
      className={`robject design${obj.locked ? ' is-locked' : ''}`}
      style={objectBoxStyle(obj, scale)}
      onPointerDown={onPointerDown}
      data-selected={selected}
    >
      <ObjectVisual obj={obj} scale={scale} content={contentFor(obj, scope)} design />
    </div>
  );
}

function SelectionLayer({
  objects,
  drafts,
  selection,
  scale,
  pageRel,
  dragging,
  onHandleDown,
}: {
  objects: Array<{ obj: ReportObject; bandTop: number; band: Band }>;
  drafts: Map<string, Rect>;
  selection: Set<string>;
  scale: number;
  pageRel: (o: ReportObject, t: number) => Rect;
  dragging: boolean;
  onHandleDown: (e: ReactPointerEvent, id: string, handle: string, rect: Rect) => void;
}) {
  const selected = objects.filter((o) => selection.has(o.obj.id));
  if (selected.length === 0) return null;
  const single = selected.length === 1;

  return (
    <>
      {selected.map(({ obj, bandTop }) => {
        const rect = drafts.get(obj.id) ?? pageRel(obj, bandTop);
        return (
          <div key={obj.id} className="selection-box" style={{ left: rect.left * scale, top: rect.top * scale, width: rect.width * scale, height: rect.height * scale }}>
            {single && !dragging && !obj.locked &&
              HANDLES.map((h) => (
                <div
                  key={h}
                  className="handle"
                  style={handleStyle(h, rect, scale)}
                  onPointerDown={(e) => onHandleDown(e, obj.id, h, rect)}
                />
              ))}
          </div>
        );
      })}
    </>
  );
}

function GridOverlay({ width, height, scale, grid }: { width: number; height: number; scale: number; grid: number }) {
  const g = grid * scale;
  return (
    <div
      className="page-grid"
      style={{
        // Always a faint dark grid — the paper is white in both themes.
        backgroundImage: `linear-gradient(rgba(15,23,42,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.06) 1px, transparent 1px)`,
        backgroundSize: `${g}px ${g}px`,
        width: width * scale,
        height: height * scale,
      }}
    />
  );
}

// --- helpers ----------------------------------------------------------------

export function contentFor(obj: ReportObject, scope: ReturnType<typeof useDataScope>) {
  // Design mode shows a live data preview, but falls back to the raw Content
  // (e.g. "[products.title]") whenever the evaluated value is empty — so a
  // bound field is never blank on the canvas (FastReport behaviour).
  if (obj.type === 'text') {
    if (!scope) return { text: obj.text };
    const t = interpolate(obj.text, scope).text;
    return { text: t.trim() !== '' ? t : obj.text };
  }
  if (obj.type === 'barcode') {
    if (!scope) return { text: obj.value };
    const t = interpolate(obj.value, scope).text;
    return { text: t.trim() !== '' ? t : obj.value };
  }
  return {};
}

function handleStyle(h: string, rect: Rect, scale: number): React.CSSProperties {
  const w = rect.width * scale;
  const hh = rect.height * scale;
  const map: Record<string, [number, number]> = {
    nw: [0, 0], n: [w / 2, 0], ne: [w, 0], e: [w, hh / 2], se: [w, hh], s: [w / 2, hh], sw: [0, hh], w: [0, hh / 2],
  };
  const [x, y] = map[h];
  const cursor: Record<string, string> = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };
  return { left: x - 4.5, top: y - 4.5, cursor: cursor[h] };
}

function resizeRect(orig: Rect, handle: string, dx: number, dy: number, keepAspect: boolean): Rect {
  let { left, top, width, height } = orig;
  if (handle.includes('e')) width = orig.width + dx;
  if (handle.includes('s')) height = orig.height + dy;
  if (handle.includes('w')) { width = orig.width - dx; left = orig.left + dx; }
  if (handle.includes('n')) { height = orig.height - dy; top = orig.top + dy; }
  if (keepAspect && orig.height) {
    const ratio = orig.width / orig.height;
    height = width / ratio;
  }
  width = Math.max(4, width);
  height = Math.max(0, height);
  return { left, top, width, height };
}

function intersects(a: Rect, b: Rect): boolean {
  return a.left < b.left + b.width && a.left + a.width > b.left && a.top < b.top + b.height && a.top + a.height > b.top;
}

export { fromDots };
