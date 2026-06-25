import { Suspense, createContext, lazy, useCallback, useContext, useState, type ReactNode } from 'react';
import type { ScriptTarget } from './ScriptEditor';

const LazyScriptEditor = lazy(() => import('./ScriptEditor').then((m) => ({ default: m.ScriptEditor })));

interface Ctx {
  open: (target?: ScriptTarget) => void;
}

const ScriptEditorContext = createContext<Ctx>({ open: () => {} });

export function useScriptEditor() {
  return useContext(ScriptEditorContext);
}

export function ScriptEditorHost({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<ScriptTarget | null>(null);
  const open = useCallback((t?: ScriptTarget) => setTarget(t ?? { kind: 'module' }), []);

  return (
    <ScriptEditorContext.Provider value={{ open }}>
      {children}
      {target && (
        <Suspense fallback={<div className="dialog-overlay"><div className="empty-hint" style={{ color: '#fff' }}>Loading editor…</div></div>}>
          <LazyScriptEditor initial={target} onClose={() => setTarget(null)} />
        </Suspense>
      )}
    </ScriptEditorContext.Provider>
  );
}
