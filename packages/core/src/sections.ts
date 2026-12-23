import { cleanSectionTitle, parseResumeMarkdown } from './parser.js';
import type { ResumeDocument, ResumeSection } from './types.js';

function detectLineEnding(raw: string): string {
  return raw.includes('\r\n') ? '\r\n' : '\n';
}

function stripOuterBlankLines(markdown: string): string {
  return markdown
    .replace(/^(?:[ \t]*\r?\n)+/, '')
    .replace(/(?:\r?\n[ \t]*)+$/, '');
}

function countBodyLines(markdown: string): number {
  const trimmed = stripOuterBlankLines(markdown);
  return trimmed.length === 0 ? 0 : trimmed.split(/\r?\n/).length;
}

function requireSection(doc: ResumeDocument, sectionId: string): ResumeSection {
  const section = doc.sections.find((candidate) => candidate.id === sectionId);
  if (!section) {
    throw new Error(`Section not found: ${sectionId}`);
  }
  return section;
}

function bodyOffsetForSection(raw: string, section: ResumeSection): number {
  if (section.id === 'header') {
    return section.span.start;
  }

  const headingEnd = section.span.start + section.headingMarkdown.length;
  if (raw.startsWith('\r\n', headingEnd)) {
    return headingEnd + 2;
  }
  if (raw[headingEnd] === '\n') {
    return headingEnd + 1;
  }
  return headingEnd;
}

function leadingBlankLine(prefix: string, lineEnding: string): string {
  if (prefix.length === 0) {
    return '';
  }
  if (prefix.endsWith(`${lineEnding}${lineEnding}`)) {
    return '';
  }
  if (prefix.endsWith(lineEnding)) {
    return lineEnding;
  }
  return `${lineEnding}${lineEnding}`;
}

function trailingBlankLine(value: string, lineEnding: string): string {
  if (value.endsWith(`${lineEnding}${lineEnding}`)) {
    return value;
  }
  if (value.endsWith(lineEnding)) {
    return value + lineEnding;
  }
  return value + lineEnding + lineEnding;
}

function nextSectionId(doc: ResumeDocument, title: string): string {
  const cleanTitle = cleanSectionTitle(title) || 'section';
  const baseId = `sec-${cleanTitle.toLowerCase().replace(/\s+/g, '-')}`;
  const usedIds = new Set(doc.sections.map((section) => section.id));
  let candidate = baseId;
  let suffix = 2;

  while (usedIds.has(candidate)) {
    candidate = `${baseId}-${suffix}`;
    suffix += 1;
  }
  return candidate;
}

export function patchSection(
  raw: string,
  sectionId: string,
  newBodyMarkdown: string,
): { content: string; diffSummary: string } {
  const doc = parseResumeMarkdown(raw);
  const section = requireSection(doc, sectionId);
  const lineEnding = detectLineEnding(raw);
  const body = stripOuterBlankLines(newBodyMarkdown);
  const suffix = raw.slice(section.span.end);
  let content: string;

  if (section.id === 'header') {
    const prefix = raw.slice(0, section.span.start);
    let replacement = '';
    if (body.length > 0) {
      replacement = (prefix.length > 0 ? lineEnding : '') + body;
    }
    if (suffix.length > 0) {
      replacement += lineEnding + (body.length > 0 ? lineEnding : '');
    } else if (body.length > 0) {
      replacement += lineEnding;
    }
    content = prefix + replacement + suffix;
  } else {
    const bodyOffset = bodyOffsetForSection(raw, section);
    const prefix = raw.slice(0, bodyOffset);
    let replacement = body.length > 0 ? lineEnding + body : '';
    if (suffix.length > 0) {
      replacement += lineEnding + (body.length > 0 ? lineEnding : '');
    } else if (body.length > 0) {
      replacement += lineEnding;
    }
    content = prefix + replacement + suffix;
  }

  const oldLines = countBodyLines(section.bodyMarkdown);
  const newLines = countBodyLines(newBodyMarkdown);
  return {
    content,
    diffSummary: `Updated section "${section.title}" (${section.id}): ${oldLines} -> ${newLines} lines`,
  };
}

export function addSection(
  raw: string,
  input: { title: string; markdown: string; afterSectionId?: string },
): { content: string; sectionId: string } {
  const doc = parseResumeMarkdown(raw);
  const title = input.title.trim();
  if (title.length === 0) {
    throw new Error('Section title cannot be empty');
  }

  const sectionId = nextSectionId(doc, title);
  const lineEnding = detectLineEnding(raw);
  const body = stripOuterBlankLines(input.markdown);
  let insertionPoint = raw.length;

  if (input.afterSectionId) {
    const afterSection = requireSection(doc, input.afterSectionId);
    insertionPoint = afterSection.span.end;
  }

  const prefix = raw.slice(0, insertionPoint);
  const suffix = raw.slice(insertionPoint);
  const separator = leadingBlankLine(prefix, lineEnding);
  let block = body.length > 0 ? `## ${title}${lineEnding}${lineEnding}${body}` : `## ${title}`;
  block += suffix.length > 0 ? lineEnding + lineEnding : lineEnding;

  return {
    content: prefix + separator + block + suffix,
    sectionId,
  };
}

export function deleteSection(
  raw: string,
  sectionId: string,
): { content: string } {
  if (sectionId === 'header') {
    throw new Error('Cannot delete the fixed header section');
  }

  const doc = parseResumeMarkdown(raw);
  const section = requireSection(doc, sectionId);

  return {
    content: raw.slice(0, section.span.start) + raw.slice(section.span.end),
  };
}

export function reorderSections(
  raw: string,
  sectionIds: string[],
): { content: string } {
  const doc = parseResumeMarkdown(raw);
  const sections = doc.sections.slice(1);
  const currentOrder = sections.map((section) => section.id);
  const requestedOrder = sectionIds.filter((sectionId) => sectionId !== 'header');

  if (new Set(requestedOrder).size !== requestedOrder.length) {
    throw new Error('sectionIds contains duplicate section identifiers');
  }

  const requestedSet = new Set(requestedOrder);
  if (
    requestedOrder.length !== currentOrder.length ||
    currentOrder.some((sectionId) => !requestedSet.has(sectionId))
  ) {
    throw new Error('sectionIds must include every non-header section exactly once');
  }

  if (requestedOrder.every((sectionId, index) => sectionId === currentOrder[index])) {
    return { content: raw };
  }

  const lineEnding = detectLineEnding(raw);
  const sectionById = new Map(sections.map((section) => [section.id, section]));
  const headerEnd = doc.sections[0]?.span.end ?? 0;
  let content = raw.slice(0, headerEnd);

  requestedOrder.forEach((sectionId, index) => {
    const section = sectionById.get(sectionId);
    if (!section) {
      return;
    }
    const slice = raw.slice(section.span.start, section.span.end);
    content +=
      index === requestedOrder.length - 1
        ? slice
        : trailingBlankLine(slice, lineEnding);
  });

  return { content };
}
