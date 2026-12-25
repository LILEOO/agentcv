import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { ExporterAdapterOverrides } from '../exporter-adapter.js';
import {
  assertAllowedFlags,
  parseCliArgs,
} from './args.js';
import type { CommandContext } from './types.js';

interface McpModule {
  startMcpStdioServer?: (options: {
    defaultFilePath?: string;
    exporter?: ExporterAdapterOverrides;
  }) => Promise<unknown> | unknown;
  startAgentCvMcpServer?: (options: {
    defaultFilePath?: string;
    exporter?: ExporterAdapterOverrides;
  }) => Promise<unknown> | unknown;
  runMcpStdioServer?: (options: {
    defaultFilePath?: string;
    exporter?: ExporterAdapterOverrides;
  }) => Promise<unknown> | unknown;
}

async function loadMcpModule(context: CommandContext): Promise<McpModule> {
  const primarySpecifier: string = '@agentcv/mcp';
  try {
    return (await import(primarySpecifier)) as McpModule;
  } catch (primaryError) {
    const fallbackSpecifiers = [
      new URL('./mcp.mjs', import.meta.url).href,
      new URL('../../../mcp/dist/index.js', import.meta.url).href,
      pathToFileURL(
        resolve(context.cwd, 'packages/mcp/dist/index.js'),
      ).href,
      pathToFileURL(
        resolve(process.cwd(), 'packages/mcp/dist/index.js'),
      ).href,
    ];
    for (const specifier of fallbackSpecifiers) {
      try {
        return (await import(specifier)) as McpModule;
      } catch {
        continue;
      }
    }
    throw primaryError;
  }
}

export async function runMcpCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, []);
  assertAllowedFlags(parsed, []);
  if (parsed.positionals.length > 1) {
    throw new Error('mcp accepts at most one default resume file path');
  }

  const defaultFilePath = parsed.positionals[0]
    ? resolve(context.cwd, parsed.positionals[0])
    : undefined;

  if (context.deps.startMcpServer) {
    await context.deps.startMcpServer({
      defaultFilePath,
      exporter: context.deps.exporter,
    });
    return 0;
  }

  const mcpModule = await loadMcpModule(context);
  const starter =
    mcpModule.startMcpStdioServer ??
    mcpModule.startAgentCvMcpServer ??
    mcpModule.runMcpStdioServer;
  if (typeof starter !== 'function') {
    throw new Error(
      '@agentcv/mcp does not export startMcpStdioServer or startAgentCvMcpServer',
    );
  }
  await starter({
    defaultFilePath,
    exporter: context.deps.exporter,
  });
  return 0;
}
