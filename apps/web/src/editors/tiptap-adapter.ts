import type { JSONContent } from '@tiptap/core';
import {
  DEFAULT_STYLE,
  serializeResumeMarkdown,
  type ResumeAst,
  type ResumeBlockNode,
  type ResumeInlineNode,
  type ResumeDocument,
} from '@agentcv/core';

type TiptapMark = NonNullable<JSONContent['marks']>[number];

function inlineNodesToTiptap(nodes: ResumeInlineNode[], inheritedMarks: TiptapMark[] = []): JSONContent[] {
  const result: JSONContent[] = [];

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        if (node.value.length > 0) {
          result.push({
            type: 'text',
            text: node.value,
            ...(inheritedMarks.length > 0 ? { marks: inheritedMarks } : {}),
          });
        }
        break;
      case 'bold':
        result.push(...inlineNodesToTiptap(node.children, [...inheritedMarks, { type: 'bold' }]));
        break;
      case 'italic':
        result.push(...inlineNodesToTiptap(node.children, [...inheritedMarks, { type: 'italic' }]));
        break;
      case 'inlineCode':
        if (node.value.length > 0) {
          result.push({
            type: 'text',
            text: node.value,
            marks: [...inheritedMarks, { type: 'code' }],
          });
        }
        break;
      case 'link':
        result.push(
          ...inlineNodesToTiptap(node.children, [
            ...inheritedMarks,
            { type: 'link', attrs: { href: node.url, title: node.title ?? null } },
          ]),
        );
        break;
      case 'colorText':
        result.push(
          ...inlineNodesToTiptap(node.children, [
            ...inheritedMarks,
            { type: 'colorText', attrs: { color: node.color } },
          ]),
        );
        break;
      case 'bgHighlight':
        result.push(
          ...inlineNodesToTiptap(node.children, [
            ...inheritedMarks,
            { type: 'bgHighlight', attrs: { color: node.color } },
          ]),
        );
        break;
      case 'iconToken':
        result.push({
          type: 'iconToken',
          attrs: { slug: node.slug },
        });
        break;
      case 'htmlComment':
        result.push({
          type: 'text',
          text: `<!--${node.value}-->`,
          ...(inheritedMarks.length > 0 ? { marks: inheritedMarks } : {}),
        });
        break;
    }
  }

  return result;
}

function paragraphContent(inlines: ResumeInlineNode[]): JSONContent {
  const content = inlineNodesToTiptap(inlines);
  return content.length > 0 ? { type: 'paragraph', content } : { type: 'paragraph' };
}

export function astToTiptapDoc(ast: ResumeAst): JSONContent {
  const content: JSONContent[] = [];

  for (const block of ast) {
    switch (block.type) {
      case 'heading': {
        const children = inlineNodesToTiptap(block.children);
        content.push({
          type: 'heading',
          attrs: { level: block.depth },
          ...(children.length > 0 ? { content: children } : {}),
        });
        break;
      }
      case 'paragraph':
        content.push(paragraphContent(block.children));
        break;
      case 'bulletList':
        content.push({
          type: 'bulletList',
          content: block.items.map((item) => ({
            type: 'listItem',
            content: [paragraphContent(item)],
          })),
        });
        break;
      case 'orderedList':
        content.push({
          type: 'orderedList',
          attrs: { start: block.start },
          content: block.items.map((item) => ({
            type: 'listItem',
            content: [paragraphContent(item)],
          })),
        });
        break;
      case 'multiColumn':
        content.push({
          type: 'multiColumn',
          content: block.columns.map((col) => ({
            type: 'multiColumnCell',
            content: [paragraphContent(col)],
          })),
        });
        break;
      case 'table':
        content.push({
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: block.header.map((cell) => ({
                type: 'tableHeader',
                content: [paragraphContent(cell)],
              })),
            },
            ...block.rows.map((row) => ({
              type: 'tableRow',
              content: row.map((cell) => ({
                type: 'tableCell',
                content: [paragraphContent(cell)],
              })),
            })),
          ],
        });
        break;
      case 'thematicBreak':
        content.push({ type: 'horizontalRule' });
        break;
      case 'htmlComment':
        content.push({
          type: 'htmlComment',
          attrs: { value: block.value },
        });
        break;
    }
  }

  return {
    type: 'doc',
    content: content.length > 0 ? content : [{ type: 'paragraph' }],
  };
}

function wrapWithMarks(base: ResumeInlineNode, marks: TiptapMark[] | undefined): ResumeInlineNode {
  if (!marks || marks.length === 0) return base;
  // Apply inner-to-outer in deterministic order: italic -> bold -> link -> colorText -> bgHighlight
  const hasCode = marks.find((m) => m.type === 'code');
  let current: ResumeInlineNode =
    hasCode && base.type === 'text' ? { type: 'inlineCode', value: base.value } : base;

  const order = ['italic', 'bold', 'link', 'colorText', 'bgHighlight'];
  for (const type of order) {
    const mark = marks.find((m) => m.type === type);
    if (!mark) continue;
    if (type === 'italic') {
      current = { type: 'italic', children: [current] };
    } else if (type === 'bold') {
      current = { type: 'bold', children: [current] };
    } else if (type === 'link') {
      const url = typeof mark.attrs?.href === 'string' ? mark.attrs.href : '';
      const title = typeof mark.attrs?.title === 'string' ? mark.attrs.title : undefined;
      current = { type: 'link', url, ...(title ? { title } : {}), children: [current] };
    } else if (type === 'colorText') {
      const color = typeof mark.attrs?.color === 'string' ? mark.attrs.color : '';
      if (color) current = { type: 'colorText', color, children: [current] };
    } else if (type === 'bgHighlight') {
      const color = typeof mark.attrs?.color === 'string' ? mark.attrs.color : '';
      if (color) current = { type: 'bgHighlight', color, children: [current] };
    }
  }
  return current;
}

function mergeAdjacentInlines(nodes: ResumeInlineNode[]): ResumeInlineNode[] {
  const out: ResumeInlineNode[] = [];
  for (const node of nodes) {
    const prev = out[out.length - 1];
    if (prev && prev.type === 'text' && node.type === 'text') {
      prev.value += node.value;
    } else if (prev && prev.type === 'bold' && node.type === 'bold') {
      prev.children = mergeAdjacentInlines([...prev.children, ...node.children]);
    } else if (prev && prev.type === 'italic' && node.type === 'italic') {
      prev.children = mergeAdjacentInlines([...prev.children, ...node.children]);
    } else if (
      prev &&
      prev.type === 'colorText' &&
      node.type === 'colorText' &&
      prev.color === node.color
    ) {
      prev.children = mergeAdjacentInlines([...prev.children, ...node.children]);
    } else if (
      prev &&
      prev.type === 'bgHighlight' &&
      node.type === 'bgHighlight' &&
      prev.color === node.color
    ) {
      prev.children = mergeAdjacentInlines([...prev.children, ...node.children]);
    } else {
      out.push(node);
    }
  }
  return out;
}

function tiptapInlinesToAst(nodes: JSONContent[] | undefined): ResumeInlineNode[] {
  if (!nodes || nodes.length === 0) return [];
  const raw: ResumeInlineNode[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const child = nodes[i];
    if (child.type === 'text' && typeof child.text === 'string') {
      const prev = raw[raw.length - 1];
      const textVal =
        prev?.type === 'iconToken' && child.text.length > 0 && !/^\s/.test(child.text)
          ? ` ${child.text}`
          : child.text;
      raw.push(wrapWithMarks({ type: 'text', value: textVal }, child.marks));
    } else if (child.type === 'iconToken') {
      const slug = typeof child.attrs?.slug === 'string' ? child.attrs.slug : '';
      if (slug) {
        const prev = raw[raw.length - 1];
        if (prev?.type === 'text' && prev.value.length > 0 && !/\s$/.test(prev.value)) {
          prev.value += ' ';
        }
        raw.push({ type: 'iconToken', slug });
      }
    } else if (child.type === 'hardBreak') {
      raw.push({ type: 'text', value: ' ' });
    }
  }
  return mergeAdjacentInlines(raw);
}

function extractInlineFromContainer(container: JSONContent): ResumeInlineNode[] {
  const paragraphs = container.content ?? [];
  const pieces: ResumeInlineNode[] = [];
  paragraphs.forEach((p, idx) => {
    if (idx > 0) pieces.push({ type: 'text', value: ' ' });
    pieces.push(...tiptapInlinesToAst(p.content));
  });
  return mergeAdjacentInlines(pieces);
}

export function tiptapDocToAst(doc: JSONContent): ResumeAst {
  const ast: ResumeBlockNode[] = [];
  for (const block of doc.content ?? []) {
    switch (block.type) {
      case 'heading': {
        const rawLevel = Number(block.attrs?.level ?? 2);
        const depth = (rawLevel <= 1 ? 1 : rawLevel === 2 ? 2 : 3) as 1 | 2 | 3;
        ast.push({ type: 'heading', depth, children: tiptapInlinesToAst(block.content) });
        break;
      }
      case 'paragraph': {
        const children = tiptapInlinesToAst(block.content);
        if (children.length > 0) {
          ast.push({ type: 'paragraph', children });
        }
        break;
      }
      case 'bulletList': {
        const items = (block.content ?? []).map((li) => extractInlineFromContainer(li));
        if (items.length > 0) ast.push({ type: 'bulletList', items });
        break;
      }
      case 'orderedList': {
        const start = typeof block.attrs?.start === 'number' ? block.attrs.start : 1;
        const items = (block.content ?? []).map((li) => extractInlineFromContainer(li));
        if (items.length > 0) ast.push({ type: 'orderedList', start, items });
        break;
      }
      case 'multiColumn': {
        const columns = (block.content ?? []).map((cell) => extractInlineFromContainer(cell));
        if (columns.length > 0) ast.push({ type: 'multiColumn', columns });
        break;
      }
      case 'table': {
        const rows = block.content ?? [];
        if (rows.length > 0) {
          const header = (rows[0].content ?? []).map((cell) => extractInlineFromContainer(cell));
          const bodyRows = rows
            .slice(1)
            .map((row) => (row.content ?? []).map((cell) => extractInlineFromContainer(cell)));
          ast.push({
            type: 'table',
            align: header.map(() => null),
            header,
            rows: bodyRows,
          });
        }
        break;
      }
      case 'horizontalRule':
        ast.push({ type: 'thematicBreak' });
        break;
      case 'htmlComment': {
        const value = typeof block.attrs?.value === 'string' ? block.attrs.value : '';
        ast.push({ type: 'htmlComment', value });
        break;
      }
    }
  }
  return ast;
}

export function tiptapDocToMarkdownBody(doc: JSONContent): string {
  const ast = tiptapDocToAst(doc);
  const fakeDoc: ResumeDocument = {
    frontmatter: { schemaVersion: 1, template: 'agent-engineer', style: DEFAULT_STYLE },
    ast,
    bodyMarkdown: '',
    rawSource: '',
    sections: [],
    sectionSpans: {},
    diagnostics: [],
  };
  const serialized = serializeResumeMarkdown(fakeDoc);
  const fmMatch = serialized.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n)*/);
  return fmMatch ? serialized.slice(fmMatch[0].length) : serialized;
}

/** Preserves the exact original YAML frontmatter (including inline comments & key order) while replacing the Markdown body. */
export function replaceBodyPreservingFrontmatter(rawSource: string, newBody: string): string {
  const fmMatch = rawSource.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/);
  const cleanBody = newBody.replace(/^\r?\n+/, '');
  if (!fmMatch) return cleanBody;
  const header = fmMatch[0].endsWith('\n') ? fmMatch[0] : `${fmMatch[0]}\n`;
  return `${header}\n${cleanBody}`;
}
