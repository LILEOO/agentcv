import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import {
  createCustomIconEntry,
  normalizeIconSlug,
  normalizeManifest,
  parseImageDataUri,
  sanitizeAliases,
} from './custom-loader.js';
import { sanitizeSvg } from './sanitize.js';
import type {
  CustomIconManifest,
  CustomIconManifestEntry,
  IconEntry,
  SaveCustomIconInput,
} from './types.js';

export * from './index.js';

const SUPPORTED_EXTENSIONS = new Set(['.svg', '.png', '.webp']);

function isMissingDirectoryError(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

function isSafeSlug(slug: string): boolean {
  if (!slug || slug === '.' || slug === '..') return false;
  if (slug.startsWith('.') || slug.endsWith('.')) return false;
  if (slug.includes('/') || slug.includes('\\') || slug.includes('\0')) return false;
  if (slug.includes('..')) return false;
  return !/[\u0000-\u001f\u007f]/.test(slug);
}

async function readManifestFile(dirPath: string): Promise<CustomIconManifest> {
  try {
    const raw = await readFile(join(dirPath, 'manifest.json'), 'utf8');
    return normalizeManifest(JSON.parse(raw) as unknown);
  } catch {
    return { icons: {} };
  }
}

function findManifestEntry(
  manifest: CustomIconManifest,
  baseName: string,
  slug: string,
): CustomIconManifestEntry {
  const exactBase = manifest.icons[baseName];
  if (exactBase) return exactBase;

  const exactSlug = manifest.icons[slug];
  if (exactSlug) return exactSlug;

  for (const [key, value] of Object.entries(manifest.icons)) {
    if (normalizeIconSlug(key) === slug) return value;
  }

  return {};
}

export async function loadCustomIconsFromDir(dirPath: string): Promise<IconEntry[]> {
  if (typeof dirPath !== 'string' || !dirPath.trim()) return [];

  let dirents;
  try {
    dirents = await readdir(dirPath, { withFileTypes: true });
  } catch (error) {
    if (isMissingDirectoryError(error)) return [];
    throw error;
  }

  const manifest = await readManifestFile(dirPath);
  const filenames = dirents
    .filter((dirent) => dirent.isFile() || dirent.isSymbolicLink())
    .map((dirent) => dirent.name)
    .sort((left, right) => left.localeCompare(right));

  const entriesBySlug = new Map<string, IconEntry>();

  for (const filename of filenames) {
    const extension = extname(filename).toLowerCase();
    if (!SUPPORTED_EXTENSIONS.has(extension)) continue;

    const baseName = filename.slice(0, -extension.length);
    const slug = normalizeIconSlug(baseName);
    if (!slug) continue;

    try {
      const meta = findManifestEntry(manifest, baseName, slug);
      let entry: IconEntry | null;

      if (extension === '.svg') {
        const rawSvg = await readFile(join(dirPath, filename), 'utf8');
        entry = createCustomIconEntry({
          slug,
          fallbackName: baseName,
          meta,
          format: 'svg',
          content: rawSvg,
        });
      } else {
        const bytes = await readFile(join(dirPath, filename));
        const mime = extension === '.png' ? 'image/png' : 'image/webp';
        const dataUri = `data:${mime};base64,${bytes.toString('base64')}`;
        entry = createCustomIconEntry({
          slug,
          fallbackName: baseName,
          meta,
          format: 'image',
          content: dataUri,
        });
      }

      if (!entry) continue;

      const existing = entriesBySlug.get(slug);
      if (existing?.format === 'svg') continue;
      if (existing?.format === 'image' && entry.format === 'image') continue;

      entriesBySlug.set(slug, entry);
    } catch {
      continue;
    }
  }

  return Array.from(entriesBySlug.values());
}

export async function saveCustomIconToDir(
  dirPath: string,
  input: SaveCustomIconInput,
): Promise<IconEntry> {
  if (typeof dirPath !== 'string' || !dirPath.trim()) {
    throw new Error('Icon directory path is required');
  }

  if (!input || typeof input !== 'object') {
    throw new Error('Custom icon input is required');
  }

  const rawSlug = typeof input.slug === 'string' ? input.slug.trim() : '';
  if (!isSafeSlug(rawSlug)) {
    throw new Error('Icon slug must be a safe file name without path separators');
  }

  const slug = normalizeIconSlug(rawSlug);
  if (!slug) throw new Error('Icon slug is required');

  let normalizedContent: string;
  let extension: '.svg' | '.png' | '.webp';

  if (input.format === 'svg') {
    const sanitized = sanitizeSvg(input.content);
    if (!sanitized.ok) throw new Error(`Invalid SVG: ${sanitized.reason}`);
    normalizedContent = sanitized.svg;
    extension = '.svg';
  } else if (input.format === 'image') {
    const parsed = parseImageDataUri(input.content);
    if (!parsed || (parsed.mime !== 'image/png' && parsed.mime !== 'image/webp')) {
      throw new Error('Image icons must be PNG or WebP data URIs');
    }
    normalizedContent = `data:${parsed.mime};base64,${parsed.data}`;
    extension = parsed.mime === 'image/png' ? '.png' : '.webp';
  } else {
    throw new Error(`Unsupported icon format: ${String(input.format)}`);
  }

  await mkdir(dirPath, { recursive: true });

  const existingManifest = await readManifestFile(dirPath);
  const oldMeta = findManifestEntry(existingManifest, rawSlug, slug);

  const meta: CustomIconManifestEntry = {
    name: (input.name ?? oldMeta.name ?? rawSlug).trim() || rawSlug,
    aliases:
      input.aliases !== undefined ? sanitizeAliases(input.aliases) : oldMeta.aliases ?? [],
    category: input.category ?? oldMeta.category ?? 'custom',
  };

  const brandHex =
    input.brandHex !== undefined ? input.brandHex.trim() : oldMeta.brandHex?.trim();
  if (brandHex) meta.brandHex = brandHex;

  const entry = createCustomIconEntry({
    slug,
    fallbackName: rawSlug,
    meta,
    format: input.format,
    content: normalizedContent,
  });
  if (!entry) throw new Error('Failed to create custom icon entry');

  const filePath = join(dirPath, `${slug}${extension}`);
  if (input.format === 'image') {
    const parsed = parseImageDataUri(normalizedContent);
    if (!parsed) throw new Error('Image icons must be PNG or WebP data URIs');
    await writeFile(filePath, Buffer.from(parsed.data, 'base64'));
  } else {
    await writeFile(filePath, normalizedContent, 'utf8');
  }

  for (const otherExtension of ['.svg', '.png', '.webp']) {
    if (otherExtension === extension) continue;
    await rm(join(dirPath, `${slug}${otherExtension}`), { force: true });
  }

  const icons: Record<string, CustomIconManifestEntry> = {};
  for (const [key, value] of Object.entries(existingManifest.icons)) {
    if (normalizeIconSlug(key) !== slug) icons[key] = value;
  }
  icons[slug] = meta;

  await writeFile(
    join(dirPath, 'manifest.json'),
    `${JSON.stringify({ icons }, null, 2)}\n`,
    'utf8',
  );

  return entry;
}
