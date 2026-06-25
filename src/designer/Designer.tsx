import { useEffect, useState } from 'react';
import { useStore } from '../store';
import { exportReport, type ExportFormat } from '../export';
import { Center } from './Center';
import { FlowEditor } from './FlowEditor';
import { LeftPanel } from './LeftPanel';
import { Preview } from './Preview';
import { RightPanel } from './RightPanel';
import { StatusBar } from './StatusBar';
import { Toolbar } from './Toolbar';
import { TopBar } from './TopBar';
import { useKeyboard } from './useKeyboard';
import { useResolvedData } from './useData';
import { ScriptEditorHost } from './scriptEditorHost';
import './designer.css';

export function Designer() {
  const theme = useStore((s) => s.designer.theme);
  const panels = useStore((s) => s.designer.panels);
  const flowOpen = useStore((s) => s.designer.flowOpen);
  const setDesigner = useStore((s) => s.setDesigner);
  const [preview, setPreview] = useState(false);
  const { bundle } = useResolvedData();
  useKeyboard();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const onExport = async (fmt: string) => {
    try {
      await exportReport(useStore.getState().report, bundle, fmt as ExportFormat);
    } catch (e) {
      alert(`Export failed: ${(e as Error).message}`);
    }
  };

  const bodyClass = `designer-body${!panels.left ? ' no-left' : ''}${!panels.right ? ' no-right' : ''}`;

  return (
    <ScriptEditorHost>
      <div className="designer">
        <TopBar onPreview={() => setPreview(true)} onExport={onExport} />
        <Toolbar />
        <div className={bodyClass}>
          {panels.left ? <LeftPanel /> : <div />}
          <Center />
          {panels.right ? <RightPanel /> : <div />}
        </div>
        <StatusBar />
        {preview && <Preview onClose={() => setPreview(false)} onExport={onExport} />}
        {flowOpen && <FlowEditor onClose={() => setDesigner({ flowOpen: false })} />}
      </div>
    </ScriptEditorHost>
  );
}
