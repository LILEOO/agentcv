#!/usr/bin/env node
import { startMcpStdioServer } from './server.js';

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

main().catch((error: unknown) => {
  process.stderr.write(
    `agentcv-mcp error: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
