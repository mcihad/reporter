import type { DataSourceDef, Report } from '../model/types';
import { resolveSource, type DataBundle, type ResolvedSource } from './datasource';

export * from './path';
export * from './datasource';

/** Resolve every data source in a report into a bundle keyed by id. */
export async function resolveAllSources(report: Report): Promise<DataBundle> {
  const bundle: DataBundle = new Map();
  await Promise.all(
    report.dataSources.map(async (def) => {
      bundle.set(def.id, await resolveSource(def));
    }),
  );
  return bundle;
}

/** Resolve a single source by id within a report. */
export async function resolveOne(report: Report, sourceId: string): Promise<ResolvedSource | undefined> {
  const def: DataSourceDef | undefined = report.dataSources.find((d) => d.id === sourceId);
  if (!def) return undefined;
  return resolveSource(def);
}
