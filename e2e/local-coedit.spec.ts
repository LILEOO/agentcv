import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startDevServer } from '../packages/cli/dist/index.js';
import { createMcpToolHandlers } from '../packages/mcp/dist/index.js';

// Real 1x1 blue PNG bytes for authentic local file upload verification
const TEST_PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAADklEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const TEST_CUSTOM_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fc5531"/><path d="M8 12h8" stroke="#fff" stroke-width="2"/></svg>';

test('local co-editing: cold start, Visual<->MD sync, real avatar & custom SVG icon upload, MCP live update + undo', async ({
  page,
}) => {
  const workDir = mkdtempSync(join(tmpdir(), 'agentcv-e2e-local-'));
  const resumePath = join(workDir, 'resume.md');
  const avatarPath = join(workDir, 'test-avatar.png');
  const iconSvgPath = join(workDir, 'mycorp.svg');
  writeFileSync(avatarPath, TEST_PNG_BYTES);
  writeFileSync(iconSvgPath, TEST_CUSTOM_SVG, 'utf8');

  const staticWebDir = resolve(process.cwd(), 'apps/web/dist');
  const server = await startDevServer({ filePath: resumePath, port: 0, staticWebDir });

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
    await page.goto(server.url, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('sync-status')).toContainText('本地协同已连接');
    await expect(page.getByTestId('visual-editor')).toBeVisible();
    await expect(page.getByTestId('a4-preview')).toContainText('张启航');

    // 1. Switch Visual -> MD -> Visual (instant zero-animation switch)
    await page.getByTestId('mode-tab-md').click();
    await expect(page.getByTestId('md-editor')).toBeVisible();
    await page.getByTestId('mode-tab-visual').click();
    await expect(page.getByTestId('visual-editor')).toBeVisible();

    // 2. Real local file upload for avatar (证件照) + verify complete && naturalWidth > 0 + persistence across reload
    await page.getByTestId('btn-photo').click();
    await expect(page.getByTestId('photo-modal')).toBeVisible();
    await page.getByTestId('upload-avatar-input').setInputFiles(avatarPath);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sync-status')).toContainText('已同步到磁盘', { timeout: 5000 });

    const avatarImg = page.locator('[data-testid="a4-preview"] .acv-overlay-avatar img');
    await expect(avatarImg).toBeVisible();
    const avatarLoaded = await avatarImg.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    );
    expect(avatarLoaded).toBe(true);

    // 3. Real local custom SVG icon upload + insert + persistence
    await page.getByTestId('visual-insert-icon').click();
    await expect(page.getByTestId('icon-picker-modal')).toBeVisible();
    await page.getByTestId('custom-icon-slug').fill('mycorp');
    await page.getByTestId('custom-icon-file-input').setInputFiles(iconSvgPath);
    await expect(page.getByTestId('icon-picker-modal')).toBeHidden();
    await expect(page.locator('[data-testid="a4-preview"] [data-icon="mycorp"] svg')).toBeVisible({
      timeout: 5000,
    });
    await expect(page.getByTestId('sync-status')).toContainText('已同步到磁盘', { timeout: 5000 });

    // Reload and confirm BOTH avatar image and custom icon persisted cleanly
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.getByTestId('sync-status')).toContainText('本地协同已连接');
    const avatarImgAfter = page.locator('[data-testid="a4-preview"] .acv-overlay-avatar img');
    await expect(avatarImgAfter).toBeVisible();
    const avatarLoadedAfter = await avatarImgAfter.evaluate(
      (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
    );
    expect(avatarLoadedAfter).toBe(true);
    expect(readFileSync(resumePath, 'utf8')).toContain('icon:mycorp');

    // 4. External MCP patch_section -> WebSocket live update -> Agent toast -> Undo restores snapshot!
    const mcp = createMcpToolHandlers({ defaultFilePath: resumePath });
    const readRes = await mcp.read_resume({});
    const patchRes = await mcp.patch_section({
      sectionId: 'sec-教育背景',
      markdown: '- **MCP 实时协同验证**：Agent 精准局部改写并保留其他章节原字节',
      expectedRevision: readRes.revision,
      summary: 'Agent 已更新「教育背景」',
    });
    expect(patchRes.revision).not.toBe(readRes.revision);

    await expect(page.getByTestId('a4-preview')).toContainText('MCP 实时协同验证', { timeout: 5000 });
    await expect(page.getByTestId('agent-toast')).toBeVisible();

    await page.getByTestId('agent-toast-undo').click();
    await expect(page.getByTestId('a4-preview')).not.toContainText('MCP 实时协同验证', {
      timeout: 5000,
    });
    await expect(page.getByTestId('a4-preview')).toContainText('浙江大学');

    // 5. Adjust unified iconScale slider -> verify real rendered SVG icon size grows & persists to Frontmatter
    const sampleIcon = page.locator('[data-testid="a4-preview"] .acv-icon svg').first();
    const iconBoxBefore = await sampleIcon.boundingBox();
    expect(iconBoxBefore).not.toBeNull();
    await page.getByTestId('btn-style').click();
    const iconSlider = page.getByTestId('icon-scale-slider');
    await expect(iconSlider).toBeVisible();
    await iconSlider.fill('1.5');
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="a4-preview"] .acv-page')).toHaveAttribute(
      'style',
      /--acv-icon-size:\s*1\.5em/,
    );
    const iconBoxAfter = await sampleIcon.boundingBox();
    expect(iconBoxAfter).not.toBeNull();
    expect(iconBoxAfter!.width).toBeGreaterThan(iconBoxBefore!.width * 1.15);
    await expect(page.getByTestId('sync-status')).toContainText('已同步到磁盘', { timeout: 5000 });
    expect(readFileSync(resumePath, 'utf8')).toContain('iconScale: 1.5');

    // 6. Collapse & expand left editor pane (focused preview) + verify split resizer
    await expect(page.getByTestId('split-resizer')).toBeVisible();
    await page.getByTestId('btn-toggle-editor-pane').click();
    await expect(page.getByTestId('editor-pane')).toBeHidden();
    await page.getByTestId('btn-expand-editor-float').click();
    await expect(page.getByTestId('editor-pane')).toBeVisible();

    // 7. Navigate to standalone Template Gallery page (#/templates) -> create 2nd resume -> returns to #/editor
    await page.getByTestId('btn-templates').click();
    await expect(page).toHaveURL(/#\/templates$/);
    await expect(page.getByTestId('template-gallery-page')).toBeVisible();
    await expect(page.locator('[data-testid^="template-card-"]')).toHaveCount(10);
    await page.getByTestId('create-from-template-bank-mt-finance').click({ force: true });
    await expect(page).toHaveURL(/#\/editor$/);
    await expect(page.getByTestId('a4-preview')).toContainText('银行');

    // 8. Navigate to standalone My Resumes page (#/resumes) -> verify both cards, browser Back, & switch back
    await page.getByTestId('btn-my-resumes').click();
    await expect(page).toHaveURL(/#\/resumes$/);
    await expect(page.getByTestId('my-resumes-page')).toBeVisible();
    await expect(page.locator('[data-testid^="resume-card-"]')).toHaveCount(2);

    // Browser Back returns cleanly to editor, Forward goes back to My Resumes
    await page.goBack();
    await expect(page).toHaveURL(/#\/editor$/);
    await expect(page.getByTestId('a4-preview')).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/#\/resumes$/);
    await expect(page.getByTestId('my-resumes-page')).toBeVisible();

    await page.getByTestId('open-resume-resume.md').click();
    await expect(page).toHaveURL(/#\/editor$/);
    await expect(page.getByTestId('a4-preview')).toContainText('浙江大学');
    await expect(page.locator('[data-testid="a4-preview"] .acv-page')).toHaveAttribute(
      'style',
      /--acv-icon-size:\s*1\.5em/,
    );

    // Hard assertions: 0 console errors, 0 failed network requests, all visible images loaded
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
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  }
});
