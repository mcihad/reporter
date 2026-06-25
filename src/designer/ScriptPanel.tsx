import { useMemo } from 'react';
import { runReportScript } from '../script/runtime';
import { REPORT_EVENTS } from '../script/events';
import { useStore } from '../store';
import { Button } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { useScriptEditor } from './scriptEditorHost';

export function ScriptPanel() {
  const report = useStore((s) => s.report);
  const status = useMemo(() => runReportScript(report.script.code), [report.script.code]);
  const { open } = useScriptEditor();

  // Count elements that have event handlers, for an at-a-glance summary.
  const handlerCount = useMemo(() => {
    let n = Object.values(report.events ?? {}).filter((c) => c?.trim()).length;
    for (const page of report.pages)
      for (const band of page.bands) {
        n += Object.values(band.events ?? {}).filter((c) => c?.trim()).length;
        for (const obj of band.objects) n += Object.values(obj.events ?? {}).filter((c) => c?.trim()).length;
      }
    return n;
  }, [report]);

  return (
    <div className="panel-scroll" style={{ padding: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <span className="inspector-title" style={{ flex: 1 }}>Scripting</span>
      </div>

      <Button variant="primary" size="md" onClick={() => open({ kind: 'module' })}>
        <Icon name="code" size={15} /> Open Script Editor
      </Button>

      <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6, marginTop: 12 }}>
        Write JavaScript for the report module and per-element <b>events</b> (BeforePrint, AfterData…),
        with full syntax highlighting and IntelliSense. Handlers run during rendering.
      </p>

      <div className="panel-section-label" style={{ padding: '12px 0 6px' }}>Report events</div>
      {REPORT_EVENTS.map((ev) => (
        <div key={ev.name} className="evt-row" style={{ marginBottom: 4 }} onClick={() => open({ kind: 'report', event: ev.name })}>
          <Icon name="fx" size={13} />
          <span className="evt-name">{ev.name}</span>
          <span className={`evt-state${report.events?.[ev.name]?.trim() ? ' on' : ''}`}>{report.events?.[ev.name]?.trim() ? 'set' : 'empty'}</span>
        </div>
      ))}

      <div className="panel-section-label" style={{ padding: '14px 0 6px' }}>Status</div>
      <div style={{ fontSize: 11.5, color: status.error ? 'var(--danger)' : 'var(--text-muted)', lineHeight: 1.6 }}>
        {status.error ? (
          <><Icon name="close" size={12} /> Module error: {status.error}</>
        ) : (
          <><Icon name="check" size={12} /> Module OK · {handlerCount} event handler{handlerCount !== 1 ? 's' : ''} defined</>
        )}
      </div>
    </div>
  );
}
