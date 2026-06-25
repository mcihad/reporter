/** FastReport-style event catalogue per element kind. */

export interface EventDef {
  name: string;
  description: string;
  /** A short signature hint shown above the editor. */
  hint: string;
}

export const REPORT_EVENTS: EventDef[] = [
  { name: 'ReportStart', description: 'Runs once before the report is generated', hint: 'e.report — set up data, parameters, custom functions' },
  { name: 'ReportFinish', description: 'Runs once after the report is generated', hint: 'e.report — cleanup / totals' },
];

export const BAND_EVENTS: EventDef[] = [
  { name: 'BeforePrint', description: 'Runs before the band is printed (each occurrence)', hint: 'e.visible, e.row, e.rowNumber, e.pageNumber' },
  { name: 'AfterPrint', description: 'Runs after the band is printed', hint: 'e.row, e.rowNumber, e.pageNumber' },
];

export const OBJECT_EVENTS: EventDef[] = [
  { name: 'BeforePrint', description: 'Runs before the object is printed; set e.value to override the text', hint: 'e.value (get/set), e.visible, e.row, e.rowNumber, e.pageNumber' },
  { name: 'AfterData', description: 'Runs after data binding; modify e.value before formatting', hint: 'e.value (get/set), e.row' },
];

/** The TypeScript ambient declarations fed to Monaco for IntelliSense. */
export const SCRIPT_DTS = `
declare interface Reporter {
  /** Register a custom function callable from expressions: Name(args...). */
  registerFunction(name: string, fn: (...args: any[]) => any, signature?: string): void;
  fn(name: string, fn: (...args: any[]) => any, signature?: string): void;
  /** Log to the console, prefixed with [script]. */
  log(...args: any[]): void;
  /** A shared key/value bag that persists across the render pass. */
  state: Record<string, any>;
}

declare interface ScriptEvent {
  /** The current displayed value. Assign to override (BeforePrint / AfterData). */
  value: any;
  /** Show or hide the element. */
  visible: boolean;
  /** The current data row (object), when iterating a data band. */
  row: Record<string, any>;
  /** 1-based row number within the data band. */
  rowNumber: number;
  /** Current page number. */
  pageNumber: number;
  /** Total page count. */
  totalPages: number;
  /** The report object (name, type...). */
  report: { name: string };
}

/** The event context. */
declare const e: ScriptEvent;
/** The Reporter API. */
declare const reporter: Reporter;

// Built-in expression functions are also available as globals inside handlers:
declare function Format(value: any, spec: string): string;
declare function Sum(expr: any): number;
declare function If(cond: any, a: any, b: any): any;
declare function Upper(s: string): string;
declare function Lower(s: string): string;
`;
