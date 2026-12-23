import { Document, isMap, parseDocument } from 'yaml';
import type {
  ResumeFrontmatter,
  ResumeFrontmatterPatch,
} from './types.js';

export interface FrontmatterBlock {
  yamlStart: number;
  yamlEnd: number;
  afterClosing: number;
  lineEnding: string;
  yamlText: string;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) {
    return true;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((value, index) => valuesEqual(value, right[index]))
    );
  }
  if (isPlainRecord(left) && isPlainRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    return (
      leftKeys.length === rightKeys.length &&
      leftKeys.every((key) => key in right && valuesEqual(left[key], right[key]))
    );
  }
  return false;
}

function hasDefinedEntries(value: Record<string, unknown>): boolean {
  return Object.values(value).some((entry) => entry !== undefined);
}

function applyPatch(
  doc: Document,
  path: Array<string>,
  patch: Record<string, unknown>,
): boolean {
  let changed = false;

  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) {
      continue;
    }

    const childPath = [...path, key];
    if (isPlainRecord(value)) {
      if (!hasDefinedEntries(value)) {
        continue;
      }
      const currentNode = doc.getIn(childPath, true);
      if (currentNode !== undefined && !isMap(currentNode)) {
        doc.setIn(childPath, doc.createNode({}));
        changed = true;
      }
      changed = applyPatch(doc, childPath, value) || changed;
      continue;
    }

    const currentValue = doc.getIn(childPath);
    if (!valuesEqual(currentValue, value)) {
      doc.setIn(childPath, value);
      changed = true;
    }
  }

  return changed;
}

function normalizeLineEndings(yaml: string, lineEnding: string): string {
  const withoutMarker = yaml.replace(/^---\r?\n/, '').replace(/\r?\n$/, '');
  return lineEnding === '\r\n'
    ? withoutMarker.replace(/\r?\n/g, '\r\n')
    : withoutMarker.replace(/\r\n/g, '\n');
}

function serializeYamlDocument(doc: Document, lineEnding: string): string {
  return normalizeLineEndings(doc.toString({ lineWidth: 0 }), lineEnding);
}

export function locateFrontmatter(raw: string): FrontmatterBlock | null {
  const firstNewline = raw.indexOf('\n');
  if (firstNewline === -1) {
    return null;
  }

  const firstLine = raw.slice(0, firstNewline).replace(/\r$/, '');
  if (firstLine !== '---') {
    return null;
  }

  const lineEnding = raw[firstNewline - 1] === '\r' ? '\r\n' : '\n';
  let cursor = firstNewline + 1;

  while (cursor <= raw.length) {
    const newlineIndex = raw.indexOf('\n', cursor);
    const lineEnd = newlineIndex === -1 ? raw.length : newlineIndex;
    const contentEnd =
      lineEnd > cursor && raw[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
    const line = raw.slice(cursor, contentEnd);

    if (/^---[ \t]*$/.test(line)) {
      return {
        yamlStart: firstNewline + 1,
        yamlEnd: cursor,
        afterClosing: newlineIndex === -1 ? lineEnd : newlineIndex + 1,
        lineEnding,
        yamlText: raw.slice(firstNewline + 1, cursor),
      };
    }

    if (newlineIndex === -1) {
      break;
    }
    cursor = newlineIndex + 1;
  }

  return null;
}

export function updateFrontmatter(
  raw: string,
  patch: ResumeFrontmatterPatch,
): string {
  if (!hasDefinedEntries(patch as Record<string, unknown>)) {
    return raw;
  }

  const block = locateFrontmatter(raw);
  if (!block) {
    const lineEnding = raw.includes('\r\n') ? '\r\n' : '\n';
    const doc = new Document({});
    applyPatch(doc, [], patch as Record<string, unknown>);
    const yaml = serializeYamlDocument(doc, lineEnding);
    return `---${lineEnding}${yaml}${yaml ? lineEnding : ''}---${lineEnding}${raw}`;
  }

  const doc = parseDocument(block.yamlText, { keepSourceTokens: true });
  if (doc.errors.length > 0) {
    throw new Error(`Cannot update invalid YAML frontmatter: ${doc.errors[0]?.message}`);
  }

  const changed = applyPatch(doc, [], patch as Record<string, unknown>);
  if (!changed) {
    return raw;
  }

  const yaml = serializeYamlDocument(doc, block.lineEnding);
  return (
    raw.slice(0, block.yamlStart) +
    yaml +
    (yaml ? block.lineEnding : '') +
    raw.slice(block.yamlEnd)
  );
}

export function renderFrontmatterBlock(
  source: string,
  frontmatter: ResumeFrontmatter,
): string {
  const block = locateFrontmatter(source);
  const lineEnding = block?.lineEnding ?? (source.includes('\r\n') ? '\r\n' : '\n');
  let doc: Document;

  if (block) {
    doc = parseDocument(block.yamlText, { keepSourceTokens: true });
  } else {
    doc = new Document({});
  }

  if (block && doc.errors.length > 0) {
    doc = new Document({});
  }

  applyPatch(doc, [], frontmatter as Record<string, unknown>);
  const yaml = serializeYamlDocument(doc, lineEnding);
  return `---${lineEnding}${yaml}${yaml ? lineEnding : ''}---`;
}
