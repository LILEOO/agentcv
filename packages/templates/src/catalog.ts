import {
  ACADEMIC_CN_STARTER,
  AGENT_ENGINEER_STARTER,
  BANNER_MODERN_STARTER,
  CLASSIC_CN_STARTER,
  DARK_GEEK_STARTER,
  SIDEBAR_TWO_COL_STARTER,
} from './starters.js';
import { RESUME_TEMPLATES } from './resume-templates.js';
import {
  ACADEMIC_CN_THEME_CSS,
  AGENT_ENGINEER_THEME_CSS,
  BANNER_MODERN_THEME_CSS,
  BASE_CSS,
  CLASSIC_CN_THEME_CSS,
  DARK_GEEK_THEME_CSS,
  SIDEBAR_TWO_COL_THEME_CSS,
} from './theme-css.js';
import type {
  ResumeTemplateMeta,
  StyleSkinId,
  StyleSkinMeta,
  TemplateId,
  TemplateMeta,
} from './types.js';

function composeCss(themeCss: string): string {
  return `${BASE_CSS}\n${themeCss}`;
}

export const STYLE_SKINS: StyleSkinMeta[] = [
  {
    id: 'agent-engineer',
    name: 'Agent 工程师',
    description: '紧凑高密度技术排版，彩色章节标题与技能胶囊，适合 AI / Agent / 后端工程师。',
    tags: ['tech', 'ai', 'agent', 'compact'],
    defaultThemeColor: '#c8433d',
    css: composeCss(AGENT_ENGINEER_THEME_CSS),
  },
  {
    id: 'classic-cn',
    name: '经典中文',
    description: '稳重商务的中文经典版式，清晰分割线与居中页头，适合大厂校招和社招。',
    tags: ['classic', 'corporate', 'campus', 'cn'],
    defaultThemeColor: '#1e3a5f',
    css: composeCss(CLASSIC_CN_THEME_CSS),
  },
  {
    id: 'banner-modern',
    name: '现代横幅',
    description: '通栏主题色页头与高对比白色文字，适合产品、前端与运营岗位。',
    tags: ['modern', 'banner', 'colorful'],
    defaultThemeColor: '#2563eb',
    css: composeCss(BANNER_MODERN_THEME_CSS),
  },
  {
    id: 'sidebar-two-col',
    name: '双栏侧标',
    description: '每节左侧窄栏标题、右侧正文的清晰双栏结构，适合资深社招与管理岗。',
    tags: ['two-column', 'sidebar', 'senior', 'management'],
    defaultThemeColor: '#0f766e',
    css: composeCss(SIDEBAR_TWO_COL_THEME_CSS),
  },
  {
    id: 'academic-cn',
    name: '学术中文',
    description: '宋体学术排版与三线成绩表，适合考研复试、科研与论文申请。',
    tags: ['academic', 'research', 'serif', 'cn'],
    defaultThemeColor: '#8b1e24',
    css: composeCss(ACADEMIC_CN_THEME_CSS),
  },
  {
    id: 'dark-geek',
    name: '暗黑极客',
    description: '终端与 IDE 风格的暗色主题，适合开源作者、安全与底层工程师。',
    tags: ['dark', 'geek', 'terminal', 'developer'],
    defaultThemeColor: '#38bdf8',
    css: composeCss(DARK_GEEK_THEME_CSS),
  },
];

const SKIN_STARTER_MARKDOWN: Record<StyleSkinId, string> = {
  'agent-engineer': AGENT_ENGINEER_STARTER,
  'classic-cn': CLASSIC_CN_STARTER,
  'banner-modern': BANNER_MODERN_STARTER,
  'sidebar-two-col': SIDEBAR_TWO_COL_STARTER,
  'academic-cn': ACADEMIC_CN_STARTER,
  'dark-geek': DARK_GEEK_STARTER,
};

export const TEMPLATE_CATALOG: TemplateMeta[] = STYLE_SKINS.map((skin) => ({
  id: skin.id,
  name: skin.name,
  description: skin.description,
  tags: [...skin.tags],
  defaultThemeColor: skin.defaultThemeColor,
  starterMarkdown: SKIN_STARTER_MARKDOWN[skin.id],
  css: skin.css,
}));

const STYLE_SKIN_BY_ID = new Map<string, StyleSkinMeta>(
  STYLE_SKINS.map((skin) => [skin.id, skin]),
);

export function getStyleSkin(id: string): StyleSkinMeta {
  if (typeof id === 'string') {
    const normalized = id.trim().toLowerCase() as StyleSkinId;
    const skin = STYLE_SKIN_BY_ID.get(normalized);
    if (skin) return skin;
  }
  return STYLE_SKINS[0];
}

const TEMPLATE_BY_ID = new Map<string, TemplateMeta>(
  TEMPLATE_CATALOG.map((template) => [template.id, template]),
);

export function getTemplate(id: string): TemplateMeta {
  if (typeof id === 'string') {
    const normalized = id.trim().toLowerCase() as TemplateId;
    const template = TEMPLATE_BY_ID.get(normalized);
    if (template) return template;
  }
  return TEMPLATE_CATALOG[0];
}

export { RESUME_TEMPLATES };

const RESUME_TEMPLATE_BY_ID = new Map<string, ResumeTemplateMeta>(
  RESUME_TEMPLATES.map((template) => [template.id, template]),
);

const RESUME_TEMPLATE_BY_LEGACY_SKIN = new Map<string, ResumeTemplateMeta>();
for (const template of RESUME_TEMPLATES) {
  if (!RESUME_TEMPLATE_BY_LEGACY_SKIN.has(template.skinId)) {
    RESUME_TEMPLATE_BY_LEGACY_SKIN.set(template.skinId, template);
  }
}

export function getResumeTemplate(id: string): ResumeTemplateMeta {
  if (typeof id === 'string') {
    const normalized = id.trim().toLowerCase();
    const byId = RESUME_TEMPLATE_BY_ID.get(normalized);
    if (byId) return byId;

    const byLegacySkin = RESUME_TEMPLATE_BY_LEGACY_SKIN.get(normalized);
    if (byLegacySkin) return byLegacySkin;
  }
  return RESUME_TEMPLATES[0];
}
