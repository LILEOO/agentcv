import { builtinIcons } from './builtin.js';
import { normalizeIconSlug, parseImageDataUri, sanitizeAliases } from './custom-loader.js';
import { sanitizeSvg } from './sanitize.js';
import type {
  IconColorMode,
  IconEntry,
  IconRegistry,
  RenderInlineIconOptions,
  SearchIconsOptions,
} from './types.js';

const SVG_SPAN_STYLE =
  'display:inline-flex;align-items:center;justify-content:center;width:var(--acv-icon-size,1.25em);height:var(--acv-icon-size,1.25em);vertical-align:-0.2em;line-height:1;flex-shrink:0';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeSearchText(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase();
}

function compactSearchText(value: string): string {
  return value.replace(/[\s._-]+/g, '');
}

function scoreField(field: string, query: string, compactQuery: string, weight: number): number {
  const normalizedField = normalizeSearchText(field);
  if (!normalizedField) return 0;

  if (normalizedField === query) return 100 * weight;
  if (normalizedField.startsWith(query)) return 75 * weight;
  if (normalizedField.includes(query)) return 40 * weight;

  const compactField = compactSearchText(normalizedField);
  if (compactField === compactQuery) return 65 * weight;
  if (compactField.startsWith(compactQuery)) return 50 * weight;
  if (compactField.includes(compactQuery)) return 25 * weight;

  return 0;
}

function scoreEntry(entry: IconEntry, query: string, compactQuery: string): number {
  let score = scoreField(entry.slug, query, compactQuery, 1.2);
  score = Math.max(score, scoreField(entry.name, query, compactQuery, 1));

  for (const alias of entry.aliases) {
    score = Math.max(score, scoreField(alias, query, compactQuery, 0.95));
  }

  return score;
}

function normalizeBrandHex(brandHex?: string): string | null {
  if (!brandHex) return null;
  const normalized = brandHex.trim().replace(/^#/, '');
  return /^[0-9a-f]{3,8}$/i.test(normalized) ? `#${normalized}` : null;
}

function resolveColor(entry: IconEntry, colorMode: IconColorMode): string | null {
  if (colorMode === 'monochrome') return 'currentColor';
  return normalizeBrandHex(entry.brandHex);
}

function findTagEnd(input: string, start: number): number {
  let quote: string | null = null;

  for (let index = start; index < input.length; index += 1) {
    const char = input[index];
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (char === '>') {
      return index;
    }
  }

  return -1;
}

function removeAttribute(tag: string, name: string): string {
  return tag.replace(new RegExp(`\\s+${name}="[^"]*"`, 'gi'), '');
}

function getAttribute(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\s+${name}="([^"]*)"`, 'i').exec(tag);
  return match?.[1];
}

function setAttribute(tag: string, name: string, value: string): string {
  const withoutAttribute = removeAttribute(tag, name);
  const closing = withoutAttribute.endsWith('/>') ? '/>' : '>';
  return `${withoutAttribute.slice(0, -closing.length)} ${name}="${value}"${closing}`;
}

function rewriteTagColors(tag: string, color: string): string {
  return tag.replace(
    /(\s)(fill|stroke)="([^"]*)"/gi,
    (match, whitespace: string, attribute: string, value: string) => {
      const lower = value.trim().toLowerCase();
      if (
        lower === 'none' ||
        lower === 'transparent' ||
        lower === 'inherit' ||
        lower.startsWith('url(')
      ) {
        return match;
      }
      return `${whitespace}${attribute}="${color}"`;
    },
  );
}

function rewriteChildColors(markup: string, color: string): string {
  let result = '';
  let index = 0;

  while (index < markup.length) {
    const tagStart = markup.indexOf('<', index);
    if (tagStart === -1) {
      result += markup.slice(index);
      break;
    }

    result += markup.slice(index, tagStart);

    if (markup.startsWith('<!--', tagStart)) {
      const commentEnd = markup.indexOf('-->', tagStart + 4);
      if (commentEnd === -1) {
        result += markup.slice(tagStart);
        break;
      }
      result += markup.slice(tagStart, commentEnd + 3);
      index = commentEnd + 3;
      continue;
    }

    const tagEnd = findTagEnd(markup, tagStart);
    if (tagEnd === -1) {
      result += markup.slice(tagStart);
      break;
    }

    result += rewriteTagColors(markup.slice(tagStart, tagEnd + 1), color);
    index = tagEnd + 1;
  }

  return result;
}

function renderSvgIcon(entry: IconEntry, colorMode: IconColorMode): string | null {
  const sanitized = sanitizeSvg(entry.content);
  if (!sanitized.ok) return null;

  const rootEnd = findTagEnd(sanitized.svg, 0);
  if (rootEnd === -1) return null;

  let rootTag = sanitized.svg.slice(0, rootEnd + 1);
  let childMarkup = sanitized.svg.slice(rootEnd + 1);

  const originalFill = getAttribute(rootTag, 'fill');
  const originalStroke = getAttribute(rootTag, 'stroke');
  const isStrokeIcon = originalFill?.toLowerCase() === 'none';
  const color = resolveColor(entry, colorMode);

  rootTag = setAttribute(rootTag, 'width', '100%');
  rootTag = setAttribute(rootTag, 'height', '100%');

  if (color !== null) {
    if (isStrokeIcon) {
      rootTag = setAttribute(rootTag, 'fill', 'none');
      rootTag = setAttribute(rootTag, 'stroke', color);
    } else {
      rootTag = setAttribute(rootTag, 'fill', color);
      if (originalStroke !== undefined) {
        rootTag = setAttribute(rootTag, 'stroke', color);
      }
    }
    childMarkup = rewriteChildColors(childMarkup, color);
  }

  return (
    `<span class="acv-icon" data-icon="${escapeHtml(entry.slug)}" style="${SVG_SPAN_STYLE}">` +
    `${rootTag}${childMarkup}</span>`
  );
}

function renderMissingIcon(slug: string): string {
  const escaped = escapeHtml(slug);
  return `<span class="acv-icon-missing" data-icon="${escaped}">${escaped}</span>`;
}

export function createIconRegistry(customEntries: IconEntry[] = []): IconRegistry {
  const entries = new Map<string, IconEntry>();
  const renderCache = new Map<string, string>();

  function register(entry: IconEntry): void {
    if (!entry || typeof entry !== 'object') return;

    const slug = normalizeIconSlug(typeof entry.slug === 'string' ? entry.slug : '');
    if (!slug) return;

    let content = typeof entry.content === 'string' ? entry.content : '';

    if (entry.format === 'svg') {
      const sanitized = sanitizeSvg(content);
      if (!sanitized.ok) return;
      content = sanitized.svg;
    } else if (entry.format === 'image') {
      const parsed = parseImageDataUri(content);
      if (!parsed) return;
      content = `data:${parsed.mime};base64,${parsed.data}`;
    } else {
      return;
    }

    const name =
      typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : slug;

    const normalizedEntry: IconEntry = {
      ...entry,
      slug,
      name,
      aliases: sanitizeAliases(entry.aliases),
      content,
    };

    if (normalizedEntry.brandHex !== undefined) {
      const brandHex = String(normalizedEntry.brandHex).trim();
      if (brandHex) normalizedEntry.brandHex = brandHex;
      else delete normalizedEntry.brandHex;
    }

    entries.set(slug, normalizedEntry);
    renderCache.clear();
  }

  for (const entry of builtinIcons) register(entry);
  for (const entry of customEntries) register(entry);

  function get(slug: string): IconEntry | undefined {
    const key = normalizeIconSlug(typeof slug === 'string' ? slug : '');
    return key ? entries.get(key) : undefined;
  }

  function list(category?: IconEntry['category']): IconEntry[] {
    const all = Array.from(entries.values());
    return category ? all.filter((entry) => entry.category === category) : all;
  }

  function search(query: string, opts: SearchIconsOptions = {}): IconEntry[] {
    const limit = opts.limit;
    if (typeof limit === 'number' && limit <= 0) return [];

    const candidates = list(opts.category);
    const normalizedQuery = normalizeSearchText(typeof query === 'string' ? query : '');

    if (!normalizedQuery) {
      return limit === undefined ? candidates : candidates.slice(0, limit);
    }

    const compactQuery = compactSearchText(normalizedQuery);
    const scored: Array<{ entry: IconEntry; score: number; index: number }> = [];

    candidates.forEach((entry, index) => {
      const score = scoreEntry(entry, normalizedQuery, compactQuery);
      if (score > 0) scored.push({ entry, score, index });
    });

    scored.sort((left, right) => right.score - left.score || left.index - right.index);
    const results = scored.map((item) => item.entry);
    return limit === undefined ? results : results.slice(0, limit);
  }

  function renderInlineHtml(
    slug: string,
    opts: RenderInlineIconOptions = {},
  ): string {
    const rawSlug = slug == null ? '' : String(slug);
    const entry = get(rawSlug);
    if (!entry) return renderMissingIcon(rawSlug);

    const colorMode: IconColorMode =
      opts?.colorMode === 'monochrome' ? 'monochrome' : 'brand';
    const cacheKey = `${entry.slug}:${colorMode}`;
    const cached = renderCache.get(cacheKey);
    if (cached !== undefined) return cached;

    let html: string;

    if (entry.format === 'image') {
      const parsed = parseImageDataUri(entry.content);
      html = parsed
        ? `<img class="acv-icon-img" data-icon="${escapeHtml(entry.slug)}" src="${escapeHtml(entry.content)}" alt="${escapeHtml(entry.name)}" />`
        : renderMissingIcon(rawSlug);
    } else {
      html = renderSvgIcon(entry, colorMode) ?? renderMissingIcon(rawSlug);
    }

    renderCache.set(cacheKey, html);
    return html;
  }

  return { get, search, list, register, renderInlineHtml };
}
