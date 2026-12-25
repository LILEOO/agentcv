import {
  existsSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { loadDefaultExporter } from '../exporter-adapter.js';
import { renderResumeHtml } from '@agentcv/templates';
import { WorkspaceService } from '../workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getStringFlag,
  parseCliArgs,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

export async function runExportCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json']);
  assertAllowedFlags(parsed, ['json', 'format', 'out']);
  if (parsed.positionals.length > 1) {
    throw new Error('export accepts at most one resume file path');
  }

  const filePath = resolve(context.cwd, parsed.positionals[0] ?? 'resume.md');
  const format = (getStringFlag(parsed, 'format') ?? 'pdf').toLowerCase();
  if (format !== 'pdf' && format !== 'png' && format !== 'html') {
    throw new Error('format must be pdf, png, or html');
  }

  const baseDir = dirname(filePath);
  const stem = basename(filePath, extname(filePath)) || 'resume';
  const outRaw = getStringFlag(parsed, 'out');
  const outPath =
    outRaw !== undefined
      ? resolve(context.cwd, outRaw)
      : join(baseDir, `${stem}.${format}`);

  const workspace = new WorkspaceService(filePath);
  const doc = await workspace.read();
  const icons = await workspace.loadIconRegistry();
  mkdirSync(dirname(outPath), { recursive: true });

  let report: Record<string, unknown>;

  if (format === 'html') {
    const { createBaseDirAssetResolver } = await loadDefaultExporter();
    const rendered = renderResumeHtml(doc.parsed, {
      standalone: true,
      icons,
      resolveAssetUrl: createBaseDirAssetResolver(baseDir),
    });
    if (!rendered.fullDocumentHtml) {
      throw new Error('Failed to render standalone HTML');
    }
    writeFileSync(outPath, rendered.fullDocumentHtml, 'utf8');
    report = {
      path: filePath,
      format: 'html',
      outputPath: outPath,
      byteLength: Buffer.byteLength(rendered.fullDocumentHtml, 'utf8'),
    };
  } else if (format === 'pdf') {
    const result = await context.getExporter().exportResumePdf(doc.parsed, {
      icons,
      baseDir,
      outputPath: outPath,
    });
    if (!existsSync(outPath)) {
      writeFileSync(outPath, result.buffer);
    }
    report = {
      path: filePath,
      format: 'pdf',
      outputPath: outPath,
      byteLength: result.byteLength ?? result.buffer.length,
      pageCount: result.pageCount,
    };
  } else {
    const result = await context.getExporter().exportResumePng(doc.parsed, {
      icons,
      baseDir,
      outputPath: outPath,
    });
    if (!existsSync(outPath)) {
      writeFileSync(outPath, result.buffer);
    }
    report = {
      path: filePath,
      format: 'png',
      outputPath: outPath,
      byteLength: result.buffer.length,
      width: result.width,
      height: result.height,
    };
  }

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(formatJson(report));
  } else {
    const details =
      typeof report.pageCount === 'number'
        ? `, ${report.pageCount} page(s)`
        : typeof report.width === 'number' && typeof report.height === 'number'
          ? `, ${report.width}x${report.height}`
          : '';
    context.stdout(
      `Exported ${format} to ${outPath} (${String(report.byteLength)} bytes${details})\n`,
    );
  }
  return 0;
}
