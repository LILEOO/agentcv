#!/usr/bin/env node
import { runCli } from './commands/run.js';
import { openUrlInBrowser } from './open-browser.js';

async function main(): Promise<void> {
  const exitCode = await runCli(process.argv.slice(2), {
    handleSignals: true,
    openBrowser: openUrlInBrowser,
  });
  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `Error: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
