import type { ResumeDocument } from '@agentcv/core';
import type {
  ExportResumePdfOptions,
  ExportResumePdfResult,
  ExportResumePngOptions,
  ExportResumePngResult,
  FitResumeOnePageOptions,
  FitResumeOnePageResult,
} from '@agentcv/exporter';

type ExporterModule = typeof import('@agentcv/exporter');

export interface ExporterAdapter {
  fitResumeOnePage(
    rawMarkdown: string,
    options?: FitResumeOnePageOptions,
  ): Promise<FitResumeOnePageResult>;
  exportResumePdf(
    doc: ResumeDocument,
    options?: ExportResumePdfOptions,
  ): Promise<ExportResumePdfResult>;
  exportResumePng(
    doc: ResumeDocument,
    options?: ExportResumePngOptions,
  ): Promise<ExportResumePngResult>;
}

export type ExporterAdapterOverrides = Partial<ExporterAdapter>;

let cachedExporterModule: Promise<ExporterModule> | null = null;

export async function loadDefaultExporter(): Promise<ExporterModule> {
  if (!cachedExporterModule) {
    cachedExporterModule = import('@agentcv/exporter').catch((error: unknown) => {
      cachedExporterModule = null;
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Unable to load @agentcv/exporter (playwright-core). Install Playwright/exporter dependencies or use the AgentCV desktop app. Underlying error: ${detail}`,
        { cause: error },
      );
    });
  }
  return cachedExporterModule;
}

export const defaultExporterAdapter: ExporterAdapter = {
  async fitResumeOnePage(rawMarkdown, options) {
    const exporter = await loadDefaultExporter();
    return exporter.fitResumeOnePage(rawMarkdown, options);
  },
  async exportResumePdf(doc, options) {
    const exporter = await loadDefaultExporter();
    return exporter.exportResumePdf(doc, options);
  },
  async exportResumePng(doc, options) {
    const exporter = await loadDefaultExporter();
    return exporter.exportResumePng(doc, options);
  },
};

export function resolveExporterAdapter(
  overrides?: ExporterAdapterOverrides,
  directFitHandler?: ExporterAdapter['fitResumeOnePage'],
): ExporterAdapter {
  const resolved: ExporterAdapter = { ...defaultExporterAdapter };

  if (overrides?.fitResumeOnePage) {
    resolved.fitResumeOnePage = overrides.fitResumeOnePage;
  }
  if (overrides?.exportResumePdf) {
    resolved.exportResumePdf = overrides.exportResumePdf;
  }
  if (overrides?.exportResumePng) {
    resolved.exportResumePng = overrides.exportResumePng;
  }
  if (directFitHandler) {
    resolved.fitResumeOnePage = directFitHandler;
  }

  return resolved;
}
