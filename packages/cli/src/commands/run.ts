import { resolve } from 'node:path';
import { resolveExporterAdapter } from '../exporter-adapter.js';
import { startDevServer } from '../server.js';
import { RevisionConflictError } from '../workspace.js';
import { runDevCommand } from './dev.js';
import { runExportCommand } from './export.js';
import { runFitCommand } from './fit.js';
import { runIconsCommand } from './icons.js';
import { runInitCommand } from './init.js';
import { runInspectCommand } from './inspect.js';
import { runMcpCommand } from './mcp.js';
import { runSetupMcpCommand } from './setup-mcp.js';
import { runStyleCommand } from './style.js';
import type { CliDependencies, CommandContext } from './types.js';

export type { CliDependencies } from './types.js';

const USAGE = `agentcv — agent-native resume workbench

Usage:
  agentcv [file] [--port 4390] [--host 127.0.0.1] [--no-open] [--json]
  agentcv init [file] [--template <id>] [--force] [--json]
  agentcv dev [file] [--port 4390] [--host 127.0.0.1] [--no-open] [--json]
  agentcv inspect [file] [--json]
  agentcv icons search <query> [--category <category>] [--json]
  agentcv icons add <filePath> --slug <slug> [--name <name>] [--aliases a,b] [--dir <resumeDir>] [--json]
  agentcv style set [file] [--template <id>] [--theme-color <color>] [--text-color <color>]
    [--font-size <px>] [--line-height <ratio>] [--margin-x <mm>] [--margin-y <mm>]
    [--section-gap <px>] [--justify true|false] [--json]
  agentcv fit [file] [--target-pages 1] [--dry-run] [--json]
  agentcv export [file] [--format pdf|png|html] [--out <path>] [--json]
  agentcv mcp [file]
  agentcv setup-mcp [--host claude|cursor|codex|agy|all] [--workspace <dir>] [--install-skills|--no-skills] [--dry-run] [--json]
`;

function isImplicitDevArg(arg: string): boolean {
  return (
    arg.startsWith('-') ||
    arg.toLowerCase().endsWith('.md') ||
    arg.includes('/') ||
    arg.includes('\\')
  );
}

export async function runCli(
  argv: string[],
  deps: CliDependencies = {},
): Promise<number> {
  const cwd = resolve(deps.cwd ?? process.cwd());
  const stdout =
    deps.stdout ??
    ((text: string) => {
      process.stdout.write(text);
    });
  const stderr =
    deps.stderr ??
    ((text: string) => {
      process.stderr.write(text);
    });
  const context: CommandContext = {
    cwd,
    stdout,
    stderr,
    deps,
    getExporter: () =>
      resolveExporterAdapter(deps.exporter, deps.fitResumeOnePage),
    startDevServer: deps.startDevServer ?? startDevServer,
  };

  const args = [...argv];
  if (args.includes('--help') || args.includes('-h')) {
    stdout(USAGE);
    return 0;
  }

  try {
    if (args.length === 0 || isImplicitDevArg(args[0]!)) {
      return await runDevCommand(args, context);
    }

    const command = args[0]!;
    const rest = args.slice(1);
    switch (command) {
      case 'help':
        stdout(USAGE);
        return 0;
      case 'init':
        return await runInitCommand(rest, context);
      case 'dev':
        return await runDevCommand(rest, context);
      case 'inspect':
        return await runInspectCommand(rest, context);
      case 'icons':
        return await runIconsCommand(rest, context);
      case 'style':
        return await runStyleCommand(rest, context);
      case 'fit':
        return await runFitCommand(rest, context);
      case 'export':
        return await runExportCommand(rest, context);
      case 'mcp':
        return await runMcpCommand(rest, context);
      case 'setup-mcp':
        return await runSetupMcpCommand(rest, context);
      default:
        throw new Error(`Unknown command: ${command}\n\n${USAGE}`);
    }
  } catch (error) {
    if (error instanceof RevisionConflictError) {
      const latest = error.latestSummary
        ? ` Latest change: ${error.latestSummary}.`
        : '';
      stderr(
        `Revision conflict: the resume changed on disk. Re-read and retry.${latest}\n`,
      );
    } else {
      stderr(
        `Error: ${error instanceof Error ? error.message : String(error)}\n`,
      );
    }
    return 1;
  }
}
