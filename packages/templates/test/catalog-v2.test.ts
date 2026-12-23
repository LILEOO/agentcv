import { describe, expect, it } from 'vitest';
import { parseResumeMarkdown, type ResumeDocument } from '@agentcv/core';
import { createIconRegistry } from '@agentcv/icons';
import {
  AGENT_ENGINEER_STARTER,
  RESUME_TEMPLATES,
  STYLE_SKINS,
  TEMPLATE_CATALOG,
  getResumeTemplate,
  getStyleSkin,
  getTemplate,
  renderResumeHtml,
  type RenderResumeOptions,
  type RenderResumeOutput,
  type ResumeTemplateCategory,
  type ResumeTemplateMeta,
  type StyleSkinId,
  type StyleSkinMeta,
  type TemplateId,
  type TemplateMeta,
} from '../src/index.js';

const SKIN_IDS: StyleSkinId[] = [
  'agent-engineer',
  'classic-cn',
  'banner-modern',
  'sidebar-two-col',
  'academic-cn',
  'dark-geek',
];

const TEMPLATE_IDS = [
  'agent-dev',
  'multimodal-llm',
  'ai-fullstack',
  'backend-java-go',
  'frontend-mobile',
  'senior-architect',
  'ai-product-manager',
  'cs-grad-interview',
  'bank-mt-finance',
  'systems-dark-geek',
];

const CATEGORIES: ResumeTemplateCategory[] = [
  'ai-agent',
  'tech',
  'product',
  'academic',
  'finance',
  'geek',
];

const EXPECTED_TEMPLATE_META: Record<
  string,
  {
    roleTitle: string;
    category: ResumeTemplateCategory;
    categoryLabel: string;
    skinId: StyleSkinId;
    themeColor: string;
  }
> = {
  'agent-dev': {
    roleTitle: 'Agent 开发工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    skinId: 'agent-engineer',
    themeColor: '#c8433d',
  },
  'multimodal-llm': {
    roleTitle: '多模态大模型算法工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    skinId: 'agent-engineer',
    themeColor: '#2563eb',
  },
  'ai-fullstack': {
    roleTitle: 'AI 应用全栈工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    skinId: 'banner-modern',
    themeColor: '#2563eb',
  },
  'backend-java-go': {
    roleTitle: '后端开发工程师（Java / Go）',
    category: 'tech',
    categoryLabel: '互联网技术',
    skinId: 'classic-cn',
    themeColor: '#1e3a5f',
  },
  'frontend-mobile': {
    roleTitle: '前端 / 移动端开发工程师',
    category: 'tech',
    categoryLabel: '互联网技术',
    skinId: 'banner-modern',
    themeColor: '#0f766e',
  },
  'senior-architect': {
    roleTitle: '资深技术专家 / 架构师',
    category: 'tech',
    categoryLabel: '互联网技术',
    skinId: 'sidebar-two-col',
    themeColor: '#0f766e',
  },
  'ai-product-manager': {
    roleTitle: '高级产品经理 / AI 产品',
    category: 'product',
    categoryLabel: '产品与运营',
    skinId: 'sidebar-two-col',
    themeColor: '#6d28d9',
  },
  'cs-grad-interview': {
    roleTitle: '计算机学硕考研复试简历',
    category: 'academic',
    categoryLabel: '考研与学术',
    skinId: 'academic-cn',
    themeColor: '#8b1e24',
  },
  'bank-mt-finance': {
    roleTitle: '银行管培生 / 金融风控',
    category: 'finance',
    categoryLabel: '金融与商科',
    skinId: 'classic-cn',
    themeColor: '#1e3a5f',
  },
  'systems-dark-geek': {
    roleTitle: '开源极客 / 系统底层工程师',
    category: 'geek',
    categoryLabel: '极客与开源',
    skinId: 'dark-geek',
    themeColor: '#38bdf8',
  },
};

const LEGACY_SKIN_TO_TEMPLATE: Record<StyleSkinId, string> = {
  'agent-engineer': 'agent-dev',
  'classic-cn': 'backend-java-go',
  'banner-modern': 'ai-fullstack',
  'sidebar-two-col': 'senior-architect',
  'academic-cn': 'cs-grad-interview',
  'dark-geek': 'systems-dark-geek',
};

const CONTENT_EXPECTATIONS: Record<string, string[]> = {
  'agent-dev': ['字节跳动', '阿里云', 'LangGraph', 'MCP', 'RAG', '评测', '浙江大学'],
  'multimodal-llm': ['百度', '华为', 'PyTorch', 'vLLM', 'LoRA', 'RLHF', 'VLM'],
  'ai-fullstack': ['React', 'TypeScript', 'Next.js', 'Python', 'FastAPI', 'SSE', 'RAG'],
  'backend-java-go': ['Java', 'Go', 'Redis', 'PostgreSQL', 'Kubernetes', 'gRPC', 'QPS', 'P99'],
  'frontend-mobile': ['React', 'Vue', 'TypeScript', 'Vite', 'Core Web Vitals', '设计系统'],
  'senior-architect': ['多地域', '高可用', '99.995%', '团队', '成本'],
  'ai-product-manager': ['0 到 1', 'NPS', 'GMV', '留存', '商业化'],
  'cs-grad-interview': [
    '政治',
    '英语（一）',
    '数学（一）',
    '408',
    '总分',
    '排名',
    '科研经历',
    '论文',
    '研究计划',
  ],
  'bank-mt-finance': ['招商银行', '中信证券', '信用风险', 'Python', 'SQL', 'CFA', 'CPA'],
  'systems-dark-geek': ['Rust', 'C++', 'Linux', 'eBPF', 'Kubernetes', 'CVE', 'Star'],
};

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

function collectInlineTypes(value: unknown): string[] {
  const types: string[] = [];

  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== 'object') return;

    const record = node as Record<string, unknown>;
    if (
      typeof record.type === 'string' &&
      ['inlineCode', 'colorText', 'bgHighlight', 'iconToken'].includes(record.type)
    ) {
      types.push(record.type);
    }
    for (const child of Object.values(record)) visit(child);
  };

  visit(value);
  return types;
}

function withSkin(doc: ResumeDocument, skinId: StyleSkinId): ResumeDocument {
  return {
    ...doc,
    frontmatter: {
      ...doc.frontmatter,
      template: skinId,
    },
  };
}

function normalizeSkinAttribute(html: string): string {
  return html.replace(/data-template="[^"]*"/, 'data-template="skin"');
}

function extractSectionIds(html: string): string[] {
  return [...html.matchAll(/data-section-id="([^"]+)"/g)].map((match) => match[1] ?? '');
}

describe('V2 style skins and backward-compatible template catalog', () => {
  it('exposes 6 decoupled style skins and preserves the legacy catalog shape', () => {
    expect(STYLE_SKINS).toHaveLength(6);
    expect(STYLE_SKINS.map((skin) => skin.id)).toEqual(SKIN_IDS);
    expect(TEMPLATE_CATALOG).toHaveLength(6);
    expect(TEMPLATE_CATALOG.map((template) => template.id)).toEqual(SKIN_IDS);

    const skins: StyleSkinMeta[] = STYLE_SKINS;
    const templates: TemplateMeta[] = TEMPLATE_CATALOG;

    for (const [index, skin] of skins.entries()) {
      const legacy = templates[index]!;
      expect(skin.name.trim()).not.toBe('');
      expect(skin.description.trim()).not.toBe('');
      expect(skin.tags.length).toBeGreaterThan(0);
      expect(skin.defaultThemeColor).toMatch(/^#[0-9a-f]{6}$/i);
      expect(skin.css).toContain(`.acv-page[data-template="${skin.id}"]`);

      expect(legacy.id).toBe(skin.id);
      expect(legacy.name).toBe(skin.name);
      expect(legacy.description).toBe(skin.description);
      expect(legacy.tags).toEqual(skin.tags);
      expect(legacy.defaultThemeColor).toBe(skin.defaultThemeColor);
      expect(legacy.css).toBe(skin.css);
      expect(getStyleSkin(skin.id)).toBe(skin);
      expect(getTemplate(skin.id)).toBe(legacy);
    }

    expect(getStyleSkin('classic-cn')).toBe(STYLE_SKINS[1]);
    expect(getStyleSkin('  CLASSIC-CN  ')).toBe(STYLE_SKINS[1]);
    expect(getStyleSkin('unknown-skin')).toBe(STYLE_SKINS[0]);
    expect(getStyleSkin('')).toBe(STYLE_SKINS[0]);
    expect(getTemplate('unknown-skin')).toBe(TEMPLATE_CATALOG[0]);
    expect(getTemplate('')).toBe(TEMPLATE_CATALOG[0]);
  });

  it('keeps legacy renderer option/output types and AGENT_ENGINEER_STARTER synced with agent-dev', () => {
    const options: RenderResumeOptions = { iconColorMode: 'monochrome' };
    const doc = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
    const out: RenderResumeOutput = renderResumeHtml(doc, options);
    const templateId: TemplateId = 'agent-engineer';

    expect(options.iconColorMode).toBe('monochrome');
    expect(out.html).toContain(`data-template="${templateId}"`);
    expect(AGENT_ENGINEER_STARTER).toBe(getResumeTemplate('agent-dev').markdown);
    expect(AGENT_ENGINEER_STARTER).toBe(getTemplate('agent-engineer').starterMarkdown);
    expect(doc.diagnostics).toEqual([]);
    expect(extractSectionIds(out.html)).toEqual(
      expect.arrayContaining(['header', 'sec-教育背景', 'sec-实习经历']),
    );
  });
});

describe('V2 resume template catalog', () => {
  it('exposes 10 unique full-page resume templates with the required metadata', () => {
    const templates: ResumeTemplateMeta[] = RESUME_TEMPLATES;
    expect(templates).toHaveLength(10);
    expect(templates.map((template) => template.id)).toEqual(TEMPLATE_IDS);
    expect(new Set(templates.map((template) => template.id)).size).toBe(10);

    for (const template of templates) {
      const expected = EXPECTED_TEMPLATE_META[template.id];
      expect(expected, `unexpected template ${template.id}`).toBeDefined();
      expect(template.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(template.name.trim()).not.toBe('');
      expect(template.description.trim()).not.toBe('');
      expect(template.tags.length).toBeGreaterThan(0);
      expect(template.roleTitle).toBe(expected!.roleTitle);
      expect(template.category).toBe(expected!.category);
      expect(template.categoryLabel).toBe(expected!.categoryLabel);
      expect(template.skinId).toBe(expected!.skinId);
      expect(template.themeColor).toBe(expected!.themeColor);
      expect(CATEGORIES).toContain(template.category);
      expect(SKIN_IDS).toContain(template.skinId);
      expect(template.markdown.length).toBeGreaterThan(700);

      for (const keyword of CONTENT_EXPECTATIONS[template.id] ?? []) {
        expect(template.markdown, `${template.id} should contain ${keyword}`).toContain(keyword);
      }
    }
  });

  it('looks up resume templates by new id or legacy skin id, with agent-dev fallback', () => {
    for (const template of RESUME_TEMPLATES) {
      expect(getResumeTemplate(template.id)).toBe(template);
      expect(getResumeTemplate(`  ${template.id.toUpperCase()}  `)).toBe(template);
    }

    for (const skinId of SKIN_IDS) {
      const resolved = getResumeTemplate(skinId);
      expect(resolved.id).toBe(LEGACY_SKIN_TO_TEMPLATE[skinId]);
      expect(resolved.skinId).toBe(skinId);
    }

    expect(getResumeTemplate('not-a-template')).toBe(RESUME_TEMPLATES[0]);
    expect(getResumeTemplate('')).toBe(RESUME_TEMPLATES[0]);
    expect(getResumeTemplate('not-a-template').id).toBe('agent-dev');
  });
});

describe('V2 resume template content quality', () => {
  const icons = createIconRegistry();

  for (const template of RESUME_TEMPLATES) {
    it(`${template.id}: parses cleanly, uses real icons, and renders rich full-page content`, () => {
      const doc = parseResumeMarkdown(template.markdown);
      expect(doc.diagnostics, `${template.id} diagnostics`).toEqual([]);
      expect(doc.frontmatter.template).toBe(template.skinId);
      expect(String(doc.frontmatter.style.themeColor).toLowerCase()).toBe(
        template.themeColor.toLowerCase(),
      );

      const iconSlugs = collectIconSlugs(doc.ast);
      const rawIconSlugs = [...template.markdown.matchAll(/icon:([a-zA-Z0-9_-]+)/g)].map(
        (match) => match[1] ?? '',
      );
      expect(iconSlugs.length, `${template.id} AST icons`).toBeGreaterThan(0);
      expect(rawIconSlugs.length, `${template.id} raw icons`).toBeGreaterThan(0);
      for (const slug of [...iconSlugs, ...rawIconSlugs]) {
        expect(icons.get(slug), `${template.id}: icon:${slug}`).toBeDefined();
      }

      const sectionCount = doc.sections.filter((section) => section.id !== 'header').length;
      expect(sectionCount, `${template.id} section count`).toBeGreaterThanOrEqual(4);

      const multiColumnCount = doc.ast.filter((block) => block.type === 'multiColumn').length;
      expect(multiColumnCount, `${template.id} multi-column rows`).toBeGreaterThanOrEqual(2);

      const inlineTypes = collectInlineTypes(doc.ast);
      expect(inlineTypes, `${template.id} backtick pills`).toContain('inlineCode');
      expect(
        inlineTypes.includes('colorText') || inlineTypes.includes('bgHighlight'),
        `${template.id} !c/!bg styling`,
      ).toBe(true);

      const out = renderResumeHtml(doc, { icons });
      expect(out.html.length, `${template.id} html size`).toBeGreaterThan(700);
      expect(out.html).toContain(`data-template="${template.skinId}"`);
      expect(out.html).toContain('data-section-id="header"');
      expect(out.html).toContain('class="acv-cols"');
      expect(out.html).toContain('<code>');
      expect(out.html).toContain('<svg');
      expect(out.html).not.toContain('class="acv-icon-missing"');
      expect(out.html).toMatch(/style="(?:color|background):#[0-9a-f]{3,6}"/i);

      const renderedSectionCount = (
        out.html.match(/<section class="acv-section" data-section-id="sec-/g) ?? []
      ).length;
      expect(renderedSectionCount, `${template.id} rendered sections`).toBeGreaterThanOrEqual(4);

      const visibleText = out.html.replace(/<[^>]+>/g, '').replace(/\s+/g, '');
      expect(visibleText.length, `${template.id} visible text size`).toBeGreaterThan(700);
    });
  }

  it('renders the cs-grad-interview initial exam GFM score table with all required fields', () => {
    const template = getResumeTemplate('cs-grad-interview');
    const doc = parseResumeMarkdown(template.markdown);
    const icons = createIconRegistry();
    const out = renderResumeHtml(doc, { icons });

    expect(doc.ast.some((block) => block.type === 'table')).toBe(true);
    expect(out.html).toContain('<table class="acv-table">');
    expect(out.html).toContain('<thead>');
    expect(out.html).toContain('<tbody>');
    expect(out.html).toContain('text-align:right');
    for (const field of ['政治', '英语（一）', '数学（一）', '408', '总分', '排名']) {
      expect(out.html).toContain(field);
    }
  });
});

describe('V2 lossless cross-skin rendering', () => {
  const icons = createIconRegistry();

  for (const template of RESUME_TEMPLATES) {
    it(`${template.id}: renders losslessly with every one of the 6 style skins`, () => {
      const original = parseResumeMarkdown(template.markdown);
      const snapshot = JSON.stringify(original);
      const baseline = renderResumeHtml(original, { icons });
      const baselineNormalized = normalizeSkinAttribute(baseline.html);
      const sectionIds = extractSectionIds(baseline.html);

      expect(sectionIds).toEqual(expect.arrayContaining(['header']));
      expect(sectionIds.filter((id) => id.startsWith('sec-')).length).toBeGreaterThanOrEqual(4);

      for (const skin of STYLE_SKINS) {
        const switched = withSkin(original, skin.id);
        const out = renderResumeHtml(switched, { icons });

        expect(out.html).toContain(`data-template="${skin.id}"`);
        expect(out.css).toContain(`.acv-page[data-template="${skin.id}"]`);
        expect(normalizeSkinAttribute(out.html)).toBe(baselineNormalized);
        expect(extractSectionIds(out.html)).toEqual(sectionIds);
        expect(out.html).toContain('class="acv-cols"');
        expect(out.html).toContain('<code>');
        expect(out.html).toContain('<svg');
        expect(out.html).not.toContain('class="acv-icon-missing"');
      }

      expect(JSON.stringify(original)).toBe(snapshot);
    });
  }
});
