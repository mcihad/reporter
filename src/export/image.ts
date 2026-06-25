import type { RenderedPage, RenderOutput } from '../render/types';
import { downloadBlob } from './index';
import { drawPage, preloadImages } from './canvas';

/** Render every page to a canvas and download a stacked PNG (2x for crispness). */
export async function exportPng(output: RenderOutput, baseName: string): Promise<void> {
  const dpr = 2;
  const gap = 24;
  const images = await preloadImages(output.pages);
  const width = Math.max(...output.pages.map((p) => p.width));
  const height = output.pages.reduce((h, p) => h + p.height, 0) + gap * (output.pages.length - 1);

  const canvas = document.createElement('canvas');
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#d8dbe2';
  ctx.fillRect(0, 0, width, height);

  let y = 0;
  for (const page of output.pages) {
    ctx.save();
    ctx.translate(0, y);
    drawPage(ctx, page, 1, images);
    ctx.restore();
    y += page.height + gap;
  }

  const blob: Blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b!), 'image/png'));
  downloadBlob(blob, `${baseName}.png`, 'image/png');
}

/** Render a single page to a data URL (used by the PDF exporter as a fallback). */
export async function pageToDataUrl(page: RenderedPage, dpr = 2): Promise<string> {
  const images = await preloadImages([page]);
  const canvas = document.createElement('canvas');
  canvas.width = page.width * dpr;
  canvas.height = page.height * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  drawPage(ctx, page, 1, images);
  return canvas.toDataURL('image/png');
}
