import {
  accessSync,
  constants,
  existsSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';
import {
  getGlobalDefaultWorkspaceDir,
  writeFileAtomic,
} from '@agentcv/cli';

export const MAX_RECENT_WORKSPACES = 8;

const DEFAULT_WINDOW_WIDTH = 1280;
const DEFAULT_WINDOW_HEIGHT = 820;
const MIN_WINDOW_WIDTH = 900;
const MIN_WINDOW_HEIGHT = 600;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  isMaximized?: boolean;
}

export interface DisplayRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DisplayLike {
  workArea: DisplayRect;
}

export interface DesktopState {
  schemaVersion: 1;
  workspaceDir: string;
  activeFileName?: string;
  recentWorkspaces: string[];
  windowBounds?: WindowBounds;
}

export interface LoadedDesktopState {
  state: DesktopState;
  workspaceFallback: boolean;
}

export interface StateStoreOptions {
  stateFilePath: string;
  defaultWorkspaceDir?: string;
  homeDir?: string;
}

function isValidActiveFileName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value) return false;
  if (
    trimmed === '.' ||
    trimmed === '..' ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    CONTROL_CHAR_PATTERN.test(trimmed)
  ) {
    return false;
  }
  if (basename(trimmed) !== trimmed) return false;
  return trimmed.toLowerCase().endsWith('.md');
}

function isWritableDirectory(dirPath: string): boolean {
  if (!isAbsolute(dirPath)) return false;
  try {
    if (!existsSync(dirPath) || !statSync(dirPath).isDirectory()) {
      return false;
    }
    accessSync(dirPath, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function normalizeRecentWorkspaces(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string' || !isAbsolute(item.trim())) continue;
    const normalized = resolve(item.trim());
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= MAX_RECENT_WORKSPACES) break;
  }

  return result;
}

function parseWindowBounds(raw: unknown): WindowBounds | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const candidate = raw as Record<string, unknown>;
  if (
    typeof candidate.x !== 'number' ||
    !Number.isFinite(candidate.x) ||
    typeof candidate.y !== 'number' ||
    !Number.isFinite(candidate.y) ||
    typeof candidate.width !== 'number' ||
    !Number.isFinite(candidate.width) ||
    typeof candidate.height !== 'number' ||
    !Number.isFinite(candidate.height)
  ) {
    return undefined;
  }

  const width = Math.max(1, Math.round(candidate.width));
  const height = Math.max(1, Math.round(candidate.height));
  const bounds: WindowBounds = {
    x: Math.round(candidate.x),
    y: Math.round(candidate.y),
    width,
    height,
  };
  if (typeof candidate.isMaximized === 'boolean') {
    bounds.isMaximized = candidate.isMaximized;
  }
  return bounds;
}

export function clampWindowBounds(
  bounds: WindowBounds | undefined,
  displays: readonly DisplayLike[],
): WindowBounds {
  const isMaximized = bounds?.isMaximized;
  const baseWidth =
    bounds && Number.isFinite(bounds.width) && bounds.width > 0
      ? Math.round(bounds.width)
      : DEFAULT_WINDOW_WIDTH;
  const baseHeight =
    bounds && Number.isFinite(bounds.height) && bounds.height > 0
      ? Math.round(bounds.height)
      : DEFAULT_WINDOW_HEIGHT;
  const baseX = bounds && Number.isFinite(bounds.x) ? Math.round(bounds.x) : 0;
  const baseY = bounds && Number.isFinite(bounds.y) ? Math.round(bounds.y) : 0;

  if (displays.length === 0) {
    return {
      x: baseX,
      y: baseY,
      width: Math.max(MIN_WINDOW_WIDTH, baseWidth),
      height: Math.max(MIN_WINDOW_HEIGHT, baseHeight),
      ...(isMaximized !== undefined ? { isMaximized } : {}),
    };
  }

  const primary = displays[0].workArea;
  const hasUsableBounds =
    bounds !== undefined &&
    Number.isFinite(bounds.x) &&
    Number.isFinite(bounds.y) &&
    Number.isFinite(bounds.width) &&
    Number.isFinite(bounds.height);

  if (hasUsableBounds) {
    const visibleOnDisplay = displays.some(({ workArea }) => {
      const overlapX =
        Math.min(baseX + baseWidth, workArea.x + workArea.width) -
        Math.max(baseX, workArea.x);
      const overlapY =
        Math.min(baseY + baseHeight, workArea.y + workArea.height) -
        Math.max(baseY, workArea.y);
      const minOverlapX = Math.min(120, baseWidth);
      const minOverlapY = Math.min(80, baseHeight);
      const topReachable =
        baseY >= workArea.y - 20 && baseY <= workArea.y + workArea.height - 60;
      return overlapX >= minOverlapX && overlapY >= minOverlapY && topReachable;
    });

    if (visibleOnDisplay && baseWidth <= primary.width * 2 && baseHeight <= primary.height * 2) {
      const matchingDisplay = displays.find(({ workArea }) => {
        const overlapX =
          Math.min(baseX + baseWidth, workArea.x + workArea.width) -
          Math.max(baseX, workArea.x);
        const overlapY =
          Math.min(baseY + baseHeight, workArea.y + workArea.height) -
          Math.max(baseY, workArea.y);
        return overlapX > 0 && overlapY > 0;
      });
      const fitsMatching =
        matchingDisplay &&
        baseWidth <= matchingDisplay.workArea.width &&
        baseHeight <= matchingDisplay.workArea.height;
      if (fitsMatching) {
        return {
          x: baseX,
          y: baseY,
          width: baseWidth,
          height: baseHeight,
          ...(isMaximized !== undefined ? { isMaximized } : {}),
        };
      }
    }
  }

  const maxW = Math.max(1, Math.round(primary.width));
  const maxH = Math.max(1, Math.round(primary.height));
  const minW = Math.min(MIN_WINDOW_WIDTH, maxW);
  const minH = Math.min(MIN_WINDOW_HEIGHT, maxH);
  const width = Math.min(maxW, Math.max(minW, baseWidth));
  const height = Math.min(maxH, Math.max(minH, baseHeight));
  const x = Math.round(primary.x + (maxW - width) / 2);
  const y = Math.round(primary.y + (maxH - height) / 2);

  return {
    x,
    y,
    width,
    height,
    ...(isMaximized !== undefined ? { isMaximized } : {}),
  };
}

export class StateStore {
  readonly stateFilePath: string;
  readonly defaultWorkspaceDir: string;
  private cachedState: DesktopState | null = null;

  constructor(options: StateStoreOptions) {
    this.stateFilePath = resolve(options.stateFilePath);
    this.defaultWorkspaceDir = resolve(
      options.defaultWorkspaceDir ??
        getGlobalDefaultWorkspaceDir(options.homeDir),
    );
  }

  private createDefaultState(): DesktopState {
    return {
      schemaVersion: 1,
      workspaceDir: this.defaultWorkspaceDir,
      recentWorkspaces: [],
    };
  }

  load(): LoadedDesktopState {
    if (!existsSync(this.stateFilePath)) {
      const state = this.createDefaultState();
      this.cachedState = state;
      return { state, workspaceFallback: false };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(this.stateFilePath, 'utf8'));
    } catch {
      const state = this.createDefaultState();
      this.cachedState = state;
      return { state, workspaceFallback: false };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      const state = this.createDefaultState();
      this.cachedState = state;
      return { state, workspaceFallback: false };
    }

    const candidate = parsed as Record<string, unknown>;
    const recentWorkspaces = normalizeRecentWorkspaces(
      candidate.recentWorkspaces,
    );
    const windowBounds = parseWindowBounds(candidate.windowBounds);

    let workspaceDir = this.defaultWorkspaceDir;
    let workspaceFallback = false;
    let activeFileName: string | undefined;

    if (
      typeof candidate.workspaceDir === 'string' &&
      candidate.workspaceDir.trim().length > 0
    ) {
      const requestedDir = resolve(candidate.workspaceDir.trim());
      if (isWritableDirectory(requestedDir)) {
        workspaceDir = requestedDir;
        if (isValidActiveFileName(candidate.activeFileName)) {
          activeFileName = candidate.activeFileName;
        }
      } else {
        workspaceFallback = true;
      }
    }

    const state: DesktopState = {
      schemaVersion: 1,
      workspaceDir,
      ...(activeFileName !== undefined ? { activeFileName } : {}),
      recentWorkspaces,
      ...(windowBounds !== undefined ? { windowBounds } : {}),
    };
    this.cachedState = state;
    return { state, workspaceFallback };
  }

  save(state: DesktopState): void {
    const recentWorkspaces = normalizeRecentWorkspaces(state.recentWorkspaces);
    const workspaceDir = isAbsolute(state.workspaceDir)
      ? resolve(state.workspaceDir)
      : this.defaultWorkspaceDir;
    const activeFileName = isValidActiveFileName(state.activeFileName)
      ? state.activeFileName
      : undefined;
    const windowBounds = parseWindowBounds(state.windowBounds);

    const normalized: DesktopState = {
      schemaVersion: 1,
      workspaceDir,
      ...(activeFileName !== undefined ? { activeFileName } : {}),
      recentWorkspaces,
      ...(windowBounds !== undefined ? { windowBounds } : {}),
    };

    writeFileAtomic(
      this.stateFilePath,
      `${JSON.stringify(normalized, null, 2)}\n`,
    );
    this.cachedState = normalized;
  }

  setWorkspace(dir: string, activeFileName?: string): DesktopState {
    const current = this.cachedState ?? this.load().state;
    const resolvedDir = resolve(dir);
    const recentWorkspaces = normalizeRecentWorkspaces([
      resolvedDir,
      ...current.recentWorkspaces,
    ]);
    const validFileName = isValidActiveFileName(activeFileName)
      ? activeFileName
      : undefined;

    const next: DesktopState = {
      schemaVersion: 1,
      workspaceDir: resolvedDir,
      ...(validFileName !== undefined ? { activeFileName: validFileName } : {}),
      recentWorkspaces,
      ...(current.windowBounds !== undefined
        ? { windowBounds: current.windowBounds }
        : {}),
    };

    this.save(next);
    return next;
  }

  setWindowBounds(bounds: WindowBounds): DesktopState {
    const current = this.cachedState ?? this.load().state;
    const parsedBounds = parseWindowBounds(bounds);
    if (!parsedBounds) {
      return current;
    }
    const next: DesktopState = {
      ...current,
      windowBounds: parsedBounds,
    };
    this.save(next);
    return next;
  }

  clampWindowBounds(
    bounds: WindowBounds | undefined,
    displays: readonly DisplayLike[],
  ): WindowBounds {
    return clampWindowBounds(bounds, displays);
  }
}
