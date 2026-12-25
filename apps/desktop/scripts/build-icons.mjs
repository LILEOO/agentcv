import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const desktopRoot = resolve(scriptDir, '..');
const buildDir = join(desktopRoot, 'build');
const svgPath = join(buildDir, 'icon.svg');
const pngPath = join(buildDir, 'icon.png');
const icnsPath = join(buildDir, 'icon.icns');
const icoPath = join(buildDir, 'icon.ico');

if (!existsSync(svgPath)) {
  throw new Error(`Missing source icon SVG at ${svgPath}`);
}

const svgContent = readFileSync(svgPath, 'utf8');
const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 1024px;
        height: 1024px;
        background: transparent;
        overflow: hidden;
      }
      svg {
        display: block;
        width: 1024px;
        height: 1024px;
      }
    </style>
  </head>
  <body>${svgContent}</body>
</html>`;

async function resolveExecutablePath() {
  const candidates =
    process.platform === 'darwin'
      ? [
          '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
          '/Applications/Chromium.app/Contents/MacOS/Chromium',
        ]
      : [];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return undefined;
}

async function renderPngBuffer(size) {
  const executablePath = await resolveExecutablePath();
  const browser = await chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
  });
  try {
    const context = await browser.newContext({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(html.replaceAll('1024px', `${size}px`), {
      waitUntil: 'load',
    });
    await page.evaluate(() => {
      const svg = document.querySelector('svg');
      if (svg) {
        svg.setAttribute('width', String(window.innerWidth));
        svg.setAttribute('height', String(window.innerHeight));
      }
    });
    const buffer = await page.screenshot({
      type: 'png',
      omitBackground: true,
    });
    return Buffer.from(buffer);
  } finally {
    await browser.close();
  }
}

function packPngIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  const dirEntries = [];
  let offset = 6 + entries.length * 16;

  for (const entry of entries) {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 0);
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 1);
    dir.writeUInt8(0, 2); // color palette
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bit count
    dir.writeUInt32LE(entry.data.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirEntries.push(dir);
    offset += entry.data.length;
  }

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.data)]);
}

function resizePngWithSips(srcPng, size, outPng) {
  execFileSync(
    'sips',
    ['-z', String(size), String(size), srcPng, '--out', outPng],
    { stdio: 'pipe' },
  );
  return readFileSync(outPng);
}

const masterPng = await renderPngBuffer(1024);
writeFileSync(pngPath, masterPng);
console.log(`[desktop] Wrote ${pngPath} (${masterPng.length} bytes)`);

const workDir = mkdtempSync(join(tmpdir(), 'agentcv-icons-'));
try {
  // Build PNG-in-ICO containing 16, 32, 48, 64, 128, 256
  const icoSizes = [16, 32, 48, 64, 128, 256];
  const icoEntries = [];
  for (const size of icoSizes) {
    const data =
      process.platform === 'darwin'
        ? resizePngWithSips(pngPath, size, join(workDir, `ico-${size}.png`))
        : await renderPngBuffer(size);
    icoEntries.push({ size, data });
  }
  const icoBuffer = packPngIco(icoEntries);
  writeFileSync(icoPath, icoBuffer);
  console.log(`[desktop] Wrote ${icoPath} (${icoBuffer.length} bytes)`);

  // Build macOS .icns using native iconutil when available
  if (process.platform === 'darwin') {
    const iconsetDir = join(workDir, 'AgentCV.iconset');
    execFileSync('mkdir', ['-p', iconsetDir]);
    const specs = [
      ['icon_16x16.png', 16],
      ['icon_16x16@2x.png', 32],
      ['icon_32x32.png', 32],
      ['icon_32x32@2x.png', 64],
      ['icon_128x128.png', 128],
      ['icon_128x128@2x.png', 256],
      ['icon_256x256.png', 256],
      ['icon_256x256@2x.png', 512],
      ['icon_512x512.png', 512],
      ['icon_512x512@2x.png', 1024],
    ];
    for (const [name, size] of specs) {
      if (size === 1024) {
        writeFileSync(join(iconsetDir, name), masterPng);
      } else {
        resizePngWithSips(pngPath, size, join(iconsetDir, name));
      }
    }
    execFileSync('iconutil', ['-c', 'icns', iconsetDir, '-o', icnsPath], {
      stdio: 'pipe',
    });
    console.log(`[desktop] Wrote ${icnsPath}`);
  } else {
    console.log('[desktop] Skipping .icns regeneration on non-macOS host (committed icon.icns preserved).');
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
