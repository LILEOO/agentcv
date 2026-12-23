import { useMemo } from 'react';
import { parseResumeMarkdown } from '@agentcv/core';
import type { IconRegistry } from '@agentcv/icons';
import { renderResumeHtml } from '@agentcv/templates';

export interface ResumeThumbProps {
  markdown: string;
  icons: IconRegistry;
  resolveAssetUrl?: (src: string) => string;
  /** Target rendered card width in px (A4 is 794px at 96dpi) */
  widthPx?: number;
}

/**
 * Renders a crisp, real miniature A4 page preview using the exact shared @agentcv/templates renderer.
 * Uses CSS transform scale from 210mm (794px) down to thumbnail width so cards are 100% WYSIWYG.
 */
export function ResumeThumb({
  markdown,
  icons,
  resolveAssetUrl,
  widthPx = 224,
}: ResumeThumbProps) {
  const { html, css } = useMemo(() => {
    const doc = parseResumeMarkdown(markdown);
    return renderResumeHtml(doc, { icons, iconColorMode: 'brand', resolveAssetUrl });
  }, [markdown, icons, resolveAssetUrl]);

  const a4PxWidth = 794;
  const a4PxHeight = 1123;
  const scale = widthPx / a4PxWidth;
  const heightPx = Math.round(a4PxHeight * scale);

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-black/8 bg-white shadow-xs select-none dark:border-white/10"
      style={{ width: `${widthPx}px`, height: `${heightPx}px` }}
    >
      <style>{css}</style>
      <div
        className="pointer-events-none origin-top-left"
        style={{
          width: `${a4PxWidth}px`,
          height: `${a4PxHeight}px`,
          transform: `scale(${scale})`,
        }}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
