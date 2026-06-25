# Reporter — Scripting & Expression Guide

This document explains the two programmable layers of Reporter:

1. **The expression engine** — the small language you write inside `[ ... ]` on
   text objects, in filters, group conditions, visibility rules, etc.
2. **The script engine** — JavaScript you attach to the report module and to
   **events** (FastReport-style: `BeforePrint`, `AfterData`, `ReportStart`, …)
   that runs while the report is generated.

Both share the same built-in **function library** and the same **data scope**,
so anything you can do in an expression you can also do (and extend) from a
script.

---

## 1. The expression engine

### 1.1 Where expressions are used

| Place | Mode | Example |
|---|---|---|
| Text object **Content** | template | `Hello [customer.name], total is [Format(Sum(items.total), "C2")]` |
| Image **Source**, Barcode **Value** | template | `https://cdn/x/[product.id].png` |
| Band **Filter**, object **Visible when**, Group **Group by**, Checkbox **Checked when** | pure expression | `items.qty > 0 && items.active` |
| Variables (`report.variables[].expression`) | pure expression | `0.18` |

- **Template mode** (text Content, image src…): literal text with one or more
  `[expression]` fragments interpolated. Use `[[` and `]]` for literal brackets.
  If the whole value is a single `[expr]`, its raw value is kept so the object's
  **Format** (currency/date/…) can apply.
- **Pure expression mode** (filters, conditions): the entire string is one
  expression; no brackets needed.

The **fx** button on any expression field opens the **Expression Editor**
(`src/designer/ExpressionEditor.tsx`) — a dialog with a data/field tree, a
categorized function tree, an operator palette, and a **live evaluated result**.

### 1.2 Syntax

**Literals**

```
123      4.5      1e3            // numbers
"hi"     'hi'                    // strings (both quotes, \n \t \r \\ escapes)
true     false     null          // keywords
[1, 2, 3]                         // array literal
{ a: 1, b: "x" }                  // object literal
```

**Field & data references**

```
items.price            // field "price" of the current row of source "items"
items.company.name     // nested path; falls back to the document root
price                  // bare field of the ACTIVE data band's current row
items.rows             // the full row array of a source
items.count            // row count
```

A data source is reachable by **both its name and its id** (see §1.6).

**Member / index access**

```
order.customer.email
matrix[0][1]
row["weird key"]
```

**Operators** (high → low precedence)

| Operators | Meaning |
|---|---|
| `.` `[]` `f()` | member, index, call |
| unary `-` `+` `!` | negate / number / not |
| `^` | power (right-associative) |
| `*` `/` `%` | multiply, divide, modulo |
| `+` `-` | add, subtract |
| `&` | **string concatenation** |
| `<` `<=` `>` `>=` | comparison |
| `==` `!=` | loose equality |
| `??` | nullish coalescing |
| `&&` | logical and |
| `\|\|` | logical or |
| `cond ? a : b` | ternary |

`+` adds numbers, but if either side is a non-numeric string it concatenates.
Use `&` when you always want string concatenation: `"Total: " & items.total`.

**Conditionals**

```
items.qty > 10 ? "bulk" : "single"
If(items.stock == 0, "OUT", items.stock)        // function form
```

### 1.3 System variables

Available anywhere, no source needed:

| Name | Value |
|---|---|
| `PageNumber` | current page (1-based) |
| `TotalPages` | total pages (resolved in a 2nd render pass) |
| `RowNumber` | 1-based row index in the current data band |
| `Now` | generation `Date` (with time) |
| `Today` | generation date at midnight |
| `Date` | alias of `Now` |
| `ReportName` | the report's name |

Report **parameters** and **variables** are also referenced by name.

### 1.4 Built-in functions

Functions are **case-insensitive**. Optional arguments are shown in `[ ]`.

**String** — `Upper(s)` `Lower(s)` `Trim(s)` `Length(s)`
`Substring(s, start, [len])` `Replace(s, find, repl)` `Contains(s, sub)`
`StartsWith(s, p)` `EndsWith(s, p)` `IndexOf(s, sub)` `PadLeft(s, n, [ch])`
`PadRight(s, n, [ch])` `Concat(...)` `Split(s, sep)` `Join(arr, sep)` `Proper(s)`

**Math** — `Abs(n)` `Round(n, [d])` `Ceiling(n)` `Floor(n)` `Truncate(n)`
`Sqrt(n)` `Pow(n, e)` `Mod(a, b)` `Sign(n)` `Random([max])` `Pi()`

**Logic** — `If(cond, a, b)` `Iif(cond, a, b)` `IsNull(v)` `IsEmpty(v)`
`Coalesce(...)` `Switch(v, c1, r1, …, [default])` `Choose(idx, …)`

**Date** — `Now()` `Today()` `Year(d)` `Month(d)` `Day(d)` `Hour(d)`
`Minute(d)` `Second(d)` `DayOfWeek(d)` `AddDays(d, n)` `AddMonths(d, n)`
`AddYears(d, n)` `DateDiff(a, b, [unit])` *(unit: days|hours|minutes|seconds)*

**Format / convert** — `Format(v, spec)` `FormatNumber(v, [dec])`
`FormatDate(v, pattern)` `FormatPercent(v, [dec])` `ToNumber(v)` `ToString(v)`
`ToDate(v)` `ToBool(v)`

### 1.5 Aggregates

Aggregates iterate the rows of a data source (the active data band's source by
default, or the source referenced in the argument, or an explicit id as the last
string argument):

```
Sum(items.qty * items.price)
Avg(items.price)
Count()                         // row count
CountDistinct(items.category)
Min(items.price)   Max(items.price)
First(items.name)  Last(items.name)
Sum(items.total, "orders")      // force a specific source by id/name
```

Names: `Sum` `Avg` (`Average`) `Count` `CountDistinct` `Min` `Max` `First`
`Last`.

### 1.6 Formatting

`Format(value, spec)` understands .NET-style specs:

| Spec | Result |
|---|---|
| `C` / `C2` | currency (`$1,234.50`) |
| `N` / `N2` | number with thousands |
| `F` / `F2` | fixed-point, no grouping |
| `P` / `P1` | percent (`×100` + `%`) |
| `E` | exponential |
| `X` | hex |
| `d D t T g G` | .NET date/time shortcuts |
| date pattern | e.g. `dd.MM.yyyy` |

**Date pattern tokens** (`FormatDate` / `Format`): `yyyy yy MMMM MMM MM M dd d
EEEE EEE HH H hh h mm ss a`.

Text objects also have a typed **Format** property (Inspector → Format) which is
applied when the Content is a single bound expression.

### 1.7 Engine internals (for contributors)

`src/expression/`:

```
lexer.ts      → tokens
parser.ts     → Pratt parser → AST (ast.ts), memoized
evaluator.ts  → walks the AST against an EvalScope
                interpolate() handles [..] templates
functions.ts  → the function registry (registerFunction / getFunction / allFunctions)
format.ts     → number/date formatting + .NET spec interpreter
values.ts     → coercions (toNumber/toStr/toBool/toDate, compare, looseEquals)
context.ts    → EvalScope, SourceState, makeSourceView (Proxy: row → root fallback)
```

A data source is registered in the scope under **both** its `id` and its `name`
(same `SourceState`), so `[products.title]` (name) and the data-band binding (id)
both resolve. The "current row" is `SourceState.index`; aggregates temporarily
sweep it across all rows.

To **add a built-in function**, call `registerFunction` (see §2.4) — usually from
a report script so it ships inside the `.report.json`.

---

## 2. The script engine

The script engine runs JavaScript at two scopes:

- **The report module** — a shared blob of code (define helpers, register custom
  functions). Runs once at the start of every render pass.
- **Events** — handlers attached to the report, bands, and objects. Run at the
  matching point during rendering.

Open it via **Script tab → Open Script Editor**, or select an object and use
**Inspector → Events**. The editor is **Monaco** (VS Code's editor) with syntax
highlighting and IntelliSense for the `e` and `reporter` globals.

> Scripts run with page privileges (like FastReport report scripts). They are
> authored by the report designer, not arbitrary end-users.

### 2.1 The report module

```js
// Runs once per render pass, before anything is printed.

// Register a custom expression function — usable as LineTotal(qty, price)
reporter.registerFunction('LineTotal', (qty, price) => qty * price, 'LineTotal(qty, price)');

// Shared helper used by event handlers
function discount(price, pct) { return price * (1 - pct); }

// Persist state across the render pass
reporter.state.counter = 0;
```

The `reporter` API:

| Member | Description |
|---|---|
| `reporter.registerFunction(name, fn, signature?)` | add an expression function (`fn(...args)`) |
| `reporter.fn(name, fn, signature?)` | alias of `registerFunction` |
| `reporter.log(...args)` | `console.log` prefixed with `[script]` |
| `reporter.state` | a `{}` bag persisted for the whole render pass |

### 2.2 Events

| Element | Event | When | Useful `e` members |
|---|---|---|---|
| **Report** | `ReportStart` | once, before generation | `e.report`, `e.pageNumber`, `e.totalPages` |
| **Report** | `ReportFinish` | once, after generation | same |
| **Band** | `BeforePrint` | before each band occurrence prints | `e.visible`, `e.row`, `e.rowNumber`, `e.pageNumber` |
| **Band** | `AfterPrint` | after the band prints | `e.rowNumber`, `e.pageNumber` |
| **Object** | `AfterData` | after data binding, before format | `e.value` (get/set), `e.row` |
| **Object** | `BeforePrint` | before the object prints | `e.value` (get/set), `e.visible`, `e.row`, `e.rowNumber`, `e.pageNumber` |

**The `e` context object**

| Property | Meaning |
|---|---|
| `e.value` | the current displayed value. **Assign to override** the printed text (objects). |
| `e.visible` | set `false` to hide the element |
| `e.row` | the current data row object (when iterating a data band) |
| `e.rowNumber` | 1-based row number |
| `e.pageNumber` / `e.totalPages` | pagination info |
| `e.report` | `{ name }` |

Inside handlers you also have the `reporter` API and the built-in functions as
locals: `Format, FormatDate, FormatNumber, Sum, Avg, Count, Min, Max, If, Iif,
Upper, Lower, Trim, Round, Coalesce`.

### 2.3 Examples

**Override an object's text** (object `BeforePrint`):

```js
e.value = Upper(e.value) + '  (verified)';
```

**Conditionally hide a row's object** (object `BeforePrint`):

```js
if (e.row.stock === 0) e.visible = false;
```

**Highlight / transform per-row** (object `BeforePrint` on a total cell):

```js
const n = Number(String(e.value).replace(/[^0-9.]/g, ''));
if (n > 1000) e.value = '★ ' + e.value;
```

**Running total via shared state** (object `AfterData`):

```js
reporter.state.running = (reporter.state.running || 0) + Number(e.row.amount);
e.value = Format(reporter.state.running, 'C2');
```

**Report lifecycle** (report `ReportStart`):

```js
reporter.log('Generating', e.report.name);
reporter.state.printedAt = new Date();
```

**Hide a whole band** (band `BeforePrint`):

```js
if (e.pageNumber === 1) e.visible = false;   // skip on the first page
```

### 2.4 How handlers execute (lifecycle)

Per render pass (the engine runs **two passes** to resolve `TotalPages`):

```
buildScope()                       // runs the report module → registerFunction, etc.
  └─ report ReportStart
  └─ for each page template, paginate:
       PageHeader / ReportTitle / ColumnHeader / DataHeader   (band BeforePrint → place → AfterPrint)
       for each (filtered, group-sorted) data row:
         GroupHeader…               (band events)
         Data band:
           for each object: AfterData → BeforePrint  (may set e.value / e.visible)
         GroupFooter…
       ReportSummary / PageFooter
  └─ report ReportFinish
```

- Object events run in `src/render/bind.ts` (`resolveObject`): after the value is
  computed, `AfterData` then `BeforePrint` run; `e.value` overrides the text and
  `e.visible === false` hides it.
- Band events run in `src/render/engine.ts` (`Paginator.placeBand`).
- Report events run in `renderReport`.
- Errors in a handler are caught and logged (`[script] runtime error`) — a bad
  handler never breaks rendering. Compile errors are logged once and the handler
  becomes a no-op.

### 2.5 Script engine internals (for contributors)

`src/script/`:

```
events.ts     → REPORT_EVENTS / BAND_EVENTS / OBJECT_EVENTS catalogs
                + SCRIPT_DTS (the TypeScript .d.ts fed to Monaco for IntelliSense)
runtime.ts    → runReportScript(code)  : runs the module, returns hooks, refreshes fx bag
                runHandler(code, e)     : compiles (cached) + runs an event handler
flow.ts       → the visual data-pipeline executor (separate from events)
```

`runHandler` compiles each handler with
`new Function('e', 'reporter', 'fx', PREAMBLE + code)` and caches it by source
string. `PREAMBLE` destructures the common built-ins from `fx` so they are
available as locals. The Monaco editor is wired in
`src/designer/ScriptEditor.tsx` + `monacoSetup.ts` (bundled locally, lazy-loaded)
and hosted via `scriptEditorHost.tsx`.

**To add a new event:** add it to the relevant catalog in `events.ts`, then
invoke `runHandler(element.events?.[name], e)` at the right place in the engine
(`bind.ts` for objects, `engine.ts` for bands/report), building the `e` context.
Update `SCRIPT_DTS` so IntelliSense documents the new context fields.
