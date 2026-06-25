import { useEffect } from 'react';
import { serializeReport } from '../model/serialize';
import { useStore } from '../store';
import { findObject } from '../store/helpers';

/** Global designer keyboard shortcuts. */
export function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      const mod = e.metaKey || e.ctrlKey;
      const s = useStore.getState();
      const { selection, activePageId } = s.designer;

      // Shortcuts that work even while typing.
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        download(serializeReport(s.report), `${s.report.name.replace(/\s+/g, '_') || 'report'}.report.json`);
        return;
      }
      if (typing) return;

      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); s.undo(); return; }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); s.redo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); if (selection.length) s.duplicateObjects(selection); return; }
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        const page = s.report.pages.find((p) => p.id === activePageId);
        if (page) s.select(page.bands.flatMap((b) => b.objects.map((o) => o.id)));
        return;
      }
      if (mod && e.key === '0') { e.preventDefault(); s.setZoom(1); return; }
      if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); s.setZoom(s.designer.zoom + 0.1); return; }
      if (mod && e.key === '-') { e.preventDefault(); s.setZoom(s.designer.zoom - 0.1); return; }

      if (e.key === 'Escape') {
        if (s.designer.tool) s.setDesigner({ tool: undefined });
        else s.select([]);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length) {
        e.preventDefault();
        s.removeObjects(selection);
        return;
      }

      // Arrow-key nudging.
      const nudge: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
      };
      if (nudge[e.key] && selection.length) {
        e.preventDefault();
        const step = (e.shiftKey ? s.designer.gridSize : 1);
        const [dx, dy] = nudge[e.key];
        for (const id of selection) {
          const loc = findObject(s.report, id);
          if (loc) {
            s.updateObject(id, { bounds: { ...loc.object.bounds, left: loc.object.bounds.left + dx * step, top: loc.object.bounds.top + dy * step } }, true);
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

function download(text: string, filename: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
