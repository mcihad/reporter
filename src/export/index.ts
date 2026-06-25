import type { DataBundle } from '../data/datasource';
import { renderReport } from '../render/engine';
import type { Report } from '../model/types';
import { exportHtml } from './html';

export type ExportFormat = 'pdf' | 'xlsx' | 'html' | 'png';

export function downloadBlob(data: BlobPart, filename: string, type: string) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Export the report in the requested format. */
export async function exportReport(report: Report, bundle: DataBundle, format: ExportFormat): Promise<void> {
  const output = renderReport(report, bundle);
  const baseName = report.name.replace(/\s+/g, '_') || 'report';

  switch (format) {
    case 'html': {
      downloadBlob(exportHtml(output, report.name), `${baseName}.html`, 'text/html');
      return;
    }
    case 'pdf': {
      const { exportPdf } = await import('./pdf');
      await exportPdf(output, baseName);
      return;
    }
    case 'png': {
      const { exportPng } = await import('./image');
      await exportPng(output, baseName);
      return;
    }
    case 'xlsx': {
      const { exportExcel } = await import('./excel');
      exportExcel(report, output, baseName);
      return;
    }
  }
}
