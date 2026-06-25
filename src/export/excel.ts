import type { Report } from '../model/types';
import type { RenderBand, RenderOutput } from '../render/types';
import { downloadBlob } from './index';

/**
 * Export the rendered report as a spreadsheet. We reconstruct a tabular grid
 * from the Data / ColumnHeader bands (boxes ordered left-to-right) and emit an
 * Excel-compatible XML-Spreadsheet, which Excel/LibreOffice open natively.
 */
export function exportExcel(report: Report, output: RenderOutput, baseName: string): void {
  const headerCells = collectRow(firstBandOfType(output, 'ColumnHeader'));
  const rows: string[][] = [];
  for (const page of output.pages) {
    for (const band of page.bands) {
      if (band.type === 'Data') rows.push(collectRow(band));
    }
  }

  const cols = Math.max(headerCells.length, ...rows.map((r) => r.length), 1);
  const head = headerCells.length ? headerCells : Array.from({ length: cols }, (_, i) => `Column ${i + 1}`);

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/></Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(report.name).slice(0, 28) || 'Report'}">
  <Table>
   <Row>${head.map((h) => `<Cell ss:StyleID="hdr"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`).join('')}</Row>
   ${rows.map((r) => `<Row>${r.map(cellXml).join('')}</Row>`).join('\n   ')}
  </Table>
 </Worksheet>
</Workbook>`;

  downloadBlob(xml, `${baseName}.xls`, 'application/vnd.ms-excel');
}

function firstBandOfType(output: RenderOutput, type: string): RenderBand | undefined {
  for (const page of output.pages) for (const band of page.bands) if (band.type === type) return band;
  return undefined;
}

function collectRow(band?: RenderBand): string[] {
  if (!band) return [];
  return band.boxes
    .filter((b) => !b.hidden && b.object.type === 'text')
    .sort((a, b) => a.bounds.left - b.bounds.left)
    .map((b) => b.text ?? '');
}

function cellXml(value: string): string {
  const num = Number(value.replace(/[, ]/g, ''));
  const isNum = value.trim() !== '' && !Number.isNaN(num) && /^[-\d.,\s]+$/.test(value);
  return isNum
    ? `<Cell><Data ss:Type="Number">${num}</Data></Cell>`
    : `<Cell><Data ss:Type="String">${escapeXml(value)}</Data></Cell>`;
}

function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]!));
}
