import {
  parseResumeMarkdown,
  solveAutoFit,
  updateFrontmatter,
  type AutoFitResult,
  type ResumeDocument,
  type ResumeStyle,
} from '@agentcv/core';
import type { Page } from 'playwright-core';
import { loadHtmlDocument, withBrowserPage } from './browser.js';
import {
  renderStandaloneResume,
  type ResumeRenderOptions,
} from './render.js';

export type { ResumeRenderOptions } from './render.js';
export { renderStandaloneResume } from './render.js';

const A4_HEIGHT_MM = 297;
const MM_PER_PX = 25.4 / 96;

export interface PageMetrics {
  contentHeightMm: number;
  pageCount: number;
  overflowMm: number;
}

export interface MeasureResumeOptions extends ResumeRenderOptions {
  targetPages?: number;
}

export interface FitResumeOnePageOptions extends ResumeRenderOptions {
  targetPages?: number;
}

export type FitResumeOnePageResult = AutoFitResult & {
  updatedMarkdown: string;
};

interface MeasurableStyle {
  marginY: number;
  sectionGap: number;
  lineHeight: number;
  fontSize: number;
}

function resolveTargetPages(targetPages: unknown): number {
  return typeof targetPages === 'number' &&
    Number.isFinite(targetPages) &&
    targetPages > 0
    ? Math.max(1, targetPages)
    : 1;
}

async function measureNaturalHeightPx(page: Page): Promise<number> {
  return page.evaluate(() => {
    const element = document.querySelector<HTMLElement>('.acv-page');
    if (!element) {
      throw new Error('Rendered resume is missing .acv-page');
    }

    const previousMinHeight = element.style.getPropertyValue('min-height');
    const previousPriority = element.style.getPropertyPriority('min-height');
    element.style.setProperty('min-height', '0px', 'important');
    const height = element.getBoundingClientRect().height;

    if (previousMinHeight) {
      element.style.setProperty(
        'min-height',
        previousMinHeight,
        previousPriority,
      );
    } else {
      element.style.removeProperty('min-height');
    }

    return height;
  });
}

async function measureStyleCandidatePx(
  page: Page,
  style: MeasurableStyle,
): Promise<number> {
  return page.evaluate(
    ({ marginY, sectionGap, lineHeight, fontSize }) => {
      const element = document.querySelector<HTMLElement>('.acv-page');
      if (!element) {
        throw new Error('Rendered resume is missing .acv-page');
      }

      element.style.setProperty('--acv-margin-y', `${marginY}mm`);
      element.style.setProperty('--acv-section-gap', `${sectionGap}px`);
      element.style.setProperty('--acv-line-height', String(lineHeight));
      element.style.setProperty('--acv-font-size', `${fontSize}px`);

      const previousMinHeight = element.style.getPropertyValue('min-height');
      const previousPriority = element.style.getPropertyPriority('min-height');
      element.style.setProperty('min-height', '0px', 'important');
      const height = element.getBoundingClientRect().height;

      if (previousMinHeight) {
        element.style.setProperty(
          'min-height',
          previousMinHeight,
          previousPriority,
        );
      } else {
        element.style.removeProperty('min-height');
      }

      return height;
    },
    {
      marginY: style.marginY,
      sectionGap: style.sectionGap,
      lineHeight: style.lineHeight,
      fontSize: style.fontSize,
    },
  );
}

export async function measureResumePages(
  doc: ResumeDocument,
  opts: MeasureResumeOptions = {},
): Promise<PageMetrics> {
  const html = renderStandaloneResume(doc, opts);
  const heightPx = await withBrowserPage(async (page) => {
    await loadHtmlDocument(page, html);
    return measureNaturalHeightPx(page);
  });

  const contentHeightMm = Number((heightPx * MM_PER_PX).toFixed(2));
  const targetPages = resolveTargetPages(
    opts.targetPages ?? doc.frontmatter.style.targetPages ?? 1,
  );
  const targetHeightMm = targetPages * A4_HEIGHT_MM;
  const overflowMm = Math.max(
    0,
    Number((contentHeightMm - targetHeightMm).toFixed(2)),
  );
  const pageCount = Math.max(
    1,
    Math.ceil((contentHeightMm - 0.5) / A4_HEIGHT_MM),
  );

  return {
    contentHeightMm,
    pageCount,
    overflowMm,
  };
}

export async function fitResumeOnePage(
  rawMarkdown: string,
  opts: FitResumeOnePageOptions = {},
): Promise<FitResumeOnePageResult> {
  const doc = parseResumeMarkdown(rawMarkdown);
  const html = renderStandaloneResume(doc, opts);

  return withBrowserPage(async (page) => {
    await loadHtmlDocument(page, html);

    const measureHeightMm = async (
      candidate: ResumeStyle,
    ): Promise<number> => {
      const heightPx = await measureStyleCandidatePx(page, candidate);
      return heightPx * MM_PER_PX;
    };

    const result = await solveAutoFit(
      doc.frontmatter.style,
      measureHeightMm,
      opts.targetPages,
    );
    const updatedMarkdown = updateFrontmatter(rawMarkdown, {
      style: result.appliedStyle,
    });

    return {
      ...result,
      updatedMarkdown,
    };
  });
}
