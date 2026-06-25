import { nanoid } from 'nanoid';
import { mm } from './units';
import { defaultPaper } from './paper';
import {
  allBorders,
  defaultBorder,
  defaultFont,
  defaultPadding,
  noFill,
  solidFill,
  solidLine,
} from './style';
import {
  BAND_META,
  REPORT_FORMAT_VERSION,
  type Band,
  type BandType,
  type BarcodeObject,
  type ChartObject,
  type CheckBoxObject,
  type ImageObject,
  type LineObject,
  type Rect,
  type Report,
  type ReportObject,
  type ReportPage,
  type RichTextObject,
  type ShapeObject,
  type SubreportObject,
  type TableCell,
  type TableObject,
  type TextObject,
} from './types';

export const id = () => nanoid(10);

export function createBand(type: BandType, overrides: Partial<Band> = {}): Band {
  const meta = BAND_META[type];
  return {
    id: id(),
    type,
    name: meta.label.replace(/\s+/g, ''),
    height: mm(20),
    visible: true,
    canGrow: type === 'Data',
    canShrink: false,
    startNewPage: false,
    keepTogether: type === 'Data' || type === 'GroupHeader',
    fill: noFill(),
    objects: [],
    ...overrides,
  };
}

function base(type: ReportObject['type'], bounds: Rect): Omit<ReportObject, never> {
  return {
    id: id(),
    type,
    name: `${type[0].toUpperCase()}${type.slice(1)}${Math.floor(Math.random() * 1000)}`,
    bounds,
    visible: true,
    angle: 0,
    z: 0,
    locked: false,
    border: defaultBorder(),
    fill: noFill(),
  } as ReportObject;
}

export function createText(bounds: Rect, text = 'Text'): TextObject {
  return {
    ...(base('text', bounds) as TextObject),
    type: 'text',
    text,
    font: defaultFont(),
    color: '#1e293b',
    hAlign: 'left',
    vAlign: 'top',
    padding: defaultPadding(),
    wordWrap: true,
    autoSize: false,
    autoShrink: false,
    lineHeight: 1.2,
    letterSpacing: 0,
    format: { kind: 'general' },
    allowHtml: false,
    hideZeros: false,
    suppressRepeated: false,
    textRotation: 0,
  };
}

export function createImage(bounds: Rect): ImageObject {
  return {
    ...(base('image', bounds) as ImageObject),
    type: 'image',
    src: '',
    fit: 'contain',
    hAlign: 'center',
    vAlign: 'middle',
    opacity: 1,
    grayscale: false,
  };
}

export function createLine(bounds: Rect, direction: LineObject['direction'] = 'horizontal'): LineObject {
  return {
    ...(base('line', bounds) as LineObject),
    type: 'line',
    border: { ...defaultBorder(), top: solidLine('#1e293b', 1) },
    direction,
    startCap: false,
    endCap: false,
  };
}

export function createShape(bounds: Rect, shape: ShapeObject['shape'] = 'rectangle'): ShapeObject {
  return {
    ...(base('shape', bounds) as ShapeObject),
    type: 'shape',
    border: allBorders('#1e293b', 1),
    fill: solidFill('#e2e8f0'),
    shape,
  };
}

export function createBarcode(bounds: Rect): BarcodeObject {
  return {
    ...(base('barcode', bounds) as BarcodeObject),
    type: 'barcode',
    symbology: 'code128',
    value: '123456789',
    showText: true,
    color: '#000000',
    rotation: 0,
  };
}

export function createCheckbox(bounds: Rect): CheckBoxObject {
  return {
    ...(base('checkbox', bounds) as CheckBoxObject),
    type: 'checkbox',
    border: allBorders('#1e293b', 1.5),
    checkedExpr: 'true',
    checkColor: '#2563eb',
  };
}

export function createRichText(bounds: Rect): RichTextObject {
  return {
    ...(base('richtext', bounds) as RichTextObject),
    type: 'richtext',
    html: '<p>Rich <b>text</b></p>',
    padding: defaultPadding(),
  };
}

export function createSubreport(bounds: Rect): SubreportObject {
  return {
    ...(base('subreport', bounds) as SubreportObject),
    type: 'subreport',
    border: allBorders('#94a3b8', 1),
  };
}

export function createChart(bounds: Rect): ChartObject {
  return {
    ...(base('chart', bounds) as ChartObject),
    type: 'chart',
    chartType: 'column',
    series: [{ name: 'Series 1', category: '[category]', value: '[value]', color: '#2563eb' }],
    showLegend: true,
    title: 'Chart',
  };
}

function tableCell(text = ''): TableCell {
  return {
    id: id(),
    text,
    font: defaultFont(),
    color: '#1e293b',
    hAlign: 'left',
    vAlign: 'middle',
    fill: noFill(),
    border: allBorders('#94a3b8', 1),
    padding: defaultPadding(),
    format: { kind: 'general' },
    colSpan: 1,
    rowSpan: 1,
  };
}

export function createTable(bounds: Rect, rows = 3, cols = 3): TableObject {
  const colWidth = bounds.width / cols;
  const rowHeight = bounds.height / rows;
  return {
    ...(base('table', bounds) as TableObject),
    type: 'table',
    columnWidths: Array.from({ length: cols }, () => colWidth),
    rowHeights: Array.from({ length: rows }, () => rowHeight),
    cells: Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => tableCell(r === 0 ? `Col ${c + 1}` : '')),
    ),
    headerRows: 1,
  };
}

export function createPage(name = 'Page 1'): ReportPage {
  const paper = defaultPaper();
  return {
    id: id(),
    name,
    paper,
    columns: 1,
    columnGap: mm(5),
    bands: [
      createBand('ReportTitle', { height: mm(25) }),
      createBand('PageHeader', { height: mm(14) }),
      createBand('Data', { height: mm(10) }),
      createBand('PageFooter', { height: mm(12) }),
    ],
    background: noFill(),
    mirrorMargins: false,
  };
}

export function createReport(name = 'Untitled Report'): Report {
  const now = new Date().toISOString();
  return {
    version: REPORT_FORMAT_VERSION,
    id: id(),
    name,
    pages: [createPage()],
    dataSources: [],
    parameters: [],
    variables: [],
    styles: [],
    script: { language: 'js', code: '// Report script\n// function onBeforePrint(report) {}\n' },
    flow: { nodes: [], edges: [] },
    meta: { author: '', created: now, modified: now, description: '', tags: [] },
  };
}

/** Construct a report object of a given type at a default size at (x,y). */
export function createObjectOfType(type: ReportObject['type'], x: number, y: number): ReportObject {
  const r = (w: number, h: number): Rect => ({ left: x, top: y, width: w, height: h });
  switch (type) {
    case 'text':
      return createText(r(mm(40), mm(8)));
    case 'image':
      return createImage(r(mm(30), mm(30)));
    case 'line':
      return createLine({ left: x, top: y, width: mm(40), height: 0 });
    case 'shape':
      return createShape(r(mm(30), mm(20)));
    case 'barcode':
      return createBarcode(r(mm(40), mm(15)));
    case 'checkbox':
      return createCheckbox(r(mm(6), mm(6)));
    case 'richtext':
      return createRichText(r(mm(50), mm(20)));
    case 'subreport':
      return createSubreport(r(mm(60), mm(30)));
    case 'chart':
      return createChart(r(mm(70), mm(45)));
    case 'table':
      return createTable(r(mm(90), mm(30)));
  }
}
