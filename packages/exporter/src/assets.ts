import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';

const IMAGE_MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;
const SAFE_DATA_IMAGE_PATTERN =
  /^data:image\/(?:png|jpe?g|gif|webp|avif|svg\+xml)(?:;[^,]*)?,/i;
const URL_SCHEME_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

function isContainedPath(rootPath: string, candidatePath: string): boolean {
  const relative = path.relative(rootPath, candidatePath);
  return (
    relative === '' ||
    (relative !== '..' &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative))
  );
}

function resolveBaseDir(baseDir?: string): string {
  const rawBaseDir = baseDir?.trim() || process.cwd();
  const absoluteBaseDir = path.resolve(rawBaseDir);
  try {
    return realpathSync(absoluteBaseDir);
  } catch {
    return absoluteBaseDir;
  }
}

export function createBaseDirAssetResolver(
  baseDir?: string,
): (src: string) => string {
  const resolvedBaseDir = resolveBaseDir(baseDir);

  return (src: string): string => {
    if (typeof src !== 'string') return '';
    const value = src.trim();
    if (!value || CONTROL_CHAR_PATTERN.test(value)) return '';

    if (/^https?:\/\//i.test(value)) return value;
    if (/^data:/i.test(value)) {
      return SAFE_DATA_IMAGE_PATTERN.test(value) ? value : '';
    }
    if (URL_SCHEME_PATTERN.test(value) || path.isAbsolute(value)) return '';

    const extension = path.extname(value).toLowerCase();
    const mimeType = IMAGE_MIME_TYPES[extension];
    if (!mimeType) return '';

    const targetPath = path.resolve(resolvedBaseDir, value);
    if (!isContainedPath(resolvedBaseDir, targetPath)) return '';

    let realBaseDir: string;
    let realTargetPath: string;
    try {
      realBaseDir = realpathSync(resolvedBaseDir);
      realTargetPath = realpathSync(targetPath);
    } catch {
      return '';
    }

    if (!isContainedPath(realBaseDir, realTargetPath)) return '';

    try {
      if (!statSync(realTargetPath).isFile()) return '';
      const encoded = readFileSync(realTargetPath).toString('base64');
      return `data:${mimeType};base64,${encoded}`;
    } catch {
      return '';
    }
  };
}
