import { unified } from 'unified';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { parseDocument } from 'yaml';
import { locateFrontmatter } from './frontmatter.js';
import {
  clampIconScale,
  DEFAULT_STYLE,
  type BgHighlightNode,
  type ColorTextNode,
  type DiagnosticWarning,
  type HeadingNode,
  type IconTokenNode,
  type ResumeBlockNode,
  type ResumeDocument,
  type ResumeFrontmatter,
  type ResumeInlineNode,
  type ResumeSection,
  type ResumeStyle,
  type SectionSpan,
  type TableAlign,
  type TableNode,
} from './types.js';

const markdownParser = unified().use(remarkParse).use(remarkGfm);
const HEX_COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

interface MdastPoint {
  line: number;
  column?: number;
  offset?: number;
}

interface MdastPosition {
  start?: MdastPoint;
  end?: MdastPoint;
}

interface MdastNode {
  type: string;
  value?: string;
  depth?: number;
  ordered?: boolean | null;
  start?: number | null;
  align?: Array<string | null>;
  url?: string;
  title?: string | null;
  alt?: string | null;
  children?: MdastNode[];
  position?: MdastPosition;
}

interface ParseContext {
  diagnostics: DiagnosticWarning[];
  lineOffset: number;
}

interface InlineEntry {
  node: ResumeInlineNode;
  position?: MdastPosition;
}

interface BodyLine {
  text: string;
  start: number;
  end: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function countNewlines(value: string): number {
  let count = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (value[index] === '\n') {
      count += 1;
    }
  }
  return count;
}

function parseFrontmatter(
  raw: string,
  diagnostics: DiagnosticWarning[],
): { frontmatter: ResumeFrontmatter; bodyStart: number } {
  const block = locateFrontmatter(raw);
  let data: Record<string, unknown> = {};

  if (block) {
    try {
      const doc = parseDocument(block.yamlText);
      if (doc.errors.length > 0) {
        diagnostics.push({
          code: 'INVALID_FRONTMATTER',
          message: doc.errors[0]?.message ?? 'Invalid YAML frontmatter',
          line: 1,
        });
      } else {
        const parsed = doc.toJS() as unknown;
        if (isRecord(parsed)) {
          data = parsed;
        }
      }
    } catch (error) {
      diagnostics.push({
        code: 'INVALID_FRONTMATTER',
        message: error instanceof Error ? error.message : 'Invalid YAML frontmatter',
        line: 1,
      });
    }
  }

  const styleOverride = isRecord(data.style) ? data.style : {};
  const frontmatter: ResumeFrontmatter = {
    ...data,
    schemaVersion: typeof data.schemaVersion === 'number' ? data.schemaVersion : 1,
    template: typeof data.template === 'string' ? data.template : 'agent-engineer',
    style: {
      ...DEFAULT_STYLE,
      ...styleOverride,
      iconScale: clampIconScale(styleOverride.iconScale, DEFAULT_STYLE.iconScale),
    } as ResumeStyle,
  };

  return {
    frontmatter,
    bodyStart: block?.afterClosing ?? 0,
  };
}

function computeStructuralBlockedLines(lines: string[]): boolean[] {
  const blocked = new Array<boolean>(lines.length).fill(false);
  let fenceChar: '`' | '~' | null = null;
  let fenceLength = 0;
  let inHtmlComment = false;

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    const trimmed = line.trimStart();

    if (fenceChar) {
      blocked[index] = true;
      const closing = trimmed.match(/^(`{3,}|~{3,})[ \t]*$/);
      if (
        closing &&
        closing[1]?.[0] === fenceChar &&
        closing[1].length >= fenceLength
      ) {
        fenceChar = null;
        fenceLength = 0;
      }
      continue;
    }

    if (inHtmlComment) {
      blocked[index] = true;
      if (line.includes('-->')) {
        inHtmlComment = false;
      }
      continue;
    }

    const fenceOpening = trimmed.match(/^(`{3,}|~{3,})/);
    if (fenceOpening?.[1]) {
      blocked[index] = true;
      fenceChar = fenceOpening[1][0] as '`' | '~';
      fenceLength = fenceOpening[1].length;
      continue;
    }

    if (trimmed.startsWith('<!--')) {
      blocked[index] = true;
      if (!line.includes('-->')) {
        inHtmlComment = true;
      }
    }
  }

  return blocked;
}

export function cleanSectionTitle(rawTitle: string): string {
  return rawTitle
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/[ \t]+#+[ \t]*$/, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!c\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!bg\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/(^|[^a-zA-Z0-9_-])icon:[a-zA-Z0-9_-]+/g, '$1')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function createSectionId(
  title: string,
  usedIds: Set<string>,
  fallbackIndex: number,
): string {
  const cleanTitle = cleanSectionTitle(title) || `section-${fallbackIndex}`;
  const slug = cleanTitle.toLowerCase().replace(/\s+/g, '-');
  const baseId = `sec-${slug}`;
  let candidate = baseId;
  let suffix = 2;

  while (usedIds.has(candidate)) {
    candidate = `${baseId}-${suffix}`;
    suffix += 1;
  }

  usedIds.add(candidate);
  return candidate;
}

function getBodyLines(body: string, baseOffset: number): BodyLine[] {
  const lines: BodyLine[] = [];
  let cursor = 0;

  while (cursor < body.length) {
    const newlineIndex = body.indexOf('\n', cursor);
    const end = newlineIndex === -1 ? body.length : newlineIndex + 1;
    let contentEnd = newlineIndex === -1 ? body.length : newlineIndex;
    if (contentEnd > cursor && body[contentEnd - 1] === '\r') {
      contentEnd -= 1;
    }

    lines.push({
      text: body.slice(cursor, contentEnd),
      start: baseOffset + cursor,
      end: baseOffset + end,
    });
    cursor = end;
  }

  return lines;
}

function buildSections(
  raw: string,
  bodyStart: number,
): { sections: ResumeSection[]; sectionSpans: Record<string, SectionSpan> } {
  const body = raw.slice(bodyStart);
  const lines = getBodyLines(body, bodyStart);
  const blocked = computeStructuralBlockedLines(lines.map((line) => line.text));
  const headings: Array<{ index: number; start: number; rawTitle: string }> = [];

  for (let index = 0; index < lines.length; index += 1) {
    if (blocked[index]) {
      continue;
    }
    const match = (lines[index]?.text ?? '').match(/^[ \t]{0,3}##[ \t]+(.+)$/);
    if (match?.[1] !== undefined) {
      headings.push({
        index,
        start: lines[index]?.start ?? bodyStart,
        rawTitle: match[1],
      });
    }
  }

  const sections: ResumeSection[] = [];
  const headerEnd = headings[0]?.start ?? raw.length;
  sections.push({
    id: 'header',
    title: '个人信息',
    headingMarkdown: '',
    bodyMarkdown: raw.slice(bodyStart, headerEnd),
    index: 0,
    span: { start: bodyStart, end: headerEnd },
  });

  const usedIds = new Set<string>(['header']);
  for (let headingIndex = 0; headingIndex < headings.length; headingIndex += 1) {
    const heading = headings[headingIndex];
    if (!heading) {
      continue;
    }
    const identifier = createSectionId(
      cleanSectionTitle(heading.rawTitle),
      usedIds,
      headingIndex + 1,
    );
    const title = cleanSectionTitle(heading.rawTitle) || identifier;
    const line = lines[heading.index];
    const bodyOffset = line?.end ?? heading.start;
    const end = headings[headingIndex + 1]?.start ?? raw.length;

    sections.push({
      id: identifier,
      title,
      headingMarkdown: line?.text ?? '',
      bodyMarkdown: raw.slice(bodyOffset, end),
      index: headingIndex + 1,
      span: { start: heading.start, end },
    });
  }

  const sectionSpans: Record<string, SectionSpan> = {};
  for (const section of sections) {
    sectionSpans[section.id] = { ...section.span };
  }

  return { sections, sectionSpans };
}

function diagnosticLine(position: MdastPosition | undefined, lineOffset: number): number {
  return lineOffset + (position?.start?.line ?? 1);
}

function isValidHexColor(value: string): boolean {
  return HEX_COLOR_PATTERN.test(value);
}

function splitTextWithIcons(value: string): ResumeInlineNode[] {
  const nodes: ResumeInlineNode[] = [];
  const pattern = /(^|[^a-zA-Z0-9_-])icon:([a-zA-Z0-9_-]+)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(value)) !== null) {
    const prefix = match[1] ?? '';
    const slug = match[2] ?? '';
    const tokenStart = match.index + prefix.length;

    if (tokenStart > cursor) {
      nodes.push({ type: 'text', value: value.slice(cursor, tokenStart) });
    }
    nodes.push({ type: 'iconToken', slug });
    cursor = tokenStart + 5 + slug.length;
  }

  if (cursor < value.length) {
    nodes.push({ type: 'text', value: value.slice(cursor) });
  }
  return nodes;
}

function flattenInlineToPlain(nodes: ResumeInlineNode[]): ResumeInlineNode[] {
  const flattened: ResumeInlineNode[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        flattened.push(node);
        break;
      case 'inlineCode':
        flattened.push({ type: 'text', value: node.value });
        break;
      case 'iconToken':
        flattened.push(node);
        break;
      case 'htmlComment':
        flattened.push(node);
        break;
      case 'bold':
      case 'italic':
      case 'link':
      case 'colorText':
      case 'bgHighlight':
        flattened.push(...flattenInlineToPlain(node.children));
        break;
    }
  }

  return flattened;
}

function mergeTextEntries(entries: InlineEntry[]): InlineEntry[] {
  const merged: InlineEntry[] = [];

  for (const entry of entries) {
    const previous = merged[merged.length - 1];
    if (
      previous?.node.type === 'text' &&
      entry.node.type === 'text' &&
      previous.node.value.length > 0 &&
      entry.node.value.length > 0
    ) {
      previous.node = {
        type: 'text',
        value: previous.node.value + entry.node.value,
      };
    } else if (entry.node.type !== 'text' || entry.node.value.length > 0) {
      merged.push(entry);
    }
  }

  return merged;
}

function transformColorSyntax(
  entries: InlineEntry[],
  context: ParseContext,
): InlineEntry[] {
  const transformed: InlineEntry[] = [];

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) {
      continue;
    }
    const node = entry.node;
    const next = entries[index + 1];
    const marker =
      node.type === 'text' && node.value.endsWith('!bg')
        ? '!bg'
        : node.type === 'text' && node.value.endsWith('!c')
          ? '!c'
          : null;

    if (marker && next?.node.type === 'link') {
      const remainingText = (node as { value: string }).value.slice(0, -marker.length);
      if (remainingText.length > 0) {
        transformed.push({
          node: { type: 'text', value: remainingText },
          position: entry.position,
        });
      }

      const link = next.node;
      if (isValidHexColor(link.url)) {
        const colored: ColorTextNode | BgHighlightNode = {
          type: marker === '!c' ? 'colorText' : 'bgHighlight',
          color: link.url,
          children: link.children,
        };
        transformed.push({ node: colored, position: next.position });
      } else {
        context.diagnostics.push({
          code: 'INVALID_COLOR',
          message: `Invalid color "${link.url}" for ${marker}; expected #RGB or #RRGGBB`,
          line: diagnosticLine(next.position, context.lineOffset),
        });
        for (const plainNode of flattenInlineToPlain(link.children)) {
          transformed.push({ node: plainNode, position: next.position });
        }
      }

      index += 1;
      continue;
    }

    transformed.push(entry);
  }

  return transformed;
}

function mapInlineChildren(nodes: MdastNode[], context: ParseContext): ResumeInlineNode[] {
  const entries = nodes.flatMap((node) => mapMdastInlineNode(node, context));
  return mergeTextEntries(transformColorSyntax(entries, context)).map((entry) => entry.node);
}

function mapMdastInlineNode(node: MdastNode, context: ParseContext): InlineEntry[] {
  switch (node.type) {
    case 'text':
      return splitTextWithIcons(node.value ?? '').map((value) => ({
        node: value,
        position: node.position,
      }));
    case 'strong':
      return [
        {
          node: {
            type: 'bold',
            children: mapInlineChildren(node.children ?? [], context),
          },
          position: node.position,
        },
      ];
    case 'emphasis':
      return [
        {
          node: {
            type: 'italic',
            children: mapInlineChildren(node.children ?? [], context),
          },
          position: node.position,
        },
      ];
    case 'inlineCode':
      return [
        {
          node: { type: 'inlineCode', value: node.value ?? '' },
          position: node.position,
        },
      ];
    case 'link': {
      const link = {
        type: 'link' as const,
        url: node.url ?? '',
        children: mapInlineChildren(node.children ?? [], context),
        ...(typeof node.title === 'string' && node.title.length > 0
          ? { title: node.title }
          : {}),
      };
      return [{ node: link, position: node.position }];
    }
    case 'break':
      return [
        {
          node: { type: 'text', value: '\n' },
          position: node.position,
        },
      ];
    case 'html': {
      const value = node.value ?? '';
      if (/^\s*<!--[\s\S]*-->\s*$/.test(value)) {
        return [{ node: { type: 'htmlComment', value }, position: node.position }];
      }
      return splitTextWithIcons(value).map((inline) => ({
        node: inline,
        position: node.position,
      }));
    }
    case 'image':
      return [
        {
          node: { type: 'text', value: node.alt ?? '' },
          position: node.position,
        },
      ];
    default: {
      if (node.children) {
        return node.children.flatMap((child) => mapMdastInlineNode(child, context));
      }
      return splitTextWithIcons(node.value ?? '').map((value) => ({
        node: value,
        position: node.position,
      }));
    }
  }
}

function mapListItemToInline(node: MdastNode, context: ParseContext): ResumeInlineNode[] {
  const nodes: ResumeInlineNode[] = [];

  for (const child of node.children ?? []) {
    const inline = blockNodeToInline(child, context);
    if (inline.length === 0) {
      continue;
    }
    if (nodes.length > 0) {
      nodes.push({ type: 'text', value: '\n' });
    }
    nodes.push(...inline);
  }

  return nodes;
}

function blockNodeToInline(node: MdastNode, context: ParseContext): ResumeInlineNode[] {
  switch (node.type) {
    case 'paragraph':
    case 'heading':
    case 'tableCell':
      return mapInlineChildren(node.children ?? [], context);
    case 'code':
      return node.value
        ? [{ type: 'inlineCode', value: node.value }]
        : [];
    case 'html': {
      const value = node.value ?? '';
      if (/^\s*<!--[\s\S]*-->\s*$/.test(value)) {
        return [{ type: 'htmlComment', value }];
      }
      return splitTextWithIcons(value);
    }
    case 'list':
      return (node.children ?? []).flatMap((item) => mapListItemToInline(item, context));
    default:
      if (node.children) {
        return node.children.flatMap((child) => blockNodeToInline(child, context));
      }
      return splitTextWithIcons(node.value ?? '');
  }
}

function mapTableNode(node: MdastNode, context: ParseContext): TableNode {
  const mdastRows = node.children ?? [];
  const headerRow = mdastRows[0];
  const header = (headerRow?.children ?? []).map((cell) =>
    mapInlineChildren(cell.children ?? [], context),
  );
  const rows = mdastRows.slice(1).map((row) =>
    (row.children ?? []).map((cell) => mapInlineChildren(cell.children ?? [], context)),
  );
  const align: TableAlign[] = header.map((_, index) => {
    const value = node.align?.[index];
    return value === 'left' || value === 'right' || value === 'center'
      ? value
      : null;
  });
  return { type: 'table', align, header, rows };
}

function mapBlockNode(node: MdastNode, context: ParseContext): ResumeBlockNode[] {
  switch (node.type) {
    case 'heading': {
      const depth = node.depth === 1 ? 1 : node.depth === 2 ? 2 : 3;
      const heading: HeadingNode = {
        type: 'heading',
        depth,
        children: mapInlineChildren(node.children ?? [], context),
      };
      return [heading];
    }
    case 'paragraph':
      return [
        {
          type: 'paragraph',
          children: mapInlineChildren(node.children ?? [], context),
        },
      ];
    case 'list': {
      const items = (node.children ?? []).map((item) =>
        mapListItemToInline(item, context),
      );
      if (node.ordered) {
        return [
          {
            type: 'orderedList',
            start: typeof node.start === 'number' ? node.start : 1,
            items,
          },
        ];
      }
      return [{ type: 'bulletList', items }];
    }
    case 'table':
      return [mapTableNode(node, context)];
    case 'thematicBreak':
      return [{ type: 'thematicBreak' }];
    case 'html': {
      const value = node.value ?? '';
      if (/^\s*<!--[\s\S]*-->\s*$/.test(value)) {
        return [{ type: 'htmlComment', value }];
      }
      return value.trim().length > 0
        ? [{ type: 'paragraph', children: splitTextWithIcons(value) }]
        : [];
    }
    case 'blockquote':
      return (node.children ?? []).flatMap((child) => mapBlockNode(child, context));
    case 'code':
      return node.value
        ? [
            {
              type: 'paragraph',
              children: [{ type: 'inlineCode', value: node.value }],
            },
          ]
        : [];
    case 'definition':
      return [];
    default:
      if (node.children) {
        return node.children.flatMap((child) => mapBlockNode(child, context));
      }
      return node.value
        ? [{ type: 'paragraph', children: splitTextWithIcons(node.value) }]
        : [];
  }
}

function parseStandardBlocks(segment: string, context: ParseContext): ResumeBlockNode[] {
  if (segment.trim().length === 0) {
    return [];
  }
  const root = markdownParser.parse(segment) as unknown as MdastNode;
  return (root.children ?? []).flatMap((node) => mapBlockNode(node, context));
}

function parseColumnInline(
  lines: string[],
  start: number,
  end: number,
  lineOffset: number,
  diagnostics: DiagnosticWarning[],
): ResumeInlineNode[] {
  let from = start;
  let to = end;

  while (from < to && (lines[from] ?? '').trim().length === 0) {
    from += 1;
  }
  while (to > from && (lines[to - 1] ?? '').trim().length === 0) {
    to -= 1;
  }
  if (from >= to) {
    return [];
  }

  const source = lines.slice(from, to).join('\n');
  const root = markdownParser.parse(source) as unknown as MdastNode;
  const context: ParseContext = {
    diagnostics,
    lineOffset: lineOffset + from,
  };
  const nodes: ResumeInlineNode[] = [];

  for (const child of root.children ?? []) {
    const inline = blockNodeToInline(child, context);
    if (inline.length === 0) {
      continue;
    }
    if (nodes.length > 0) {
      nodes.push({ type: 'text', value: '\n' });
    }
    nodes.push(...inline);
  }

  return nodes;
}

function parseExtendedBlocks(
  body: string,
  diagnostics: DiagnosticWarning[],
  frontmatterLineCount: number,
): ResumeBlockNode[] {
  const lines = body.split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  const blocked = computeStructuralBlockedLines(lines);
  const blocks: ResumeBlockNode[] = [];
  let segmentStart = 0;
  let index = 0;

  const flushStandardSegment = (end: number): void => {
    if (segmentStart >= end) {
      return;
    }
    const segment = lines.slice(segmentStart, end).join('\n');
    blocks.push(
      ...parseStandardBlocks(segment, {
        diagnostics,
        lineOffset: frontmatterLineCount + segmentStart,
      }),
    );
  };

  while (index < lines.length) {
    const line = (lines[index] ?? '').trim();
    if (blocked[index] || line !== '::: start') {
      index += 1;
      continue;
    }

    let endIndex = -1;
    for (let candidate = index + 1; candidate < lines.length; candidate += 1) {
      if (!blocked[candidate] && (lines[candidate] ?? '').trim() === '::: end') {
        endIndex = candidate;
        break;
      }
    }

    if (endIndex === -1) {
      diagnostics.push({
        code: 'UNCLOSED_MULTICOLUMN',
        message: 'Unclosed ::: start multi-column block; parsing remaining lines as paragraphs',
        line: frontmatterLineCount + index + 1,
      });
      flushStandardSegment(lines.length);
      segmentStart = lines.length;
      index = lines.length;
      break;
    }

    flushStandardSegment(index);
    const columns: ResumeInlineNode[][] = [];
    let columnStart = index + 1;

    for (let candidate = index + 1; candidate < endIndex; candidate += 1) {
      if (!blocked[candidate] && (lines[candidate] ?? '').trim() === ':::') {
        columns.push(
          parseColumnInline(
            lines,
            columnStart,
            candidate,
            frontmatterLineCount,
            diagnostics,
          ),
        );
        columnStart = candidate + 1;
      }
    }
    columns.push(
      parseColumnInline(
        lines,
        columnStart,
        endIndex,
        frontmatterLineCount,
        diagnostics,
      ),
    );

    blocks.push({ type: 'multiColumn', columns });
    index = endIndex + 1;
    segmentStart = index;
  }

  if (segmentStart < lines.length) {
    flushStandardSegment(lines.length);
  }

  return blocks;
}

export function parseResumeMarkdown(raw: string): ResumeDocument {
  const diagnostics: DiagnosticWarning[] = [];
  const { frontmatter, bodyStart } = parseFrontmatter(raw, diagnostics);
  const bodyMarkdown = raw.slice(bodyStart);
  const frontmatterLineCount = countNewlines(raw.slice(0, bodyStart));
  const ast = parseExtendedBlocks(bodyMarkdown, diagnostics, frontmatterLineCount);
  const { sections, sectionSpans } = buildSections(raw, bodyStart);

  return {
    frontmatter,
    ast,
    bodyMarkdown,
    rawSource: raw,
    sections,
    sectionSpans,
    diagnostics,
  };
}
