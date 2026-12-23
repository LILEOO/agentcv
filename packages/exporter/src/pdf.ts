import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ResumeDocument } from '@agentcv/core';
import {
  loadHtmlDocument,
  withBrowserPage,
  withBrowserPageWithOptions,
} from './browser.js';
import {
  renderStandaloneResume,
  type ResumeRenderOptions,
} from './measure.js';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const A4_VIEWPORT = { width: 794, height: 1123 };

export interface ExportResumePdfOptions extends ResumeRenderOptions {
  outputPath?: string;
}

export interface ExportResumePdfResult {
  buffer: Buffer;
  pageCount: number;
  byteLength: number;
  outputPath?: string;
}

export interface ExportResumePngOptions extends ResumeRenderOptions {
  outputPath?: string;
  deviceScaleFactor?: number;
}

export interface ExportResumePngResult {
  buffer: Buffer;
  width: number;
  height: number;
  outputPath?: string;
}

function countPdfPages(buffer: Buffer): number {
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

function readPngDimensions(buffer: Buffer): {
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

async function writeOutputFile(
  buffer: Buffer,
  outputPath: string,
): Promise<void> {
  const absolutePath = path.resolve(outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer);
}

export async function exportResumePdf(
  doc: ResumeDocument,
  opts: ExportResumePdfOptions = {},
): Promise<ExportResumePdfResult> {
  const html = renderStandaloneResume(doc, opts);
  const pdfBytes = await withBrowserPage(async (page) => {
    await loadHtmlDocument(page, html);
    return page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });
  });

  const buffer = Buffer.from(pdfBytes);
  const pageCount = countPdfPages(buffer);

  if (opts.outputPath) {
    await writeOutputFile(buffer, opts.outputPath);
  }

  return {
    buffer,
    pageCount,
    byteLength: buffer.length,
    ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
  };
}

export async function exportResumePng(
  doc: ResumeDocument,
  opts: ExportResumePngOptions = {},
): Promise<ExportResumePngResult> {
  const html = renderStandaloneResume(doc, opts);
  const requestedScale = opts.deviceScaleFactor;
  const deviceScaleFactor =
    typeof requestedScale === 'number' &&
    Number.isFinite(requestedScale) &&
    requestedScale > 0
      ? requestedScale
      : 2;

  const screenshot = await withBrowserPageWithOptions(
    { viewport: A4_VIEWPORT, deviceScaleFactor },
    async (page) => {
      await loadHtmlDocument(page, html);
      return page.locator('.acv-page').screenshot({ type: 'png' });
    },
  );

  const buffer = Buffer.from(screenshot);
  const { width, height } = readPngDimensions(buffer);

  if (opts.outputPath) {
    await writeOutputFile(buffer, opts.outputPath);
  }

  return {
    buffer,
    width,
    height,
    ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
  };
}
