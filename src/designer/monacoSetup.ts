import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import tsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { SCRIPT_DTS } from '../script/events';

let configured = false;

/**
 * Bundle Monaco locally (no CDN) with the language workers Vite compiles, and
 * register the report scripting type definitions for IntelliSense.
 */
export function setupMonaco(): typeof monaco {
  if (configured) return monaco;
  configured = true;

  (self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
    getWorker(_id, label) {
      if (label === 'typescript' || label === 'javascript') return new tsWorker();
      return new editorWorker();
    },
  };

  loader.config({ monaco });

  // The `typescript` language namespace is runtime-present but typed as
  // deprecated in monaco 0.55, so access it dynamically.
  const ts = (monaco.languages as unknown as { typescript: any }).typescript;
  if (ts?.javascriptDefaults) {
    const js = ts.javascriptDefaults;
    js.setCompilerOptions({
      target: ts.ScriptTarget?.ES2020 ?? 7,
      allowNonTsExtensions: true,
      noLib: false,
      lib: ['es2020'],
    });
    js.setDiagnosticsOptions({ noSemanticValidation: false, noSyntaxValidation: false });
    js.addExtraLib(SCRIPT_DTS, 'ts:reporter-globals.d.ts');
  }

  return monaco;
}

/** Define matching light/dark editor themes. */
export function defineThemes(m: typeof monaco) {
  m.editor.defineTheme('reporter-light', {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: { 'editor.background': '#ffffff' },
  });
  m.editor.defineTheme('reporter-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: { 'editor.background': '#14161c', 'editorGutter.background': '#14161c' },
  });
}
