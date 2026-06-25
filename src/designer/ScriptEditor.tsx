import { useState, type ReactNode } from 'react';
import Editor from '@monaco-editor/react';
import { useStore } from '../store';
import type { Band, ReportObject } from '../model/types';
import { BAND_EVENTS, OBJECT_EVENTS, REPORT_EVENTS, type EventDef } from '../script/events';
import { Dialog } from '../ui/Dialog';
import { Icon } from '../ui/Icon';
import { setupMonaco, defineThemes } from './monacoSetup';

// Configure Monaco (workers + types) as soon as this lazy chunk loads.
setupMonaco();

type Target =
  | { kind: 'module' }
  | { kind: 'report'; event: string }
  | { kind: 'band'; bandId: string; event: string }
  | { kind: 'object'; objectId: string; event: string };

const OBJ_ICON: Record<string, string> = {
  text: 'text', image: 'image', line: 'line', shape: 'shape', table: 'table',
  barcode: 'barcode', checkbox: 'checkbox', richtext: 'richtext', chart: 'chart', subreport: 'subreport',
};

export function ScriptEditor({ onClose, initial }: { onClose: () => void; initial?: Target }) {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const setScript = useStore((s) => s.setScript);
  const setReportEvent = useStore((s) => s.setReportEvent);
  const setBandEvent = useStore((s) => s.setBandEvent);
  const setObjectEvent = useStore((s) => s.setObjectEvent);

  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];
  const [target, setTarget] = useState<Target>(initial ?? { kind: 'module' });

  const code = getCode(target, report);
  const setCode = (value: string) => {
    if (target.kind === 'module') setScript(value);
    else if (target.kind === 'report') setReportEvent(target.event, value);
    else if (target.kind === 'band') setBandEvent(target.bandId, target.event, value);
    else setObjectEvent(target.objectId, target.event, value);
  };

  const hint = targetHint(target);
  const crumb = targetCrumb(target, report);

  return (
    <Dialog title="Script Editor" icon="code" onClose={onClose} width={1080} height={720}
      footer={
        <>
          <span className="foot-left"><Icon name="code" size={14} /> JavaScript · events run during rendering</span>
          <button className="btn btn-primary btn-md" onClick={onClose}><Icon name="check" size={14} /> Done</button>
        </>
      }
    >
      <div className="scred">
        <div className="scred-side">
          <div className="scred-side-scroll">
            <div className="etree-group">
              <div className="scred-section">Report</div>
              <ScrItem active={target.kind === 'module'} label="Script module" icon="code" has={!!report.script.code.trim()} onClick={() => setTarget({ kind: 'module' })} />
              {REPORT_EVENTS.map((ev) => (
                <ScrItem key={ev.name} active={target.kind === 'report' && target.event === ev.name} label={ev.name} icon="fx"
                  has={!!report.events?.[ev.name]?.trim()} onClick={() => setTarget({ kind: 'report', event: ev.name })} indent={1} />
              ))}
            </div>

            <div className="scred-section">{page.name} — Bands & Objects</div>
            {page.bands.map((band) => (
              <BandBranch key={band.id} band={band} target={target} setTarget={setTarget} />
            ))}
          </div>
        </div>

        <div className="scred-main">
          <div className="scred-crumb">
            <Icon name="chevronRight" size={13} />
            <span>{crumb}</span>
            {hint && <span className="scred-hint">{hint}</span>}
          </div>
          <div className="scred-editor">
            <Editor
              language="javascript"
              theme={designer.theme === 'dark' ? 'reporter-dark' : 'reporter-light'}
              value={code}
              path={targetPath(target)}
              beforeMount={(m) => defineThemes(m)}
              onChange={(v) => setCode(v ?? '')}
              options={{
                minimap: { enabled: false },
                fontSize: 13.5,
                fontFamily: "'JetBrains Mono','SF Mono',monospace",
                fontLigatures: true,
                tabSize: 2,
                lineNumbers: 'on',
                automaticLayout: true,
                scrollBeyondLastLine: false,
                renderLineHighlight: 'all',
                padding: { top: 12, bottom: 12 },
                smoothScrolling: true,
                cursorBlinking: 'smooth',
                roundedSelection: true,
                overviewRulerLanes: 0,
              }}
            />
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function BandBranch({ band, target, setTarget }: { band: Band; target: Target; setTarget: (t: Target) => void }) {
  const [open, setOpen] = useState(false);
  const hasAny = !!band.events && Object.values(band.events).some((c) => c?.trim()) ||
    band.objects.some((o) => o.events && Object.values(o.events).some((c) => c?.trim()));
  return (
    <Branch label={band.name} icon="page" open={open} setOpen={setOpen} accent={hasAny}>
      {BAND_EVENTS.map((ev) => (
        <ScrItem key={ev.name} active={target.kind === 'band' && target.bandId === band.id && target.event === ev.name} label={ev.name} icon="fx"
          has={!!band.events?.[ev.name]?.trim()} onClick={() => setTarget({ kind: 'band', bandId: band.id, event: ev.name })} indent={1} />
      ))}
      {band.objects.map((obj) => (
        <ObjectBranch key={obj.id} obj={obj} target={target} setTarget={setTarget} />
      ))}
    </Branch>
  );
}

function ObjectBranch({ obj, target, setTarget }: { obj: ReportObject; target: Target; setTarget: (t: Target) => void }) {
  const [open, setOpen] = useState(false);
  const hasAny = !!obj.events && Object.values(obj.events).some((c) => c?.trim());
  return (
    <Branch label={obj.name} icon={OBJ_ICON[obj.type] ?? 'shape'} open={open} setOpen={setOpen} indent={1} accent={hasAny}>
      {OBJECT_EVENTS.map((ev) => (
        <ScrItem key={ev.name} active={target.kind === 'object' && target.objectId === obj.id && target.event === ev.name} label={ev.name} icon="fx"
          has={!!obj.events?.[ev.name]?.trim()} onClick={() => setTarget({ kind: 'object', objectId: obj.id, event: ev.name })} indent={2} />
      ))}
    </Branch>
  );
}

function Branch({ label, icon, open, setOpen, indent = 0, accent, children }: { label: string; icon: string; open: boolean; setOpen: (v: boolean) => void; indent?: number; accent?: boolean; children: ReactNode }) {
  return (
    <>
      <div className="scred-branch" style={{ paddingLeft: 8 + indent * 14 }} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={12} />
        <Icon name={icon} size={13} className="scred-bicon" />
        <span className="scred-blabel">{label}</span>
        {accent && <span className="scred-dot on" />}
      </div>
      {open && children}
    </>
  );
}

function ScrItem({ label, icon, active, has, onClick, indent = 0 }: { label: string; icon: string; active: boolean; has: boolean; onClick: () => void; indent?: number }) {
  return (
    <div className={`scred-item${active ? ' is-active' : ''}`} style={{ paddingLeft: 12 + indent * 14 }} onClick={onClick}>
      <Icon name={icon} size={12} />
      <span className="scred-ilabel">{label}</span>
      <span className={`scred-dot${has ? ' on' : ''}`} />
    </div>
  );
}

// --- helpers ----------------------------------------------------------------
function getCode(t: Target, report: ReturnType<typeof useStore.getState>['report']): string {
  if (t.kind === 'module') return report.script.code;
  if (t.kind === 'report') return report.events?.[t.event] ?? '';
  if (t.kind === 'band') {
    const band = report.pages.flatMap((p) => p.bands).find((b) => b.id === t.bandId);
    return band?.events?.[t.event] ?? '';
  }
  const obj = report.pages.flatMap((p) => p.bands).flatMap((b) => b.objects).find((o) => o.id === t.objectId);
  return obj?.events?.[t.event] ?? '';
}

function findEventDef(events: EventDef[], name: string): EventDef | undefined {
  return events.find((e) => e.name === name);
}

function targetHint(t: Target): string {
  if (t.kind === 'module') return 'reporter.registerFunction(...) · define shared functions';
  if (t.kind === 'report') return findEventDef(REPORT_EVENTS, t.event)?.hint ?? '';
  if (t.kind === 'band') return findEventDef(BAND_EVENTS, t.event)?.hint ?? '';
  return findEventDef(OBJECT_EVENTS, t.event)?.hint ?? '';
}

function targetCrumb(t: Target, report: ReturnType<typeof useStore.getState>['report']): string {
  if (t.kind === 'module') return 'Report · Script module';
  if (t.kind === 'report') return `Report · ${t.event}`;
  if (t.kind === 'band') {
    const band = report.pages.flatMap((p) => p.bands).find((b) => b.id === t.bandId);
    return `${band?.name ?? 'Band'} · ${t.event}`;
  }
  const obj = report.pages.flatMap((p) => p.bands).flatMap((b) => b.objects).find((o) => o.id === t.objectId);
  return `${obj?.name ?? 'Object'} · ${t.event}`;
}

function targetPath(t: Target): string {
  if (t.kind === 'module') return 'file:///report/module.js';
  if (t.kind === 'report') return `file:///report/${t.event}.js`;
  if (t.kind === 'band') return `file:///band/${t.bandId}.${t.event}.js`;
  return `file:///object/${t.objectId}.${t.event}.js`;
}

export type { Target as ScriptTarget };
