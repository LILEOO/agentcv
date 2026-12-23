import { describe, it, expect } from 'vitest';
import { parseResumeMarkdown } from '@agentcv/core';
import { TEMPLATE_CATALOG } from '@agentcv/templates';
import {
  astToTiptapDoc,
  tiptapDocToMarkdownBody,
  replaceBodyPreservingFrontmatter,
} from '../src/editors/tiptap-adapter';

describe('tiptap-adapter lossless round-trip', () => {
  it('round-trips all 6 starter templates idempotently (pass 2 === pass 1)', () => {
    for (const tpl of TEMPLATE_CATALOG) {
      const parsed1 = parseResumeMarkdown(tpl.starterMarkdown);
      const json1 = astToTiptapDoc(parsed1.ast);
      const body1 = tiptapDocToMarkdownBody(json1);
      const merged1 = replaceBodyPreservingFrontmatter(tpl.starterMarkdown, body1);

      const parsed2 = parseResumeMarkdown(merged1);
      expect(parsed2.diagnostics, `template ${tpl.id} diagnostics`).toEqual([]);

      const json2 = astToTiptapDoc(parsed2.ast);
      const body2 = tiptapDocToMarkdownBody(json2);
      expect(body2, `template ${tpl.id} idempotence`).toBe(body1);
    }
  });

  it('preserves YAML comments, HTML comments, ::: start columns, unknown icons, !c, !bg, and backtick pills', () => {
    const raw = `---
schemaVersion: 1
template: agent-engineer
style:
  fontSize: 13.5 # keep px comment
  marginY: 12 # keep mm comment
---

<!-- private recruiter note -->

### !bg[*张启航 - Agent 开发工程师*](#e7f3f8)

## !c[教育](#d44c47)!c[背景](#448361)

::: start
icon:bytedance **浙江大学** \`985\` icon:missing-logo
:::
**本科（专业前 5%）**
:::
**2022.09 - 2026.06**
::: end

- **核心技术**：\`LangGraph\` \`MCP\` [GitHub](https://github.com/agentcv)
`;
    const parsed1 = parseResumeMarkdown(raw);
    const json1 = astToTiptapDoc(parsed1.ast);
    const body1 = tiptapDocToMarkdownBody(json1);
    const merged1 = replaceBodyPreservingFrontmatter(raw, body1);

    expect(merged1).toContain('# keep px comment');
    expect(merged1).toContain('# keep mm comment');
    expect(body1).toContain('<!-- private recruiter note -->');
    expect(body1).toContain('::: start');
    expect(body1).toContain('::: end');
    expect(body1).toContain('icon:bytedance');
    expect(body1).toContain('icon:missing-logo');
    expect(body1).toContain('!c[教育](#d44c47)');
    expect(body1).toContain('!bg[');
    expect(body1).toContain('`985`');
    expect(body1).toContain('`LangGraph`');
    expect(body1).toContain('[GitHub](https://github.com/agentcv)');

    const parsed2 = parseResumeMarkdown(merged1);
    const body2 = tiptapDocToMarkdownBody(astToTiptapDoc(parsed2.ast));
    expect(body2).toBe(body1);
  });

  it('auto-pads spaces around icon tokens inserted between adjacent non-space characters', () => {
    const body = tiptapDocToMarkdownBody({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: '138-6620-753' },
            { type: 'iconToken', attrs: { slug: 'github' } },
            { type: 'text', text: '1' },
          ],
        },
      ],
    });
    expect(body).toContain('138-6620-753 icon:github 1');
  });
});
