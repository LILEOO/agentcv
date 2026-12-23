import type { ResumeDocument } from '@agentcv/core';
import {
  exportResumePdf,
  exportResumePng,
  fitResumeOnePage,
  type ExportResumePdfOptions,
  type ExportResumePdfResult,
  type ExportResumePngOptions,
  type ExportResumePngResult,
  type FitResumeOnePageOptions,
  type FitResumeOnePageResult,
} from '@agentcv/exporter';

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

export const defaultExporterAdapter: ExporterAdapter = {
  fitResumeOnePage,
  exportResumePdf,
  exportResumePng,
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
