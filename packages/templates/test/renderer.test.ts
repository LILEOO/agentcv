import { describe, expect, it } from 'vitest';
import { parseResumeMarkdown, type ResumeDocument } from '@agentcv/core';
import { createIconRegistry } from '@agentcv/icons';
import {
  AGENT_ENGINEER_STARTER,
  TEMPLATE_CATALOG,
  getTemplate,
  renderResumeHtml,
  type TemplateId,
} from '../src/index.js';

const TEMPLATE_IDS: TemplateId[] = [
  'agent-engineer',
  'classic-cn',
  'banner-modern',
  'sidebar-two-col',
  'academic-cn',
  'dark-geek',
];

function normalizedCss(css: string): string {
  return css.replace(/\s+/g, ' ').trim();
}

function collectIconSlugs(value: unknown): string[] {
  const slugs: string[] = [];

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const record = node as Record<string, unknown>;
    if (record.type === 'iconToken' && typeof record.slug === 'string') {
      slugs.push(record.slug);
    }
    for (const child of Object.values(record)) visit(child);
  };

  visit(value);
  return slugs;
}

function withTemplate(doc: ResumeDocument, template: TemplateId): ResumeDocument {
  return {
    ...doc,
    frontmatter: {
      ...doc.frontmatter,
      template,
    },
  };
}

describe('template catalog and metadata', () => {
  it('exposes all six templates, scoped CSS, and a clean unknown-id fallback', () => {
    expect(TEMPLATE_CATALOG).toHaveLength(6);
    expect(TEMPLATE_CATALOG.map((template) => template.id)).toEqual(TEMPLATE_IDS);

    for (const template of TEMPLATE_CATALOG) {
      expect(template.name.trim()).not.toBe('');
      expect(template.description.trim()).not.toBe('');
      expect(template.tags.length).toBeGreaterThan(0);
      expect(template.defaultThemeColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(template.starterMarkdown).toContain(`template: ${template.id}`);
      expect(template.css).toContain(`.acv-page[data-template="${template.id}"]`);
      expect(getTemplate(template.id)).toEqual(template);
    }

    expect(getTemplate('not-a-real-template')).toBe(TEMPLATE_CATALOG[0]);
    expect(getTemplate('')).toBe(TEMPLATE_CATALOG[0]);
    expect(AGENT_ENGINEER_STARTER).toBe(getTemplate('agent-engineer').starterMarkdown);
  });

  it('keeps the Task 1 real-browser fixes, custom properties, icons, and overlay CSS in every skin', () => {
    for (const template of TEMPLATE_CATALOG) {
      const css = template.css;
      const normalized = normalizedCss(css);

      expect(normalized).toMatch(
        /@media print\s*\{\s*@page\s*\{\s*size:\s*A4;\s*margin:\s*0;\s*\}/,
      );
      expect(normalized).toMatch(/\.acv-page ul\s*\{[^}]*list-style-type:\s*disc;/);
      expect(normalized).toMatch(/\.acv-page ol\s*\{[^}]*list-style-type:\s*decimal;/);
      expect(normalized).toMatch(
        /\.acv-page\[data-justify="true"\] p,\s*\.acv-page\[data-justify="true"\] li\s*\{[^}]*text-align:\s*justify;[^}]*text-align-last:\s*left;[^}]*overflow-wrap:\s*break-word;/,
      );

      for (const property of [
        '--acv-theme',
        '--acv-text',
        '--acv-font',
        '--acv-font-size',
        '--acv-line-height',
        '--acv-margin-x',
        '--acv-margin-y',
        '--acv-section-gap',
        '--acv-icon-size',
      ]) {
        expect(css).toContain(property);
      }

      const pingFangIndex = css.indexOf("'PingFang SC'");
      const systemUiIndex = css.indexOf('system-ui');
      expect(pingFangIndex).toBeGreaterThanOrEqual(0);
      expect(systemUiIndex).toBeGreaterThan(pingFangIndex);

      for (const selector of [
        '.acv-icon',
        '.acv-icon svg',
        '.acv-icon-img',
        '.acv-icon-missing',
        '.acv-overlay-avatar',
        '.acv-overlay-badge',
        '.acv-overlay-shape-rect',
        '.acv-overlay-shape-rounded',
        '.acv-overlay-shape-circle',
        '.acv-overlay-shape-strip',
      ]) {
        expect(css).toContain(selector);
      }
      expect(normalized).toMatch(
        /\.acv-icon\s*\{[^}]*width:\s*var\(--acv-icon-size,\s*1\.25em\);[^}]*height:\s*var\(--acv-icon-size,\s*1\.25em\);[^}]*vertical-align:\s*-0\.2em;/,
      );
      expect(normalized).toMatch(
        /\.acv-icon svg\s*\{[^}]*width:\s*100%;[^}]*height:\s*100%;/,
      );
      expect(normalized).toMatch(
        /\.acv-icon-img\s*\{[^}]*width:\s*var\(--acv-icon-size,\s*1\.25em\);[^}]*height:\s*var\(--acv-icon-size,\s*1\.25em\);[^}]*vertical-align:\s*-0\.2em;/,
      );
      expect(normalized).toMatch(
        /\.acv-icon-missing\s*\{[^}]*min-width:\s*var\(--acv-icon-size,\s*1\.25em\);[^}]*height:\s*var\(--acv-icon-size,\s*1\.25em\);/,
      );
      expect(css).not.toContain('width: 1.05em');
      expect(css).not.toContain('height: 1.05em');
    }
  });

  it('gives each template a distinct scoped skin', () => {
    const agentCss = normalizedCss(getTemplate('agent-engineer').css);
    expect(agentCss).toContain('.acv-page[data-template="agent-engineer"] h2');
    expect(agentCss).toContain('border-bottom');

    const classicCss = normalizedCss(getTemplate('classic-cn').css);
    expect(classicCss).toContain('#1e3a5f');
    expect(classicCss).toContain(
      '.acv-page[data-template="classic-cn"] [data-section-id="header"]',
    );

    const bannerCss = normalizedCss(getTemplate('banner-modern').css);
    expect(bannerCss).toContain('#2563eb');
    expect(bannerCss).toContain(
      '.acv-page[data-template="banner-modern"] [data-section-id="header"]',
    );
    expect(bannerCss).toMatch(
      /\.acv-page\[data-template="banner-modern"\] \[data-section-id="header"\]\s*\{[^}]*background:\s*var\(--acv-theme, #2563eb\);[^}]*color:\s*#ffffff;/,
    );
    expect(bannerCss).toMatch(
      /\.acv-page\[data-template="banner-modern"\] \[data-section-id="header"\]\s*\{[^}]*margin:\s*calc\(var\(--acv-margin-y, 12mm\) \* -1\)/,
    );

    const sidebarCss = normalizedCss(getTemplate('sidebar-two-col').css);
    expect(sidebarCss).toContain(
      '.acv-page[data-template="sidebar-two-col"] .acv-section:not([data-section-id="header"])',
    );
    expect(sidebarCss).toMatch(
      /\.acv-page\[data-template="sidebar-two-col"\] \.acv-section:not\(\[data-section-id="header"\]\)\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*28mm\s+minmax\(0,\s*1fr\);/,
    );
    expect(sidebarCss).toContain(
      '.acv-page[data-template="sidebar-two-col"] .acv-section-body',
    );

    const academicCss = normalizedCss(getTemplate('academic-cn').css);
    expect(academicCss).toContain("'Songti SC'");
    expect(academicCss).toContain("'Noto Serif SC'");
    expect(academicCss).toContain("'STSong'");
    expect(academicCss).toContain('#8b1e24');
    expect(academicCss).toContain('.acv-table');
    expect(academicCss).toMatch(/'STSong', serif/);

    const darkCss = normalizedCss(getTemplate('dark-geek').css);
    expect(darkCss).toContain('#0d1117');
    expect(darkCss).toContain('#e6edf3');
    expect(darkCss).toContain('#38bdf8');
    expect(darkCss).toContain('#4ade80');
    expect(darkCss).toContain('print-color-adjust: exact');
    expect(darkCss).toContain('-webkit-print-color-adjust: exact');
  });
});

describe('starter resumes', () => {
  it('parses all six starters with zero diagnostics and only valid built-in icon slugs', () => {
    const icons = createIconRegistry();

    for (const template of TEMPLATE_CATALOG) {
      const doc = parseResumeMarkdown(template.starterMarkdown);
      expect(doc.diagnostics, `${template.id} diagnostics`).toEqual([]);
      expect(doc.frontmatter.template).toBe(template.id);

      const slugs = collectIconSlugs(doc.ast);
      expect(slugs.length, `${template.id} icons`).toBeGreaterThan(0);
      for (const slug of slugs) {
        expect(icons.get(slug), `${template.id}: icon:${slug}`).toBeDefined();
      }

      const out = renderResumeHtml(doc, { icons });
      expect(out.html).toContain(`data-template="${template.id}"`);
      expect(out.html).toContain('data-section-id="header"');
      expect(out.html).toMatch(/data-section-id="sec-[^"]+"/);
      expect(out.html).toContain('class="acv-section-body"');
      expect(out.html).toContain('class="acv-cols"');
      expect(out.html).toContain('<code>');
      expect(out.html).toContain('<svg');
      expect(out.html).not.toContain('class="acv-icon-missing"');
      expect(out.fullDocumentHtml).toBeUndefined();
    }
  });

  it('includes rich Chinese resume content and a GFM table in academic-cn', () => {
    const academic = parseResumeMarkdown(getTemplate('academic-cn').starterMarkdown);
    expect(academic.ast.some((node) => node.type === 'table')).toBe(true);
    expect(academic.bodyMarkdown).toContain('初试成绩');
    expect(academic.bodyMarkdown).toContain('论文');

    const icons = createIconRegistry();
    const out = renderResumeHtml(academic, { icons });
    expect(out.html).toContain('<table class="acv-table">');
    expect(out.html).toContain('<thead>');
    expect(out.html).toContain('<tbody>');
    expect(out.html).toContain('text-align:right');
  });
});

describe('template switching', () => {
  it('switches the same document across every template without losing content or IDs', () => {
    const icons = createIconRegistry();
    const original = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
    const snapshot = JSON.stringify(original);

    for (const template of TEMPLATE_CATALOG) {
      const switched = withTemplate(original, template.id);
      const out = renderResumeHtml(switched, { icons });

      expect(out.html).toContain(`data-template="${template.id}"`);
      expect(out.html).toContain('data-section-id="header"');
      expect(out.html).toContain('data-section-id="sec-教育背景"');
      expect(out.html).toContain('data-section-id="sec-实习经历"');
      expect(out.html).toContain('浙江大学');
      expect(out.css).toContain(`.acv-page[data-template="${template.id}"]`);
    }

    expect(JSON.stringify(original)).toBe(snapshot);

    const sidebar = renderResumeHtml(withTemplate(original, 'sidebar-two-col'), { icons });
    expect(sidebar.html).toMatch(
      /<section class="acv-section" data-section-id="sec-教育背景"><h2 class="acv-section-title">[\s\S]*?<\/h2><div class="acv-section-body">/,
    );
    expect(normalizedCss(sidebar.css)).toContain('grid-template-columns: 28mm minmax(0, 1fr)');

    const banner = renderResumeHtml(withTemplate(original, 'banner-modern'), { icons });
    expect(banner.html).toContain('data-section-id="header"');
    expect(normalizedCss(banner.css)).toContain('#2563eb');

    const dark = renderResumeHtml(withTemplate(original, 'dark-geek'), { icons });
    expect(normalizedCss(dark.css)).toContain('#0d1117');
  });

  it('normalizes unknown template ids to agent-engineer while rendering', () => {
    const doc = parseResumeMarkdown(
      AGENT_ENGINEER_STARTER.replace('template: agent-engineer', 'template: unknown-skin'),
    );
    const out = renderResumeHtml(doc);

    expect(out.html).toContain('data-template="agent-engineer"');
    expect(out.css).toContain('.acv-page[data-template="agent-engineer"]');
  });
});

describe('AST rendering', () => {
  const richMarkdown = `---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#c8433d"
  textColor: "#1f2328"
  fontSize: 13.5
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 10
  justify: true
  targetPages: 1
---

# 林知夏

icon:github [github.com/linzhixia](https://github.com/linzhixia) | icon:phone 138-0000-0000 <!-- header comment -->

[邮件](mailto:dev@example.com) [电话](tel:+8613800000000) [章节](#工作经历)

## 工作经历

::: start
icon:bytedance **字节跳动**
:::
**Agent 平台部**
:::
**2024.07 - 2026.06**
::: end

- 设计 !c[高亮文本](#d44c47) 与 !bg[背景文本](#e7f3f8)，使用 \`LangGraph\` 和 *反思机制*
- [安全链接](https://example.com/a?x=1&y=2) 与 [危险链接](javascript:alert(1)) 与 [脚本](vbscript:msgbox(1))

3. 第三项
4. 第四项

---

### 代表项目

| 项目 | 指标 | 说明 |
| :--- | ---: | :---: |
| AgentLite | 2.1k Star | icon:csdn 开源 |

<!-- hidden block comment -->
`;

  it('renders every supported block and inline node with safe links', () => {
    const icons = createIconRegistry();
    const doc = parseResumeMarkdown(richMarkdown);
    expect(doc.diagnostics).toEqual([]);

    const { html } = renderResumeHtml(doc, { icons });

    expect(html).toContain('<h1>林知夏</h1>');
    expect(html).toContain('<h3>代表项目</h3>');
    expect(html).toContain('<div class="acv-cols">');
    expect(html.match(/class="acv-col"/g)).toHaveLength(3);
    expect(html).toContain('class="acv-icon"');
    expect(html).toContain('<svg');
    expect(html).toContain('data-icon="github"');
    expect(html).toContain('data-icon="bytedance"');
    expect(html).toContain('data-icon="csdn"');
    expect(html).toContain('style="color:#d44c47"');
    expect(html).toContain('style="background:#e7f3f8"');
    expect(html).toContain('<code>LangGraph</code>');
    expect(html).toContain('<strong>字节跳动</strong>');
    expect(html).toContain('<em>反思机制</em>');
    expect(html).toContain('<a href="https://example.com/a?x=1&amp;y=2">安全链接</a>');
    expect(html).toContain('<a href="mailto:dev@example.com">邮件</a>');
    expect(html).toContain('<a href="tel:+8613800000000">电话</a>');
    expect(html).toContain('<a href="#工作经历">章节</a>');
    expect(html).toContain('<ul>');
    expect(html).toContain('<li>');
    expect(html).toContain('<ol start="3">');
    expect(html).toContain('<hr class="acv-divider" />');
    expect(html).toContain('<table class="acv-table">');
    expect(html).toContain('<thead>');
    expect(html).toContain('<tbody>');
    expect(html).toContain('style="text-align:left"');
    expect(html).toContain('style="text-align:right"');
    expect(html).toContain('style="text-align:center"');

    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<a href="javascript');
    expect(html).not.toContain('vbscript:');
    expect(html).toContain('危险链接');
    expect(html).toContain('脚本');
    expect(html).not.toContain('header comment');
    expect(html).not.toContain('hidden block comment');
  });

  it('passes monochrome mode through to the icon registry', () => {
    const icons = createIconRegistry();
    const doc = parseResumeMarkdown(richMarkdown);
    const { html } = renderResumeHtml(doc, { icons, iconColorMode: 'monochrome' });

    expect(html).toContain('data-icon="github"');
    expect(html).toContain('currentColor');
  });
});

describe('icon scale rendering', () => {
  const minimalResume = '---\ntemplate: agent-engineer\n---\n\n# 张启航\n\nicon:github\n';

  it('emits --acv-icon-size:1.25em by default and custom scales', () => {
    const defaultDoc = parseResumeMarkdown(minimalResume);
    const defaultOut = renderResumeHtml(defaultDoc);
    expect(defaultOut.html).toContain('--acv-icon-size:1.25em');

    const customDoc = parseResumeMarkdown(
      '---\ntemplate: agent-engineer\nstyle:\n  iconScale: 1.5\n---\n\n# 张启航\n',
    );
    const customOut = renderResumeHtml(customDoc);
    expect(customOut.html).toContain('--acv-icon-size:1.5em');
  });

  it('clamps extreme and invalid iconScale values at render time', () => {
    for (const [rawValue, expected] of [
      [0.1, '0.85em'],
      [9, '1.8em'],
      ['bad', '1.25em'],
      [Number.NaN, '1.25em'],
    ] as const) {
      const doc = parseResumeMarkdown(minimalResume);
      doc.frontmatter.style = {
        ...doc.frontmatter.style,
        iconScale: rawValue as unknown as number,
      };
      const { html } = renderResumeHtml(doc);
      expect(html, String(rawValue)).toContain(`--acv-icon-size:${expected}`);
    }
  });
});

describe('overlays, custom CSS, and standalone output', () => {
  const overlayMarkdown = `---
schemaVersion: 1
template: classic-cn
style:
  themeColor: "#1e3a5f"
  textColor: "#1f2328"
  fontSize: 13.5
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 10
  justify: true
  targetPages: 1
  customCss: ".acv-section { color: #123456; }"
avatar:
  src: "./assets/avatar.jpg"
  shape: "rounded"
  x: 170
  y: 10
  width: 24
  height: 30
  visible: true
schoolBadge:
  src: "data:image/png;base64,AAAA"
  shape: "strip"
  x: 14
  y: 8
  width: 36
  height: 12
  visible: true
---

# 周予安

icon:mail zhouyuan@example.com

## 教育背景

::: start
**复旦大学**
:::
**2021.09 - 2025.06**
::: end
`;

  it('renders avatar and school badge overlays with mm coordinates and resolved asset URLs', () => {
    const doc = parseResumeMarkdown(overlayMarkdown);
    const { html } = renderResumeHtml(doc, {
      resolveAssetUrl: (src) => (src === './assets/avatar.jpg' ? '/api/assets/avatar.jpg' : src),
    });

    expect(html).toContain(
      'class="acv-overlay-avatar acv-overlay-shape-rounded" data-overlay="avatar" data-shape="rounded" style="left:170mm;top:10mm;width:24mm;height:30mm"',
    );
    expect(html).toContain(
      'src="/api/assets/avatar.jpg" alt="证件照"',
    );
    expect(html).toContain(
      'class="acv-overlay-badge acv-overlay-shape-strip" data-overlay="badge" data-shape="strip" style="left:14mm;top:8mm;width:36mm;height:12mm"',
    );
    expect(html).toContain(
      'src="data:image/png;base64,AAAA" alt="校徽"',
    );
  });

  it('omits hidden, empty, and unsafe overlay sources', () => {
    const doc = parseResumeMarkdown(overlayMarkdown);
    doc.frontmatter.avatar = {
      ...doc.frontmatter.avatar!,
      visible: false,
    };

    let out = renderResumeHtml(doc);
    expect(out.html).not.toContain('acv-overlay-avatar');
    expect(out.html).toContain('acv-overlay-badge');

    doc.frontmatter.avatar = {
      ...doc.frontmatter.avatar!,
      visible: true,
      src: 'javascript:alert(1)',
    };
    doc.frontmatter.schoolBadge = {
      ...doc.frontmatter.schoolBadge!,
      src: '   ',
    };
    out = renderResumeHtml(doc);
    expect(out.html).not.toContain('acv-overlay-avatar');
    expect(out.html).not.toContain('acv-overlay-badge');
    expect(out.html).not.toContain('javascript:');

    doc.frontmatter.avatar = {
      ...doc.frontmatter.avatar!,
      src: './assets/avatar.jpg',
    };
    out = renderResumeHtml(doc, {
      resolveAssetUrl: () => 'javascript:alert(1)',
    });
    expect(out.html).not.toContain('acv-overlay-avatar');
    expect(out.html).not.toContain('javascript:');
  });

  it('appends sanitized custom CSS and omits unsafe CSS entirely', () => {
    const doc = parseResumeMarkdown(overlayMarkdown);
    doc.frontmatter.style = {
      ...doc.frontmatter.style,
      customCss: [
        '.acv-section { color: #123456; }',
        '</style><script>alert(1)</script>',
        '@import url("https://evil.example/skin.css");',
        '.acv-bg { background: url(javascript:alert(1)); width: expression(alert(1)); }',
      ].join('\n'),
    };

    const out = renderResumeHtml(doc, { standalone: true });

    expect(out.css).toContain('.acv-section { color: #123456; }');
    expect(out.css).not.toContain('</style');
    expect(out.css).not.toContain('<script');
    expect(out.css).not.toContain('@import');
    expect(out.css).not.toContain('javascript:');
    expect(out.css).not.toContain('expression(');
  });

  it('builds a complete standalone HTML5 document when requested', () => {
    const doc = parseResumeMarkdown(overlayMarkdown);
    doc.frontmatter.style = {
      ...doc.frontmatter.style,
      customCss: '.acv-section { color: #123456; }\n</style><script>alert(1)</script>',
    };
    const icons = createIconRegistry();

    const result = renderResumeHtml(doc, { icons, standalone: true });
    const full = result.fullDocumentHtml;

    expect(full).toBeDefined();
    expect(full).toContain('<!DOCTYPE html>');
    expect(full).toContain('<html lang="zh-CN">');
    expect(full).toContain('<meta charset="UTF-8" />');
    expect(full).toContain('<meta name="viewport"');
    expect(full).toContain('<title>周予安</title>');
    expect(full).toContain('<style>');
    expect(full).toContain(result.css);
    expect(full).toContain('<article class="acv-page"');
    expect(full).toContain('data-template="classic-cn"');
    expect(full).toContain('--acv-font-size:13.5px');
    expect(full).toContain('class="acv-overlay-avatar');
    expect(full).not.toContain('<script');
    expect(full.match(/<\/style>/gi)).toHaveLength(1);
  });
});
