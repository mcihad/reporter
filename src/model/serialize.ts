import { REPORT_FORMAT_VERSION, type Report } from './types';

/** Serialize a report to pretty JSON — this is the on-disk `.report.json`. */
export function serializeReport(report: Report): string {
  const out: Report = { ...report, meta: { ...report.meta, modified: new Date().toISOString() } };
  return JSON.stringify(out, null, 2);
}

export class ReportParseError extends Error {}

/** Parse and migrate a report JSON document. */
export function deserializeReport(json: string): Report {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    throw new ReportParseError(`Invalid JSON: ${(e as Error).message}`);
  }
  if (!raw || typeof raw !== 'object') throw new ReportParseError('Report must be an object');
  const report = raw as Report;
  if (!Array.isArray(report.pages)) throw new ReportParseError('Report has no pages array');
  return migrate(report);
}

/** Forward-migrate older report documents to the current format version. */
function migrate(report: Report): Report {
  let r = report;
  if (r.version == null) r = { ...r, version: 1 };
  // Future migrations: while (r.version < REPORT_FORMAT_VERSION) { ... }
  r.version = REPORT_FORMAT_VERSION;
  // Backfill optional collections that newer code expects.
  r.dataSources ??= [];
  r.parameters ??= [];
  r.variables ??= [];
  r.styles ??= [];
  r.flow ??= { nodes: [], edges: [] };
  r.script ??= { language: 'js', code: '' };
  r.events ??= {};
  return r;
}
