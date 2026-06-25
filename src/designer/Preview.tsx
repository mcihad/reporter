import { useEffect, useMemo, useState } from 'react';
import { fillToCss } from '../model/style';
import { renderReport } from '../render/engine';
import type { RenderedPage } from '../render/types';
import { useStore } from '../store';
import { Button, IconButton } from '../ui/controls';
import { Icon } from '../ui/Icon';
import { ObjectVisual } from './ObjectVisual';
import { objectBoxStyle } from './objectStyle';
import { useResolvedData } from './useData';

export function Preview({ onClose, onExport }: { onClose: () => void; onExport: (fmt: string) => void }) {
  const report = useStore((s) => s.report);
  const { bundle, loading } = useResolvedData();
  const [zoom, setZoom] = useState(1);

  const output = useMemo(() => {
    if (loading) return null;
    return renderReport(report, bundle);
  }, [report, bundle, loading]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="preview-overlay">
      <div className="preview-bar">
        <span className="preview-title"><Icon name="preview" size={17} /> Preview</span>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
          {output ? `${output.pages.length} page${output.pages.length !== 1 ? 's' : ''}` : 'Rendering…'}
        </span>
        {output && output.warnings.length > 0 && (
          <span className="status-warn" style={{ fontSize: 12 }}><Icon name="settings" size={13} /> {output.warnings.length} warning(s)</span>
        )}
        <div className="topbar-spacer" />
        <div className="zoom-control">
          <IconButton icon="minus" size={13} onClick={() => setZoom((z) => Math.max(0.25, z - 0.1))} />
          <span className="zoom-value">{Math.round(zoom * 100)}%</span>
          <IconButton icon="plus" size={13} onClick={() => setZoom((z) => Math.min(3, z + 0.1))} />
        </div>
        <div className="tool-sep" />
        <Button size="sm" onClick={() => onExport('pdf')}><Icon name="file" size={14} /> PDF</Button>
        <Button size="sm" onClick={() => onExport('html')}><Icon name="code" size={14} /> HTML</Button>
        <Button size="sm" onClick={() => window.print()}><Icon name="print" size={14} /> Print</Button>
        <Button size="sm" variant="ghost" onClick={onClose}><Icon name="close" size={15} /></Button>
      </div>
      <div className="preview-scroll">
        <div className="preview-pages">
          {output?.pages.map((page) => (
            <PreviewPage key={page.index} page={page} zoom={zoom} />
          ))}
          {!output && <div className="empty-hint">Rendering report…</div>}
        </div>
      </div>
    </div>
  );
}

function PreviewPage({ page, zoom }: { page: RenderedPage; zoom: number }) {
  return (
    <div style={{ position: 'relative' }}>
      <div
        className="preview-page"
        style={{ width: page.width * zoom, height: page.height * zoom, background: page.background ?? 'var(--paper)' }}
      >
        {page.watermark && (
          <div
            style={{
              position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', pointerEvents: 'none',
              color: page.watermark.color, opacity: page.watermark.opacity, fontFamily: page.watermark.family,
              fontSize: page.watermark.fontPx * zoom * 3, transform: `rotate(${page.watermark.angle}deg)`, fontWeight: 700,
            }}
          >
            {page.watermark.text}
          </div>
        )}
        {page.bands.map((band, bi) =>
          band.band.fill.kind !== 'none' ? (
            <div key={`bg${bi}`} style={{ position: 'absolute', left: band.bounds.left * zoom, top: band.bounds.top * zoom, width: band.bounds.width * zoom, height: band.bounds.height * zoom, background: fillToCss(band.band.fill) }} />
          ) : null,
        )}
        {page.bands.flatMap((band) =>
          band.boxes
            .filter((b) => !b.hidden)
            .map((box) => {
              const obj = { ...box.object, bounds: box.bounds };
              return (
                <div key={box.object.id + band.bounds.top} className="robject" style={objectBoxStyle(obj, zoom)}>
                  <ObjectVisual obj={obj} scale={zoom} content={{ text: box.text, src: box.src, checked: typeof box.value === 'boolean' ? box.value : undefined }} />
                </div>
              );
            }),
        )}
      </div>
      <div className="preview-page-num">Page {page.index}</div>
    </div>
  );
}
