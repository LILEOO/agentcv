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
const packageRoot = resolve(scriptDir, '..');
const repoRoot = resolve(packageRoot, '../..');

const webDistSrc = join(repoRoot, 'apps', 'web', 'dist');
const webDistIndex = join(webDistSrc, 'index.html');
if (!existsSync(webDistIndex)) {
  throw new Error(
    `Missing built web app at ${webDistIndex}. Run "pnpm --filter @agentcv/web build" (or "pnpm build") first.`,
  );
}

const distDir = join(packageRoot, 'dist');
const webDistDest = join(packageRoot, 'web-dist');
const skillsDest = join(packageRoot, 'skills');
const licenseSrc = join(repoRoot, 'LICENSE');
const licenseDest = join(packageRoot, 'LICENSE');

if (!existsSync(licenseSrc)) {
  throw new Error(`Missing LICENSE file at ${licenseSrc}`);
}

for (const target of [distDir, webDistDest, skillsDest, licenseDest]) {
  rmSync(target, { recursive: true, force: true });
}
mkdirSync(distDir, { recursive: true });
mkdirSync(skillsDest, { recursive: true });

const cjsRequireBanner = [
  "import { createRequire as __agentcvCreateRequire } from 'node:module';",
  'const require = __agentcvCreateRequire(import.meta.url);',
].join('\n');

async function bundleEntry(entryPoint, outfile) {
  const result = await esbuild.build({
    entryPoints: [entryPoint],
    outfile,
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
    throw new Error(`esbuild produced no output for ${entryPoint}`);
  }

  const normalized = output.text.replace(/^(?:#![^\r\n]*\r?\n)+/, '');
  const finalSource = `#!/usr/bin/env node\n${normalized}`;
  writeFileSync(outfile, finalSource, 'utf8');
  chmodSync(outfile, 0o755);
}

await bundleEntry(
  join(repoRoot, 'packages', 'cli', 'src', 'bin.ts'),
  join(distDir, 'cli.mjs'),
);
await bundleEntry(
  join(repoRoot, 'packages', 'mcp', 'src', 'bin.ts'),
  join(distDir, 'mcp.mjs'),
);

cpSync(webDistSrc, webDistDest, { recursive: true });

for (const skillName of ['agentcv', 'agentcv-coach']) {
  const src = join(repoRoot, 'skills', skillName);
  if (!existsSync(src)) {
    throw new Error(`Missing skill directory at ${src}`);
  }
  cpSync(src, join(skillsDest, skillName), { recursive: true });
}

copyFileSync(licenseSrc, licenseDest);

console.log('[agentcv] Built self-contained distribution bundle.');
