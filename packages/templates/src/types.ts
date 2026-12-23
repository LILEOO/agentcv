import type { IconRegistry } from '@agentcv/icons';

export type TemplateId =
  | 'agent-engineer'
  | 'classic-cn'
  | 'banner-modern'
  | 'sidebar-two-col'
  | 'academic-cn'
  | 'dark-geek';

export type StyleSkinId = TemplateId;

export interface StyleSkinMeta {
  id: StyleSkinId;
  name: string;
  description: string;
  tags: string[];
  defaultThemeColor: string;
  css: string;
}

export type ResumeTemplateCategory =
  | 'ai-agent'
  | 'tech'
  | 'product'
  | 'academic'
  | 'finance'
  | 'geek';

export interface ResumeTemplateMeta {
  id: string;
  name: string;
  roleTitle: string;
  category: ResumeTemplateCategory;
  categoryLabel: string;
  description: string;
  tags: string[];
  skinId: StyleSkinId;
  themeColor: string;
  markdown: string;
}

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  description: string;
  tags: string[];
  defaultThemeColor: string;
  starterMarkdown: string;
  css: string;
}

export interface RenderResumeOptions {
  icons?: IconRegistry;
  iconColorMode?: 'brand' | 'monochrome';
  standalone?: boolean;
  resolveAssetUrl?: (src: string) => string;
}

export interface RenderResumeOutput {
  html: string;
  css: string;
  fullDocumentHtml?: string;
}
