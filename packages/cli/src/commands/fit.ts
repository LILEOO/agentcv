import { dirname, resolve } from 'node:path';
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

export async function runFitCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json', 'dry-run']);
  assertAllowedFlags(parsed, ['json', 'dry-run', 'target-pages']);
  if (parsed.positionals.length > 1) {
    throw new Error('fit accepts at most one resume file path');
  }

  const filePath = resolve(context.cwd, parsed.positionals[0] ?? 'resume.md');
  const targetRaw = getStringFlag(parsed, 'target-pages');
  const targetPages =
    targetRaw !== undefined
      ? parseFiniteNumber(targetRaw, '--target-pages', {
          min: 1,
          integer: true,
        })
      : undefined;

  const workspace = new WorkspaceService(filePath);
  const doc = await workspace.read();
  const icons = await workspace.loadIconRegistry();
  const fit = await context.getExporter().fitResumeOnePage(doc.content, {
    icons,
    baseDir: dirname(filePath),
    ...(targetPages !== undefined ? { targetPages } : {}),
  });

  const dryRun = getBooleanFlag(parsed, 'dry-run');
  let revision = doc.revision;
  let snapshotId: string | null = null;
  if (!dryRun) {
    const writeResult = await workspace.writeAtomic({
      content: fit.updatedMarkdown,
      expectedRevision: doc.revision,
      source: 'cli',
      summary: '智能一页',
    });
    revision = writeResult.revision;
    snapshotId = writeResult.snapshotId;
  }

  const report = {
    ...fit,
    path: filePath,
    applied: !dryRun,
    revision,
    snapshotId,
  };

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(formatJson(report));
  } else {
    context.stdout(
      [
        `Fitted: ${fit.fitted ? 'yes' : 'no'}`,
        `Target pages: ${fit.targetPages}`,
        `Final height: ${fit.finalHeightMm.toFixed(2)}mm`,
        `Overflow: ${fit.overflowMm.toFixed(2)}mm`,
        `Applied: ${dryRun ? 'no (dry-run)' : 'yes'}`,
        `Path: ${filePath}`,
        `Revision: ${revision}`,
      ].join('\n') + '\n',
    );
  }
  return 0;
}
