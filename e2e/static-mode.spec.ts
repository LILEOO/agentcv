import { test, expect } from '@playwright/test';
import http from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import type { AddressInfo } from 'node:net';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

async function startPureStaticServer(rootDir: string): Promise<{ url: string; close: () => Promise<void> }> {
  const srv = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const target = resolve(rootDir, rel);
    if (existsSync(target) && statSync(target).isFile()) {
      res.writeHead(200, { 'content-type': MIME[extname(target)] ?? 'application/octet-stream' });
      res.end(readFileSync(target));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const { port } = srv.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((r) => srv.close(() => r())),
  };
}

test('pure static zero-backend mode: IndexedDB persistence, template switch, mobile auto-fit & bottom sheet', async ({
  page,
}) => {
  const staticSrv = await startPureStaticServer(resolve(process.cwd(), 'apps/web/dist'));
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('response', (res) => {
    if (res.status() >= 400) failedRequests.push(`${res.status()} ${res.url()}`);
  });

  try {
    await page.goto(staticSrv.url, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('sync-status')).toContainText('纯静态离线模式');
    await expect(page.getByTestId('a4-preview')).toContainText('张启航');

    // 1. Switch visual skin to sidebar-two-col (lossless!) via Style Popover & verify persistence across reload
    await page.getByTestId('btn-style').click();
    await page.getByTestId('apply-skin-sidebar-two-col').click();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="a4-preview"] article')).toHaveAttribute(
      'data-template',
      'sidebar-two-col',
    );
    await expect(page.getByTestId('sync-status')).toContainText('已保存到本地浏览器', { timeout: 5000 });

    // 2. Navigate to standalone Template Gallery page (#/templates) and create a 2nd resume from cs-grad-interview
    await page.getByTestId('btn-templates').click();
    await expect(page).toHaveURL(/#\/templates$/);
    await expect(page.getByTestId('template-gallery-page')).toBeVisible();
    await expect(page.locator('[data-testid^="template-card-"]')).toHaveCount(10);
    await page.getByTestId('template-card-cs-grad-interview').hover();
    await page.getByTestId('create-from-template-cs-grad-interview').click({ force: true });
    await expect(page).toHaveURL(/#\/editor$/);
    await expect(page.locator('[data-testid="a4-preview"] article')).toHaveAttribute(
      'data-template',
      'academic-cn',
    );

    // 3. Reload and confirm standalone My Resumes page (#/resumes) persists both resumes cleanly
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByTestId('btn-my-resumes').click();
    await expect(page).toHaveURL(/#\/resumes$/);
    await expect(page.getByTestId('my-resumes-page')).toBeVisible();
    await expect(page.locator('[data-testid^="resume-card-"]')).toHaveCount(2);
    await page.getByTestId('btn-back-to-editor').click();
    await expect(page).toHaveURL(/#\/editor$/);

    // Mobile iPhone viewport (390x844): auto-fit preview + draggable bottom sheet
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('mobile-tab-preview').click();
    await expect(page.getByTestId('a4-preview')).toBeVisible();
    const box = await page.getByTestId('a4-preview').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeLessThanOrEqual(385);

    await page.getByTestId('mobile-sheet-trigger').click();
    await expect(page.getByTestId('mobile-sheet')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  } finally {
    await staticSrv.close();
  }
});
