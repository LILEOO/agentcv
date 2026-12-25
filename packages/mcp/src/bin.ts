#!/usr/bin/env node
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  runMcpStdioServer,
  startAgentCvMcpServer,
  startMcpStdioServer,
} from './server.js';

export {
  runMcpStdioServer,
  startAgentCvMcpServer,
  startMcpStdioServer,
};

function isExecutedDirectly(): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) return false;

  const modulePath = fileURLToPath(import.meta.url);
  const candidatePath = resolve(entryArg);
  try {
    return realpathSync(candidatePath) === realpathSync(modulePath);
  } catch {
    return candidatePath === modulePath;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fileFlagIndex = args.indexOf('--file');
  const defaultFilePath =
    fileFlagIndex >= 0
      ? args[fileFlagIndex + 1]
      : args[0] && !args[0].startsWith('-')
        ? args[0]
        : undefined;

  await startMcpStdioServer({
    ...(defaultFilePath ? { defaultFilePath } : {}),
  });
}

if (isExecutedDirectly()) {
  main().catch((error: unknown) => {
    process.stderr.write(
      `agentcv-mcp error: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exitCode = 1;
  });
}
