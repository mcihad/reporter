import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { resolveAllSources, type DataBundle } from '../data';
import { buildScope } from '../render/scope';
import type { EvalScope } from '../expression';

/**
 * Resolve a report's data sources (inline is synchronous, REST is async) and
 * expose the resolved bundle plus a design-time scope where each source's
 * current row is the first row — so bound fields show real values on the canvas.
 */
export function useResolvedData(): { bundle: DataBundle; loading: boolean; refresh: () => void } {
  const report = useStore((s) => s.report);
  const [bundle, setBundle] = useState<DataBundle>(new Map());
  const [loading, setLoading] = useState(false);
  const [tick, setTick] = useState(0);

  // Re-resolve when the data source definitions change.
  const depKey = JSON.stringify(report.dataSources.map((d) => ({ id: d.id, kind: d.kind, config: d.config })));

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    resolveAllSources(report).then((b) => {
      if (!cancelled) {
        setBundle(b);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depKey, tick]);

  return { bundle, loading, refresh: () => setTick((t) => t + 1) };
}

/** Build a design-time evaluation scope (first row of each source active). */
export function useDataScope(): EvalScope | null {
  const report = useStore((s) => s.report);
  const { bundle } = useResolvedData();
  const [scope, setScope] = useState<EvalScope | null>(null);

  const key = bundle.size + ':' + JSON.stringify(report.variables) + ':' + JSON.stringify(report.parameters);

  useEffect(() => {
    if (bundle.size === 0) {
      setScope(null);
      return;
    }
    const s = buildScope(report, bundle);
    for (const st of s.sources.values()) if (st.rows.length) st.index = 0;
    setScope(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return scope;
}
