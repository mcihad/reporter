import { useRef } from 'react';
import { serializeReport, deserializeReport } from '../model/serialize';
import { sampleReport } from '../model/sample';
import { useStore } from '../store';
import { Button, IconButton } from '../ui/controls';
import { Dropdown } from '../ui/Dropdown';
import { Icon } from '../ui/Icon';
import { MenuItem, MenuSep } from './Menu';

export function TopBar({ onPreview, onExport }: { onPreview: () => void; onExport: (fmt: string) => void }) {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const mutate = useStore((s) => s.mutate);
  const setReport = useStore((s) => s.setReport);
  const newReport = useStore((s) => s.newReport);
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const canUndo = useStore((s) => s.history.past.length > 0);
  const canRedo = useStore((s) => s.history.future.length > 0);
  const toggleTheme = useStore((s) => s.toggleTheme);

  const fileInput = useRef<HTMLInputElement>(null);

  const save = () => {
    const blob = new Blob([serializeReport(report)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.name.replace(/\s+/g, '_') || 'report'}.report.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const open = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        setReport(deserializeReport(String(reader.result)));
      } catch (e) {
        alert(`Failed to open report: ${(e as Error).message}`);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="topbar">
      <div className="brand">
        <span className="brand-mark">R</span>
        Reporter
      </div>

      <Dropdown
        trigger={(open) => (
          <Button variant="ghost" size="sm" active={open}>
            <Icon name="file" size={15} /> File <Icon name="chevronDown" size={12} />
          </Button>
        )}
      >
        {(close) => (
          <>
            <MenuItem icon="file" label="New report" onClick={() => { newReport(); close(); }} />
            <MenuItem icon="preview" label="Load sample" onClick={() => { setReport(sampleReport()); close(); }} />
            <MenuItem icon="folder" label="Open…" kbd="⌘O" onClick={() => { fileInput.current?.click(); close(); }} />
            <MenuItem icon="save" label="Save as JSON" kbd="⌘S" onClick={() => { save(); close(); }} />
            <MenuSep />
            <MenuItem icon="export" label="Export HTML" onClick={() => { onExport('html'); close(); }} />
            <MenuItem icon="file" label="Export PDF" onClick={() => { onExport('pdf'); close(); }} />
          </>
        )}
      </Dropdown>

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => e.target.files?.[0] && open(e.target.files[0])}
      />

      <div className="tool-sep" />
      <IconButton icon="undo" title="Undo (⌘Z)" disabled={!canUndo} onClick={undo} />
      <IconButton icon="redo" title="Redo (⌘⇧Z)" disabled={!canRedo} onClick={redo} />

      <input
        className="report-name"
        value={report.name}
        onChange={(e) => mutate('rename', (r) => { r.name = e.target.value; }, { coalesce: true })}
      />

      <div className="topbar-spacer" />

      <Dropdown
        align="right"
        minWidth={200}
        trigger={(open) => (
          <Button variant="default" size="sm" active={open}>
            <Icon name="download" size={15} /> Export
          </Button>
        )}
      >
        {(close) => (
          <>
            <MenuItem icon="file" label="PDF document" onClick={() => { onExport('pdf'); close(); }} />
            <MenuItem icon="table" label="Excel (XLSX)" onClick={() => { onExport('xlsx'); close(); }} />
            <MenuItem icon="code" label="HTML page" onClick={() => { onExport('html'); close(); }} />
            <MenuItem icon="image" label="PNG image" onClick={() => { onExport('png'); close(); }} />
          </>
        )}
      </Dropdown>

      <Button variant="primary" size="sm" onClick={onPreview}>
        <Icon name="preview" size={15} /> Preview
      </Button>

      <div className="tool-sep" />
      <IconButton icon={designer.theme === 'dark' ? 'sun' : 'moon'} title="Toggle theme" onClick={toggleTheme} />
    </div>
  );
}
