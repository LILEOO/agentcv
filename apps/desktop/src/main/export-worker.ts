import { writeSync } from 'node:fs';
import { join } from 'node:path';
import { parseResumeMarkdown } from '@agentcv/core';
import { WorkspaceService } from '@agentcv/cli';
import { createElectronExporter } from './electron-exporter.js';

interface WorkerBaseOptions {
  baseDir?: string;
  iconColorMode?: 'brand' | 'monochrome';
}

type ExportWorkerCommand =
  | {
      op: 'fit';
      rawMarkdown: string;
      options?: WorkerBaseOptions & { targetPages?: number };
    }
  | {
      op: 'pdf';
      rawMarkdown: string;
      options?: WorkerBaseOptions & { outputPath?: string };
    }
  | {
      op: 'png';
      rawMarkdown: string;
      options?: WorkerBaseOptions & {
        outputPath?: string;
        deviceScaleFactor?: number;
      };
    };

const MAX_STDIN_BYTES = 64 * 1024 * 1024;

function readStdinUtf8(): Promise<string> {
  return new Promise((resolveStdin, rejectStdin) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    process.stdin.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      totalBytes += buf.length;
      if (totalBytes > MAX_STDIN_BYTES) {
        rejectStdin(new Error('Export worker stdin payload exceeds 64 MB'));
        process.stdin.destroy();
        return;
      }
      chunks.push(buf);
    });
    process.stdin.on('end', () => {
      resolveStdin(Buffer.concat(chunks).toString('utf8'));
    });
    process.stdin.on('error', rejectStdin);
    process.stdin.resume();
  });
}

const STDOUT_CHUNK_BYTES = 65_536;

async function writeJsonLine(payload: unknown): Promise<void> {
  const buffer = Buffer.from(`${JSON.stringify(payload)}\n`, 'utf8');
  let offset = 0;
  // Write directly to fd 1 so Electron's app.exit() never truncates buffered
  // large base64 PDF/PNG responses (>256 KB) on non-blocking pipes.
  while (offset < buffer.length) {
    const length = Math.min(STDOUT_CHUNK_BYTES, buffer.length - offset);
    try {
      const written = writeSync(1, buffer, offset, length);
      offset += written;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException | null)?.code;
      if (code === 'EAGAIN' || code === 'EWOULDBLOCK') {
        await new Promise<void>((resolveWait) => setTimeout(resolveWait, 2));
        continue;
      }
      throw error;
    }
  }
}

async function resolveIcons(baseDir?: string) {
  if (!baseDir) return undefined;
  try {
    const service = new WorkspaceService(join(baseDir, 'resume.md'));
    return await service.loadIconRegistry();
  } catch {
    return undefined;
  }
}

export async function runExportWorkerFromStdio(): Promise<number> {
  try {
    const rawInput = (await readStdinUtf8()).trim();
    if (!rawInput) {
      throw new Error('Missing JSON command on stdin');
    }
    const command = JSON.parse(rawInput) as Partial<ExportWorkerCommand>;
    if (!command || typeof command !== 'object') {
      throw new Error('Export worker command must be a JSON object');
    }
    if (typeof command.rawMarkdown !== 'string') {
      throw new Error('Export worker command requires rawMarkdown string');
    }

    const exporter = createElectronExporter();
    const icons = await resolveIcons(command.options?.baseDir);
    const commonOpts = {
      ...(command.options?.baseDir ? { baseDir: command.options.baseDir } : {}),
      ...(command.options?.iconColorMode
        ? { iconColorMode: command.options.iconColorMode }
        : {}),
      ...(icons ? { icons } : {}),
    };

    if (command.op === 'fit') {
      const result = await exporter.fitResumeOnePage(command.rawMarkdown, {
        ...commonOpts,
        ...(typeof command.options?.targetPages === 'number'
          ? { targetPages: command.options.targetPages }
          : {}),
      });
      await writeJsonLine({ ok: true, result });
      return 0;
    }

    if (command.op === 'pdf') {
      const doc = parseResumeMarkdown(command.rawMarkdown);
      const result = await exporter.exportResumePdf(doc, {
        ...commonOpts,
        ...(command.options?.outputPath
          ? { outputPath: command.options.outputPath }
          : {}),
      });
      await writeJsonLine({
        ok: true,
        result: {
          pageCount: result.pageCount,
          byteLength: result.byteLength,
          ...(result.outputPath ? { outputPath: result.outputPath } : {}),
          bufferBase64: result.buffer.toString('base64'),
        },
      });
      return 0;
    }

    if (command.op === 'png') {
      const doc = parseResumeMarkdown(command.rawMarkdown);
      const result = await exporter.exportResumePng(doc, {
        ...commonOpts,
        ...(command.options?.outputPath
          ? { outputPath: command.options.outputPath }
          : {}),
        ...(typeof command.options?.deviceScaleFactor === 'number'
          ? { deviceScaleFactor: command.options.deviceScaleFactor }
          : {}),
      });
      await writeJsonLine({
        ok: true,
        result: {
          width: result.width,
          height: result.height,
          ...(result.outputPath ? { outputPath: result.outputPath } : {}),
          bufferBase64: result.buffer.toString('base64'),
        },
      });
      return 0;
    }

    throw new Error(`Unsupported export worker op: ${String(command.op)}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await writeJsonLine({ ok: false, error: message }).catch(() => undefined);
    return 1;
  }
}
