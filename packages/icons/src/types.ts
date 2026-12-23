export type IconCategory = 'tech-brand' | 'contact-ui' | 'custom';
export type IconSource = 'builtin' | 'custom';
export type IconFormat = 'svg' | 'image';
export type IconColorMode = 'brand' | 'monochrome';

export interface IconEntry {
  slug: string;
  name: string;
  aliases: string[];
  category: IconCategory;
  source: IconSource;
  format: IconFormat;
  content: string;
  brandHex?: string;
}

export interface SearchIconsOptions {
  category?: IconCategory;
  limit?: number;
}

export interface RenderInlineIconOptions {
  colorMode?: IconColorMode;
}

export interface IconRegistry {
  get(slug: string): IconEntry | undefined;
  search(query: string, opts?: SearchIconsOptions): IconEntry[];
  list(category?: IconCategory): IconEntry[];
  register(entry: IconEntry): void;
  renderInlineHtml(slug: string, opts?: RenderInlineIconOptions): string;
}

export interface CustomIconManifestEntry {
  name?: string;
  aliases?: string[];
  category?: IconCategory;
  brandHex?: string;
}

export interface CustomIconManifest {
  icons: Record<string, CustomIconManifestEntry>;
}

export interface SaveCustomIconInput {
  slug: string;
  format: IconFormat;
  content: string;
  name?: string;
  aliases?: string[];
  category?: IconCategory;
  brandHex?: string;
}
