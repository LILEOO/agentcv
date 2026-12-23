import { sanitizeSvg } from './sanitize.js';
import type {
  CustomIconManifest,
  CustomIconManifestEntry,
  IconCategory,
  IconEntry,
  IconFormat,
} from './types.js';

const IMAGE_DATA_URI =
  /^data:(image\/(?:png|webp|jpeg|jpg|gif));base64,([a-z0-9+/=\s]+)$/i;

export function isIconCategory(value: unknown): value is IconCategory {
  return value === 'tech-brand' || value === 'contact-ui' || value === 'custom';
}

export function normalizeIconSlug(value: string): string {
  return value.trim().normalize('NFKC').toLowerCase();
}

export function sanitizeAliases(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];
  const seen = new Set<string>();
  const aliases: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    const key = normalizeIconSlug(trimmed);
    if (!trimmed || seen.has(key)) continue;
    seen.add(key);
    aliases.push(trimmed);
  }

  return aliases;
}

export function parseImageDataUri(
  value: string,
): { mime: string; data: string } | null {
  if (typeof value !== 'string') return null;

  const match = IMAGE_DATA_URI.exec(value.trim());
  if (!match) return null;

  const data = match[2].replace(/\s+/g, '');
  if (!data) return null;

  return { mime: match[1].toLowerCase(), data };
}

export function normalizeManifest(raw: unknown): CustomIconManifest {
  if (!raw || typeof raw !== 'object') return { icons: {} };

  const iconsRaw = (raw as { icons?: unknown }).icons;
  if (!iconsRaw || typeof iconsRaw !== 'object' || Array.isArray(iconsRaw)) {
    return { icons: {} };
  }

  const icons: Record<string, CustomIconManifestEntry> = {};

  for (const [key, value] of Object.entries(iconsRaw as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;

    const record = value as Record<string, unknown>;
    const entry: CustomIconManifestEntry = {};

    if (typeof record.name === 'string' && record.name.trim()) {
      entry.name = record.name.trim();
    }

    if (record.aliases !== undefined) {
      const aliases = sanitizeAliases(record.aliases);
      if (aliases.length > 0) entry.aliases = aliases;
    }

    if (isIconCategory(record.category)) {
      entry.category = record.category;
    }

    if (typeof record.brandHex === 'string' && record.brandHex.trim()) {
      entry.brandHex = record.brandHex.trim();
    }

    icons[key] = entry;
  }

  return { icons };
}

export interface CreateCustomIconEntryOptions {
  slug: string;
  format: IconFormat;
  content: string;
  fallbackName?: string;
  meta?: CustomIconManifestEntry;
}

export function createCustomIconEntry(
  options: CreateCustomIconEntryOptions,
): IconEntry | null {
  const slug = normalizeIconSlug(options.slug);
  if (!slug) return null;

  let content: string;

  if (options.format === 'svg') {
    const sanitized = sanitizeSvg(options.content);
    if (!sanitized.ok) return null;
    content = sanitized.svg;
  } else if (options.format === 'image') {
    const parsed = parseImageDataUri(options.content);
    if (!parsed) return null;
    content = `data:${parsed.mime};base64,${parsed.data}`;
  } else {
    return null;
  }

  const meta = options.meta ?? {};
  const fallbackName = (options.fallbackName ?? slug).trim() || slug;
  const name = (meta.name ?? fallbackName).trim() || slug;

  const entry: IconEntry = {
    slug,
    name,
    aliases: sanitizeAliases(meta.aliases),
    category: isIconCategory(meta.category) ? meta.category : 'custom',
    source: 'custom',
    format: options.format,
    content,
  };

  if (meta.brandHex?.trim()) {
    entry.brandHex = meta.brandHex.trim();
  }

  return entry;
}
