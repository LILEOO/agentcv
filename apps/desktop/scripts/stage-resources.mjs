import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, '..');
const repoRoot = resolve(desktopRoot, '../..');

const stageDir = join(desktopRoot, '.stage');
const webDistSrc = join(repoRoot, 'apps', 'web', 'dist');
const webDistIndex = join(webDistSrc, 'index.html');
const skillsSrc = join(repoRoot, 'skills');
const licenseSrc = join(repoRoot, 'LICENSE');
const mcpEntrySrc = join(repoRoot, 'packages', 'mcp', 'src', 'bin.ts');

if (!existsSync(webDistIndex)) {
  throw new Error(
    `Missing built web app at ${webDistIndex}. Run "pnpm --filter @agentcv/web build" (or "pnpm build") first.`,
  );
}
if (!existsSync(skillsSrc)) {
  throw new Error(`Missing skills directory at ${skillsSrc}.`);
}
if (!existsSync(licenseSrc)) {
  throw new Error(`Missing LICENSE file at ${licenseSrc}.`);
}
if (!existsSync(mcpEntrySrc)) {
  throw new Error(`Missing MCP entry point at ${mcpEntrySrc}.`);
}

rmSync(stageDir, { recursive: true, force: true });
mkdirSync(join(stageDir, 'mcp-server'), { recursive: true });
mkdirSync(join(stageDir, 'skills'), { recursive: true });

// Copy built frontend static assets
cpSync(webDistSrc, join(stageDir, 'web-dist'), { recursive: true });

// Copy bundled skills
for (const skillName of ['agentcv', 'agentcv-coach']) {
  const src = join(skillsSrc, skillName);
  if (!existsSync(src)) {
    throw new Error(`Missing skill directory at ${src}`);
  }
  cpSync(src, join(stageDir, 'skills', skillName), { recursive: true });
}

// Copy root LICENSE
copyFileSync(licenseSrc, join(stageDir, 'LICENSE'));

// Bundle MCP server cleanly with zero external node_modules required.
// @agentcv/exporter is loaded lazily only when no desktop runtime / export worker is present;
// mark playwright-core external so the bundle stays pure JS and works via ELECTRON_RUN_AS_NODE=1.
const cjsRequireBanner = [
  "import { createRequire as __agentcvCreateRequire } from 'node:module';",
  'const require = __agentcvCreateRequire(import.meta.url);',
].join('\n');

const mcpOutfile = join(stageDir, 'mcp-server', 'mcp.mjs');
const result = await esbuild.build({
  entryPoints: [mcpEntrySrc],
  outfile: mcpOutfile,
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node20',
  external: ['playwright-core'],
  banner: { js: cjsRequireBanner },
  write: false,
  logLevel: 'info',
});

const output = result.outputFiles?.[0];
if (!output) {
  throw new Error('esbuild produced no output for MCP server bundle');
}

const normalized = output.text.replace(/^(?:#![^\r\n]*\r?\n)+/, '');
writeFileSync(mcpOutfile, `#!/usr/bin/env node\n${normalized}`, 'utf8');
chmodSync(mcpOutfile, 0o755);

console.log('[desktop] Staged web-dist, mcp-server/mcp.mjs, skills, and LICENSE.');
