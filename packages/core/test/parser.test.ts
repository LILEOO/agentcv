import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  clampIconScale,
  DEFAULT_ICON_SCALE,
  DEFAULT_STYLE,
  ICON_SCALE_MAX,
  ICON_SCALE_MIN,
  parseResumeMarkdown,
  serializeResumeMarkdown,
  type ResumeBlockNode,
  type ResumeInlineNode,
} from '../src/index.js';

const richResume = String.raw`---
schemaVersion: 1
template: agent-engineer # keep template comment
style:
  themeColor: "#c8433d"
  fontSize: 13.5 # px
  marginY: 12 # mm
---

# 张启航

` + '`Agent` **工程师** *专注* [GitHub](https://github.com/example) icon:missing' + String.raw`

<!-- keep -->

## !c[教育](#d44c47)!c[背景](#448361)

::: start
**浙江大学** ` + '`985`' + String.raw`
:::
**本科（专业前 5%）**
:::
**计算机科学与技术专业**
:::
**2022.09 - 2026.06**
::: end

- **奖项**：国家奖学金
- 其他

3. 第三项
4. 第四项

| 项目 | 说明 |
| :--- | ---: |
| !bg[核心](#e7f3f8) | icon:github ` + '`TypeScript`' + String.raw` |

---
`;

function collectInlineNodes(blocks: ResumeBlockNode[]): ResumeInlineNode[] {
  const nodes: ResumeInlineNode[] = [];

  const visit = (node: ResumeInlineNode): void => {
    nodes.push(node);
    if ('children' in node && Array.isArray(node.children)) {
      node.children.forEach(visit);
    }
  };

  for (const block of blocks) {
    if (block.type === 'heading' || block.type === 'paragraph') {
      block.children.forEach(visit);
    } else if (block.type === 'multiColumn') {
      block.columns.flat().forEach(visit);
    } else if (block.type === 'bulletList' || block.type === 'orderedList') {
      block.items.flat().forEach(visit);
    } else if (block.type === 'table') {
      block.header.flat().forEach(visit);
      block.rows.flat(2).forEach(visit);
    }
  }

  return nodes;
}

describe('parseResumeMarkdown', () => {
  it('parses extended Markdown blocks, inline tokens, sections, spans, and diagnostics', () => {
    const doc = parseResumeMarkdown(richResume);

    expect(doc.frontmatter.template).toBe('agent-engineer');
    expect(doc.sections.map((section) => section.id)).toEqual(['header', 'sec-教育背景']);
    expect(doc.sectionSpans.header).toEqual(doc.sections[0]?.span);
    expect(doc.diagnostics).toEqual([]);

    const heading2 = doc.ast.find(
      (block): block is Extract<ResumeBlockNode, { type: 'heading' }> =>
        block.type === 'heading' && block.depth === 2,
    );
    expect(heading2?.children).toEqual([
      { type: 'colorText', color: '#d44c47', children: [{ type: 'text', value: '教育' }] },
      { type: 'colorText', color: '#448361', children: [{ type: 'text', value: '背景' }] },
    ]);

    const multiColumn = doc.ast.find(
      (block): block is Extract<ResumeBlockNode, { type: 'multiColumn' }> =>
        block.type === 'multiColumn',
    );
    expect(multiColumn?.columns).toHaveLength(4);
    expect(multiColumn?.columns[0]).toEqual([
      { type: 'bold', children: [{ type: 'text', value: '浙江大学' }] },
      { type: 'text', value: ' ' },
      { type: 'inlineCode', value: '985' },
    ]);
    expect(multiColumn?.columns[3]).toEqual([
      {
        type: 'bold',
        children: [{ type: 'text', value: '2022.09 - 2026.06' }],
      },
    ]);

    const comments = doc.ast.filter(
      (block): block is Extract<ResumeBlockNode, { type: 'htmlComment' }> =>
        block.type === 'htmlComment',
    );
    expect(comments.map((comment) => comment.value)).toEqual(['<!-- keep -->']);

    const bulletList = doc.ast.find((block) => block.type === 'bulletList');
    expect(bulletList?.type).toBe('bulletList');
    if (bulletList?.type === 'bulletList') {
      expect(bulletList.items).toHaveLength(2);
      expect(bulletList.items[0]?.[0]).toEqual({
        type: 'bold',
        children: [{ type: 'text', value: '奖项' }],
      });
    }

    const orderedList = doc.ast.find((block) => block.type === 'orderedList');
    expect(orderedList?.type).toBe('orderedList');
    if (orderedList?.type === 'orderedList') {
      expect(orderedList.start).toBe(3);
      expect(orderedList.items).toHaveLength(2);
    }

    const table = doc.ast.find((block) => block.type === 'table');
    expect(table?.type).toBe('table');
    if (table?.type === 'table') {
      expect(table.align).toEqual(['left', 'right']);
      expect(table.header).toHaveLength(2);
      expect(table.rows).toHaveLength(1);
      expect(table.rows[0]?.[0]?.[0]).toEqual({
        type: 'bgHighlight',
        color: '#e7f3f8',
        children: [{ type: 'text', value: '核心' }],
      });
      expect(table.rows[0]?.[1]?.[0]).toEqual({ type: 'iconToken', slug: 'github' });
      expect(table.rows[0]?.[1]?.[2]).toEqual({ type: 'inlineCode', value: 'TypeScript' });
    }

    expect(doc.ast.at(-1)).toEqual({ type: 'thematicBreak' });

    const inlineNodes = collectInlineNodes(doc.ast);
    expect(inlineNodes).toContainEqual({ type: 'iconToken', slug: 'missing' });
    expect(inlineNodes).toContainEqual({ type: 'italic', children: [{ type: 'text', value: '专注' }] });
    expect(inlineNodes).toContainEqual({
      type: 'link',
      url: 'https://github.com/example',
      children: [{ type: 'text', value: 'GitHub' }],
    });
  });

  it('round-trips comments, unknown icons, valid colors, and YAML comments idempotently', () => {
    const doc = parseResumeMarkdown(richResume);
    const firstPass = serializeResumeMarkdown(doc);
    const secondPass = serializeResumeMarkdown(parseResumeMarkdown(firstPass));

    expect(secondPass).toBe(firstPass);
    expect(firstPass).toContain('<!-- keep -->');
    expect(firstPass).toContain('icon:missing');
    expect(firstPass).toContain('!bg[核心](#e7f3f8)');
    expect(firstPass).toContain('# keep template comment');
    expect(firstPass).toContain('# px');
    expect(firstPass).toContain('# mm');

    const reparsed = parseResumeMarkdown(firstPass);
    expect(reparsed.ast).toEqual(doc.ast);
    expect(reparsed.frontmatter).toEqual(doc.frontmatter);
  });

  it('accepts #RGB and #RRGGBB colors and rejects every invalid color without throwing', () => {
    const valid = parseResumeMarkdown(
      '## Colors\n\n!c[short](#f0A) !c[long](#12abEF) !bg[bg](#000)\n',
    );
    const colors = collectInlineNodes(valid.ast).filter(
      (node) => node.type === 'colorText' || node.type === 'bgHighlight',
    );
    expect(colors.map((node) => (node.type === 'colorText' ? node.color : ''))).toEqual([
      '#f0A',
      '#12abEF',
      '',
    ]);
    expect(valid.diagnostics).toEqual([]);

    const invalidRaw = [
      '## Invalid',
      '',
      '!c[x](javascript:alert(1)) and !bg[y](#xyz) and !c[z](#12345g)',
      '',
    ].join('\n');
    expect(() => parseResumeMarkdown(invalidRaw)).not.toThrow();

    const invalid = parseResumeMarkdown(invalidRaw);
    const warnings = invalid.diagnostics.filter((item) => item.code === 'INVALID_COLOR');
    expect(warnings).toHaveLength(3);
    expect(JSON.stringify(invalid.ast)).not.toContain('javascript:');
    expect(JSON.stringify(invalid.ast)).not.toContain('#xyz');
    expect(collectInlineNodes(invalid.ast).some((node) => node.type === 'colorText')).toBe(false);
    expect(collectInlineNodes(invalid.ast).some((node) => node.type === 'bgHighlight')).toBe(false);
    expect(JSON.stringify(invalid.ast)).toContain('x');
    expect(JSON.stringify(invalid.ast)).toContain('y');
    expect(JSON.stringify(invalid.ast)).toContain('z');
  });

  it('degrades an unclosed ::: start block to normal paragraphs with a diagnostic', () => {
    const raw = '::: start\n**第一列**\n:::\n**第二列**\n';

    expect(() => parseResumeMarkdown(raw)).not.toThrow();
    const doc = parseResumeMarkdown(raw);

    expect(doc.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'UNCLOSED_MULTICOLUMN' }),
    );
    expect(doc.ast.some((block) => block.type === 'multiColumn')).toBe(false);
    expect(doc.ast.every((block) => block.type === 'paragraph')).toBe(true);

    const serialized = serializeResumeMarkdown(doc);
    expect(serializeResumeMarkdown(parseResumeMarkdown(serialized))).toBe(serialized);
  });

  it('defaults legacy resumes to iconScale 1.25 and clamps explicit values', () => {
    expect(DEFAULT_STYLE.iconScale).toBe(1.25);
    expect(DEFAULT_ICON_SCALE).toBe(1.25);

    const legacy = parseResumeMarkdown(
      '---\ntemplate: agent-engineer\nstyle:\n  fontSize: 13.5\n---\n\n# 张启航\n',
    );
    expect(legacy.frontmatter.style.iconScale).toBe(1.25);

    const explicit = parseResumeMarkdown(
      '---\nstyle:\n  iconScale: 1.5\n---\n\n# 张启航\n',
    );
    expect(explicit.frontmatter.style.iconScale).toBe(1.5);

    const cases: Array<[string, number]> = [
      ['0.1', 0.85],
      ['9', 1.8],
      ['bad', 1.25],
      ['null', 1.25],
    ];
    for (const [yamlValue, expected] of cases) {
      const doc = parseResumeMarkdown(
        `---\nstyle:\n  iconScale: ${yamlValue}\n---\n\n# 张启航\n`,
      );
      expect(doc.frontmatter.style.iconScale, yamlValue).toBe(expected);
    }
  });

  it('clamps and rounds iconScale for the helper contract', () => {
    expect(clampIconScale(0.1)).toBe(ICON_SCALE_MIN);
    expect(clampIconScale(9)).toBe(ICON_SCALE_MAX);
    expect(clampIconScale('1.5')).toBe(DEFAULT_ICON_SCALE);
    expect(clampIconScale(Number.NaN)).toBe(DEFAULT_ICON_SCALE);
    expect(clampIconScale(Number.POSITIVE_INFINITY)).toBe(DEFAULT_ICON_SCALE);
    expect(clampIconScale(1.456)).toBe(1.46);
    expect(clampIconScale('bad', 1.4)).toBe(1.4);
  });

  it('keeps the source tree free of node:* imports for browser and MiniProgram compatibility', () => {
    const sourceDir = fileURLToPath(new URL('../src/', import.meta.url));
    const sourceFiles = readdirSync(sourceDir).filter((file) => file.endsWith('.ts'));

    for (const file of sourceFiles) {
      const source = readFileSync(join(sourceDir, file), 'utf8');
      expect(source, file).not.toMatch(/(?:from\s+|import\s*\(\s*)['"]node:/);
    }
  });
});
