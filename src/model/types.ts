import type { PaperSettings } from './paper';
import type { Border, Fill, Font, HAlign, Padding, VAlign } from './style';

/** Rectangle in dots, relative to the parent band (or page for bands). */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

// ----------------------------------------------------------------------------
// Bands
// ----------------------------------------------------------------------------

export type BandType =
  | 'ReportTitle'
  | 'ReportSummary'
  | 'PageHeader'
  | 'PageFooter'
  | 'ColumnHeader'
  | 'ColumnFooter'
  | 'GroupHeader'
  | 'GroupFooter'
  | 'DataHeader'
  | 'Data'
  | 'DataFooter'
  | 'Child'
  | 'Overlay';

export interface BandMeta {
  type: BandType;
  label: string;
  /** Short tag drawn on the band gutter. */
  tag: string;
  /** Accent color used in the designer for this band kind. */
  color: string;
  /** Bands that may host child report objects. */
  once: boolean;
}

export const BAND_META: Record<BandType, BandMeta> = {
  ReportTitle: { type: 'ReportTitle', label: 'Report Title', tag: 'RT', color: '#8b5cf6', once: true },
  ReportSummary: { type: 'ReportSummary', label: 'Report Summary', tag: 'RS', color: '#8b5cf6', once: true },
  PageHeader: { type: 'PageHeader', label: 'Page Header', tag: 'PH', color: '#0ea5e9', once: false },
  PageFooter: { type: 'PageFooter', label: 'Page Footer', tag: 'PF', color: '#0ea5e9', once: false },
  ColumnHeader: { type: 'ColumnHeader', label: 'Column Header', tag: 'CH', color: '#06b6d4', once: false },
  ColumnFooter: { type: 'ColumnFooter', label: 'Column Footer', tag: 'CF', color: '#06b6d4', once: false },
  GroupHeader: { type: 'GroupHeader', label: 'Group Header', tag: 'GH', color: '#f59e0b', once: false },
  GroupFooter: { type: 'GroupFooter', label: 'Group Footer', tag: 'GF', color: '#f59e0b', once: false },
  DataHeader: { type: 'DataHeader', label: 'Data Header', tag: 'DH', color: '#10b981', once: false },
  Data: { type: 'Data', label: 'Data', tag: 'D', color: '#22c55e', once: false },
  DataFooter: { type: 'DataFooter', label: 'Data Footer', tag: 'DF', color: '#10b981', once: false },
  Child: { type: 'Child', label: 'Child', tag: 'CB', color: '#64748b', once: false },
  Overlay: { type: 'Overlay', label: 'Overlay', tag: 'OV', color: '#ef4444', once: true },
};

export interface Band {
  id: string;
  type: BandType;
  name: string;
  /** Height in dots. Width is always the page content width. */
  height: number;
  visible: boolean;
  /** Expression; band is hidden when it evaluates falsey. */
  visibleExpr?: string;
  /** Auto-grow to fit content (e.g. memo text). */
  canGrow: boolean;
  canShrink: boolean;
  /** Start a new page before/after this band. */
  startNewPage: boolean;
  /** Keep band content together on one page. */
  keepTogether: boolean;
  fill: Fill;
  objects: ReportObject[];

  /** Data band: data source id it iterates over. */
  dataSource?: string;
  /** Data band: row filter expression. */
  filter?: string;
  /** Data band: optional sort descriptors. */
  sort?: SortDescriptor[];
  /** Group band: the grouping condition expression. */
  groupCondition?: string;
  /** Group band: id linking a header to its footer. */
  groupId?: string;
  /** Child/print-on-bottom flags. */
  printOnBottom?: boolean;
  /** Script hooks keyed by event name. */
  events?: Record<string, string>;
}

export interface SortDescriptor {
  expr: string;
  descending: boolean;
}

// ----------------------------------------------------------------------------
// Report objects
// ----------------------------------------------------------------------------

export type ObjectType =
  | 'text'
  | 'image'
  | 'line'
  | 'shape'
  | 'table'
  | 'barcode'
  | 'checkbox'
  | 'richtext'
  | 'subreport'
  | 'chart';

export interface BaseObject {
  id: string;
  type: ObjectType;
  name: string;
  bounds: Rect;
  visible: boolean;
  visibleExpr?: string;
  /** Rotation in degrees. */
  angle: number;
  /** Stacking order within the band. */
  z: number;
  locked: boolean;
  border: Border;
  fill: Fill;
  /** Hyperlink / drill expression. */
  hyperlink?: string;
  /** Named style reference (from report stylesheet). */
  style?: string;
  /** Script hooks keyed by event name (BeforePrint, AfterData...). */
  events?: Record<string, string>;
}

export type TextFormatKind =
  | 'general'
  | 'number'
  | 'currency'
  | 'percent'
  | 'date'
  | 'time'
  | 'datetime'
  | 'boolean'
  | 'custom';

export interface TextFormat {
  kind: TextFormatKind;
  /** Decimal places for numeric formats. */
  decimals?: number;
  /** Thousands separator for numeric formats. */
  useThousands?: boolean;
  /** Currency symbol. */
  currency?: string;
  /** date-fns / custom pattern for date / custom formats. */
  pattern?: string;
  /** Locale tag. */
  locale?: string;
}

export interface TextObject extends BaseObject {
  type: 'text';
  /** Raw text which may contain [expressions]. */
  text: string;
  font: Font;
  color: string;
  hAlign: HAlign;
  vAlign: VAlign;
  padding: Padding;
  wordWrap: boolean;
  /** Auto-grow vertically with content. */
  autoSize: boolean;
  /** Shrink font to fit the box. */
  autoShrink: boolean;
  /** Line spacing multiplier. */
  lineHeight: number;
  /** Character spacing in dots. */
  letterSpacing: number;
  format: TextFormat;
  /** Render HTML tags inside text. */
  allowHtml: boolean;
  /** Hide when the evaluated value is empty/duplicate of previous row. */
  hideZeros: boolean;
  suppressRepeated: boolean;
  /** Rotation of text only, in 90° steps (0/90/180/270). */
  textRotation: 0 | 90 | 180 | 270;
}

export type ImageFit = 'none' | 'fill' | 'contain' | 'cover' | 'tile';

export interface ImageObject extends BaseObject {
  type: 'image';
  /** Data URL or http(s) URL, or an [expression] resolving to one. */
  src: string;
  fit: ImageFit;
  hAlign: HAlign;
  vAlign: VAlign;
  /** Transparency 0..1. */
  opacity: number;
  grayscale: boolean;
}

export type LineDirection = 'horizontal' | 'vertical' | 'diagonalDown' | 'diagonalUp';

export interface LineObject extends BaseObject {
  type: 'line';
  direction: LineDirection;
  /** Arrow caps. */
  startCap: boolean;
  endCap: boolean;
}

export type ShapeKind = 'rectangle' | 'roundRect' | 'ellipse' | 'triangle' | 'diamond' | 'arrow' | 'star';

export interface ShapeObject extends BaseObject {
  type: 'shape';
  shape: ShapeKind;
}

export type BarcodeSymbology =
  | 'code128'
  | 'code39'
  | 'ean13'
  | 'ean8'
  | 'qr'
  | 'datamatrix'
  | 'pdf417';

export interface BarcodeObject extends BaseObject {
  type: 'barcode';
  symbology: BarcodeSymbology;
  /** Value or [expression]. */
  value: string;
  showText: boolean;
  color: string;
  rotation: 0 | 90 | 180 | 270;
}

export interface CheckBoxObject extends BaseObject {
  type: 'checkbox';
  /** Expression evaluating to truthy/falsey. */
  checkedExpr: string;
  checkColor: string;
}

export interface TableCell {
  id: string;
  text: string;
  font: Font;
  color: string;
  hAlign: HAlign;
  vAlign: VAlign;
  fill: Fill;
  border: Border;
  padding: Padding;
  format: TextFormat;
  /** Colspan / rowspan. */
  colSpan: number;
  rowSpan: number;
  /** When part of a span, points back to the master cell. */
  mergedInto?: string;
}

export interface TableObject extends BaseObject {
  type: 'table';
  columnWidths: number[];
  rowHeights: number[];
  cells: TableCell[][];
  /** Repeat the first N rows as header on page breaks. */
  headerRows: number;
}

export interface RichTextObject extends BaseObject {
  type: 'richtext';
  /** HTML content (may include [expressions]). */
  html: string;
  padding: Padding;
}

export interface SubreportObject extends BaseObject {
  type: 'subreport';
  /** Id of another page acting as the subreport body. */
  reportPageId?: string;
  dataSource?: string;
}

export interface ChartSeries {
  name: string;
  /** Expression for the category/label. */
  category: string;
  /** Expression for the value. */
  value: string;
  color: string;
}

export interface ChartObject extends BaseObject {
  type: 'chart';
  chartType: 'bar' | 'column' | 'line' | 'area' | 'pie' | 'donut';
  dataSource?: string;
  series: ChartSeries[];
  showLegend: boolean;
  title: string;
}

export type ReportObject =
  | TextObject
  | ImageObject
  | LineObject
  | ShapeObject
  | BarcodeObject
  | CheckBoxObject
  | TableObject
  | RichTextObject
  | SubreportObject
  | ChartObject;

// ----------------------------------------------------------------------------
// Page & report
// ----------------------------------------------------------------------------

export interface ReportPage {
  id: string;
  name: string;
  paper: PaperSettings;
  /** Number of newspaper-style columns. */
  columns: number;
  /** Gap between columns in dots. */
  columnGap: number;
  bands: Band[];
  /** Page-level background fill. */
  background: Fill;
  /** Optional watermark text. */
  watermark?: WatermarkSettings;
  /** Mirror margins on even pages. */
  mirrorMargins: boolean;
}

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  font: Font;
  color: string;
  opacity: number;
  angle: number;
}

export interface NamedStyle {
  id: string;
  name: string;
  font?: Partial<Font>;
  color?: string;
  fill?: Fill;
  border?: Border;
}

export interface ReportParameter {
  id: string;
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date';
  value: unknown;
  prompt?: string;
}

export interface ReportVariable {
  id: string;
  name: string;
  /** Expression evaluated lazily. */
  expression: string;
}

export interface DataSourceDef {
  id: string;
  name: string;
  kind: 'json' | 'rest' | 'csv';
  /** Inline JSON for `json`, request config for `rest`. */
  config: DataSourceConfig;
  /** Declared columns (name + path + type), discovered or hand-authored. */
  fields: DataField[];
  /** Child data sources for master/detail (relations). */
  relations?: DataRelation[];
}

export interface DataSourceConfig {
  /** Inline JSON text (json kind). */
  inline?: string;
  /** REST endpoint (rest kind). */
  url?: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  /** Path into the response that yields the row array (e.g. data.items). */
  rowsPath?: string;
}

export interface DataField {
  name: string;
  /** Dotted/bracketed path from the row root. */
  path: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'object' | 'array';
}

export interface DataRelation {
  id: string;
  name: string;
  childSourceId: string;
  /** Expression on the child filtering by the parent row. */
  condition: string;
}

export interface ScriptModule {
  language: 'js';
  /** Global report script with handler functions. */
  code: string;
}

export interface ReportFlow {
  /** Node-graph based report logic (see flow system). */
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface FlowNode {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  data: Record<string, unknown>;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  fromPort?: string;
  toPort?: string;
}

export interface ReportMeta {
  author: string;
  created: string;
  modified: string;
  description: string;
  tags: string[];
}

export const REPORT_FORMAT_VERSION = 1;

export interface Report {
  /** Serialization format version for migrations. */
  version: number;
  id: string;
  name: string;
  pages: ReportPage[];
  dataSources: DataSourceDef[];
  parameters: ReportParameter[];
  variables: ReportVariable[];
  styles: NamedStyle[];
  script: ScriptModule;
  /** Report-level event handlers (ReportStart, ReportFinish). */
  events?: Record<string, string>;
  flow: ReportFlow;
  meta: ReportMeta;
}
