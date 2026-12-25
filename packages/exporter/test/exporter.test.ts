import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseResumeMarkdown } from '@agentcv/core';
import { AGENT_ENGINEER_STARTER } from '@agentcv/templates';
import {
  createBaseDirAssetResolver,
  exportResumePdf,
  exportResumePng,
  fitResumeOnePage,
  resolveChromiumExecutablePath,
} from '../src/index.js';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ONE_PIXEL_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

const tempRoots: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}

function makeOverflowResume(itemCount: number): string {
  const items = Array.from(
    { length: itemCount },
    (_, index) => `- Item ${index + 1}: reliable agent orchestration.`,
  ).join('\n');

  return `---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#c8433d"
  textColor: "#1f2328"
  fontSize: 13.5
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 10
  justify: true
  targetPages: 1
---

# Candidate

Agent Engineer | candidate@example.com

## Experience

${items}
`;
}

afterAll(() => {
  for (const dir of tempRoots) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('@agentcv/exporter', () => {
  it(
    'exports a real A4 vector PDF containing selectable text (not a raster screenshot)',
    async () => {
      const doc = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
      const dir = makeTempDir('agentcv-pdf-');
      const outputPath = path.join(dir, 'nested', 'resume.pdf');

      const result = await exportResumePdf(doc, { outputPath });

      expect(result.buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
      expect(result.byteLength).toBe(result.buffer.length);
      expect(result.byteLength).toBeGreaterThan(5000);
      expect(result.pageCount).toBeGreaterThanOrEqual(1);

      const pdfSource = result.buffer.toString('latin1');
      expect(pdfSource).toMatch(/\/Font\b/);
      const hasCidFontObjects =
        /\/Type0\b/.test(pdfSource) && /\/CIDFontType2\b/.test(pdfSource);
      const hasType3VectorGlyphs =
        /\/Type3\b/.test(pdfSource) && /\/ToUnicode\b/.test(pdfSource);
      expect(hasCidFontObjects || hasType3VectorGlyphs).toBe(true);
      expect(pdfSource).not.toMatch(/\/Subtype\s*\/Image\b/);

      expect(result.outputPath).toBe(outputPath);
      expect(existsSync(outputPath)).toBe(true);
      expect(readFileSync(outputPath).equals(result.buffer)).toBe(true);
    },
    30000,
  );

  it(
    'embeds TrueType text as Type0/CIDFontType2 vector fonts',
    async () => {
      const doc = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
      doc.frontmatter.style.fontFamily = "'Arial', sans-serif";

      const result = await exportResumePdf(doc);
      const pdfSource = result.buffer.toString('latin1');

      expect(pdfSource).toMatch(/\/Font\b/);
      expect(pdfSource).toMatch(/\/Type0\b/);
      expect(pdfSource).toMatch(/\/CIDFontType2\b/);
    },
    30000,
  );

  it(
    'exports a crisp high-DPI full-page PNG with dimensions from the IHDR header',
    async () => {
      const doc = parseResumeMarkdown(AGENT_ENGINEER_STARTER);
      const dir = makeTempDir('agentcv-png-');
      const outputPath = path.join(dir, 'nested', 'resume.png');

      const result = await exportResumePng(doc, {
        outputPath,
        deviceScaleFactor: 2,
      });

      expect(result.buffer.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
      expect(result.buffer.subarray(12, 16).toString('ascii')).toBe('IHDR');
      expect(result.width).toBe(result.buffer.readUInt32BE(16));
      expect(result.height).toBe(result.buffer.readUInt32BE(20));
      expect(result.width).toBeGreaterThan(1000);
      expect(result.height).toBeGreaterThan(1000);

      expect(result.outputPath).toBe(outputPath);
      expect(existsSync(outputPath)).toBe(true);
      expect(readFileSync(outputPath).equals(result.buffer)).toBe(true);
    },
    30000,
  );

  it('inlines safe local images and blocks unsafe URLs or path traversal', () => {
    const parent = makeTempDir('agentcv-assets-');
    const baseDir = path.join(parent, 'resume');
    const assetsDir = path.join(baseDir, 'assets');
    mkdirSync(assetsDir, { recursive: true });
    writeFileSync(path.join(assetsDir, 'avatar.png'), ONE_PIXEL_PNG);
    writeFileSync(path.join(parent, 'secret.png'), ONE_PIXEL_PNG);

    const resolve = createBaseDirAssetResolver(baseDir);

    const inlined = resolve('./assets/avatar.png');
    expect(inlined).toBe(`data:image/png;base64,${ONE_PIXEL_PNG.toString('base64')}`);
    expect(resolve('../secret.png')).toBe('');
    expect(resolve(path.join(assetsDir, 'avatar.png'))).toBe('');
    expect(resolve('./assets/missing.png')).toBe('');

    const remote = 'https://cdn.example.com/avatar.png';
    const dataUri = 'data:image/png;base64,AAAA';
    expect(resolve(remote)).toBe(remote);
    expect(resolve(dataUri)).toBe(dataUri);
    expect(resolve('javascript:alert(1)')).toBe('');
    expect(resolve('JaVaScRiPt:alert(1)')).toBe('');
    expect(resolve('data:text/html,<script>alert(1)</script>')).toBe('');
  });

  it(
    'converges a slightly overflowing resume to one page and writes tightened styles into markdown',
    async () => {
      const rawMarkdown = makeOverflowResume(46);
      const original = parseResumeMarkdown(rawMarkdown);

      const result = await fitResumeOnePage(rawMarkdown);

      expect(result.fitted).toBe(true);
      expect(result.targetPages).toBe(1);
      expect(result.targetHeightMm).toBe(297);
      expect(result.finalHeightMm).toBeLessThanOrEqual(297);
      expect(result.overflowMm).toBe(0);
      expect(result.suggestedTrimLines).toBe(0);
      expect(result.stepsTried).toBeGreaterThan(1);

      const updated = parseResumeMarkdown(result.updatedMarkdown);
      expect(updated.bodyMarkdown).toBe(original.bodyMarkdown);
      expect(updated.frontmatter.style).toEqual(result.appliedStyle);

      const originalStyle = original.frontmatter.style;
      const updatedStyle = updated.frontmatter.style;
      const tightened =
        updatedStyle.marginY < originalStyle.marginY ||
        updatedStyle.sectionGap < originalStyle.sectionGap ||
        updatedStyle.lineHeight < originalStyle.lineHeight ||
        updatedStyle.fontSize < originalStyle.fontSize;
      expect(tightened).toBe(true);
    },
    30000,
  );

  it(
    'stops at readable floor bounds and reports overflow for a severely overflowing resume',
    async () => {
      const rawMarkdown = makeOverflowResume(114);

      const result = await fitResumeOnePage(rawMarkdown);

      expect(result.fitted).toBe(false);
      expect(result.overflowMm).toBeGreaterThan(0);
      expect(result.suggestedTrimLines).toBeGreaterThanOrEqual(1);
      expect(result.appliedStyle.marginY).toBeGreaterThanOrEqual(8);
      expect(result.appliedStyle.sectionGap).toBeGreaterThanOrEqual(4);
      expect(result.appliedStyle.lineHeight).toBeGreaterThanOrEqual(1.32);
      expect(result.appliedStyle.fontSize).toBeGreaterThanOrEqual(11.5);

      const updated = parseResumeMarkdown(result.updatedMarkdown);
      expect(updated.frontmatter.style).toEqual(result.appliedStyle);
      expect(updated.frontmatter.style.marginY).toBeGreaterThanOrEqual(8);
      expect(updated.frontmatter.style.sectionGap).toBeGreaterThanOrEqual(4);
      expect(updated.frontmatter.style.lineHeight).toBeGreaterThanOrEqual(1.32);
      expect(updated.frontmatter.style.fontSize).toBeGreaterThanOrEqual(11.5);
    },
    30000,
  );

  it('includes Microsoft Edge as a Windows executable candidate', () => {
    const dir = makeTempDir('agentcv-win-edge-');
    const edgePath = path.join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    mkdirSync(path.dirname(edgePath), { recursive: true });
    writeFileSync(edgePath, 'fake-edge', 'utf8');

    const prevPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
    const prevProgramFiles = process.env.PROGRAMFILES;
    const prevProgramFilesX86 = process.env['PROGRAMFILES(X86)'];
    const prevLocalAppData = process.env.LOCALAPPDATA;
    const prevChromePath = process.env.AGENTCV_CHROME_PATH;
    const prevPlaywrightPath = process.env.PLAYWRIGHT_BROWSERS_PATH;

    try {
      Object.defineProperty(process, 'platform', { value: 'win32' });
      process.env.PROGRAMFILES = dir;
      delete process.env['PROGRAMFILES(X86)'];
      delete process.env.LOCALAPPDATA;
      delete process.env.AGENTCV_CHROME_PATH;
      process.env.PLAYWRIGHT_BROWSERS_PATH = path.join(dir, 'empty-cache');

      expect(resolveChromiumExecutablePath()).toBe(edgePath);
    } finally {
      if (prevPlatform) {
        Object.defineProperty(process, 'platform', prevPlatform);
      }
      if (prevProgramFiles === undefined) delete process.env.PROGRAMFILES;
      else process.env.PROGRAMFILES = prevProgramFiles;
      if (prevProgramFilesX86 === undefined) delete process.env['PROGRAMFILES(X86)'];
      else process.env['PROGRAMFILES(X86)'] = prevProgramFilesX86;
      if (prevLocalAppData === undefined) delete process.env.LOCALAPPDATA;
      else process.env.LOCALAPPDATA = prevLocalAppData;
      if (prevChromePath === undefined) delete process.env.AGENTCV_CHROME_PATH;
      else process.env.AGENTCV_CHROME_PATH = prevChromePath;
      if (prevPlaywrightPath === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
      else process.env.PLAYWRIGHT_BROWSERS_PATH = prevPlaywrightPath;
    }
  });
});
