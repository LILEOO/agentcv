import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ResumeDocument } from '@agentcv/core';
import {
  loadHtmlDocument,
  withBrowserPage,
  withBrowserPageWithOptions,
} from './browser.js';
import {
  countPdfPages,
  readPngDimensions,
  renderStandaloneResume,
  type ResumeRenderOptions,
} from './render.js';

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
