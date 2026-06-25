import { mm } from './units';
import { defaultPaper } from './paper';
import { allBorders, defaultFont, noFill, solidFill, solidLine } from './style';
import {
  createBand,
  createImage,
  createLine,
  createShape,
  createText,
  id,
} from './factory';
import { REPORT_FORMAT_VERSION, type DataSourceDef, type Report, type ReportPage } from './types';

const SAMPLE_DATA = {
  company: { name: 'Northwind Trading Co.', city: 'İstanbul', country: 'Türkiye' },
  invoice: { no: 'INV-2026-0142', date: '2026-06-24' },
  items: [
    { sku: 'A-1001', name: 'Wireless Keyboard', qty: 3, price: 24.5, category: 'Peripherals' },
    { sku: 'A-1002', name: 'USB-C Hub 7-in-1', qty: 2, price: 39.9, category: 'Peripherals' },
    { sku: 'B-2001', name: '27" 4K Monitor', qty: 1, price: 329.0, category: 'Displays' },
    { sku: 'B-2002', name: '24" IPS Monitor', qty: 2, price: 149.0, category: 'Displays' },
    { sku: 'C-3001', name: 'Ergonomic Chair', qty: 4, price: 189.0, category: 'Furniture' },
    { sku: 'C-3002', name: 'Standing Desk', qty: 1, price: 459.0, category: 'Furniture' },
  ],
};

function invoiceDataSource(): DataSourceDef {
  return {
    id: 'items',
    name: 'items',
    kind: 'json',
    config: { inline: JSON.stringify(SAMPLE_DATA, null, 2), rowsPath: 'items' },
    fields: [
      { name: 'sku', path: 'sku', type: 'string' },
      { name: 'name', path: 'name', type: 'string' },
      { name: 'qty', path: 'qty', type: 'number' },
      { name: 'price', path: 'price', type: 'number' },
      { name: 'category', path: 'category', type: 'string' },
    ],
  };
}

function header() {
  const band = createBand('ReportTitle', { height: mm(32), fill: noFill() });
  const title = createText({ left: 0, top: mm(2), width: mm(120), height: mm(12) }, '[items.company.name]');
  title.font = { ...defaultFont(), family: 'Inter, Arial, sans-serif', size: 22, bold: true };
  title.color = '#0f172a';

  const sub = createText({ left: 0, top: mm(15), width: mm(120), height: mm(6) }, 'Invoice [items.invoice.no]');
  sub.font = { ...defaultFont(), size: 11 };
  sub.color = '#475569';

  const dateBox = createText(
    { left: mm(100), top: mm(2), width: mm(48), height: mm(12) },
    'Date: [FormatDate(items.invoice.date, "dd MMM yyyy")]',
  );
  dateBox.hAlign = 'right';
  dateBox.font = { ...defaultFont(), size: 11, bold: true };

  const rule = createLine({ left: 0, top: mm(26), width: mm(180), height: 0 });
  rule.border = { ...rule.border, top: solidLine('#0ea5e9', 2) };

  band.objects = [title, sub, dateBox, rule];
  return band;
}

function columnHeader() {
  const band = createBand('ColumnHeader', { height: mm(9), fill: solidFill('#0f172a') });
  const cols: Array<[string, number, number, 'left' | 'right' | 'center']> = [
    ['SKU', 0, 24, 'left'],
    ['Item', 24, 60, 'left'],
    ['Category', 84, 30, 'left'],
    ['Qty', 114, 16, 'right'],
    ['Price', 130, 24, 'right'],
    ['Total', 154, 26, 'right'],
  ];
  band.objects = cols.map(([label, left, width, align]) => {
    const t = createText({ left: mm(left), top: 0, width: mm(width), height: mm(9) }, label);
    t.color = '#ffffff';
    t.font = { ...defaultFont(), size: 10, bold: true };
    t.vAlign = 'middle';
    t.hAlign = align;
    t.padding = { left: 4, top: 0, right: 4, bottom: 0 };
    return t;
  });
  return band;
}

function dataBand() {
  const band = createBand('Data', { height: mm(8), dataSource: 'items', canGrow: true });
  band.objects = [];
  const def: Array<[string, number, number, 'left' | 'right' | 'center']> = [
    ['[items.sku]', 0, 24, 'left'],
    ['[items.name]', 24, 60, 'left'],
    ['[items.category]', 84, 30, 'left'],
    ['[items.qty]', 114, 16, 'right'],
    ['[Format(items.price, "C2")]', 130, 24, 'right'],
    ['[Format(items.qty * items.price, "C2")]', 154, 26, 'right'],
  ];
  band.objects = def.map(([text, left, width, align]) => {
    const t = createText({ left: mm(left), top: 0, width: mm(width), height: mm(8) }, text);
    t.vAlign = 'middle';
    t.hAlign = align;
    t.font = { ...defaultFont(), size: 10 };
    t.padding = { left: 4, top: 0, right: 4, bottom: 0 };
    t.suppressRepeated = text === '[items.category]';
    return t;
  });
  // zebra striping via band fill alternation is handled at render time; give a faint baseline
  const rule = createLine({ left: 0, top: mm(8), width: mm(180), height: 0 });
  rule.border = { ...rule.border, top: solidLine('#e2e8f0', 1) };
  band.objects.push(rule);
  return band;
}

function summary() {
  const band = createBand('ReportSummary', { height: mm(20) });
  const box = createShape({ left: mm(116), top: mm(2), width: mm(64), height: mm(14) }, 'roundRect');
  box.fill = solidFill('#f1f5f9');
  box.border = allBorders('#cbd5e1', 1);
  box.border.radius = 6;

  const label = createText({ left: mm(120), top: mm(4), width: mm(28), height: mm(10) }, 'TOTAL');
  label.font = { ...defaultFont(), size: 12, bold: true };
  label.vAlign = 'middle';

  const total = createText(
    { left: mm(146), top: mm(4), width: mm(30), height: mm(10) },
    '[Format(Sum(items.qty * items.price), "C2")]',
  );
  total.font = { ...defaultFont(), size: 14, bold: true };
  total.color = '#0ea5e9';
  total.hAlign = 'right';
  total.vAlign = 'middle';

  band.objects = [box, label, total];
  return band;
}

function pageFooter() {
  const band = createBand('PageFooter', { height: mm(10) });
  const rule = createLine({ left: 0, top: mm(1), width: mm(180), height: 0 });
  rule.border = { ...rule.border, top: solidLine('#e2e8f0', 1) };

  const left = createText({ left: 0, top: mm(2), width: mm(100), height: mm(6) }, 'Generated by Reporter');
  left.color = '#94a3b8';
  left.font = { ...defaultFont(), size: 9 };
  left.vAlign = 'middle';

  const right = createText(
    { left: mm(100), top: mm(2), width: mm(80), height: mm(6) },
    'Page [PageNumber] of [TotalPages]',
  );
  right.hAlign = 'right';
  right.vAlign = 'middle';
  right.color = '#94a3b8';
  right.font = { ...defaultFont(), size: 9 };

  band.objects = [rule, left, right];
  return band;
}

export function sampleReport(): Report {
  const page: ReportPage = {
    id: id(),
    name: 'Invoice',
    paper: defaultPaper(),
    columns: 1,
    columnGap: mm(5),
    bands: [header(), columnHeader(), dataBand(), summary(), pageFooter()],
    background: noFill(),
    mirrorMargins: false,
  };
  const logo = createImage({ left: mm(152), top: mm(2), width: mm(28), height: mm(20) });
  logo.src = '';
  page.bands[0].objects.push(logo);

  const now = new Date().toISOString();
  return {
    version: REPORT_FORMAT_VERSION,
    id: id(),
    name: 'Sample Invoice',
    pages: [page],
    dataSources: [invoiceDataSource()],
    parameters: [],
    variables: [{ id: id(), name: 'TaxRate', expression: '0.18' }],
    styles: [],
    script: {
      language: 'js',
      code: [
        '// Report script — extend the expression engine and hook print events.',
        "reporter.registerFunction('LineTotal', (qty, price) => qty * price, 'LineTotal(qty, price)');",
        '',
        'function onBeforePrint(ctx) {',
        "  reporter.log('Rendering', ctx.reportName);",
        '}',
        '',
      ].join('\n'),
    },
    flow: {
      nodes: [
        { id: 'fsrc', type: 'source', label: 'Source', x: 60, y: 90, data: { sourceId: 'items' } },
        { id: 'fmap', type: 'map', label: 'Compute', x: 300, y: 90, data: { field: 'total', expr: 'qty * price' } },
        { id: 'fsort', type: 'sort', label: 'Sort', x: 540, y: 90, data: { field: 'total', desc: true } },
        { id: 'fout', type: 'output', label: 'Output', x: 780, y: 90, data: { name: 'topItems' } },
      ],
      edges: [
        { id: 'e1', from: 'fsrc', to: 'fmap' },
        { id: 'e2', from: 'fmap', to: 'fsort' },
        { id: 'e3', from: 'fsort', to: 'fout' },
      ],
    },
    meta: {
      author: 'Reporter',
      created: now,
      modified: now,
      description: 'Sample invoice demonstrating bands, data binding and expressions.',
      tags: ['sample', 'invoice'],
    },
  };
}
