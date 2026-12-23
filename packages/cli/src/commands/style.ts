import { resolve } from 'node:path';
import {
  parseResumeMarkdown,
  updateFrontmatter,
  type ResumeFrontmatterPatch,
  type ResumeStyle,
} from '@agentcv/core';
import { WorkspaceService } from '../workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getStringFlag,
  parseCliArgs,
  parseFiniteNumber,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

const NUMERIC_STYLE_FLAGS: Array<{
  flag: string;
  key: keyof ResumeStyle;
  min: number;
  integer?: boolean;
}> = [
  { flag: 'font-size', key: 'fontSize', min: 0.1 },
  { flag: 'line-height', key: 'lineHeight', min: 0.1 },
  { flag: 'margin-x', key: 'marginX', min: 0 },
  { flag: 'margin-y', key: 'marginY', min: 0 },
  { flag: 'section-gap', key: 'sectionGap', min: 0 },
  { flag: 'target-pages', key: 'targetPages', min: 1, integer: true },
];

export async function runStyleCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const subcommand = args[0];
  if (subcommand !== 'set') {
    throw new Error('Usage: agentcv style set [file] [options]');
  }

  const parsed = parseCliArgs(args.slice(1), ['json']);
  assertAllowedFlags(parsed, [
    'json',
    'template',
    'theme-color',
    'text-color',
    'font-family',
    'font-size',
    'line-height',
    'margin-x',
    'margin-y',
    'section-gap',
    'target-pages',
    'justify',
  ]);
  if (parsed.positionals.length > 1) {
    throw new Error('style set accepts at most one resume file path');
  }

  const filePath = resolve(context.cwd, parsed.positionals[0] ?? 'resume.md');
  const patch: ResumeFrontmatterPatch = {};
  const stylePatch: Partial<ResumeStyle> = {};
  const changed: string[] = [];

  const template = getStringFlag(parsed, 'template');
  if (template !== undefined) {
    patch.template = template;
    changed.push('template');
  }

  const colorFlags: Array<{
    flag: string;
    key: 'themeColor' | 'textColor';
  }> = [
    { flag: 'theme-color', key: 'themeColor' },
    { flag: 'text-color', key: 'textColor' },
  ];
  for (const item of colorFlags) {
    const value = getStringFlag(parsed, item.flag);
    if (value !== undefined) {
      if (!value.trim()) throw new Error(`--${item.flag} cannot be empty`);
      stylePatch[item.key] = value.trim();
      changed.push(`style.${item.key}`);
    }
  }

  const fontFamily = getStringFlag(parsed, 'font-family');
  if (fontFamily !== undefined) {
    stylePatch.fontFamily = fontFamily;
    changed.push('style.fontFamily');
  }

  for (const item of NUMERIC_STYLE_FLAGS) {
    const raw = getStringFlag(parsed, item.flag);
    if (raw === undefined) continue;
    const value = parseFiniteNumber(raw, `--${item.flag}`, {
      min: item.min,
      integer: item.integer,
    });
    (stylePatch as Record<string, unknown>)[item.key] = value;
    changed.push(`style.${item.key}`);
  }

  const justifyRaw = getStringFlag(parsed, 'justify');
  if (justifyRaw !== undefined) {
    const normalized = justifyRaw.toLowerCase();
    if (normalized !== 'true' && normalized !== 'false') {
      throw new Error('--justify must be true or false');
    }
    stylePatch.justify = normalized === 'true';
    changed.push('style.justify');
  }

  if (Object.keys(stylePatch).length > 0) {
    patch.style = stylePatch;
  }
  if (changed.length === 0) {
    throw new Error('No style options provided');
  }

  const workspace = new WorkspaceService(filePath);
  const doc = await workspace.read();
  const updatedContent = updateFrontmatter(doc.content, patch);
  let revision = doc.revision;
  let snapshotId: string | null = null;
  let applied = false;

  if (updatedContent !== doc.content) {
    const result = await workspace.writeAtomic({
      content: updatedContent,
      expectedRevision: doc.revision,
      source: 'cli',
      summary: `更新简历样式（${changed.join(', ')}）`,
    });
    revision = result.revision;
    snapshotId = result.snapshotId;
    applied = true;
  }

  const frontmatter = parseResumeMarkdown(updatedContent).frontmatter;
  const report = {
    path: filePath,
    revision,
    changed,
    applied,
    snapshotId,
    template: frontmatter.template,
    style: frontmatter.style,
  };

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(formatJson(report));
  } else {
    context.stdout(
      `Updated ${changed.join(', ')} in ${filePath} (revision ${revision.slice(0, 8)})\n`,
    );
  }
  return 0;
}
