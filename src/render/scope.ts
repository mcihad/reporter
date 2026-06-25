import { evaluate, type EvalScope, type SourceState } from '../expression';
import type { Value } from '../expression/values';
import type { DataBundle } from '../data/datasource';
import type { Report } from '../model/types';
import { runReportScript, type ScriptHooks } from '../script/runtime';

/** Build the base evaluation scope (sources, params, variables, system).
 *  Runs the report script first so custom functions are registered. */
export function buildScope(report: Report, bundle: DataBundle): EvalScope {
  scriptHooks = runReportScript(report.script.code);
  const sources = new Map<string, SourceState>();
  for (const [id, resolved] of bundle) {
    const state: SourceState = { rows: resolved.rows, root: resolved.root, index: -1 };
    // Register under both the id (used by data-band binding) and the name
    // (used by expressions like [products.title]) — same state object so the
    // current-row index stays in sync however it's referenced.
    sources.set(id, state);
    if (resolved.name && resolved.name !== id) sources.set(resolved.name, state);
  }

  const parameters: Record<string, Value> = {};
  for (const p of report.parameters) parameters[p.name] = p.value;

  const scope: EvalScope = {
    sources,
    parameters,
    variables: {},
    system: {
      pageNumber: 1,
      totalPages: 1,
      rowNumber: 1,
      now: new Date(),
      reportName: report.name,
    },
  };

  // Variables can reference parameters and other (earlier) variables.
  for (const v of report.variables) {
    scope.variables[v.name] = evaluate(v.expression, scope).value;
  }
  return scope;
}

/** Clone a scope's mutable system block so paginator changes stay isolated. */
export function withSystem(scope: EvalScope, patch: Partial<EvalScope['system']>): EvalScope {
  return { ...scope, system: { ...scope.system, ...patch } };
}

/** Hooks captured from the most recent script run (consumed by the engine). */
export let scriptHooks: ScriptHooks = {};
