import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, relative, resolve } from 'node:path';

const BASE_PATH = '/agentcv/';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.json': 'application/json; charset=utf-8',
};

async function startSubpathStaticServer(
  rootDir: string,
  basePath: string,
): Promise<{ origin: string; close: () => Promise<void> }> {
  const srv = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;

    // Only serve files mounted under basePath; any leaked root-absolute asset request gets 404.
    if (!pathname.startsWith(basePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    const rel = pathname.slice(basePath.length) || 'index.html';
    const target = resolve(rootDir, rel);
    const relFromRoot = relative(rootDir, target);
    if (relFromRoot.startsWith('..') || !existsSync(target) || !statSync(target).isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }

    res.writeHead(200, { 'content-type': MIME[extname(target)] ?? 'application/octet-stream' });
    res.end(readFileSync(target));
  });

  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const { port } = srv.address() as AddressInfo;
  return {
    origin: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((r) => srv.close(() => r())),
  };
}

test('subpath static build (VITE_BASE_PATH=/agentcv/): zero 404s, hash routes, and IndexedDB persistence', async ({
  page,
}) => {
  test.setTimeout(60_000);

  const outDir = mkdtempSync(join(tmpdir(), 'agentcv-pages-subpath-'));
  // Build into an isolated temp directory so apps/web/dist stays on default '/' for other tests.
  execFileSync('pnpm', ['--filter', '@agentcv/web', 'exec', 'vite', 'build', '--outDir', outDir], {
    cwd: process.cwd(),
    env: { ...process.env, VITE_BASE_PATH: BASE_PATH },
    stdio: 'pipe',
  });

  const builtHtml = readFileSync(resolve(outDir, 'index.html'), 'utf8');
  expect(builtHtml).toContain(`${BASE_PATH}assets/`);

  const staticSrv = await startSubpathStaticServer(outDir, BASE_PATH);
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) {
      failedRequests.push(`${res.status()} ${res.url()}`);
    }
  });

  try {
    // 1. Open #/editor mounted under /agentcv/
    await page.goto(`${staticSrv.origin}${BASE_PATH}#/editor`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('sync-status')).toContainText('纯静态离线模式');
    await expect(page.getByTestId('a4-preview')).toContainText('张启航');

    // 2. Navigate to #/resumes and verify initial resume list
    await page.getByTestId('btn-my-resumes').click();
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/resumes$`));
    await expect(page.getByTestId('my-resumes-page')).toBeVisible();
    await expect(page.locator('[data-testid^="resume-card-"]')).toHaveCount(1);

    // 3. Navigate to #/templates and create a new resume in IndexedDB
    await page.getByTestId('nav-tab-templates').click();
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/templates$`));
    await expect(page.getByTestId('template-gallery-page')).toBeVisible();
    await expect(page.locator('[data-testid^="template-card-"]')).toHaveCount(10);

    await page.getByTestId('template-card-cs-grad-interview').hover();
    await page.getByTestId('create-from-template-cs-grad-interview').click({ force: true });
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/editor$`));
    await expect(page.locator('[data-testid="a4-preview"] article')).toHaveAttribute(
      'data-template',
      'academic-cn',
    );

    // 4. Reload on #/resumes and confirm IndexedDB persisted both resumes under /agentcv/
    await page.getByTestId('btn-my-resumes').click();
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/resumes$`));
    await expect(page.locator('[data-testid^="resume-card-"]')).toHaveCount(2);

    await page.reload({ waitUntil: 'networkidle' });
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/resumes$`));
    await expect(page.getByTestId('my-resumes-page')).toBeVisible();
    await expect(page.locator('[data-testid^="resume-card-"]')).toHaveCount(2);

    // Return to #/editor and verify preview + visible images
    await page.getByTestId('btn-back-to-editor').click();
    await expect(page).toHaveURL(new RegExp(`${BASE_PATH}#/editor$`));
    await expect(page.getByTestId('a4-preview')).toBeVisible();

    const allImagesOk = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).every((img) => {
        const rect = img.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return true;
        return img.complete && img.naturalWidth > 0;
      }),
    );
    expect(allImagesOk).toBe(true);
    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  } finally {
    await staticSrv.close();
    rmSync(outDir, { recursive: true, force: true });
  }
});
