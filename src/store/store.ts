import { create } from 'zustand';
import { produce } from 'immer';
import type { Unit } from '../model/units';
import type {
  Band,
  BandType,
  DataSourceDef,
  Report,
  ReportObject,
  ReportPage,
} from '../model/types';
import { createBand, createPage, createReport, createText, id as genId } from '../model/factory';
import { mm } from '../model/units';
import { solidFill } from '../model/style';
import { sampleReport } from '../model/sample';
import { cloneReport, findObject } from './helpers';

/** Conventional vertical order weight per band type (lower prints higher). */
const BAND_ORDER: Record<BandType, number> = {
  ReportTitle: 0,
  PageHeader: 10,
  ColumnHeader: 20,
  GroupHeader: 30,
  DataHeader: 40,
  Data: 50,
  Child: 55,
  DataFooter: 60,
  GroupFooter: 70,
  ColumnFooter: 80,
  PageFooter: 90,
  ReportSummary: 100,
  Overlay: 110,
};

export type Theme = 'light' | 'dark';
export type RightTab = 'inspector' | 'data' | 'script';
export type LeftTab = 'objects' | 'tree';

export interface DesignerSettings {
  activePageId: string;
  selection: string[];
  selectedBandId?: string;
  zoom: number;
  showGrid: boolean;
  gridSize: number;
  snapToGrid: boolean;
  snapToObjects: boolean;
  showGuides: boolean;
  unit: Unit;
  theme: Theme;
  /** Pending insert tool (object type) or undefined for the pointer tool. */
  tool?: ReportObject['type'];
  panels: { left: boolean; right: boolean };
  rightTab: RightTab;
  leftTab: LeftTab;
  previewOpen: boolean;
  flowOpen: boolean;
}

interface HistoryState {
  past: Report[];
  future: Report[];
  lastLabel?: string;
  lastTime: number;
}

export interface ReporterState {
  report: Report;
  designer: DesignerSettings;
  history: HistoryState;
  /** Monotonic counter bumped whenever the document changes (for memoized renders). */
  revision: number;

  // --- document mutation ----------------------------------------------------
  mutate: (label: string, fn: (r: Report) => void, opts?: { coalesce?: boolean }) => void;
  setReport: (report: Report) => void;
  newReport: () => void;

  updateObject: (objectId: string, patch: Partial<ReportObject>, coalesce?: boolean) => void;
  updateObjects: (patches: Array<{ id: string; patch: Partial<ReportObject> }>, label?: string) => void;
  addObject: (bandId: string, object: ReportObject) => void;
  reparentObjects: (updates: Array<{ id: string; targetBandId: string; bounds: ReportObject['bounds'] }>, label?: string) => void;
  removeObjects: (ids: string[]) => void;
  duplicateObjects: (ids: string[]) => void;
  reorderObject: (id: string, dir: 'front' | 'back' | 'forward' | 'backward') => void;

  updateBand: (bandId: string, patch: Partial<Band>, coalesce?: boolean) => void;
  addBand: (pageId: string, type: BandType) => void;
  removeBand: (bandId: string) => void;
  moveBand: (bandId: string, dir: 'up' | 'down') => void;
  addGroup: (pageId: string, dataBandId: string, expr: string) => void;
  removeGroup: (groupId: string) => void;

  updatePage: (pageId: string, patch: Partial<ReportPage>) => void;
  addPage: () => void;
  removePage: (pageId: string) => void;

  updateDataSources: (sources: DataSourceDef[]) => void;
  setScript: (code: string) => void;
  setReportEvent: (event: string, code: string) => void;
  setBandEvent: (bandId: string, event: string, code: string) => void;
  setObjectEvent: (objectId: string, event: string, code: string) => void;
  setFlow: (flow: Report['flow']) => void;

  // --- history --------------------------------------------------------------
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;

  // --- designer settings ----------------------------------------------------
  setDesigner: (patch: Partial<DesignerSettings>) => void;
  select: (ids: string[], additive?: boolean) => void;
  selectBand: (bandId: string | undefined) => void;
  toggleTheme: () => void;
  setZoom: (zoom: number) => void;
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 600;

function initialDesigner(report: Report): DesignerSettings {
  return {
    activePageId: report.pages[0].id,
    selection: [],
    selectedBandId: undefined,
    zoom: 1,
    showGrid: true,
    gridSize: 8,
    snapToGrid: true,
    snapToObjects: true,
    showGuides: true,
    unit: 'mm',
    theme: 'light',
    tool: undefined,
    panels: { left: true, right: true },
    rightTab: 'inspector',
    leftTab: 'objects',
    previewOpen: false,
    flowOpen: false,
  };
}

const initialReport = sampleReport();

export const useStore = create<ReporterState>((set, get) => ({
  report: initialReport,
  designer: initialDesigner(initialReport),
  history: { past: [], future: [], lastTime: 0 },
  revision: 0,

  mutate(label, fn, opts) {
    const state = get();
    const now = Date.now();
    const coalesce =
      opts?.coalesce &&
      state.history.lastLabel === label &&
      now - state.history.lastTime < COALESCE_MS;

    const nextReport = produce(state.report, fn);
    if (nextReport === state.report) return;

    set({
      report: nextReport,
      revision: state.revision + 1,
      history: coalesce
        ? { ...state.history, lastTime: now }
        : {
            past: [...state.history.past, state.report].slice(-HISTORY_LIMIT),
            future: [],
            lastLabel: label,
            lastTime: now,
          },
    });
  },

  setReport(report) {
    set({
      report,
      designer: { ...get().designer, activePageId: report.pages[0]?.id ?? '', selection: [], selectedBandId: undefined },
      history: { past: [], future: [], lastTime: 0 },
      revision: get().revision + 1,
    });
  },

  newReport() {
    // A blank report (one page with default bands, no data) — not the sample.
    get().setReport(createReport());
  },

  updateObject(objectId, patch, coalesce) {
    get().mutate(
      'updateObject',
      (r) => {
        const loc = findObject(r, objectId);
        if (loc) Object.assign(loc.object, patch);
      },
      { coalesce },
    );
  },

  updateObjects(patches, label = 'updateObjects') {
    get().mutate(label, (r) => {
      for (const { id, patch } of patches) {
        const loc = findObject(r, id);
        if (loc) Object.assign(loc.object, patch);
      }
    });
  },

  addObject(bandId, object) {
    get().mutate('addObject', (r) => {
      for (const page of r.pages) {
        const band = page.bands.find((b) => b.id === bandId);
        if (band) {
          object.z = band.objects.length;
          band.objects.push(object);
          return;
        }
      }
    });
    get().select([object.id]);
  },

  reparentObjects(updates, label = 'move') {
    get().mutate(label, (r) => {
      for (const u of updates) {
        const loc = findObject(r, u.id);
        if (!loc) continue;
        loc.object.bounds = u.bounds;
        if (loc.band.id !== u.targetBandId) {
          // Move the object node into the target band on the same page.
          const target = r.pages.flatMap((p) => p.bands).find((b) => b.id === u.targetBandId);
          if (target) {
            loc.band.objects = loc.band.objects.filter((o) => o.id !== u.id);
            loc.object.z = target.objects.length;
            target.objects.push(loc.object);
          }
        }
      }
    });
  },

  removeObjects(ids) {
    const set = new Set(ids);
    get().mutate('removeObjects', (r) => {
      for (const page of r.pages) {
        for (const band of page.bands) {
          band.objects = band.objects.filter((o) => !set.has(o.id) || o.locked);
        }
      }
    });
    get().select([]);
  },

  duplicateObjects(ids) {
    const { report } = get();
    const created: string[] = [];
    get().mutate('duplicate', (r) => {
      for (const page of r.pages) {
        const original = report.pages.find((p) => p.id === page.id);
        if (!original) continue;
        for (const band of page.bands) {
          for (const obj of band.objects) {
            if (ids.includes(obj.id)) {
              const copy: ReportObject = cloneObject(obj);
              copy.bounds = { ...copy.bounds, left: copy.bounds.left + 12, top: copy.bounds.top + 12 };
              copy.z = band.objects.length;
              band.objects.push(copy);
              created.push(copy.id);
            }
          }
        }
      }
    });
    get().select(created);
  },

  reorderObject(objectId, dir) {
    get().mutate('reorder', (r) => {
      const loc = findObject(r, objectId);
      if (!loc) return;
      const arr = loc.band.objects;
      arr.sort((a, b) => a.z - b.z);
      const i = arr.findIndex((o) => o.id === objectId);
      if (i < 0) return;
      const [item] = arr.splice(i, 1);
      if (dir === 'front') arr.push(item);
      else if (dir === 'back') arr.unshift(item);
      else if (dir === 'forward') arr.splice(Math.min(i + 1, arr.length), 0, item);
      else arr.splice(Math.max(i - 1, 0), 0, item);
      arr.forEach((o, idx) => (o.z = idx));
    });
  },

  updateBand(bandId, patch, coalesce) {
    get().mutate(
      'updateBand',
      (r) => {
        for (const page of r.pages) {
          const band = page.bands.find((b) => b.id === bandId);
          if (band) Object.assign(band, patch);
        }
      },
      { coalesce },
    );
  },

  addBand(pageId, type) {
    const band = createBand(type);
    get().mutate('addBand', (r) => {
      const page = r.pages.find((p) => p.id === pageId);
      if (!page) return;
      // Insert at the conventional band position so the page stays in the
      // logical print order (Title → PageHeader → ColumnHeader → Group →
      // Data → … → PageFooter → Summary), placing new bands after same-type ones.
      const w = BAND_ORDER[type];
      let idx = page.bands.findIndex((b) => BAND_ORDER[b.type] > w);
      if (idx < 0) idx = page.bands.length;
      page.bands.splice(idx, 0, band);
    });
    get().selectBand(band.id);
  },

  removeBand(bandId) {
    get().mutate('removeBand', (r) => {
      for (const page of r.pages) page.bands = page.bands.filter((b) => b.id !== bandId);
    });
    get().selectBand(undefined);
  },

  moveBand(bandId, dir) {
    get().mutate('moveBand', (r) => {
      for (const page of r.pages) {
        const i = page.bands.findIndex((b) => b.id === bandId);
        if (i < 0) continue;
        const j = dir === 'up' ? i - 1 : i + 1;
        if (j < 0 || j >= page.bands.length) return;
        [page.bands[i], page.bands[j]] = [page.bands[j], page.bands[i]];
        return;
      }
    });
  },

  addGroup(pageId, dataBandId, expr) {
    const groupId = genId();
    get().mutate('addGroup', (r) => {
      const page = r.pages.find((p) => p.id === pageId);
      if (!page) return;
      const d = page.bands.findIndex((b) => b.id === dataBandId);
      if (d < 0) return;

      const gh = createBand('GroupHeader', { height: mm(9), groupCondition: expr, groupId, keepTogether: true, fill: solidFill('#eef2f7') });
      const label = createText({ left: 0, top: mm(1), width: mm(120), height: mm(7) }, `[${expr}]`);
      label.font = { ...label.font, bold: true, size: 11 };
      label.vAlign = 'middle';
      label.color = '#0f172a';
      label.padding = { ...label.padding, left: 4 };
      gh.objects = [label];

      const gf = createBand('GroupFooter', { height: mm(7), groupId });

      // GroupHeader just before the data band; GroupFooter after the data band
      // and after any existing group footers (keeps outer→inner pairing).
      page.bands.splice(d, 0, gh);
      let f = d + 2;
      while (f < page.bands.length && page.bands[f].type === 'GroupFooter') f++;
      page.bands.splice(f, 0, gf);
    });
  },

  removeGroup(groupId) {
    get().mutate('removeGroup', (r) => {
      for (const page of r.pages) page.bands = page.bands.filter((b) => b.groupId !== groupId);
    });
  },

  updatePage(pageId, patch) {
    get().mutate('updatePage', (r) => {
      const page = r.pages.find((p) => p.id === pageId);
      if (page) Object.assign(page, patch);
    });
  },

  addPage() {
    const page = createPage(`Page ${get().report.pages.length + 1}`);
    get().mutate('addPage', (r) => {
      r.pages.push(page);
    });
    get().setDesigner({ activePageId: page.id });
  },

  removePage(pageId) {
    if (get().report.pages.length <= 1) return;
    get().mutate('removePage', (r) => {
      r.pages = r.pages.filter((p) => p.id !== pageId);
    });
    const first = get().report.pages[0];
    if (get().designer.activePageId === pageId && first) get().setDesigner({ activePageId: first.id });
  },

  updateDataSources(sources) {
    get().mutate('dataSources', (r) => {
      r.dataSources = sources;
    }, { coalesce: true });
  },

  setScript(code) {
    get().mutate(
      'script',
      (r) => {
        r.script.code = code;
      },
      { coalesce: true },
    );
  },

  setReportEvent(event, code) {
    get().mutate('reportEvent', (r) => {
      r.events = { ...(r.events ?? {}), [event]: code };
    }, { coalesce: true });
  },

  setBandEvent(bandId, event, code) {
    get().mutate('bandEvent', (r) => {
      const band = r.pages.flatMap((p) => p.bands).find((b) => b.id === bandId);
      if (band) band.events = { ...(band.events ?? {}), [event]: code };
    }, { coalesce: true });
  },

  setObjectEvent(objectId, event, code) {
    get().mutate('objectEvent', (r) => {
      const loc = findObject(r, objectId);
      if (loc) loc.object.events = { ...(loc.object.events ?? {}), [event]: code };
    }, { coalesce: true });
  },

  setFlow(flow) {
    get().mutate('flow', (r) => {
      r.flow = flow;
    }, { coalesce: true });
  },

  undo() {
    const { history, report, revision } = get();
    if (history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    set({
      report: previous,
      revision: revision + 1,
      history: {
        past: history.past.slice(0, -1),
        future: [report, ...history.future].slice(0, HISTORY_LIMIT),
        lastTime: 0,
      },
    });
  },

  redo() {
    const { history, report, revision } = get();
    if (history.future.length === 0) return;
    const next = history.future[0];
    set({
      report: next,
      revision: revision + 1,
      history: {
        past: [...history.past, report].slice(-HISTORY_LIMIT),
        future: history.future.slice(1),
        lastTime: 0,
      },
    });
  },

  canUndo: () => get().history.past.length > 0,
  canRedo: () => get().history.future.length > 0,

  setDesigner(patch) {
    set({ designer: { ...get().designer, ...patch } });
  },

  select(ids, additive) {
    const current = get().designer.selection;
    const next = additive ? Array.from(new Set([...current, ...ids])) : ids;
    set({ designer: { ...get().designer, selection: next, selectedBandId: ids.length ? undefined : get().designer.selectedBandId } });
  },

  selectBand(bandId) {
    set({ designer: { ...get().designer, selectedBandId: bandId, selection: [] } });
  },

  toggleTheme() {
    set({ designer: { ...get().designer, theme: get().designer.theme === 'light' ? 'dark' : 'light' } });
  },

  setZoom(zoom) {
    set({ designer: { ...get().designer, zoom: Math.max(0.1, Math.min(8, zoom)) } });
  },
}));

function cloneObject(obj: ReportObject): ReportObject {
  const copy: ReportObject = typeof structuredClone === 'function' ? structuredClone(obj) : JSON.parse(JSON.stringify(obj));
  copy.id = genId();
  copy.name = `${obj.name}_copy`;
  return copy;
}

export { cloneReport };
