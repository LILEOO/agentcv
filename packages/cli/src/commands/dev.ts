import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveDefaultResumePath } from '../default-workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getStringFlag,
  parseCliArgs,
  parseFiniteNumber,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

function isDirectory(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export async function runDevCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json', 'no-open']);
  assertAllowedFlags(parsed, ['json', 'no-open', 'port', 'host', 'static-dir']);
  if (parsed.positionals.length > 1) {
    throw new Error('dev accepts at most one resume file path');
  }

  const { filePath } = resolveDefaultResumePath(context.cwd, {
    explicitPath: parsed.positionals[0],
  });
  const portRaw = getStringFlag(parsed, 'port');
  const port =
    portRaw !== undefined
      ? parseFiniteNumber(portRaw, 'port', { min: 0, integer: true })
      : 4390;
  const host = getStringFlag(parsed, 'host') ?? '127.0.0.1';

  let staticWebDir: string | undefined;
  const explicitStaticDir = getStringFlag(parsed, 'static-dir');
  if (explicitStaticDir !== undefined) {
    staticWebDir = resolve(context.cwd, explicitStaticDir);
    if (!isDirectory(staticWebDir)) {
      throw new Error(`Static web directory not found: ${staticWebDir}`);
    }
  } else {
    const moduleDir = dirname(fileURLToPath(import.meta.url));
    const candidates = [
      resolve(moduleDir, '../web-dist'),
      resolve(moduleDir, '../../web-dist'),
      resolve(context.cwd, 'apps/web/dist'),
      resolve(dirname(filePath), 'apps/web/dist'),
    ];
    staticWebDir = candidates.find(isDirectory);
  }

  const server = await context.startDevServer({
    filePath,
    port,
    host,
    ...(staticWebDir ? { staticWebDir } : {}),
  });

  if (context.deps.handleSignals) {
    const shutdown = () => {
      void server.close().finally(() => process.exit(0));
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  }

  const isJson = getBooleanFlag(parsed, 'json');
  const noOpen = getBooleanFlag(parsed, 'no-open');
  if (!noOpen && !isJson && context.deps.openBrowser) {
    await context.deps.openBrowser(server.url);
  }

  if (isJson) {
    context.stdout(
      formatJson({
        url: server.url,
        wsUrl: server.wsUrl,
        port: server.port,
        filePath,
      }),
    );
  } else {
    context.stdout(
      `[agentcv] local server listening at ${server.url} (file: ${filePath})\n`,
    );
  }
  return 0;
}
