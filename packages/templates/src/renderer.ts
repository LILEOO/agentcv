import {
  clampIconScale,
  DEFAULT_STYLE,
  type HeadingNode,
  type OverlayConfig,
  type ResumeBlockNode,
  type ResumeDocument,
  type ResumeInlineNode,
  type ResumeStyle,
  type TableAlign,
} from '@agentcv/core';
import type { IconRegistry } from '@agentcv/icons';
import { getTemplate } from './catalog.js';
import type {
  RenderResumeOptions,
  RenderResumeOutput,
} from './types.js';

interface RenderContext {
  icons?: IconRegistry;
  iconColorMode: 'brand' | 'monochrome';
}

interface AstSectionGroup {
  id: string;
  heading: HeadingNode | null;
  blocks: ResumeBlockNode[];
}

type OverlayShape = OverlayConfig['shape'];

const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f]/;
const UNSAFE_CSS_RE =
  /[;{}<>]|\/\*|\*\/|@import|expression\s*\(|javascript\s*:|vbscript\s*:|url\s*\(/i;
const OVERLAY_SHAPES = new Set<string>(['rect', 'rounded', 'circle', 'strip']);

function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const color = value.trim();
  return HEX_COLOR_RE.test(color) ? color : null;
}

function sanitizeCssColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const color = value.trim();
  if (!color || UNSAFE_CSS_RE.test(color)) return fallback;
  return /^[#(),.%+\-\s/a-zA-Z0-9]+$/.test(color) ? color : fallback;
}

function sanitizeFontFamily(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const fontFamily = value.trim();
  if (!fontFamily || UNSAFE_CSS_RE.test(fontFamily)) return fallback;
  return /^[\p{L}\p{N}\s'",._-]+$/u.test(fontFamily) ? fontFamily : fallback;
}

function sanitizeNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function sanitizeLinkUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const url = value.trim();
  if (!url || CONTROL_CHAR_RE.test(url)) return null;
  return /^(?:https?:\/\/|mailto:|tel:|#)/i.test(url) ? url : null;
}

function sanitizeAssetSource(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const src = value.trim();
  if (!src || CONTROL_CHAR_RE.test(src)) return null;

  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(src)?.[1]?.toLowerCase();
  if (!scheme) return src;
  if (scheme === 'http' || scheme === 'https' || scheme === 'blob') return src;
  if (scheme === 'data') {
    return /^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)(?:;[^,]*)?,/i.test(src)
      ? src
      : null;
  }
  return null;
}

function sanitizeCustomCss(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, '')
    .replace(/<\s*\/?\s*(?:script|style)\b[^>]*>/gi, '')
    .replace(/<\s*\/\s*(?:script|style)\b/gi, '')
    .replace(/<!--|-->/g, '')
    .replace(/@import[^;]*(?:;|$)/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    .replace(/behavior\s*:/gi, '')
    .replace(/-moz-binding\s*:/gi, '')
    .replace(/url\s*\(\s*['"]?\s*data\s*:\s*text\/html[^)]*\)/gi, '')
    .trim();
}

function isDepthTwoHeading(block: ResumeBlockNode): block is HeadingNode {
  return block.type === 'heading' && block.depth === 2;
}

function hasVisibleContent(blocks: ResumeBlockNode[]): boolean {
  return blocks.some((block) => block.type !== 'htmlComment');
}

function groupAstBySection(doc: ResumeDocument): AstSectionGroup[] {
  const groups: AstSectionGroup[] = [];
  const allSections = Array.isArray(doc.sections) ? doc.sections : [];
  const nonHeaderSections =
    allSections[0]?.id === 'header' ? allSections.slice(1) : allSections;
  const usedIds = new Set<string>(['header']);
  let sectionIndex = 0;
  let current: AstSectionGroup = { id: 'header', heading: null, blocks: [] };

  for (const block of doc.ast ?? []) {
    if (!isDepthTwoHeading(block)) {
      current.blocks.push(block);
      continue;
    }

    if (current.id !== 'header' || hasVisibleContent(current.blocks)) {
      groups.push(current);
    }

    const section = nonHeaderSections[sectionIndex];
    let id = section?.id || `sec-${sectionIndex + 1}`;
    if (usedIds.has(id)) {
      let suffix = 2;
      while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    usedIds.add(id);
    sectionIndex += 1;
    current = { id, heading: block, blocks: [] };
  }

  if (current.id !== 'header' || hasVisibleContent(current.blocks)) {
    groups.push(current);
  }

  return groups;
}

function renderInline(node: ResumeInlineNode, context: RenderContext): string {
  switch (node.type) {
    case 'text':
      return escapeHtml(node.value).replace(/\r?\n/g, '<br>');
    case 'bold':
      return `<strong>${renderInlines(node.children, context)}</strong>`;
    case 'italic':
      return `<em>${renderInlines(node.children, context)}</em>`;
    case 'inlineCode':
      return `<code>${escapeHtml(node.value)}</code>`;
    case 'link': {
      const children = renderInlines(node.children, context);
      const href = sanitizeLinkUrl(node.url);
      if (!href) return children;
      const title =
        typeof node.title === 'string' && node.title.trim()
          ? ` title="${escapeAttr(node.title)}"`
          : '';
      return `<a href="${escapeAttr(href)}"${title}>${children}</a>`;
    }
    case 'iconToken': {
      const slug = typeof node.slug === 'string' ? node.slug : '';
      if (context.icons) {
        try {
          const iconHtml = context.icons.renderInlineHtml(slug, {
            colorMode: context.iconColorMode,
          });
          if (typeof iconHtml === 'string' && iconHtml.length > 0) {
            return iconHtml;
          }
        } catch {
          // Fall through to a safe placeholder.
        }
      }
      return `<span class="acv-icon-missing" data-icon="${escapeAttr(slug)}">${escapeHtml(slug)}</span>`;
    }
    case 'colorText': {
      const children = renderInlines(node.children, context);
      const color = sanitizeHexColor(node.color);
      return color ? `<span style="color:${color}">${children}</span>` : children;
    }
    case 'bgHighlight': {
      const children = renderInlines(node.children, context);
      const color = sanitizeHexColor(node.color);
      return color ? `<span class="acv-bg" style="background:${color}">${children}</span>` : children;
    }
    case 'htmlComment':
      return '';
    default:
      return '';
  }
}

function renderInlines(nodes: ResumeInlineNode[], context: RenderContext): string {
  return (nodes ?? []).map((node) => renderInline(node, context)).join('');
}

function renderAlignTable(
  block: Extract<ResumeBlockNode, { type: 'table' }>,
  context: RenderContext,
): string {
  const alignAt = (index: number): TableAlign => {
    const value = block.align?.[index];
    return value === 'left' || value === 'right' || value === 'center' ? value : null;
  };

  const renderCell = (
    tag: 'th' | 'td',
    children: ResumeInlineNode[],
    index: number,
  ): string => {
    const align = alignAt(index);
    const style = align ? ` style="text-align:${align}"` : '';
    return `<${tag}${style}>${renderInlines(children, context)}</${tag}>`;
  };

  const headerCells = (block.header ?? [])
    .map((cell, index) => renderCell('th', cell, index))
    .join('');
  const bodyRows = (block.rows ?? [])
    .map(
      (row) =>
        `<tr>${(row ?? []).map((cell, index) => renderCell('td', cell, index)).join('')}</tr>`,
    )
    .join('');

  return `<table class="acv-table"><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;
}

function renderBlock(block: ResumeBlockNode, context: RenderContext): string {
  switch (block.type) {
    case 'heading': {
      const depth = block.depth === 1 || block.depth === 2 || block.depth === 3 ? block.depth : 3;
      return `<h${depth}>${renderInlines(block.children, context)}</h${depth}>`;
    }
    case 'paragraph':
      return `<p>${renderInlines(block.children, context)}</p>`;
    case 'bulletList': {
      const items = block.items ?? [];
      if (items.length === 0) return '';
      return `<ul>${items.map((item) => `<li>${renderInlines(item, context)}</li>`).join('')}</ul>`;
    }
    case 'orderedList': {
      const items = block.items ?? [];
      if (items.length === 0) return '';
      const start = Number.isFinite(block.start) ? Math.trunc(block.start) : 1;
      const startAttr = start !== 1 ? ` start="${start}"` : '';
      return `<ol${startAttr}>${items.map((item) => `<li>${renderInlines(item, context)}</li>`).join('')}</ol>`;
    }
    case 'table':
      return renderAlignTable(block, context);
    case 'thematicBreak':
      return '<hr class="acv-divider" />';
    case 'multiColumn': {
      const columns = block.columns ?? [];
      return `<div class="acv-cols">${columns
        .map((column) => `<div class="acv-col">${renderInlines(column, context)}</div>`)
        .join('')}</div>`;
    }
    case 'htmlComment':
      return '';
    default:
      return '';
  }
}

function renderBlocks(blocks: ResumeBlockNode[], context: RenderContext): string {
  return blocks
    .map((block) => renderBlock(block, context))
    .filter((html) => html.length > 0)
    .join('\n');
}

function renderSections(doc: ResumeDocument, context: RenderContext): string {
  return groupAstBySection(doc)
    .map((group) => {
      if (group.id === 'header') {
        const body = renderBlocks(group.blocks, context);
        return `<section class="acv-section" data-section-id="header"><div class="acv-section-body">${body}</div></section>`;
      }

      const heading = group.heading
        ? renderInlines(group.heading.children, context)
        : '';
      const body = renderBlocks(group.blocks, context);
      return `<section class="acv-section" data-section-id="${escapeAttr(group.id)}"><h2 class="acv-section-title">${heading}</h2><div class="acv-section-body">${body}</div></section>`;
    })
    .join('\n');
}

function sanitizeOverlayShape(value: unknown, fallback: OverlayShape): OverlayShape {
  return typeof value === 'string' && OVERLAY_SHAPES.has(value)
    ? (value as OverlayShape)
    : fallback;
}

function formatMm(value: unknown): string {
  return `${typeof value === 'number' && Number.isFinite(value) ? value : 0}mm`;
}

function renderOverlay(
  config: OverlayConfig | undefined,
  kind: 'avatar' | 'badge',
  alt: string,
  defaultShape: OverlayShape,
  resolveAssetUrl?: (src: string) => string,
): string {
  if (!config || config.visible !== true || typeof config.src !== 'string' || !config.src.trim()) {
    return '';
  }

  const rawSrc = sanitizeAssetSource(config.src);
  if (!rawSrc) return '';

  let resolvedSrc: unknown = rawSrc;
  if (resolveAssetUrl) {
    try {
      resolvedSrc = resolveAssetUrl(rawSrc);
    } catch {
      return '';
    }
  }

  const safeSrc = sanitizeAssetSource(resolvedSrc);
  if (!safeSrc) return '';

  const shape = sanitizeOverlayShape(config.shape, defaultShape);
  const className = kind === 'avatar' ? 'acv-overlay-avatar' : 'acv-overlay-badge';
  const dataOverlay = kind === 'avatar' ? 'avatar' : 'badge';

  return (
    `<div class="${className} acv-overlay-shape-${shape}" data-overlay="${dataOverlay}" data-shape="${shape}" ` +
    `style="left:${formatMm(config.x)};top:${formatMm(config.y)};width:${formatMm(config.width)};height:${formatMm(config.height)}">` +
    `<img src="${escapeAttr(safeSrc)}" alt="${escapeAttr(alt)}" /></div>`
  );
}

function inlinePlainText(nodes: ResumeInlineNode[]): string {
  return (nodes ?? [])
    .map((node) => {
      switch (node.type) {
        case 'text':
        case 'inlineCode':
          return node.value;
        case 'iconToken':
        case 'htmlComment':
          return '';
        case 'bold':
        case 'italic':
        case 'link':
        case 'colorText':
        case 'bgHighlight':
          return inlinePlainText(node.children);
        default:
          return '';
      }
    })
    .join('');
}

function extractDocumentTitle(doc: ResumeDocument): string {
  for (const block of doc.ast ?? []) {
    if (block.type !== 'heading') continue;
    const title = inlinePlainText(block.children).replace(/\s+/g, ' ').trim();
    if (title) return title;
  }
  return 'AgentCV Resume';
}

function buildFullDocumentHtml(html: string, css: string, title: string): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    `  <title>${escapeHtml(title)}</title>`,
    '  <style>',
    'html, body { margin: 0; padding: 0; }',
    css,
    '  </style>',
    '</head>',
    '<body>',
    html,
    '</body>',
    '</html>',
  ].join('\n');
}

function buildStyleVars(
  style: ResumeStyle,
  defaultThemeColor: string,
): string {
  const themeColor = sanitizeCssColor(style.themeColor, defaultThemeColor);
  const textColor = sanitizeCssColor(style.textColor, DEFAULT_STYLE.textColor);
  const fontFamily = sanitizeFontFamily(style.fontFamily, DEFAULT_STYLE.fontFamily);
  const fontSize = sanitizeNumber(style.fontSize, DEFAULT_STYLE.fontSize);
  const lineHeight = sanitizeNumber(style.lineHeight, DEFAULT_STYLE.lineHeight);
  const marginX = sanitizeNumber(style.marginX, DEFAULT_STYLE.marginX);
  const marginY = sanitizeNumber(style.marginY, DEFAULT_STYLE.marginY);
  const sectionGap = sanitizeNumber(style.sectionGap, DEFAULT_STYLE.sectionGap);
  const iconScale = clampIconScale(style.iconScale, DEFAULT_STYLE.iconScale);

  return [
    `--acv-theme:${themeColor}`,
    `--acv-text:${textColor}`,
    `--acv-font:${fontFamily}`,
    `--acv-font-size:${fontSize}px`,
    `--acv-line-height:${lineHeight}`,
    `--acv-margin-x:${marginX}mm`,
    `--acv-margin-y:${marginY}mm`,
    `--acv-section-gap:${sectionGap}px`,
    `--acv-icon-size:${iconScale}em`,
  ].join(';');
}

export function renderResumeHtml(
  doc: ResumeDocument,
  opts: RenderResumeOptions = {},
): RenderResumeOutput {
  const options = opts ?? {};
  const templateId =
    typeof doc.frontmatter?.template === 'string' ? doc.frontmatter.template : 'agent-engineer';
  const template = getTemplate(templateId);
  const style: ResumeStyle = {
    ...DEFAULT_STYLE,
    ...(doc.frontmatter?.style ?? {}),
  };
  const context: RenderContext = {
    icons: options.icons,
    iconColorMode: options.iconColorMode === 'monochrome' ? 'monochrome' : 'brand',
  };

  const styleVars = buildStyleVars(style, template.defaultThemeColor);
  const sectionsHtml = renderSections(doc, context);
  const overlays = [
    renderOverlay(
      doc.frontmatter?.avatar,
      'avatar',
      '证件照',
      'rect',
      options.resolveAssetUrl,
    ),
    renderOverlay(
      doc.frontmatter?.schoolBadge,
      'badge',
      '校徽',
      'strip',
      options.resolveAssetUrl,
    ),
  ]
    .filter((overlay) => overlay.length > 0)
    .join('\n');
  const inner = [sectionsHtml, overlays].filter((part) => part.length > 0).join('\n');

  const html = `<article class="acv-page" data-template="${escapeAttr(template.id)}" data-justify="${style.justify ? 'true' : 'false'}" style="${escapeAttr(styleVars)}">${inner ? `\n${inner}\n` : ''}</article>`;
  const customCss = sanitizeCustomCss(style.customCss);
  const css = customCss ? `${template.css}\n\n${customCss}` : template.css;

  const output: RenderResumeOutput = { html, css };
  if (options.standalone === true) {
    output.fullDocumentHtml = buildFullDocumentHtml(html, css, extractDocumentTitle(doc));
  }
  return output;
}
