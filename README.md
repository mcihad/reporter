# Reporter

A full-featured, FastReport-style **banded report designer and rendering engine**, built with React 19 + TypeScript + Vite. Reports are stored as JSON. The same layout primitives drive the designer, the preview, and every exporter, so what you design is exactly what renders and prints (true WYSIWYG).

## Features

- **Banded designer** — Report Title/Summary, Page Header/Footer, Column Header/Footer, Group Header/Footer, Data Header/Footer, Data, Child and Overlay bands.
- **Flawless canvas** — drag, resize (8 handles), multi-select & marquee, grid + snap-to-grid, smart alignment guides (snap to object edges/centers, margins, page center), alignment & distribution tools, z-ordering, keyboard nudging and shortcuts.
- **Super object inspector** — context-sensitive properties for every object, band and page setup, with live-evaluated expression fields.
- **Object tree** — full hierarchy with per-object visibility toggles.
- **Rich object set** — Text, Image, Line, Shape (rect/round/ellipse/triangle/diamond/star/arrow), Table, Barcode (Code128/Code39 + 2D placeholders), Checkbox, Rich Text, Chart (bar/line/area/pie/donut) and Subreport.
- **Extensible expression engine** — full lexer/parser/evaluator with 70+ built-in functions (string, math, logic, date, format, convert) and aggregates (Sum/Avg/Count/Min/Max/First/Last). `[expression]` interpolation in any text.
- **Advanced data sources** — inline JSON, REST API and CSV, with JSONPath-style path binding (`data.items[*].price`), nested/relational data and field auto-discovery.
- **Layout/render engine** — pagination with grow/shrink bands, groups, page breaks, repeated headers, `PageNumber`/`TotalPages`, repeated-value suppression and zebra rows.
- **Exporters** — vector **PDF** (selectable text, via jsPDF), **Excel** (XML Spreadsheet), standalone **HTML**, and high-DPI **PNG**.
- **Scripting** — a report script extends the expression engine (`reporter.registerFunction(...)`) and hooks print events (`onBeforePrint`, `onObjectPrint`).
- **Flow / data pipeline** — a visual node-graph editor (Source → Filter → Compute → Sort → Aggregate → Limit → Output) with a live result preview.
- **Day / night theme** — professional light & dark UI; the paper stays white in both so the design always matches print.
- **Any page size** — ISO A/B series, US sizes, receipt/label, and fully custom dimensions in mm/cm/inch/pt/px.

## Architecture

```
src/
  model/        canonical units, paper sizes, report/band/object types, factory, serialization
  expression/   lexer → parser → evaluator, function library, formatting, scope
  data/          JSONPath, data source resolution (json/rest/csv), field discovery
  render/        text measurement, binding, band pagination engine, barcode encoders
  script/        report-script runtime, flow pipeline executor
  export/        pdf · excel · html · png (+ shared canvas drawer)
  store/         Zustand store: document + designer state + undo/redo history
  designer/      Designer shell, canvas, rulers, panels, inspector, preview, flow editor
  ui/            icon set + form controls
```

The **canonical unit** is the CSS pixel at 96 DPI (a "dot"); everything converts cleanly to mm/inch/points for screen and PDF.

## Develop

```bash
npm install
npm run dev      # start the designer
npm run build    # typecheck + production build
```

### Dev scripts

- `npx tsx scripts/smoke.mts` — runtime smoke test of the expression engine and render pipeline.
- `node scripts/shot.mjs <url> <out.png> [dark|preview|flow]` — headless screenshot (needs Chrome).

## Documentation

- **[AGENTS.md](AGENTS.md)** — complete technical architecture & development guide
  (data model, render pipeline, every subsystem, invariants, and extension
  recipes). Start here for any code change.
- **[Script.md](Script.md)** — the scripting & expression engine: the expression
  language, the full function reference, the `reporter` API, and the event system
  (`BeforePrint`, `AfterData`, `ReportStart`, …).

## Report file format

Reports serialize to `*.report.json` (`model/serialize.ts`), versioned for forward migration. Open/Save from the **File** menu or `⌘S`.
