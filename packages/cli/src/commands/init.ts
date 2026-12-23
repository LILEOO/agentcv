import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  RESUME_TEMPLATES,
  STYLE_SKINS,
  getResumeTemplate,
} from '@agentcv/templates';
import { WorkspaceService } from '../workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getStringFlag,
  parseCliArgs,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

export async function runInitCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json', 'force']);
  assertAllowedFlags(parsed, ['json', 'force', 'template']);
  if (parsed.positionals.length > 1) {
    throw new Error('init accepts at most one resume file path');
  }

  const filePath = resolve(context.cwd, parsed.positionals[0] ?? 'resume.md');
  const requestedTemplate = (
    getStringFlag(parsed, 'template') ?? 'agent-engineer'
  )
    .trim()
    .toLowerCase();
  const isResumeTemplate = RESUME_TEMPLATES.some(
    (candidate) => candidate.id === requestedTemplate,
  );
  const isLegacySkin = STYLE_SKINS.some(
    (candidate) => candidate.id === requestedTemplate,
  );
  if (!isResumeTemplate && !isLegacySkin) {
    throw new Error(
      `Unknown template: ${requestedTemplate}. Available: ${[
        ...RESUME_TEMPLATES.map((item) => item.id),
        ...STYLE_SKINS.map((item) => item.id),
      ].join(', ')}`,
    );
  }
  const template = getResumeTemplate(requestedTemplate);
  const outputTemplateId = isResumeTemplate
    ? template.id
    : requestedTemplate;

  const force = getBooleanFlag(parsed, 'force');
  if (existsSync(filePath) && !force) {
    throw new Error(
      `File already exists: ${filePath}. Use --force to overwrite.`,
    );
  }

  const workspace = new WorkspaceService(filePath);
  const result = await workspace.writeAtomic({
    content: template.markdown,
    source: 'cli',
    summary: `初始化模板 ${outputTemplateId}`,
  });

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(
      formatJson({
        path: filePath,
        template: outputTemplateId,
        revision: result.revision,
        snapshotId: result.snapshotId,
      }),
    );
  } else {
    context.stdout(
      `Initialized ${filePath} (template: ${outputTemplateId})\n`,
    );
  }
  return 0;
}
