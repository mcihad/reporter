# AGENTS.md — Reporter Technical Architecture & Development Guide

This is the **single source of truth** for the Reporter codebase. It describes
every subsystem, the data model, the render pipeline, the invariants that keep
the product correct, and step-by-step recipes for common changes. If you are
adding a feature or fixing a bug, you should be able to do it with only this
file plus the code it points to.

For the user-facing scripting/expression reference, see **`Script.md`**.

---

## 1. What Reporter is

A full, FastReport/DevExpress/Telerik-style **banded report designer + rendering
engine** in the browser. Reports are stored as JSON (`*.report.json`). The same
layout primitives drive the **designer**, the **preview**, and every **exporter**,
so what you design is exactly what prints — true WYSIWYG.

Core capabilities: banded designer with snapping & smart guides, an extensible
expression engine, advanced JSON/REST/CSV data sources with path binding, group
& sort, an event-based JS script engine (Monaco editor), a visual data-pipeline
(flow) editor, PDF/Excel/HTML/PNG export, and a light/dark UI.

## 2. Stack & commands

- **React 19 + TypeScript + Vite 8**, **Zustand** (state, with Immer), **Monaco**
  (script editor, lazy), **jsPDF** (vector PDF). No CSS framework — a hand-rolled
  design-token system in `src/index.css`.
- Strict TS: `erasableSyntaxOnly` (no constructor parameter properties — declare
  fields explicitly), `verbatimModuleSyntax` (use `import type`),
  `noUnusedLocals`/`noUnusedParameters`. **`npx tsc --noEmit -p tsconfig.app.json`
  is the correctness gate.**

```bash
npm install
npm run dev      # designer (Vite). Restart after installing new deps (e.g. monaco).
npm run build    # tsc -b && vite build — must pass clean
npx tsx scripts/smoke.mts   # runtime smoke test of expression + render
```

Headless screenshot harness (Chrome at `/usr/bin/google-chrome-stable`):
`scripts/shot.mjs <url> <out.png> [dark|preview|flow]`. Write throwaway puppeteer
scripts into `scripts/` (so `node_modules` resolves), run, then delete them.

## 3. Repository layout

```
src/
  model/        canonical data model — units, paper, types, style, factory, serialize, sample
  expression/   the expression language: lexer → parser → evaluator, functions, format, scope
  data/          data sources: JSONPath, resolution (json/rest/csv), field discovery
  render/        the heart: text measurement, binding, band pagination engine, barcodes
  script/        report-script runtime, event catalogs, flow (pipeline) executor
  export/        pdf · excel · html · png exporters (+ shared canvas drawer)
  store/         Zustand store: document + designer state + undo/redo, traversal helpers
  designer/      all UI: shell, canvas, rulers, panels, inspector, dialogs, editors
  ui/            reusable kit — Icon, controls, Dialog, Dropdown
  index.css      design tokens (light/dark) + base styles
  App.tsx/main   entry → <Designer/>
scripts/         dev-only: smoke.mts, shot.mjs (kept out of the app build)
Script.md        scripting/expression user guide
```

The dependency direction is strictly **model → expression → data → render →
export**, with **store** depending on model and **designer** depending on
everything. Never import `designer/*` from `render/*` or below.

## 4. Coordinate system & units (READ THIS FIRST)

The **canonical unit is the CSS pixel at 96 DPI** (a "dot"). Every geometric
value in the model (positions, sizes, margins, paper dimensions) is in dots.
This maps 1:1 to screen pixels at zoom 1.0 and converts cleanly to physical
units. Helpers in `model/units.ts`: `mm()`, `cm()`, `inch()`, `pt()`,
`toDots/fromDots`, `dotsToPt` (for PDF, which uses points). Font sizes are stored
in **points** and converted with `pt()` when rendering.

**Object geometry is band-relative.** Bands stack vertically; an object's
`bounds.{left,top}` is measured from its band's top-left.

**The WYSIWYG margin rule (critical).** The renderer places every band's objects
at `marginLeft + obj.left`, `marginTop + bandTop + obj.top`. The designer Canvas
**must match**: its bands are inset by the page margins, and `pageRel()`,
`bandAt()`, object insertion, and drag-commit all add/subtract `m.left`/`m.top`.
If you touch Canvas geometry and forget the margin offset, design and preview
diverge (objects drift right/down in the preview). The page is shown at full
paper size in both light and dark; **the paper stays white in dark mode**
(`--paper: #fff`) and the on-paper grid is a fixed dark rgba — because the paper
is the document and must match print.

## 5. The data model (`src/model/types.ts`)

```
Report
├─ version, id, name
├─ pages: ReportPage[]
│   ├─ paper: PaperSettings { sizeId, orientation, width, height(portrait), margins, unit }
│   ├─ columns, columnGap, background: Fill, watermark?, mirrorMargins
│   └─ bands: Band[]
│       ├─ type: BandType  (see below)
│       ├─ height, visible, visibleExpr?, canGrow, canShrink, keepTogether, startNewPage
│       ├─ fill: Fill
│       ├─ dataSource? (Data band → source id), filter?, sort?: SortDescriptor[]
│       ├─ groupCondition?, groupId?   (Group bands)
│       ├─ events?: Record<event, code>
│       └─ objects: ReportObject[]
├─ dataSources: DataSourceDef[]   { id, name, kind: json|rest|csv, config, fields, relations? }
├─ parameters: ReportParameter[]  { id, name, type, value, prompt? }
├─ variables: ReportVariable[]    { id, name, expression }
├─ styles: NamedStyle[]
├─ script: { language:'js', code }       // the report module
├─ events?: Record<event, code>          // ReportStart / ReportFinish
├─ flow: { nodes: FlowNode[], edges: FlowEdge[] }
└─ meta: { author, created, modified, description, tags }
```

**Band types** (and their conventional vertical order, `BAND_ORDER` in
`store.ts`): `ReportTitle(0) PageHeader(10) ColumnHeader(20) GroupHeader(30)
DataHeader(40) Data(50) Child(55) DataFooter(60) GroupFooter(70) ColumnFooter(80)
PageFooter(90) ReportSummary(100) Overlay(110)`. Metadata (label, tag, color) is
in `BAND_META`.

**Object types** (`ReportObject` discriminated union by `type`): `text image
line shape table barcode checkbox richtext subreport chart`. All share
`BaseObject` (id, name, bounds: Rect, visible, visibleExpr?, angle, z, locked,
border: Border, fill: Fill, hyperlink?, style?, events?). Type-specific fields
live on each variant (e.g. `TextObject` has font, color, hAlign/vAlign, padding,
wordWrap, autoSize, format, suppressRepeated, …).

**Shared style primitives** (`model/style.ts`): `Font`, `Border` (4 `BorderLine`
sides + radius + shadow), `Fill` (none/solid/linear/radial/hatch), `Padding`,
plus `fillToCss`, `borderLineToCss`.

**Factories** (`model/factory.ts`): `createReport()`, `createPage()`,
`createBand(type)`, `createText/Image/Line/Shape/...`, and
`createObjectOfType(type, x, y)`. `id()` = `nanoid(10)`.

**Serialization** (`model/serialize.ts`): `serializeReport` (pretty JSON, stamps
`modified`), `deserializeReport` (parse + `migrate`). `migrate` backfills new
optional collections — **add new top-level Report fields there** so old files
keep loading. Bump `REPORT_FORMAT_VERSION` for breaking format changes.

## 6. Expression engine (`src/expression/`)

See `Script.md` §1 for the language. Architecture:
`lexer → parser (Pratt, AST in ast.ts, memoized) → evaluator`. `evaluator.ts`
exposes `evaluate(expr, scope)` (pure) and `interpolate(template, scope)` (the
`[..]` text form). `functions.ts` is the registry (`registerFunction`,
`getFunction`, `allFunctions`, `AGGREGATES`). The **EvalScope** (`context.ts`)
holds `sources: Map<key, SourceState>`, `variables`, `parameters`, `system`, and
`activeSource`. `SourceState = { rows, root, index }`; `makeSourceView` is a
Proxy that resolves `.prop` against the current row first, then the document
root. **Sources are keyed by both id and name** (same SourceState) — see §10.

## 7. Data layer (`src/data/`)

- `path.ts` — `parsePath`/`getByPath`/`setByPath` (dotted + `[index]` + `["key"]`
  + `[*]` wildcard + leading `$`), `inferType`.
- `datasource.ts` — `resolveSource(def)` → `ResolvedSource { id, name, root,
  rows, error? }`. JSON/CSV are synchronous; REST `fetch`es. `extractRows(root,
  rowsPath)` pulls the row array (wraps a single object, falls back to a root
  array). `discoverFields(rows)` walks a sample row to depth 3 → `DataField[]`
  (dotted name/path + inferred type).
- `index.ts` — `resolveAllSources(report)` → `DataBundle = Map<id, ResolvedSource>`.

The UI resolves data via `designer/useData.ts`: `useResolvedData()` (bundle,
re-resolves when source configs change) and `useDataScope()` (a design-time
`EvalScope` with each source's `index = 0`, so bound fields preview real values).

## 8. Render / layout engine (`src/render/`) — the heart

Shared by designer preview **and** all exporters, guaranteeing WYSIWYG.

- `measure.ts` — canvas-2D text measurement: `wrapText`, `textHeight`,
  `fontToCss`, `shrinkFontToFit`. Same metrics in designer and exporters.
- `scope.ts` — `buildScope(report, bundle)`: **runs the report script module**
  (registering custom functions), registers sources by id+name, evaluates
  variables, returns the EvalScope. Exposes `scriptHooks`.
- `bind.ts` — `resolveObject(obj, scope, absLeft, absTop, prevText?)` → a
  positioned `RenderBox` with the evaluated `text/value/src`. Applies typed
  `Format`, `suppressRepeated`, visibility, and **object events**
  (`AfterData`/`BeforePrint` via `runHandler`, allowing `e.value`/`e.visible`
  overrides). `layoutBand` lays out all objects and computes grown height.
- `engine.ts` — the `Paginator`. `renderReport(report, bundle)` →
  `RenderOutput { pages: RenderedPage[], warnings }`. It runs **two passes** (the
  first counts pages so `TotalPages` resolves), fires report `ReportStart/Finish`,
  classifies bands by role, and flows them: PageHeader (every page), ReportTitle
  (first page), repeating ColumnHeader/DataHeader, then the data loop, then
  ReportSummary, with PageFooter pinned to the bottom. **The data loop** filters
  rows (band.filter), **sorts by group conditions (outer→inner) + band.sort** so
  equal group keys are adjacent, then iterates emitting GroupHeader/Data/GroupFooter
  with correct nesting. `placeBand` fires band `BeforePrint/AfterPrint`.
- `barcode.ts` — real Code128 / Code39 module encoders; 2D symbologies render a
  structured placeholder.
- `types.ts` — `RenderedPage { index, width, height, margins, bands, background,
  watermark }`, `RenderBand { band, type, bounds, boxes, rowIndex, rowNumber,
  alt }`, `RenderBox { object, bounds, text?, value?, src?, hidden? }`.

## 9. Export (`src/export/`)

`exportReport(report, bundle, format)` renders once via `renderReport` then
dispatches. **PDF/PNG/Excel chunks are dynamically imported** (lazy) so they stay
out of the initial bundle.

- `html.ts` — self-contained HTML doc (synchronous string).
- `excel.ts` — Excel XML-Spreadsheet built from Data/ColumnHeader band cells.
- `canvas.ts` — `drawPage(ctx, page, scale, images)` + `preloadImages` — the
  shared 2D drawer (text wrap, shapes, borders, barcodes…).
- `image.ts` — stacks pages onto a 2× canvas → PNG.
- `pdf.ts` — **vector** PDF via jsPDF (selectable text; shapes, lines, images,
  barcodes, borders). Note: jsPDF `setFont(family, style)` takes a COMBINED style
  (`'bolditalic'`), and colors are RGB triples.

## 10. State store (`src/store/`)

`useStore` (Zustand). State = `{ report, designer, history, revision }`.

- **Mutations** go through `mutate(label, fn, { coalesce? })` which uses Immer's
  `produce`, pushes the previous report to `history.past` (cap 100), and clears
  `future`. `coalesce: true` merges consecutive same-label edits within 600ms
  into one undo step (used by sliders, color pickers, typing, script edits).
- **Document actions**: `updateObject/updateObjects/addObject/reparentObjects/
  removeObjects/duplicateObjects/reorderObject`, `updateBand/addBand/removeBand/
  moveBand/addGroup/removeGroup`, `updatePage/addPage/removePage`,
  `updateDataSources`, `setScript/setReportEvent/setBandEvent/setObjectEvent`,
  `setFlow`, `setReport/newReport`.
- **`addBand`** inserts at the conventional `BAND_ORDER` position. **`addGroup`**
  inserts a GroupHeader just before the Data band and a GroupFooter after the
  existing group footers (preserving the outer→inner pairing the engine relies on)
  and seeds the header with a bold `[expr]` label.
- **History**: `undo/redo/canUndo/canRedo`.
- **Designer settings** (`DesignerSettings`): `activePageId, selection[],
  selectedBandId, zoom, showGrid, gridSize, snapToGrid, snapToObjects, unit,
  theme, tool, panels{left,right}, rightTab, leftTab, flowOpen` — changed via
  `setDesigner`, `select`, `selectBand`, `toggleTheme`, `setZoom`.
- **`reparentObjects`** moves objects between bands on drag/align commit (handles
  the band re-parenting + bounds).
- `helpers.ts` — `findObject/findBand/findPage/findObjects`, `bandAtY`,
  `bandTopOffset`, `cloneReport`.

> **Source resolution invariant.** `buildScope` registers each data source under
> **both** its `id` (data-band binding) and its `name` (expressions like
> `[products.title]`). A user-named source whose id≠name will not render if you
> key only by id. The band-inspector data-source `<Select>` must show `name` as
> label and `id` as value.

## 11. Designer UI (`src/designer/`)

- `Designer.tsx` — the shell (TopBar, Toolbar, LeftPanel/Center/RightPanel grid,
  StatusBar). Applies `data-theme`, runs `useKeyboard`, hosts the Preview, Flow,
  and (lazy) Script editors. Wrapped in `ScriptEditorHost`.
- `Center.tsx` — measures the page element to drive the **rulers** (`Rulers.tsx`)
  and hosts the scroll area + `Canvas`.
- `Canvas.tsx` — **the core interactive surface**. Renders bands inset by margins,
  objects via `ObjectVisual`, the selection layer (8 resize handles), marquee,
  snap guides, and the band context menu. Handles pointer-based move/resize/band-
  resize, **field drag-and-drop** from the data panel (`application/x-reporter-
  field`, auto-binds the Data band), and right-click band context menu. Geometry
  helpers (`pageRel`, `bandAt`, `toPage`) are all margin-aware (§4).
- `snapping.ts` — `buildSnapLines` (object edges/centers + margins + page center)
  and `computeSnap`. **Object snapping runs first and produces the pink guides;
  grid snap only fills axes the guides didn't catch** (don't gate object-snap
  behind grid-snap or guides never show).
- `ObjectVisual.tsx` + `objectStyle.ts` — render any object type (shared by canvas
  & preview). Design mode shows the live value but **falls back to the raw
  Content** (`[products.title]`) when the evaluated text is empty, so fields are
  never blank (`contentFor` in Canvas).
- `Inspector.tsx` — context-sensitive property editor (object / band / page). Band
  inspector includes the **Grouping** section (add group by field — uses
  discovered fields when `source.fields` is empty) and an object **Events**
  section. Form controls come from `ui/controls.tsx`. Every expression-capable
  field uses `ExpressionInput` (live `fx` preview + opens `ExpressionEditor`).
- Panels: `LeftPanel` (compact Toolbox + object Tree), `RightPanel`
  (Inspector/Data/Script tabs), `DataPanel` (source list + fields, opens
  `DataSourceManager`), `ScriptPanel` (launches the Script Editor + report
  events).
- Dialogs: `ui/Dialog.tsx` (portal modal), `DataSourceManager.tsx` (JSON tree
  auto-extraction via `JsonTree.tsx`, data preview, pre-filter), `ExpressionEditor.tsx`
  (data/function trees + live eval), `ScriptEditor.tsx` (Monaco).
- Overlays/menus use **portals** (`ui/Dropdown.tsx`, `Menu.tsx`) so they float
  above toolbars regardless of stacking/overflow.
- Theming: CSS variables in `index.css`, toggled by `[data-theme]`. Add a token to
  both the light and dark blocks.

## 12. Script & flow (`src/script/`)

Scripting: see `Script.md` §2. `runtime.ts` runs the module and compiles/caches
event handlers; `events.ts` holds the catalogs + Monaco `.d.ts`. Monaco is set up
in `designer/monacoSetup.ts` (local bundle + workers + IntelliSense types) and
lazy-loaded through `scriptEditorHost.tsx`.

Flow (`flow.ts`): a **separate** visual data-pipeline. `FLOW_NODES` (source,
filter, sort, map, aggregate, limit, output); `executeNode`/`executeFlow` resolve
a graph into rows. Edited in `designer/FlowEditor.tsx` (drag nodes, connect ports,
live result table). Currently a preview/transform tool; not yet wired as a data
source feeding bands (a natural extension point).

## 13. End-to-end render flow

```
report (JSON) ──resolveAllSources──▶ DataBundle
                                       │
renderReport(report, bundle):         ▼
  pass 1 (count) and pass 2 (final):
    buildScope ─ runs script module, registers sources by id+name, evals vars
    ReportStart event
    for each page template → Paginator.flow():
      place header/title bands (BeforePrint/AfterPrint)
      data loop: filter → sort by groups+sort → emit Group/Data/Group with object events
      summary/footer bands
    ReportFinish event
  → RenderOutput { pages: RenderedPage[], warnings }
        │
        ├─ designer Preview  (Preview.tsx renders RenderedPage with ObjectVisual)
        └─ exporters         (export/* consume the same RenderOutput)
```

## 14. Recipes (how to extend)

**Add a built-in function** → `registerFunction({ name, impl:(args)=>…, category,
signature, description })` in `expression/functions.ts` (or from a report script
for per-report functions). It appears automatically in the Expression Editor.

**Add an object type** → add the variant to `ReportObject` in `model/types.ts`; a
`createX` in `factory.ts` (+ a case in `createObjectOfType`); a render branch in
`designer/ObjectVisual.tsx`; a drawer branch in `export/canvas.ts` and
`export/pdf.ts`; a `*Props` editor in `Inspector.tsx`; a toolbox entry in
`LeftPanel.tsx`; an icon in `ui/Icon.tsx`.

**Add a band type** → extend `BandType` + `BAND_META` + `BAND_ORDER`; handle its
role in `engine.ts` `classify()` and the flow.

**Add an exporter** → new `export/<fmt>.ts` consuming `RenderOutput`; a `case` in
`export/index.ts` (`exportReport`) with a dynamic `import()`; a menu item in
`TopBar.tsx`.

**Add an event** → add to the catalog in `script/events.ts`; call
`runHandler(element.events?.[name], e)` at the right point (`bind.ts` objects,
`engine.ts` bands/report); document the `e` fields in `SCRIPT_DTS`.

**Add an inspector property** → edit the relevant `*Props`/`*Inspector` in
`Inspector.tsx` using `ui/controls` (`Field`, `Row`, `NumberInput`, `Select`,
`ColorInput`, `Checkbox`, `Segmented`, `ExpressionInput`). Persist via
`updateObject/updateBand/updatePage` (pass `coalesce` for continuous edits).

**Add a data-source kind** → extend `DataSourceDef.kind` + `resolveSource` in
`data/datasource.ts`; add config UI in `DataSourceManager.tsx`.

## 15. Invariants & gotchas (don't regress these)

1. **Margin coordinate model** — designer geometry must include page margins to
   match the renderer (§4).
2. **Paper stays white in dark mode**; on-paper grid is fixed dark.
3. **Sources resolve by id AND name** (§10).
4. **Design-mode Content fallback** — never show a blank bound field.
5. **Smart guides before grid snap** (§11).
6. **Inspector overflow** — grid/flex children need `min-width:0` (already in
   `.field-row > *`, `.section-body > *`) or wide inputs cause horizontal scroll.
7. **Dropdowns/menus must portal to `<body>`** or they get clipped under bars.
8. **Grouping needs sorted rows** — the engine auto-sorts by group conditions;
   the grouping field list uses discovered fields for REST sources.
9. **jsPDF `setFont`** takes a combined style string; colors are RGB triples.
10. **Restart `npm run dev`** after installing a new dependency (Vite pre-bundles
    on first import); `monaco.languages.typescript` is typed-deprecated in 0.55 —
    cast via `as any`.
11. **Two-pass render** for `TotalPages`; keep render deterministic.

## 16. Known limitations / future work

- Flow pipeline output is not yet selectable as a band data source.
- 2D barcodes (QR/DataMatrix/PDF417) render a structured placeholder, not a real
  symbol.
- Subreport/Chart/Table objects render visually but have limited data binding.
- Master/detail relations (`DataSourceDef.relations`) are modeled but the engine
  iterates a single source per data band.
- No server persistence — open/save is local file download/upload.
