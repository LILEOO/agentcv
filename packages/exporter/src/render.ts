import type { ResumeDocument } from '@agentcv/core';
import type { IconRegistry } from '@agentcv/icons';
import { renderResumeHtml } from '@agentcv/templates';
import { createBaseDirAssetResolver } from './assets.js';

export { createBaseDirAssetResolver } from './assets.js';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export interface ResumeRenderOptions {
  icons?: IconRegistry;
  iconColorMode?: 'brand' | 'monochrome';
  baseDir?: string;
}

export function renderStandaloneResume(
  doc: ResumeDocument,
  opts: ResumeRenderOptions = {},
): string {
  const rendered = renderResumeHtml(doc, {
    standalone: true,
    icons: opts.icons,
    iconColorMode: opts.iconColorMode,
    resolveAssetUrl: createBaseDirAssetResolver(opts.baseDir),
  });

  if (!rendered.fullDocumentHtml) {
    throw new Error('Failed to render standalone resume HTML');
  }

  return rendered.fullDocumentHtml;
}

export function countPdfPages(buffer: Buffer): number {
  const source = buffer.toString('latin1');
  const pageObjects = source.match(/\/Type\s*\/Page(?!s)\b/g);
  if (pageObjects && pageObjects.length > 0) {
    return pageObjects.length;
  }

  const pageTreeCount = /\/Type\s*\/Pages\b[\s\S]{0,1000}?\/Count\s+(\d+)\b/.exec(
    source,
  );
  if (pageTreeCount) {
    const parsed = Number.parseInt(pageTreeCount[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  return 1;
}

export function readPngDimensions(buffer: Buffer): {
  width: number;
  height: number;
} {
  if (
    buffer.length < 24 ||
    !buffer.subarray(0, 8).equals(PNG_SIGNATURE) ||
    buffer.subarray(12, 16).toString('ascii') !== 'IHDR'
  ) {
    throw new Error('Chromium returned an invalid PNG image');
  }

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) {
    throw new Error('Chromium returned a PNG with invalid dimensions');
  }

  return { width, height };
}
