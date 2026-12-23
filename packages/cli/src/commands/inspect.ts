import { resolve } from 'node:path';
import { WorkspaceService } from '../workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  parseCliArgs,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

function computeTextMetrics(content: string): {
  wordCount: number;
  characterCount: number;
} {
  const body = content.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  const plain = body
    .replace(/:::.*$/gm, ' ')
    .replace(/icon:[a-zA-Z0-9_-]+/g, ' ')
    .replace(/!c\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/!bg\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[#>*_`~|[\](){}!-]/g, ' ');
  const cjkCount = (plain.match(/[\u3400-\u9fff]/g) ?? []).length;
  const latinCount = (
    plain.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []
  ).length;
  const characterCount = plain.replace(/\s+/g, '').length;

  return {
    wordCount: cjkCount + latinCount,
    characterCount,
  };
}

export async function runInspectCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json']);
  assertAllowedFlags(parsed, ['json']);
  if (parsed.positionals.length > 1) {
    throw new Error('inspect accepts at most one resume file path');
  }

  const filePath = resolve(context.cwd, parsed.positionals[0] ?? 'resume.md');
  const workspace = new WorkspaceService(filePath);
  const doc = await workspace.read();
  const metrics = computeTextMetrics(doc.content);
  const estimatedPages = Math.max(1, Math.ceil(metrics.wordCount / 550));
  const report = {
    path: doc.path,
    revision: doc.revision,
    template: doc.parsed.frontmatter.template,
    frontmatter: doc.parsed.frontmatter,
    sections: doc.parsed.sections.map((section) => ({
      id: section.id,
      title: section.title,
      index: section.index,
      span: section.span,
    })),
    sectionCount: doc.parsed.sections.length,
    wordCount: metrics.wordCount,
    characterCount: metrics.characterCount,
    estimatedPages,
    diagnostics: doc.parsed.diagnostics,
    historyCount: doc.historyCount,
  };

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(formatJson(report));
  } else {
    const lines = [
      `File: ${report.path}`,
      `Revision: ${report.revision.slice(0, 12)}`,
      `Template: ${report.template}`,
      `Sections: ${report.sectionCount}`,
      ...report.sections.map(
        (section) => `  ${section.index}. ${section.id} — ${section.title}`,
      ),
      `Words: ${report.wordCount}`,
      `Characters: ${report.characterCount}`,
      `Estimated pages: ${report.estimatedPages}`,
      `Diagnostics: ${
        report.diagnostics.length === 0
          ? 'none'
          : `${report.diagnostics.length} warning(s)`
      }`,
    ];
    context.stdout(`${lines.join('\n')}\n`);
  }

  return 0;
}
