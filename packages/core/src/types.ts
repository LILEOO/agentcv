export interface OverlayConfig {
  src: string;
  shape: 'rect' | 'rounded' | 'circle' | 'strip';
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}

export interface ResumeStyle {
  themeColor: string;
  textColor: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  marginX: number;
  marginY: number;
  sectionGap: number;
  justify: boolean;
  targetPages: number;
  iconScale: number;
  customCss: string;
}

export interface ResumeFrontmatter {
  schemaVersion: number;
  template: string;
  style: ResumeStyle;
  avatar?: OverlayConfig;
  schoolBadge?: OverlayConfig;
  [key: string]: unknown;
}

export type ResumeFrontmatterPatch = Partial<
  Omit<ResumeFrontmatter, 'style' | 'avatar' | 'schoolBadge'>
> & {
  style?: Partial<ResumeStyle>;
  avatar?: Partial<OverlayConfig>;
  schoolBadge?: Partial<OverlayConfig>;
};

export interface SectionSpan {
  start: number;
  end: number;
}

export interface ResumeSection {
  id: string;
  title: string;
  headingMarkdown: string;
  bodyMarkdown: string;
  index: number;
  span: SectionSpan;
}

export interface DiagnosticWarning {
  code: string;
  message: string;
  line?: number;
}

export interface TextNode {
  type: 'text';
  value: string;
}

export interface BoldNode {
  type: 'bold';
  children: ResumeInlineNode[];
}

export interface ItalicNode {
  type: 'italic';
  children: ResumeInlineNode[];
}

export interface InlineCodeNode {
  type: 'inlineCode';
  value: string;
}

export interface LinkNode {
  type: 'link';
  url: string;
  title?: string;
  children: ResumeInlineNode[];
}

export interface IconTokenNode {
  type: 'iconToken';
  slug: string;
}

export interface ColorTextNode {
  type: 'colorText';
  color: string;
  children: ResumeInlineNode[];
}

export interface BgHighlightNode {
  type: 'bgHighlight';
  color: string;
  children: ResumeInlineNode[];
}

export interface HtmlCommentNode {
  type: 'htmlComment';
  value: string;
}

export type ResumeInlineNode =
  | TextNode
  | BoldNode
  | ItalicNode
  | InlineCodeNode
  | LinkNode
  | IconTokenNode
  | ColorTextNode
  | BgHighlightNode
  | HtmlCommentNode;

export interface HeadingNode {
  type: 'heading';
  depth: 1 | 2 | 3;
  children: ResumeInlineNode[];
}

export interface ParagraphNode {
  type: 'paragraph';
  children: ResumeInlineNode[];
}

export interface BulletListNode {
  type: 'bulletList';
  items: ResumeInlineNode[][];
}

export interface OrderedListNode {
  type: 'orderedList';
  start: number;
  items: ResumeInlineNode[][];
}

export type TableAlign = 'left' | 'right' | 'center' | null;

export interface TableNode {
  type: 'table';
  align: TableAlign[];
  header: ResumeInlineNode[][];
  rows: ResumeInlineNode[][][];
}

export interface ThematicBreakNode {
  type: 'thematicBreak';
}

export interface MultiColumnNode {
  type: 'multiColumn';
  columns: ResumeInlineNode[][];
}

export type ResumeBlockNode =
  | HeadingNode
  | ParagraphNode
  | BulletListNode
  | OrderedListNode
  | TableNode
  | ThematicBreakNode
  | MultiColumnNode
  | HtmlCommentNode;

export type ResumeAst = ResumeBlockNode[];

export interface ResumeDocument {
  frontmatter: ResumeFrontmatter;
  ast: ResumeAst;
  bodyMarkdown: string;
  rawSource: string;
  sections: ResumeSection[];
  sectionSpans: Record<string, SectionSpan>;
  diagnostics: DiagnosticWarning[];
}

export interface AutoFitResult {
  fitted: boolean;
  targetPages: number;
  targetHeightMm: number;
  finalHeightMm: number;
  overflowMm: number;
  suggestedTrimLines: number;
  appliedStyle: ResumeStyle;
  stepsTried: number;
}

export const ICON_SCALE_MIN = 0.85;
export const ICON_SCALE_MAX = 1.8;
export const DEFAULT_ICON_SCALE = 1.25;

export function clampIconScale(
  value: unknown,
  fallback: number = DEFAULT_ICON_SCALE,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const clamped = Math.min(ICON_SCALE_MAX, Math.max(ICON_SCALE_MIN, value));
  return Math.round(clamped * 100) / 100;
}

export const DEFAULT_STYLE: ResumeStyle = {
  themeColor: '#c8433d',
  textColor: '#1f2328',
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, sans-serif",
  fontSize: 13.5,
  lineHeight: 1.55,
  marginX: 14,
  marginY: 12,
  sectionGap: 10,
  justify: true,
  targetPages: 1,
  iconScale: DEFAULT_ICON_SCALE,
  customCss: '',
};
