import { useStore } from '../store';
import { Icon } from '../ui/Icon';
import { DataPanel } from './DataPanel';
import { Inspector } from './Inspector';
import { ScriptPanel } from './ScriptPanel';

export function RightPanel() {
  const rightTab = useStore((s) => s.designer.rightTab);
  const setDesigner = useStore((s) => s.setDesigner);
  return (
    <div className="panel panel-right">
      <div className="panel-tabs">
        <button className={`panel-tab${rightTab === 'inspector' ? ' is-active' : ''}`} onClick={() => setDesigner({ rightTab: 'inspector' })}>
          <Icon name="settings" size={15} /> Inspector
        </button>
        <button className={`panel-tab${rightTab === 'data' ? ' is-active' : ''}`} onClick={() => setDesigner({ rightTab: 'data' })}>
          <Icon name="database" size={15} /> Data
        </button>
        <button className={`panel-tab${rightTab === 'script' ? ' is-active' : ''}`} onClick={() => setDesigner({ rightTab: 'script' })}>
          <Icon name="code" size={15} /> Script
        </button>
      </div>
      {rightTab === 'inspector' && <div className="panel-scroll"><Inspector /></div>}
      {rightTab === 'data' && <DataPanel />}
      {rightTab === 'script' && <ScriptPanel />}
    </div>
  );
}
