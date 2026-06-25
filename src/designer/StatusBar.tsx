import { effectiveSize } from '../model/paper';
import { formatLength } from '../model/units';
import { useStore } from '../store';
import { findObject } from '../store/helpers';
import { IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';

export function StatusBar() {
  const report = useStore((s) => s.report);
  const designer = useStore((s) => s.designer);
  const setZoom = useStore((s) => s.setZoom);
  const setDesigner = useStore((s) => s.setDesigner);
  const page = report.pages.find((p) => p.id === designer.activePageId) ?? report.pages[0];
  const size = effectiveSize(page.paper);
  const pageIndex = report.pages.findIndex((p) => p.id === page.id);

  const sel = designer.selection;
  const primary = sel.length ? findObject(report, sel[sel.length - 1]) : undefined;

  return (
    <div className="statusbar">
      <span className="status-item">
        <Icon name="page" size={13} />
        {page.paper.sizeId} · {formatLength(size.width, designer.unit)} × {formatLength(size.height, designer.unit)}
      </span>
      {primary && (
        <span className="status-item">
          <Icon name="pointer" size={13} />
          {formatLength(primary.object.bounds.width, designer.unit)} × {formatLength(primary.object.bounds.height, designer.unit)}
          {' @ '}
          {formatLength(primary.object.bounds.left, designer.unit)}, {formatLength(primary.object.bounds.top, designer.unit)}
        </span>
      )}
      {sel.length > 1 && <span className="status-item">{sel.length} selected</span>}

      <span className="status-spacer" />

      <span className="status-item">
        <IconButton icon="chevronRight" size={13} title="Previous page"
          onClick={() => { const p = report.pages[pageIndex - 1]; if (p) setDesigner({ activePageId: p.id }); }} />
        Page {pageIndex + 1} / {report.pages.length}
      </span>

      <div className="tool-sep" />
      <div className="zoom-control">
        <IconButton icon="minus" size={13} title="Zoom out" onClick={() => setZoom(designer.zoom - 0.1)} />
        <span className="zoom-value" onClick={() => setZoom(1)} title="Reset to 100%">{Math.round(designer.zoom * 100)}%</span>
        <IconButton icon="plus" size={13} title="Zoom in" onClick={() => setZoom(designer.zoom + 0.1)} />
      </div>
    </div>
  );
}
