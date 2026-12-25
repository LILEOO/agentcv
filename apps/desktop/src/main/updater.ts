import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export type UpdateMode = 'auto-install' | 'download-link';

export interface UpdateCheckState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'error';
  mode: UpdateMode;
  currentVersion: string;
  latestVersion?: string;
  releaseUrl?: string;
  releaseNotes?: string;
  progressPercent?: number;
  errorMessage?: string;
}

export interface AutoUpdaterLike {
  autoDownload: boolean;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  checkForUpdates(): Promise<{
    updateInfo?: {
      version?: string;
      releaseNotes?: string | Array<{ note?: string | null }> | null;
    };
  } | null>;
  downloadUpdate(): Promise<unknown>;
  quitAndInstall(): void;
}

export interface DesktopUpdaterOptions {
  currentVersion: string;
  platform?: NodeJS.Platform;
  isSigned?: boolean;
  isPortable?: boolean;
  isPackaged?: boolean;
  githubOwner?: string;
  githubRepo?: string;
  autoUpdater?: AutoUpdaterLike;
  fetchImpl?: typeof fetch;
  openExternal?: (url: string) => Promise<void> | void;
  onStateChange?: (state: UpdateCheckState) => void;
}

export interface DesktopUpdater {
  readonly mode: UpdateMode;
  getState(): UpdateCheckState;
  checkForUpdates(): Promise<UpdateCheckState>;
  installOrOpenUpdate(): Promise<void>;
}

const DEFAULT_OWNER = 'LILEOO';
const DEFAULT_REPO = 'agentcv';

interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parseSemver(raw: string): ParsedSemver | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('+')[0] ?? '';
  const dashIndex = cleaned.indexOf('-');
  const core = dashIndex >= 0 ? cleaned.slice(0, dashIndex) : cleaned;
  const prereleaseRaw =
    dashIndex >= 0 ? cleaned.slice(dashIndex + 1) : undefined;
  const parts = (core ?? '').split('.');
  if (parts.length < 3) return null;
  const major = Number(parts[0]);
  const minor = Number(parts[1]);
  const patch = Number(parts[2]);
  if (
    !Number.isInteger(major) ||
    !Number.isInteger(minor) ||
    !Number.isInteger(patch) ||
    major < 0 ||
    minor < 0 ||
    patch < 0
  ) {
    return null;
  }
  const prerelease = prereleaseRaw
    ? prereleaseRaw.split('.').filter(Boolean)
    : [];
  return { major, minor, patch, prerelease };
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) {
    return a.localeCompare(b);
  }
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1;
  if (pb.prerelease.length === 0) return -1;

  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const left = pa.prerelease[i];
    const right = pb.prerelease[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    const leftNum = /^\d+$/.test(left);
    const rightNum = /^\d+$/.test(right);
    if (leftNum && rightNum) {
      return Number(left) - Number(right);
    }
    if (leftNum) return -1;
    if (rightNum) return 1;
    return left.localeCompare(right);
  }
  return 0;
}

export interface MacCodesignRunner {
  verify(bundlePath: string): void;
  describe(bundlePath: string): string;
}

const defaultMacCodesignRunner: MacCodesignRunner = {
  verify(bundlePath: string) {
    execFileSync('codesign', ['--verify', '--deep', '--strict', bundlePath], {
      stdio: 'ignore',
      timeout: 5_000,
    });
  },
  describe(bundlePath: string) {
    const result = spawnSync('codesign', ['-dv', '--verbose=2', bundlePath], {
      encoding: 'utf8',
      timeout: 5_000,
    });
    if (result.error || result.status !== 0) {
      return '';
    }
    return `${result.stderr ?? ''}\n${result.stdout ?? ''}`;
  },
};

export function parseMacCodesignInfo(output: string): boolean {
  if (/^\s*Signature\s*=\s*adhoc\s*$/mi.test(output)) {
    return false;
  }
  const hasDeveloperIdAuthority =
    /^\s*Authority\s*=\s*Developer ID Application:/m.test(output);
  const teamMatch = /^\s*TeamIdentifier\s*=\s*(.+?)\s*$/mi.exec(output);
  const hasValidTeamId =
    teamMatch !== null &&
    teamMatch[1] !== undefined &&
    teamMatch[1].length > 0 &&
    teamMatch[1].toLowerCase() !== 'not set';
  return hasDeveloperIdAuthority && hasValidTeamId;
}

export function detectMacCodeSigned(
  execPath: string,
  isPackaged: boolean,
  runner: MacCodesignRunner = defaultMacCodesignRunner,
): boolean {
  if (process.platform !== 'darwin' || !isPackaged) {
    return false;
  }
  const match = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(execPath);
  const bundlePath = match?.[1];
  if (!bundlePath || !existsSync(bundlePath)) {
    return false;
  }
  try {
    runner.verify(bundlePath);
    const details = runner.describe(bundlePath);
    return parseMacCodesignInfo(details);
  } catch {
    return false;
  }
}

export function resolveUpdateMode(input: {
  platform: NodeJS.Platform;
  isSigned: boolean;
  isPortable: boolean;
}): UpdateMode {
  if (input.platform === 'darwin' && !input.isSigned) {
    return 'download-link';
  }
  if (input.platform === 'win32' && input.isPortable) {
    return 'download-link';
  }
  if (input.platform !== 'darwin' && input.platform !== 'win32') {
    return 'download-link';
  }
  return 'auto-install';
}

function normalizeReleaseNotes(
  notes: string | Array<{ note?: string | null }> | null | undefined,
): string | undefined {
  if (typeof notes === 'string') {
    const trimmed = notes.trim();
    return trimmed ? trimmed.slice(0, 800) : undefined;
  }
  if (Array.isArray(notes)) {
    const joined = notes
      .map((item) => item?.note?.trim() ?? '')
      .filter(Boolean)
      .join('\n')
      .trim();
    return joined ? joined.slice(0, 800) : undefined;
  }
  return undefined;
}

function isAllowedReleaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function createDesktopUpdater(
  options: DesktopUpdaterOptions,
): DesktopUpdater {
  const platform = options.platform ?? process.platform;
  const isPackaged = options.isPackaged ?? false;
  const isPortable =
    options.isPortable ??
    Boolean(
      process.env.PORTABLE_EXECUTABLE_FILE ||
        process.env.PORTABLE_EXECUTABLE_DIR,
    );
  const isSigned =
    options.isSigned ??
    (platform === 'darwin' ? detectMacCodeSigned(process.execPath, isPackaged) : false);
  const owner = options.githubOwner ?? DEFAULT_OWNER;
  const repo = options.githubRepo ?? DEFAULT_REPO;
  const releasesPageUrl = `https://github.com/${owner}/${repo}/releases`;
  const releasesApiUrl = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const mode = resolveUpdateMode({ platform, isSigned, isPortable });

  let state: UpdateCheckState = {
    status: 'idle',
    mode,
    currentVersion: options.currentVersion,
  };
  let wiredAutoUpdater: AutoUpdaterLike | null = options.autoUpdater ?? null;
  let listenersAttached = false;

  const emit = (next: UpdateCheckState): UpdateCheckState => {
    state = next;
    options.onStateChange?.(state);
    return state;
  };

  const ensureAutoUpdater = async (): Promise<AutoUpdaterLike> => {
    if (!wiredAutoUpdater) {
      const mod = (await import('electron-updater')) as {
        autoUpdater?: AutoUpdaterLike;
        default?: { autoUpdater?: AutoUpdaterLike };
      };
      const resolved = mod.autoUpdater ?? mod.default?.autoUpdater;
      if (!resolved) {
        throw new Error('electron-updater did not expose autoUpdater');
      }
      wiredAutoUpdater = resolved;
    }
    wiredAutoUpdater.autoDownload = false;

    if (!listenersAttached) {
      listenersAttached = true;
      wiredAutoUpdater.on('download-progress', (progress: unknown) => {
        const percent = (progress as { percent?: unknown } | null)?.percent;
        emit({
          ...state,
          status: 'downloading',
          ...(typeof percent === 'number' && Number.isFinite(percent)
            ? { progressPercent: Math.max(0, Math.min(100, Math.round(percent))) }
            : {}),
        });
      });
      wiredAutoUpdater.on('update-downloaded', (info: unknown) => {
        const version = (info as { version?: unknown } | null)?.version;
        emit({
          ...state,
          status: 'downloaded',
          progressPercent: 100,
          ...(typeof version === 'string'
            ? { latestVersion: version.replace(/^v/i, '') }
            : {}),
        });
      });
      wiredAutoUpdater.on('error', (error: unknown) => {
        emit({
          ...state,
          status: 'error',
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      });
    }

    return wiredAutoUpdater;
  };

  const checkViaGitHubReleases = async (): Promise<UpdateCheckState> => {
    try {
      const res = await fetchImpl(releasesApiUrl, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': `AgentCV-Desktop/${options.currentVersion}`,
        },
      });
      if (res.status === 404) {
        return emit({
          status: 'up-to-date',
          mode,
          currentVersion: options.currentVersion,
        });
      }
      if (!res.ok) {
        return emit({
          status: 'error',
          mode,
          currentVersion: options.currentVersion,
          errorMessage: `更新检查失败（HTTP ${res.status}）`,
        });
      }
      const payload = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
      };
      const rawTag = typeof payload.tag_name === 'string' ? payload.tag_name : '';
      const latestVersion = rawTag.replace(/^v/i, '').trim();
      const releaseUrl =
        typeof payload.html_url === 'string' && isAllowedReleaseUrl(payload.html_url)
          ? payload.html_url
          : releasesPageUrl;
      if (!latestVersion || compareSemver(latestVersion, options.currentVersion) <= 0) {
        return emit({
          status: 'up-to-date',
          mode,
          currentVersion: options.currentVersion,
        });
      }
      return emit({
        status: 'available',
        mode,
        currentVersion: options.currentVersion,
        latestVersion,
        releaseUrl,
        ...(normalizeReleaseNotes(payload.body)
          ? { releaseNotes: normalizeReleaseNotes(payload.body) }
          : {}),
      });
    } catch (error) {
      return emit({
        status: 'error',
        mode,
        currentVersion: options.currentVersion,
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return {
    mode,
    getState() {
      return { ...state };
    },
    async checkForUpdates() {
      emit({
        status: 'checking',
        mode,
        currentVersion: options.currentVersion,
      });

      if (mode === 'download-link') {
        return checkViaGitHubReleases();
      }

      try {
        const autoUpdater = await ensureAutoUpdater();
        const result = await autoUpdater.checkForUpdates();
        const rawVersion = result?.updateInfo?.version ?? '';
        const latestVersion = rawVersion.replace(/^v/i, '').trim();
        if (!latestVersion || compareSemver(latestVersion, options.currentVersion) <= 0) {
          return emit({
            status: 'up-to-date',
            mode,
            currentVersion: options.currentVersion,
          });
        }
        const releaseNotes = normalizeReleaseNotes(result?.updateInfo?.releaseNotes);
        return emit({
          status: 'available',
          mode,
          currentVersion: options.currentVersion,
          latestVersion,
          releaseUrl: `${releasesPageUrl}/tag/v${latestVersion}`,
          ...(releaseNotes ? { releaseNotes } : {}),
        });
      } catch (error) {
        return emit({
          status: 'error',
          mode,
          currentVersion: options.currentVersion,
          errorMessage: error instanceof Error ? error.message : String(error),
        });
      }
    },
    async installOrOpenUpdate() {
      if (mode === 'download-link') {
        const target =
          state.releaseUrl && isAllowedReleaseUrl(state.releaseUrl)
            ? state.releaseUrl
            : releasesPageUrl;
        try {
          await options.openExternal?.(target);
        } catch (error) {
          emit({
            ...state,
            status: 'error',
            errorMessage: error instanceof Error ? error.message : String(error),
          });
        }
        return;
      }

      try {
        const autoUpdater = await ensureAutoUpdater();
        if (state.status === 'downloaded') {
          autoUpdater.quitAndInstall();
          return;
        }
        if (state.status === 'available') {
          emit({
            ...state,
            status: 'downloading',
            progressPercent: 0,
          });
          await autoUpdater.downloadUpdate();
        }
      } catch (error) {
        const next: UpdateCheckState = {
          status: 'error',
          mode,
          currentVersion: state.currentVersion,
          ...(state.latestVersion ? { latestVersion: state.latestVersion } : {}),
          ...(state.releaseUrl ? { releaseUrl: state.releaseUrl } : {}),
          ...(state.releaseNotes ? { releaseNotes: state.releaseNotes } : {}),
          errorMessage: error instanceof Error ? error.message : String(error),
        };
        emit(next);
      }
    },
  };
}
