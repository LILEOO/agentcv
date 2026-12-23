import { afterEach, describe, expect, it } from 'vitest';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseResumeMarkdown } from '@agentcv/core';
import {
  RevisionConflictError,
  WorkspaceService,
} from '../src/workspace.js';

const tempDirs: string[] = [];

function createWorkspaceDir(initialContent?: string): {
  dir: string;
  file: string;
  workspace: WorkspaceService;
} {
  const dir = mkdtempSync(join(tmpdir(), 'agentcv-workspace-'));
  tempDirs.push(dir);
  const file = join(dir, 'resume.md');
  const content =
    initialContent ??
    [
      '---',
      'schemaVersion: 1',
      'template: agent-engineer',
      'style:',
      '  themeColor: "#c8433d" # keep-comment',
      '---',
      '',
      '# 张启航',
      '',
      '## 教育背景',
      '',
      '- 原始教育内容',
      '',
      '## 实习经历',
      '',
      '- 原始实习内容',
      '',
    ].join('\n');
  writeFileSync(file, content, 'utf8');
  return { dir, file, workspace: new WorkspaceService(file) };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('WorkspaceService optimistic concurrency', () => {
  it('returns RevisionConflictError (409) when expectedRevision is stale and never overwrites newer disk content', async () => {
    const { dir, file, workspace } = createWorkspaceDir();
    const original = await workspace.read();

    const externalWorkspace = new WorkspaceService(file);
    const externalContent = original.content.replace(
      '- 原始教育内容',
      '- 外部进程写入的新内容',
    );
    const externalWrite = await externalWorkspace.writeAtomic({
      content: externalContent,
      expectedRevision: original.revision,
      source: 'agent',
      summary: '外部 Agent 更新教育背景',
      sectionId: 'sec-教育背景',
    });

    const staleContent = original.content.replace(
      '- 原始教育内容',
      '- 基于旧版本的覆盖',
    );
    let caught: unknown;
    try {
      await workspace.writeAtomic({
        content: staleContent,
        expectedRevision: original.revision,
        source: 'web',
        summary: 'stale write',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(RevisionConflictError);
    expect(caught).toMatchObject({
      statusCode: 409,
      currentRevision: externalWrite.revision,
      currentContent: externalContent,
      latestSummary: '外部 Agent 更新教育背景',
    });

    expect(readFileSync(file, 'utf8')).toBe(externalContent);
    expect(existsSync(join(dir, '.agentcv', '.lock'))).toBe(false);

    const journalLines = readFileSync(
      join(dir, '.agentcv', 'journal.jsonl'),
      'utf8',
    )
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { summary?: string; revision: string });
    expect(journalLines.some((entry) => entry.summary === 'stale write')).toBe(
      false,
    );
    expect(journalLines.at(-1)?.revision).toBe(externalWrite.revision);

    const retried = await workspace.writeAtomic({
      content: staleContent,
      expectedRevision: externalWrite.revision,
      source: 'web',
      summary: '重新基于最新版本写入',
    });
    expect(readFileSync(file, 'utf8')).toBe(staleContent);
    expect(retried.journalEntry.previousRevision).toBe(externalWrite.revision);
  });
});

describe('WorkspaceService snapshots and history', () => {
  it('retains at most 50 snapshots in .agentcv/history and restores previous revision cleanly', async () => {
    const initialContent = [
      '---',
      'schemaVersion: 1',
      'template: agent-engineer',
      '---',
      '',
      '# 张启航',
      '',
      '## 教育背景',
      '',
      '- 版本 0',
      '',
    ].join('\n');
    const { dir, file, workspace } = createWorkspaceDir(initialContent);

    let revision = (await workspace.read()).revision;
    for (let index = 1; index <= 55; index += 1) {
      const nextContent = [
        '---',
        'schemaVersion: 1',
        'template: agent-engineer',
        '---',
        '',
        '# 张启航',
        '',
        '## 教育背景',
        '',
        `- 版本 ${index}`,
        '',
      ].join('\n');
      const result = await workspace.writeAtomic({
        content: nextContent,
        expectedRevision: revision,
        source: index % 2 === 0 ? 'web' : 'cli',
        summary: `edit-${index}`,
      });
      revision = result.revision;
    }

    const historyDir = join(dir, '.agentcv', 'history');
    const snapshotFiles = readdirSync(historyDir).filter((name) =>
      name.endsWith('.md'),
    );
    expect(snapshotFiles).toHaveLength(50);

    const history = workspace.listHistory(100);
    expect(history).toHaveLength(50);
    expect(new Set(history.map((entry) => entry.id)).size).toBe(50);
    expect(history[0]?.summary).toBe('edit-55');
    expect(history.at(-1)?.summary).toBe('edit-6');
    for (let index = 0; index < history.length - 1; index += 1) {
      const newer = Date.parse(history[index]!.timestamp);
      const older = Date.parse(history[index + 1]!.timestamp);
      expect(newer).toBeGreaterThanOrEqual(older);
    }

    const target = history[10]!;
    const targetFile = join(historyDir, target.id);
    const expectedContent = readFileSync(targetFile, 'utf8');

    const restored = await workspace.restoreSnapshot(target.id, revision);
    expect(readFileSync(file, 'utf8')).toBe(expectedContent);
    expect(restored.journalEntry.summary).toBe('恢复历史快照');
    expect(restored.journalEntry.source).toBe('cli');
    expect(parseResumeMarkdown(readFileSync(file, 'utf8')).sections).toHaveLength(
      2,
    );
    expect(
      readdirSync(historyDir).filter((name) => name.endsWith('.md')),
    ).toHaveLength(50);

    await expect(
      workspace.restoreSnapshot(target.id, revision),
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(readFileSync(file, 'utf8')).toBe(expectedContent);
  });
});

describe('WorkspaceService journal and lock', () => {
  it('appends journal.jsonl entries and recovers stale advisory locks cleanly', async () => {
    const { dir, file, workspace } = createWorkspaceDir();
    const original = await workspace.read();
    const nextContent = original.content.replace(
      '- 原始教育内容',
      '- 更新后的教育内容',
    );

    const result = await workspace.writeAtomic({
      content: nextContent,
      expectedRevision: original.revision,
      source: 'agent',
      summary: '更新教育背景',
      sectionId: 'sec-教育背景',
    });

    const journalPath = join(dir, '.agentcv', 'journal.jsonl');
    const lines = readFileSync(journalPath, 'utf8').trim().split('\n');
    const entry = JSON.parse(lines.at(-1)!) as Record<string, unknown>;
    expect(entry).toMatchObject({
      revision: result.revision,
      previousRevision: original.revision,
      source: 'agent',
      summary: '更新教育背景',
      sectionId: 'sec-教育背景',
      snapshotId: result.snapshotId,
    });
    expect(Number.isNaN(Date.parse(String(entry.timestamp)))).toBe(false);
    expect(
      readFileSync(
        join(dir, '.agentcv', 'history', String(result.snapshotId)),
        'utf8',
      ),
    ).toBe(original.content);

    const secondReader = new WorkspaceService(file);
    const latest = secondReader.getLatestJournalForRevision(result.revision);
    expect(latest?.summary).toBe('更新教育背景');
    expect(latest?.sectionId).toBe('sec-教育背景');

    const lockPath = join(dir, '.agentcv', '.lock');
    writeFileSync(lockPath, JSON.stringify({ pid: 999999 }), 'utf8');
    const staleTime = new Date(Date.now() - 30_000);
    utimesSync(lockPath, staleTime, staleTime);

    const afterStale = await workspace.writeAtomic({
      content: nextContent.replace('更新后的教育内容', '锁恢复后写入'),
      expectedRevision: result.revision,
      source: 'cli',
      summary: '从陈旧锁恢复',
    });
    expect(afterStale.revision).not.toBe(result.revision);
    expect(existsSync(lockPath)).toBe(false);
    expect(readFileSync(file, 'utf8')).toContain('锁恢复后写入');
  });
});

describe('WorkspaceService asset and custom icon uploads', () => {
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const safeSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';
  const unsafeSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><script>alert(1)</script></svg>';

  it('stores valid assets, sanitizes SVG, and rejects unsafe or oversized uploads', async () => {
    const { dir, workspace } = createWorkspaceDir();

    const pngAsset = await workspace.saveAsset({
      filename: 'avatar.png',
      data: pngBytes,
      mimeType: 'image/png',
    });
    expect(pngAsset).toEqual({
      relativePath: './.agentcv/assets/avatar.png',
      url: '/api/assets/avatar.png',
    });
    expect(
      readFileSync(join(dir, '.agentcv', 'assets', 'avatar.png')).equals(
        pngBytes,
      ),
    ).toBe(true);

    const svgAsset = await workspace.saveAsset({
      filename: 'badge.svg',
      data: Buffer.from(safeSvg, 'utf8'),
      mimeType: 'image/svg+xml',
    });
    expect(svgAsset.url).toBe('/api/assets/badge.svg');
    expect(
      readFileSync(join(dir, '.agentcv', 'assets', 'badge.svg'), 'utf8'),
    ).toContain('<svg');

    await expect(
      workspace.saveAsset({
        filename: 'unsafe.svg',
        data: Buffer.from(unsafeSvg, 'utf8'),
      }),
    ).rejects.toThrow();
    expect(
      existsSync(join(dir, '.agentcv', 'assets', 'unsafe.svg')),
    ).toBe(false);

    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 1);
    await expect(
      workspace.saveAsset({ filename: 'large.png', data: oversized }),
    ).rejects.toThrow();
    expect(
      existsSync(join(dir, '.agentcv', 'assets', 'large.png')),
    ).toBe(false);

    await expect(
      workspace.saveAsset({ filename: '../escape.png', data: pngBytes }),
    ).rejects.toThrow();
    await expect(
      workspace.saveAsset({ filename: 'note.gif', data: pngBytes }),
    ).rejects.toThrow();
  });

  it('saves custom icons through @agentcv/icons/node and loads them into the combined registry', async () => {
    const { dir, workspace } = createWorkspaceDir();

    const added = await workspace.addCustomIcon({
      slug: 'zju',
      filename: 'zju.svg',
      data: Buffer.from(safeSvg, 'utf8'),
      name: '浙江大学',
      aliases: ['浙大', 'ZJU'],
    });
    expect(added).toMatchObject({
      slug: 'zju',
      name: '浙江大学',
      source: 'custom',
      format: 'svg',
    });
    expect(added.aliases).toContain('浙大');
    expect(
      existsSync(join(dir, '.agentcv', 'icons', 'zju.svg')),
    ).toBe(true);

    const registry = await workspace.loadIconRegistry();
    expect(registry.search('浙大')[0]?.slug).toBe('zju');
    expect(registry.get('github')?.source).toBe('builtin');

    await expect(
      workspace.addCustomIcon({
        slug: 'evil',
        filename: 'evil.svg',
        data: Buffer.from(unsafeSvg, 'utf8'),
      }),
    ).rejects.toThrow();
    expect(
      existsSync(join(dir, '.agentcv', 'icons', 'evil.svg')),
    ).toBe(false);

    await expect(
      workspace.addCustomIcon({
        slug: 'huge',
        filename: 'huge.png',
        data: Buffer.alloc(5 * 1024 * 1024 + 1, 1),
      }),
    ).rejects.toThrow();
  });
});
