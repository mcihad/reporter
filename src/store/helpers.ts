import type { Band, Report, ReportObject, ReportPage } from '../model/types';

export interface ObjectLocation {
  page: ReportPage;
  band: Band;
  object: ReportObject;
}

export function findPage(report: Report, pageId: string): ReportPage | undefined {
  return report.pages.find((p) => p.id === pageId);
}

export function findBand(report: Report, bandId: string): { page: ReportPage; band: Band } | undefined {
  for (const page of report.pages) {
    const band = page.bands.find((b) => b.id === bandId);
    if (band) return { page, band };
  }
  return undefined;
}

export function findObject(report: Report, objectId: string): ObjectLocation | undefined {
  for (const page of report.pages) {
    for (const band of page.bands) {
      const object = band.objects.find((o) => o.id === objectId);
      if (object) return { page, band, object };
    }
  }
  return undefined;
}

export function findObjects(report: Report, ids: string[]): ObjectLocation[] {
  const set = new Set(ids);
  const out: ObjectLocation[] = [];
  for (const page of report.pages) {
    for (const band of page.bands) {
      for (const object of band.objects) {
        if (set.has(object.id)) out.push({ page, band, object });
      }
    }
  }
  return out;
}

/** Which band on a page contains the given page-relative Y (in dots)? */
export function bandAtY(page: ReportPage, y: number): { band: Band; bandTop: number } | undefined {
  let top = 0;
  for (const band of page.bands) {
    if (y >= top && y < top + band.height) return { band, bandTop: top };
    top += band.height;
  }
  // Past the last band -> clamp to last.
  const last = page.bands[page.bands.length - 1];
  if (last) return { band: last, bandTop: top - last.height };
  return undefined;
}

/** Cumulative top offset (in dots) of a band within its page stack. */
export function bandTopOffset(page: ReportPage, bandId: string): number {
  let top = 0;
  for (const band of page.bands) {
    if (band.id === bandId) return top;
    top += band.height;
  }
  return top;
}

export const cloneReport = (report: Report): Report =>
  typeof structuredClone === 'function' ? structuredClone(report) : JSON.parse(JSON.stringify(report));
