import { describe, expect, it, vi } from 'vitest';
import {
  compareSemver,
  createDesktopUpdater,
  resolveUpdateMode,
  type AutoUpdaterLike,
} from '../src/main/updater.js';

function makeMockAutoUpdater() {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const autoUpdater: AutoUpdaterLike & {
    emit: (event: string, ...args: unknown[]) => void;
    checkForUpdates: ReturnType<typeof vi.fn>;
    downloadUpdate: ReturnType<typeof vi.fn>;
    quitAndInstall: ReturnType<typeof vi.fn>;
  } = {
    autoDownload: true,
    on(event, listener) {
      const list = listeners.get(event) ?? [];
      list.push(listener);
      listeners.set(event, list);
      return autoUpdater;
    },
    emit(event, ...args) {
      for (const listener of listeners.get(event) ?? []) {
        listener(...args);
      }
    },
    checkForUpdates: vi.fn(),
    downloadUpdate: vi.fn().mockResolvedValue([]),
    quitAndInstall: vi.fn(),
  };
  return autoUpdater;
}

describe('desktop updater', () => {
  it('compares semver versions cleanly including v-prefix and prereleases', () => {
    expect(compareSemver('0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(compareSemver('v1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('0.1.0', '0.2.0')).toBeLessThan(0);
    expect(compareSemver('1.0.0', '1.0.0-beta.1')).toBeGreaterThan(0);
    expect(compareSemver('1.0.0-beta.2', '1.0.0-beta.1')).toBeGreaterThan(0);
  });

  it('selects download-link mode for unsigned macOS and Windows Portable, and auto-install for signed macOS and Windows NSIS', () => {
    expect(resolveUpdateMode({ platform: 'darwin', isSigned: false, isPortable: false })).toBe('download-link');
    expect(resolveUpdateMode({ platform: 'win32', isSigned: false, isPortable: true })).toBe('download-link');
    expect(resolveUpdateMode({ platform: 'win32', isSigned: false, isPortable: false })).toBe('auto-install');
    expect(resolveUpdateMode({ platform: 'darwin', isSigned: true, isPortable: false })).toBe('auto-install');
  });

  it('returns download-link with GitHub Releases URL for unsigned macOS without calling autoUpdater.downloadUpdate()', async () => {
    const autoUpdater = makeMockAutoUpdater();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tag_name: 'v0.2.0',
        html_url: 'https://github.com/LILEOO/agentcv/releases/tag/v0.2.0',
        body: 'New native desktop release',
      }),
    } as unknown as Response);
    const openExternal = vi.fn().mockResolvedValue(undefined);

    const updater = createDesktopUpdater({
      currentVersion: '0.1.0',
      platform: 'darwin',
      isSigned: false,
      isPortable: false,
      autoUpdater,
      fetchImpl,
      openExternal,
    });

    const state = await updater.checkForUpdates();
    expect(state).toMatchObject({
      status: 'available',
      mode: 'download-link',
      currentVersion: '0.1.0',
      latestVersion: '0.2.0',
      releaseUrl: 'https://github.com/LILEOO/agentcv/releases/tag/v0.2.0',
    });
    expect(autoUpdater.checkForUpdates).not.toHaveBeenCalled();
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();

    await updater.installOrOpenUpdate();
    expect(openExternal).toHaveBeenCalledWith('https://github.com/LILEOO/agentcv/releases/tag/v0.2.0');
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();
  });

  it('returns download-link for Windows Portable without calling autoUpdater.downloadUpdate()', async () => {
    const autoUpdater = makeMockAutoUpdater();
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        tag_name: 'v0.3.0',
        html_url: 'https://github.com/LILEOO/agentcv/releases/tag/v0.3.0',
      }),
    } as unknown as Response);

    const updater = createDesktopUpdater({
      currentVersion: '0.1.0',
      platform: 'win32',
      isSigned: false,
      isPortable: true,
      autoUpdater,
      fetchImpl,
      openExternal: vi.fn().mockResolvedValue(undefined),
    });

    const state = await updater.checkForUpdates();
    expect(state.status).toBe('available');
    expect(state.mode).toBe('download-link');
    expect(state.latestVersion).toBe('0.3.0');
    expect(autoUpdater.downloadUpdate).not.toHaveBeenCalled();
  });

  it('returns auto-install for Windows NSIS and signed macOS when newer release exists', async () => {
    for (const target of [
      { platform: 'win32' as const, isSigned: false, isPortable: false },
      { platform: 'darwin' as const, isSigned: true, isPortable: false },
    ]) {
      const autoUpdater = makeMockAutoUpdater();
      autoUpdater.checkForUpdates.mockResolvedValue({
        updateInfo: {
          version: '0.2.5',
          releaseNotes: 'Performance improvements',
        },
      });

      const updater = createDesktopUpdater({
        currentVersion: '0.1.0',
        platform: target.platform,
        isSigned: target.isSigned,
        isPortable: target.isPortable,
        autoUpdater,
        fetchImpl: vi.fn(),
        openExternal: vi.fn(),
      });

      const state = await updater.checkForUpdates();
      expect(state).toMatchObject({
        status: 'available',
        mode: 'auto-install',
        currentVersion: '0.1.0',
        latestVersion: '0.2.5',
      });
      expect(autoUpdater.autoDownload).toBe(false);
    }
  });
});
