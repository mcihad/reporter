import { allFunctions, registerFunction } from '../expression/functions';
import type { Value } from '../expression/values';

export interface ScriptHooks {
  onBeforePrint?: (ctx: ScriptContext) => void;
  onAfterPrint?: (ctx: ScriptContext) => void;
  onObjectPrint?: (name: string, value: Value, ctx: ScriptContext) => Value | void;
  error?: string;
}

export interface ScriptContext {
  reportName: string;
  pageNumber: number;
  totalPages: number;
}

/** The API surface exposed to report scripts as the `reporter` global. */
export interface ReporterApi {
  /** Register a custom expression function usable as Name(args...). */
  registerFunction: (name: string, fn: (...args: Value[]) => Value, signature?: string) => void;
  /** Alias for registerFunction. */
  fn: (name: string, fn: (...args: Value[]) => Value, signature?: string) => void;
  /** Console logging prefixed with [script]. */
  log: (...args: unknown[]) => void;
  /** Shared key/value bag persisted for the render pass. */
  state: Record<string, unknown>;
}

const sharedState: Record<string, unknown> = {};

function makeApi(): ReporterApi {
  const api: ReporterApi = {
    registerFunction: (name, fn, signature) =>
      registerFunction({
        name,
        impl: (args) => fn(...args),
        category: 'Custom',
        signature: signature ?? `${name}(...)`,
        description: 'User-defined function',
      }),
    fn: (name, fn, signature) => api.registerFunction(name, fn, signature),
    log: (...args) => console.log('[script]', ...args),
    state: sharedState,
  };
  return api;
}

let currentApi: ReporterApi = makeApi();
let fxBag: Record<string, (...a: Value[]) => Value> = {};

function buildFxBag(): Record<string, (...a: Value[]) => Value> {
  const bag: Record<string, (...a: Value[]) => Value> = {};
  for (const f of allFunctions()) bag[f.name] = (...args: Value[]) => f.impl(args);
  return bag;
}

const handlerCache = new Map<string, Function>();

/** A few common built-ins exposed as locals inside event handlers. */
const FX_PREAMBLE = 'const {Format,FormatDate,FormatNumber,Sum,Avg,Count,Min,Max,If,Iif,Upper,Lower,Trim,Round,Coalesce}=fx;';

/**
 * Compile (cached) and run an event handler with the `e` context and the
 * `reporter` API. Built-in functions are available as locals. Errors are
 * caught and logged so a bad handler never breaks rendering.
 */
export function runHandler(code: string | undefined, e: Record<string, unknown>): void {
  if (!code || !code.trim()) return;
  let fn = handlerCache.get(code);
  if (!fn) {
    try {
      // eslint-disable-next-line no-new-func
      fn = new Function('e', 'reporter', 'fx', `${FX_PREAMBLE}\n${code}`);
    } catch (err) {
      console.warn('[script] compile error:', (err as Error).message);
      handlerCache.set(code, () => {});
      return;
    }
    handlerCache.set(code, fn);
  }
  try {
    fn(e, currentApi, fxBag);
  } catch (err) {
    console.warn('[script] runtime error:', (err as Error).message);
  }
}

/**
 * Execute a report script. The script may call `reporter.registerFunction(...)`
 * to extend the expression engine and may declare `onBeforePrint` /
 * `onObjectPrint` / `onAfterPrint` handlers, which are captured and returned.
 *
 * This is not a hardened sandbox — report scripts are authored by the report
 * designer and run with page privileges, like FastReport's report scripts.
 */
export function runReportScript(code: string): ScriptHooks {
  const api = currentApi;
  if (!code || !code.trim()) {
    fxBag = buildFxBag();
    return {};
  }

  const wrapped = `${code}
;return {
  onBeforePrint: typeof onBeforePrint === 'function' ? onBeforePrint : undefined,
  onAfterPrint: typeof onAfterPrint === 'function' ? onAfterPrint : undefined,
  onObjectPrint: typeof onObjectPrint === 'function' ? onObjectPrint : undefined,
};`;

  try {
    // eslint-disable-next-line no-new-func
    const factory = new Function('reporter', wrapped) as (r: ReporterApi) => ScriptHooks;
    const hooks = factory(api) ?? {};
    // Rebuild after the module runs so script-registered functions are usable
    // inside event handlers too.
    fxBag = buildFxBag();
    return hooks;
  } catch (e) {
    fxBag = buildFxBag();
    return { error: (e as Error).message };
  }
}
