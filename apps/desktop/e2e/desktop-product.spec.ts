import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  _electron as electron,
  expect,
  test,
  type ConsoleMessage,
  type Page,
  type Response,
} from '@playwright/test';

const require = createRequire(import.meta.url);
const desktopRoot = resolve(import.meta.dirname, '..');
const mcpBundlePath = join(desktopRoot, '.stage', 'mcp-server', 'mcp.mjs');
const electronExecutablePath = require('electron') as string;
const screenshotDir = resolve(
  desktopRoot,
  '../../.superpowers/sdd/2026-12-25-desktop-and-cli-distribution/screenshots',
);

interface McpRpcResponse {
  id?: number;
  error?: { message?: string };
  result?: {
    isError?: boolean;
    content?: Array<{ type: string; text: string }>;
  };
}

function callMcpTool(
  command: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  toolName: string,
  toolArgs: Record<string, unknown>,
  timeoutMs = 45_000,
): Promise<{ isError?: boolean; payload: Record<string, unknown> }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let buffer = '';
    let stderr = '';
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      child.kill('SIGKILL');
      rejectPromise(new Error(`MCP tool ${toolName} timed out. stderr=${stderr}`));
    }, timeoutMs);

    const finish = (err?: Error, value?: { isError?: boolean; payload: Record<string, unknown> }) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      child.kill('SIGTERM');
      if (err) rejectPromise(err);
      else resolvePromise(value!);
    };

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (err) => finish(err));
    child.on('close', (code) => {
      if (!done) {
        finish(new Error(`MCP exited early (code=${code}): ${stderr}`));
      }
    });

    child.stdout.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        let msg: McpRpcResponse;
        try {
          msg = JSON.parse(trimmed) as McpRpcResponse;
        } catch {
          continue;
        }
        if (msg.error) {
          finish(new Error(`MCP RPC error: ${msg.error.message ?? JSON.stringify(msg.error)}`));
          return;
        }
        if (msg.id === 1) {
          child.stdin.write(
            `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`,
          );
          child.stdin.write(
            `${JSON.stringify({
              jsonrpc: '2.0',
              id: 2,
              method: 'tools/call',
              params: { name: toolName, arguments: toolArgs },
            })}\n`,
          );
        } else if (msg.id === 2) {
          const text = msg.result?.content?.[0]?.text ?? '{}';
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(text) as Record<string, unknown>;
          } catch {
            payload = { rawText: text };
          }
          finish(undefined, { isError: msg.result?.isError, payload });
          return;
        }
      }
    });

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'agentcv-product-e2e', version: '0.1.0' },
        },
      })}\n`,
    );
  });
}

async function assertCleanImages(page: Page): Promise<void> {
  const broken = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('img'))
      .filter((img) => {
        const rect = img.getBoundingClientRect();
        const style = window.getComputedStyle(img);
        const visible =
          rect.width > 0 &&
          rect.height > 0 &&
          style.visibility !== 'hidden' &&
          style.display !== 'none';
        return visible && (!img.complete || img.naturalWidth === 0);
      })
      .map((img) => img.src);
  });
  expect(broken).toEqual([]);
}

async function assertNoHeaderOverflow(page: Page, testId: string): Promise<void> {
  const metrics = await page.evaluate((id) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!el) return null;
    const style = window.getComputedStyle(el);
    const wrappedButtons = Array.from(el.querySelectorAll<HTMLButtonElement>('button'))
      .filter((btn) => {
        const rect = btn.getBoundingClientRect();
        return rect.width > 0 && rect.height > 40;
      })
      .map((btn) => `${btn.textContent?.trim() ?? ''}(h=${Math.round(btn.getBoundingClientRect().height)})`);
    return {
      paddingLeft: parseFloat(style.paddingLeft),
      paddingRight: parseFloat(style.paddingRight),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      wrappedButtons,
    };
  }, testId);
  expect(metrics).not.toBeNull();
  if (process.platform === 'darwin') {
    expect(metrics!.paddingLeft).toBeGreaterThanOrEqual(78);
  } else if (process.platform === 'win32') {
    expect(metrics!.paddingRight).toBeGreaterThanOrEqual(138);
  }
  expect(metrics!.scrollWidth).toBeLessThanOrEqual(metrics!.clientWidth + 1);
  expect(metrics!.wrappedButtons).toEqual([]);
}

test('Desktop product flow: macOS inset, AgentConnectModal setup, workspace persistence, live disk reload, and live/offline MCP export', async () => {
  mkdirSync(screenshotDir, { recursive: true });
  const tempHome = mkdtempSync(join(tmpdir(), 'agentcv-prod-home-'));
  const tempUserData = mkdtempSync(join(tmpdir(), 'agentcv-prod-userdata-'));
  const ws2 = join(tempHome, 'second-workspace');
  mkdirSync(ws2, { recursive: true });
  const ws2ResumePath = join(ws2, 'backend.md');
  writeFileSync(
    ws2ResumePath,
    [
      '---',
      'schemaVersion: 1',
      'template: agent-engineer',
      '---',
      '',
      '# 后端切换测试候选人',
      '',
      '## 工作经历',
      '',
      '- **初版服务**：负责高并发 API 网关研发',
      '',
    ].join('\n'),
    'utf8',
  );

  const cleanEnv: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') {
      cleanEnv[key] = value;
    }
  }
  cleanEnv.HOME = tempHome;
  cleanEnv.USERPROFILE = tempHome;
  cleanEnv.AGENTCV_CHROME_PATH = '/nonexistent';

  const attachCollectors = (page: Page) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: string[] = [];
    page.on('console', (msg: ConsoleMessage) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('response', (res: Response) => {
      if (res.status() >= 400) {
        failedResponses.push(`${res.status()} ${res.url()}`);
      }
    });
    return { consoleErrors, pageErrors, failedResponses };
  };

  let electronApp: Awaited<ReturnType<typeof electron.launch>> | null = null;
  let electronApp2: Awaited<ReturnType<typeof electron.launch>> | null = null;

  try {
    // --- Scenario 1: Launch, inset checks, screenshots, AgentConnectModal setup ---
    electronApp = await electron.launch({
      args: [desktopRoot, `--user-data-dir=${tempUserData}`],
      env: cleanEnv,
    });

    const page = await electronApp.firstWindow();
    const collectors1 = attachCollectors(page);
    await page.waitForSelector('.acv-page', { timeout: 30_000 });
    await page.waitForLoadState('networkidle');

    // Verify safe area inset + zero clipping on TopBar & preview status pill
    await assertNoHeaderOverflow(page, 'top-bar');
    await assertCleanImages(page);
    const pillFitsViewport = await page.evaluate(() => {
      const pill = document.querySelector<HTMLElement>('[data-testid="page-status-pill"]');
      if (!pill) return false;
      return pill.getBoundingClientRect().right <= window.innerWidth;
    });
    expect(pillFitsViewport).toBe(true);

    // Ensure deterministic light screenshot first, then dark screenshot
    const isCurrentlyDark = await page.evaluate(
      () => document.documentElement.getAttribute('data-theme') === 'dark',
    );
    if (isCurrentlyDark) {
      await page.click('[data-testid="btn-theme-toggle"]');
    }
    await page.screenshot({ path: join(screenshotDir, 'editor-light.png') });

    await page.click('[data-testid="btn-theme-toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.screenshot({ path: join(screenshotDir, 'editor-dark.png') });

    // Switch back to light for workspace screenshots
    await page.click('[data-testid="btn-theme-toggle"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    // Open My Resumes & Template Gallery and verify WorkspaceNav inset/overflow
    await page.click('[data-testid="btn-my-resumes"]');
    await page.waitForSelector('[data-testid="my-resumes-page"]');
    await assertNoHeaderOverflow(page, 'workspace-nav');
    await assertCleanImages(page);
    await page.screenshot({ path: join(screenshotDir, 'resumes-light.png') });

    await page.click('[data-testid="nav-tab-templates"]');
    await page.waitForSelector('[data-testid="workspace-nav"]');
    await assertNoHeaderOverflow(page, 'workspace-nav');
    await assertCleanImages(page);
    await page.screenshot({ path: join(screenshotDir, 'templates-light.png') });

    // Open AgentConnectModal & screenshot
    await page.click('[data-testid="workspace-nav-agent-connect"]');
    await page.waitForSelector('[data-testid="agent-connect-modal"]');
    await page.waitForSelector('[data-testid="mcp-setup-btn-claude"]');
    await page.screenshot({ path: join(screenshotDir, 'agent-connect-modal.png') });

    // Click setup for Claude Code against sandboxed HOME
    await page.click('[data-testid="mcp-setup-btn-claude"]');
    await page.waitForSelector('[data-testid="agent-connect-feedback"]');
    await expect(page.locator('[data-testid="mcp-host-badge-claude"]')).toHaveText(/已配置/);

    const claudeConfigPath = join(tempHome, '.claude.json');
    const launcherPath = join(tempHome, '.agentcv', 'run-mcp.mjs');
    const installStatePath = join(tempHome, '.agentcv', 'install-state.json');
    const skillPath = join(tempHome, '.claude', 'skills', 'agentcv', 'SKILL.md');
    const coachSkillPath = join(tempHome, '.claude', 'skills', 'agentcv-coach', 'SKILL.md');

    expect(existsSync(claudeConfigPath)).toBe(true);
    expect(existsSync(launcherPath)).toBe(true);
    expect(existsSync(installStatePath)).toBe(true);
    expect(existsSync(skillPath)).toBe(true);
    expect(existsSync(coachSkillPath)).toBe(true);

    const claudeConfig = JSON.parse(readFileSync(claudeConfigPath, 'utf8')) as {
      mcpServers?: { agentcv?: { command: string; args: string[] } };
    };
    expect(claudeConfig.mcpServers?.agentcv?.args).toEqual([launcherPath]);
    const installState = JSON.parse(readFileSync(installStatePath, 'utf8')) as {
      desktopMcpEntryPath?: string;
      desktopElectronExecPath?: string;
    };
    expect(installState.desktopMcpEntryPath).toBe(mcpBundlePath);
    expect(installState.desktopElectronExecPath).toBe(electronExecutablePath);

    await page.click('[data-testid="agent-connect-close"]');

    // Verify zero errors on first session
    expect(collectors1.consoleErrors).toEqual([]);
    expect(collectors1.pageErrors).toEqual([]);
    expect(collectors1.failedResponses).toEqual([]);

    // --- Scenario 2: Switch workspace via IPC & verify active-workspace.json + restart persistence ---
    const originBeforeSwitch = new URL(page.url()).origin;
    const switchResult = await page.evaluate(
      (targetDir) =>
        (
          window as unknown as {
            agentcvDesktop: {
              switchWorkspace: (dir: string) => Promise<{ switched: boolean; workspaceDir?: string }>;
            };
          }
        ).agentcvDesktop.switchWorkspace(targetDir),
      ws2,
    );
    expect(switchResult.switched).toBe(true);
    expect(switchResult.workspaceDir).toBe(ws2);

    await page.waitForFunction(
      (prevOrigin) => window.location.origin !== prevOrigin,
      originBeforeSwitch,
      { timeout: 15_000 },
    );
    await page.waitForSelector('.acv-page', { timeout: 30_000 });
    await expect(page.locator('.acv-page')).toContainText('后端切换测试候选人');

    const pointerPath = join(tempHome, '.agentcv', 'active-workspace.json');
    expect(existsSync(pointerPath)).toBe(true);
    const pointer = JSON.parse(readFileSync(pointerPath, 'utf8')) as {
      workspaceDir: string;
      activeFilePath: string;
    };
    expect(pointer.workspaceDir).toBe(ws2);
    expect(pointer.activeFilePath).toBe(ws2ResumePath);

    await electronApp.close();
    electronApp = null;

    // Relaunch with same userData & HOME to confirm persistence
    electronApp2 = await electron.launch({
      args: [desktopRoot, `--user-data-dir=${tempUserData}`],
      env: cleanEnv,
    });
    const page2 = await electronApp2.firstWindow();
    const collectors2 = attachCollectors(page2);
    await page2.waitForSelector('.acv-page', { timeout: 30_000 });
    await page2.waitForLoadState('networkidle');
    await expect(page2.locator('.acv-page')).toContainText('后端切换测试候选人');

    // --- Scenario 3: External disk .md edit -> WebSocket live refresh + AgentToast ---
    const updatedDiskMd = readFileSync(ws2ResumePath, 'utf8').replace(
      '初版服务',
      '外部磁盘实时同步服务',
    );
    writeFileSync(ws2ResumePath, updatedDiskMd, 'utf8');

    await expect(page2.locator('.acv-page')).toContainText('外部磁盘实时同步服务', {
      timeout: 15_000,
    });
    await expect(page2.locator('[data-testid="agent-toast"]')).toBeVisible({
      timeout: 10_000,
    });

    // --- Scenario 4a: Live MCP export_resume via Desktop internal loopback token ---
    const livePdfPath = join(ws2, 'live-export.pdf');
    const liveMcpEnv: NodeJS.ProcessEnv = {
      ...cleanEnv,
      ELECTRON_RUN_AS_NODE: '1',
      AGENTCV_CHROME_PATH: '/nonexistent',
      AGENTCV_ELECTRON_EXEC_PATH: '/nonexistent',
      AGENTCV_DESKTOP_ELECTRON_PATH: '/nonexistent',
    };
    const liveExport = await callMcpTool(
      electronExecutablePath,
      [mcpBundlePath],
      liveMcpEnv,
      'export_resume',
      { format: 'pdf', outputPath: livePdfPath },
    );
    expect(liveExport.isError, JSON.stringify(liveExport.payload)).toBeFalsy();
    expect(existsSync(livePdfPath)).toBe(true);
    const livePdfBuf = readFileSync(livePdfPath);
    expect(livePdfBuf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(livePdfBuf.length).toBeGreaterThan(1000);

    const liveFit = await callMcpTool(
      electronExecutablePath,
      [mcpBundlePath],
      liveMcpEnv,
      'fit_one_page',
      { apply: false },
    );
    expect(liveFit.isError, JSON.stringify(liveFit.payload)).toBeFalsy();
    expect(liveFit.payload.path).toBe(ws2ResumePath);

    expect(collectors2.consoleErrors).toEqual([]);
    expect(collectors2.pageErrors).toEqual([]);
    expect(collectors2.failedResponses).toEqual([]);

    // Close Desktop completely
    await electronApp2.close();
    electronApp2 = null;

    const runtimePath = join(tempHome, '.agentcv', 'runtime.json');
    expect(existsSync(runtimePath)).toBe(false);

    // --- Scenario 4b: Offline MCP export_resume via --export-worker with AGENTCV_CHROME_PATH=/nonexistent ---
    const offlinePdfPath = join(ws2, 'offline-export.pdf');
    const offlineMcpEnv: NodeJS.ProcessEnv = {
      ...cleanEnv,
      ELECTRON_RUN_AS_NODE: '1',
      AGENTCV_CHROME_PATH: '/nonexistent',
      AGENTCV_ELECTRON_EXEC_PATH: electronExecutablePath,
      AGENTCV_ELECTRON_APP_PATH: desktopRoot,
    };
    const offlineExport = await callMcpTool(
      electronExecutablePath,
      [mcpBundlePath],
      offlineMcpEnv,
      'export_resume',
      { format: 'pdf', outputPath: offlinePdfPath },
    );
    expect(offlineExport.isError, JSON.stringify(offlineExport.payload)).toBeFalsy();
    expect(offlineExport.payload.path).toBe(ws2ResumePath);
    expect(existsSync(offlinePdfPath)).toBe(true);
    const offlinePdfBuf = readFileSync(offlinePdfPath);
    expect(offlinePdfBuf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(offlinePdfBuf.length).toBeGreaterThan(1000);
  } finally {
    if (electronApp) {
      await electronApp.close().catch(() => undefined);
    }
    if (electronApp2) {
      await electronApp2.close().catch(() => undefined);
    }
    rmSync(tempHome, { recursive: true, force: true });
    rmSync(tempUserData, { recursive: true, force: true });
  }
});
