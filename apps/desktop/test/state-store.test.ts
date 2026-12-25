import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_RECENT_WORKSPACES,
  StateStore,
  clampWindowBounds,
} from '../src/main/state-store.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('StateStore', () => {
  it('returns safe defaults when state file is missing or corrupt JSON', () => {
    const homeDir = makeTempDir('agentcv-state-home-');
    const stateFilePath = join(homeDir, 'userData', 'desktop-state.json');
    const defaultWorkspaceDir = join(homeDir, 'Documents', 'AgentCV');

    const store = new StateStore({ stateFilePath, homeDir });
    const missing = store.load();
    expect(missing.workspaceFallback).toBe(false);
    expect(missing.state).toEqual({
      schemaVersion: 1,
      workspaceDir: defaultWorkspaceDir,
      recentWorkspaces: [],
    });

    mkdirSync(join(homeDir, 'userData'), { recursive: true });
    writeFileSync(stateFilePath, '{not valid json', 'utf8');

    const corrupt = store.load();
    expect(corrupt.workspaceFallback).toBe(false);
    expect(corrupt.state).toEqual({
      schemaVersion: 1,
      workspaceDir: defaultWorkspaceDir,
      recentWorkspaces: [],
    });
  });

  it('falls back to ~/Documents/AgentCV when persisted workspaceDir was deleted', () => {
    const homeDir = makeTempDir('agentcv-state-missing-ws-');
    const stateFilePath = join(homeDir, 'userData', 'desktop-state.json');
    const defaultWorkspaceDir = join(homeDir, 'Documents', 'AgentCV');
    const deletedDir = join(homeDir, 'deleted-workspace');

    mkdirSync(join(homeDir, 'userData'), { recursive: true });
    writeFileSync(
      stateFilePath,
      JSON.stringify({
        schemaVersion: 1,
        workspaceDir: deletedDir,
        activeFileName: 'old.md',
        recentWorkspaces: [deletedDir],
      }),
      'utf8',
    );

    const store = new StateStore({ stateFilePath, homeDir });
    const loaded = store.load();

    expect(loaded.workspaceFallback).toBe(true);
    expect(loaded.state.workspaceDir).toBe(defaultWorkspaceDir);
    expect(loaded.state.activeFileName).toBeUndefined();
    expect(loaded.state.recentWorkspaces).toEqual([deletedDir]);
  });

  it('rejects invalid activeFileName containing path separators or non-.md extension', () => {
    const homeDir = makeTempDir('agentcv-state-bad-file-');
    const stateFilePath = join(homeDir, 'userData', 'desktop-state.json');
    const existingWs = join(homeDir, 'ws');
    mkdirSync(existingWs, { recursive: true });
    mkdirSync(join(homeDir, 'userData'), { recursive: true });

    writeFileSync(
      stateFilePath,
      JSON.stringify({
        schemaVersion: 1,
        workspaceDir: existingWs,
        activeFileName: '../evil.md',
        recentWorkspaces: [existingWs],
      }),
      'utf8',
    );

    const store = new StateStore({ stateFilePath, homeDir });
    const loaded = store.load();
    expect(loaded.workspaceFallback).toBe(false);
    expect(loaded.state.workspaceDir).toBe(existingWs);
    expect(loaded.state.activeFileName).toBeUndefined();

    const updated = store.setWorkspace(existingWs, 'notes.txt');
    expect(updated.activeFileName).toBeUndefined();
  });

  it('clamps and centers off-screen windowBounds onto the primary display', () => {
    const primaryDisplay = {
      workArea: { x: 0, y: 0, width: 1440, height: 900 },
    };

    const offscreen = clampWindowBounds(
      { x: 4000, y: 2000, width: 1200, height: 800 },
      [primaryDisplay],
    );

    expect(offscreen.width).toBe(1200);
    expect(offscreen.height).toBe(800);
    expect(offscreen.x).toBeGreaterThanOrEqual(0);
    expect(offscreen.y).toBeGreaterThanOrEqual(0);
    expect(offscreen.x + offscreen.width).toBeLessThanOrEqual(1440);
    expect(offscreen.y + offscreen.height).toBeLessThanOrEqual(900);
    // Centered on 1440x900
    expect(offscreen.x).toBe(120);
    expect(offscreen.y).toBe(50);

    // Oversized window shrinks to fit display work area
    const oversized = clampWindowBounds(
      { x: -500, y: -500, width: 2200, height: 1400 },
      [primaryDisplay],
    );
    expect(oversized.width).toBeLessThanOrEqual(1440);
    expect(oversized.height).toBeLessThanOrEqual(900);
    expect(oversized.x).toBeGreaterThanOrEqual(0);
    expect(oversized.y).toBeGreaterThanOrEqual(0);

    // Window already visible on secondary display is preserved
    const secondaryDisplay = {
      workArea: { x: 1440, y: 0, width: 1920, height: 1080 },
    };
    const onSecondary = clampWindowBounds(
      { x: 1600, y: 120, width: 1200, height: 800 },
      [primaryDisplay, secondaryDisplay],
    );
    expect(onSecondary).toEqual({ x: 1600, y: 120, width: 1200, height: 800 });

    // Window mostly on larger secondary display with 1px overlap onto smaller primary stays on secondary
    const onePxOverlap = clampWindowBounds(
      { x: 1439, y: 80, width: 1600, height: 900 },
      [primaryDisplay, secondaryDisplay],
    );
    expect(onePxOverlap).toEqual({ x: 1439, y: 80, width: 1600, height: 900 });

    // Window wider/taller than 2x small primary still stays intact on a 4K secondary display
    const smallPrimary = {
      workArea: { x: 0, y: 0, width: 1280, height: 720 },
    };
    const fourKSecondary = {
      workArea: { x: 1280, y: 0, width: 3840, height: 2160 },
    };
    const onFourK = clampWindowBounds(
      { x: 1500, y: 120, width: 2600, height: 1480 },
      [smallPrimary, fourKSecondary],
    );
    expect(onFourK).toEqual({ x: 1500, y: 120, width: 2600, height: 1480 });
  });

  it('deduplicates recentWorkspaces and caps at 8 entries', () => {
    const homeDir = makeTempDir('agentcv-state-recent-');
    const stateFilePath = join(homeDir, 'userData', 'desktop-state.json');
    const store = new StateStore({ stateFilePath, homeDir });

    const dirs: string[] = [];
    for (let i = 0; i < 10; i += 1) {
      const dir = join(homeDir, `ws-${i}`);
      mkdirSync(dir, { recursive: true });
      dirs.push(dir);
      store.setWorkspace(dir, `cv-${i}.md`);
    }

    // Re-selecting ws-2 moves it to the front without duplication
    store.setWorkspace(dirs[2], 'tailored.md');

    expect(existsSync(stateFilePath)).toBe(true);
    const raw = JSON.parse(readFileSync(stateFilePath, 'utf8'));
    expect(raw.recentWorkspaces).toHaveLength(MAX_RECENT_WORKSPACES);
    expect(raw.recentWorkspaces[0]).toBe(dirs[2]);
    expect(raw.recentWorkspaces.filter((p: string) => p === dirs[2])).toHaveLength(1);
    expect(raw.activeFileName).toBe('tailored.md');
    expect(raw.recentWorkspaces).not.toContain(dirs[0]);
    expect(raw.recentWorkspaces).not.toContain(dirs[1]);
  });
});
