import { renderFrontmatterBlock } from './frontmatter.js';
import type {
  ResumeBlockNode,
  ResumeDocument,
  ResumeInlineNode,
  TableAlign,
} from './types.js';

interface InlineSerializeContext {
  inTable?: boolean;
}

function escapeLineStart(markdown: string, inTable: boolean): string {
  return markdown
    .split('\n')
    .map((line) => {
      let escaped = line;
      if (inTable) {
        escaped = escaped.replace(/\|/g, '\\|');
      }
      return escaped
        .replace(/^(\s*)(#{1,6})(?=\s|$)/, '$1\\$2')
        .replace(/^(\s*)([=-]{2,})(?=\s*$)/, '$1\\$2')
        .replace(/^(\s*)([-+])(?=\s|$)/, '$1\\$2')
        .replace(/^(\s*)(\d+)([.)])(?=\s|$)/, '$1$2\\$3');
    })
    .join('\n');
}

function escapeMarkdownText(value: string, inTable = false): string {
  const escaped = value.replace(/([\\`*_[\]<>~])/g, '\\$1');
  return escapeLineStart(escaped, inTable);
}

function wrapInlineCode(value: string, inTable: boolean): string {
  let maxTicks = 0;
  for (const match of value.matchAll(/`+/g)) {
    maxTicks = Math.max(maxTicks, match[0].length);
  }
  const fence = '`'.repeat(maxTicks + 1);
  const content = inTable ? value.replace(/\|/g, '\\|') : value;
  const needsPadding =
    content.startsWith('`') ||
    content.endsWith('`') ||
    (content.startsWith(' ') && content.endsWith(' ') && content.trim().length > 0);
  const padding = needsPadding ? ' ' : '';
  return `${fence}${padding}${content}${padding}${fence}`;
}

function serializeLinkDestination(url: string): string {
  if (/[\s()<>]/.test(url)) {
    return `<${url.replace(/\\/g, '\\\\').replace(/>/g, '\\>')}>`;
  }
  return url;
}

function serializeInlineNodes(
  nodes: ResumeInlineNode[],
  context: InlineSerializeContext = {},
): string {
  return nodes.map((node) => serializeInlineNode(node, context)).join('');
}

function serializeInlineNode(
  node: ResumeInlineNode,
  context: InlineSerializeContext,
): string {
  switch (node.type) {
    case 'text':
      return escapeMarkdownText(node.value, context.inTable);
    case 'bold':
      return `**${serializeInlineNodes(node.children, context)}**`;
    case 'italic':
      return `*${serializeInlineNodes(node.children, context)}*`;
    case 'inlineCode':
      return wrapInlineCode(node.value, Boolean(context.inTable));
    case 'link': {
      const label = serializeInlineNodes(node.children, context);
      const title =
        node.title !== undefined
          ? ` "${node.title.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
          : '';
      return `[${label}](${serializeLinkDestination(node.url)}${title})`;
    }
    case 'iconToken':
      return `icon:${node.slug}`;
    case 'colorText':
      return `!c[${serializeInlineNodes(node.children, context)}](${node.color})`;
    case 'bgHighlight':
      return `!bg[${serializeInlineNodes(node.children, context)}](${node.color})`;
    case 'htmlComment':
      return node.value;
  }
}

function serializeListItem(marker: string, nodes: ResumeInlineNode[]): string {
  const body = serializeInlineNodes(nodes).replace(/\n/g, '\n  ');
  return `${marker}${body.length > 0 ? body : ' '}`;
}

function serializeTableAlign(align: TableAlign): string {
  switch (align) {
    case 'left':
      return ':---';
    case 'right':
      return '---:';
    case 'center':
      return ':---:';
    default:
      return '---';
  }
}

function serializeTable(node: Extract<ResumeBlockNode, { type: 'table' }>): string {
  const headerCells = node.header.map((cell) =>
    serializeInlineNodes(cell, { inTable: true }),
  );
  const columnCount = Math.max(
    headerCells.length,
    node.rows.reduce((maximum, row) => Math.max(maximum, row.length), 0),
  );
  const normalizedHeader = Array.from(
    { length: columnCount },
    (_, index) => headerCells[index] ?? '',
  );
  const aligns = Array.from({ length: columnCount }, (_, index) =>
    serializeTableAlign(node.align[index] ?? null),
  );
  const rows = node.rows.map((row) => {
    const cells = Array.from({ length: columnCount }, (_, index) =>
      serializeInlineNodes(row[index] ?? [], { inTable: true }),
    );
    return `| ${cells.join(' | ')} |`;
  });

  return [
    `| ${normalizedHeader.join(' | ')} |`,
    `| ${aligns.join(' | ')} |`,
    ...rows,
  ].join('\n');
}

function serializeBlock(node: ResumeBlockNode): string {
  switch (node.type) {
    case 'heading':
      return `${'#'.repeat(node.depth)} ${serializeInlineNodes(node.children)}`;
    case 'paragraph':
      return serializeInlineNodes(node.children);
    case 'bulletList':
      return node.items
        .map((item) => serializeListItem('- ', item))
        .join('\n');
    case 'orderedList':
      return node.items
        .map((item, index) =>
          serializeListItem(`${node.start + index}. `, item),
        )
        .join('\n');
    case 'table':
      return serializeTable(node);
    case 'thematicBreak':
      return '---';
    case 'htmlComment':
      return node.value;
    case 'multiColumn': {
      const lines = ['::: start'];
      node.columns.forEach((column, index) => {
        if (index > 0) {
          lines.push(':::');
        }
        lines.push(serializeInlineNodes(column));
      });
      lines.push('::: end');
      return lines.join('\n');
    }
  }
}

export function serializeResumeMarkdown(doc: ResumeDocument): string {
  const frontmatter = renderFrontmatterBlock(doc.rawSource, doc.frontmatter);
  const newline = doc.rawSource.includes('\r\n') ? '\r\n' : '\n';
  const rawBody = doc.ast
    .map((block) => serializeBlock(block))
    .filter((block) => block.length > 0)
    .join('\n\n');
  const body =
    newline === '\r\n' ? rawBody.replace(/\r?\n/g, '\r\n') : rawBody;

  return body.length > 0
    ? `${frontmatter}${newline}${newline}${body}${newline}`
    : `${frontmatter}${newline}`;
}
