import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

vi.mock('@agentcv/exporter', () => {
  throw new Error('@agentcv/exporter must not be imported eagerly by @agentcv/mcp');
});

import {
  writeActiveWorkspacePointer,
  type DesktopRuntimeInfo,
} from '@agentcv/cli';
import {
  createAgentCvMcpServer,
  createMcpToolHandlers,
  createPathResolver,
} from '../src/index.js';

const tempDirs: string[] = [];
const originalAgentCvFile = process.env.AGENTCV_FILE;

function createTempDir(prefix = 'agentcv-mcp-dyn-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeResume(filePath: string, marker: string): void {
  mkdirSync(join(filePath, '..'), { recursive: true });
  writeFileSync(
    filePath,
    [
      '---',
      'schemaVersion: 1',
      'template: agent-engineer',
      '---',
      '',
      `# ${marker}`,
      '',
      '## 教育背景',
      '',
      `- ${marker} 原始经历`,
      '',
    ].join('\n'),
    'utf8',
  );
}

function writeRuntimeJson(homeDir: string, info: DesktopRuntimeInfo): void {
  const metaDir = join(homeDir, '.agentcv');
  mkdirSync(metaDir, { recursive: true });
  writeFileSync(join(metaDir, 'runtime.json'), JSON.stringify(info), 'utf8');
}

afterEach(() => {
  vi.restoreAllMocks();
  if (originalAgentCvFile === undefined) {
    delete process.env.AGENTCV_FILE;
  } else {
    process.env.AGENTCV_FILE = originalAgentCvFile;
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('dynamic 5-tier MCP path resolver & lazy exporter', () => {
  it('follows priority: tool arg > defaultFilePath > AGENTCV_FILE > runtime.json > active-workspace.json > Documents/AgentCV/resume.md > cwd/resume.md', () => {
    const homeDir = createTempDir('agentcv-dyn-home-');
    const cwd = createTempDir('agentcv-dyn-cwd-');
    const toolFile = join(createTempDir('agentcv-tool-'), '工具 简历.md');
    const pinnedFile = join(createTempDir('agentcv-pin-'), 'pinned.md');
    const envFile = join(createTempDir('agentcv-env-'), 'env.md');
    const liveWs = join(createTempDir('agentcv-live-'), '桌面 工作区');
    const liveFile = join(liveWs, 'live.md');
    const activeWs = join(createTempDir('agentcv-active-'), '上次 工作区');
    const activeFile = join(activeWs, 'active.md');
    const globalFile = join(homeDir, 'Documents', 'AgentCV', 'resume.md');
    const cwdFile = join(cwd, 'resume.md');

    for (const [f, label] of [
      [toolFile, 'TOOL'],
      [pinnedFile, 'PIN'],
      [envFile, 'ENV'],
      [liveFile, 'LIVE'],
      [activeFile, 'ACTIVE'],
      [globalFile, 'GLOBAL'],
      [cwdFile, 'CWD'],
    ] as const) {
      writeResume(f, label);
    }

    writeRuntimeJson(homeDir, {
      pid: process.pid,
      port: 4390,
      baseUrl: 'http://127.0.0.1:4390',
      workspaceDir: liveWs,
      activeFilePath: liveFile,
      internalToken: 'tok',
      electronExecPath: '/Applications/AgentCV.app/Contents/MacOS/AgentCV',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });
    writeActiveWorkspacePointer({
      workspaceDir: activeWs,
      activeFilePath: activeFile,
      updatedBy: 'desktop',
      homeDir,
    });

    // 1. Explicit tool arg beats everything
    process.env.AGENTCV_FILE = envFile;
    const pinnedResolver = createPathResolver(pinnedFile, cwd, { homeDir });
    expect(pinnedResolver(toolFile)).toBe(toolFile);
    // 2. Pinned defaultFilePath is NOT hijacked by runtime.json or active-workspace.json
    expect(pinnedResolver()).toBe(pinnedFile);

    // 2b. Pinned AGENTCV_FILE is NOT hijacked by runtime.json or active-workspace.json
    const envResolver = createPathResolver(undefined, cwd, { homeDir });
    expect(envResolver()).toBe(envFile);
    expect(envResolver(toolFile)).toBe(toolFile);

    // 3. Unpinned picks live runtime.json
    delete process.env.AGENTCV_FILE;
    const unpinnedResolver = createPathResolver(undefined, cwd, { homeDir });
    expect(unpinnedResolver()).toBe(liveFile);

    // 4. When runtime.json PID is dead, falls back to active-workspace.json
    writeRuntimeJson(homeDir, {
      pid: 99999999,
      port: 4390,
      baseUrl: 'http://127.0.0.1:4390',
      workspaceDir: liveWs,
      activeFilePath: liveFile,
      internalToken: 'tok',
      electronExecPath: '/Applications/AgentCV.app/Contents/MacOS/AgentCV',
      appVersion: '0.1.0',
      startedAt: new Date().toISOString(),
    });
    expect(unpinnedResolver()).toBe(activeFile);

    // 4b. When active-workspace.json target file is deleted/missing, falls back to ~/Documents/AgentCV/resume.md
    rmSync(activeFile);
    expect(unpinnedResolver()).toBe(globalFile);

    // 5. When ~/Documents/AgentCV/resume.md does not exist, falls back to <cwd>/resume.md
    rmSync(globalFile);
    expect(unpinnedResolver()).toBe(cwdFile);
  });

  it('dynamically tracks runtime.json changes on subsequent calls without restarting MCP (including resume://current)', async () => {
    const homeDir = createTempDir('agentcv-live-home-');
    const cwd = createTempDir('agentcv-live-cwd-');
    const wsA = join(homeDir, 'ws-a');
    const wsB = join(homeDir, 'ws-b');
    const fileA = join(wsA, 'a.md');
    const fileB = join(wsB, 'b.md');
    writeResume(fileA, 'WORKSPACE_A');
    writeResume(fileB, 'WORKSPACE_B');

    let currentRuntime = {
      pid: process.pid,
      workspaceDir: wsA,
      activeFilePath: fileA,
    };

    const server = createAgentCvMcpServer({
      cwd,
      homeDir,
      readRuntime: () => currentRuntime,
    });
    const client = new Client({ name: 'dyn-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const read1 = await client.callTool({ name: 'read_resume', arguments: {} });
      const payload1 = JSON.parse(
        (read1.content as Array<{ type: string; text: string }>)[0]!.text,
      ) as { path: string; rawMarkdown: string };
      expect(payload1.path).toBe(fileA);
      expect(payload1.rawMarkdown).toContain('# WORKSPACE_A');

      const res1 = await client.readResource({ uri: 'resume://current' });
      expect('text' in res1.contents[0]! && res1.contents[0].text).toContain('# WORKSPACE_A');

      // Switch live desktop runtime pointer without restarting MCP server
      currentRuntime = {
        pid: process.pid,
        workspaceDir: wsB,
        activeFilePath: fileB,
      };

      const read2 = await client.callTool({ name: 'read_resume', arguments: {} });
      const payload2 = JSON.parse(
        (read2.content as Array<{ type: string; text: string }>)[0]!.text,
      ) as { path: string; rawMarkdown: string };
      expect(payload2.path).toBe(fileB);
      expect(payload2.rawMarkdown).toContain('# WORKSPACE_B');

      const res2 = await client.readResource({ uri: 'resume://current' });
      expect('text' in res2.contents[0]! && res2.contents[0].text).toContain('# WORKSPACE_B');
    } finally {
      await client.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  });

  it('runs read_resume and patch_section without loading @agentcv/exporter or playwright-core', async () => {
    const homeDir = createTempDir('agentcv-lazy-home-');
    const ws = join(homeDir, 'ws');
    const file = join(ws, 'resume.md');
    writeResume(file, 'LAZY_TEST');

    const handlers = createMcpToolHandlers({
      cwd: ws,
      homeDir,
    });

    const doc = await handlers.read_resume({});
    expect(doc.path).toBe(file);

    const patched = await handlers.patch_section({
      sectionId: 'sec-教育背景',
      markdown: '- 已通过无 exporter 路径修改',
      expectedRevision: doc.revision,
    });
    expect(patched.sectionId).toBe('sec-教育背景');
    expect(readFileSync(file, 'utf8')).toContain('已通过无 exporter 路径修改');

    await expect(handlers.fit_one_page({ apply: false })).rejects.toThrow(
      /@agentcv\/exporter|playwright-core/i,
    );
  });
});
