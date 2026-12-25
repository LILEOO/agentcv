import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export interface ResolveDefaultResumePathOptions {
  explicitPath?: string;
  homeDir?: string;
  platform?: NodeJS.Platform;
}

export interface DefaultResumePathResult {
  filePath: string;
  workspaceDir: string;
  isGlobalDefault: boolean;
}

function isExistingFile(targetPath: string): boolean {
  try {
    return existsSync(targetPath) && statSync(targetPath).isFile();
  } catch {
    return false;
  }
}

function isExistingDirectory(targetPath: string): boolean {
  try {
    return existsSync(targetPath) && statSync(targetPath).isDirectory();
  } catch {
    return false;
  }
}

function findMostRecentMarkdownFile(dirPath: string): string | undefined {
  let entries;
  try {
    entries = readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return undefined;
  }

  let bestPath: string | undefined;
  let bestMtimeMs = -Infinity;
  let bestName = '';

  for (const entry of entries) {
    if (!entry.name.toLowerCase().endsWith('.md')) continue;
    const fullPath = join(dirPath, entry.name);
    let stats;
    try {
      stats = statSync(fullPath);
    } catch {
      continue;
    }
    if (!stats.isFile()) continue;

    if (
      bestPath === undefined ||
      stats.mtimeMs > bestMtimeMs ||
      (stats.mtimeMs === bestMtimeMs && entry.name.localeCompare(bestName) < 0)
    ) {
      bestPath = fullPath;
      bestMtimeMs = stats.mtimeMs;
      bestName = entry.name;
    }
  }

  return bestPath;
}

export function getGlobalDefaultWorkspaceDir(homeDir?: string): string {
  return join(homeDir ?? homedir(), 'Documents', 'AgentCV');
}

export function resolveDefaultResumePath(
  cwd: string,
  options: ResolveDefaultResumePathOptions = {},
): DefaultResumePathResult {
  const resolvedCwd = resolve(cwd);

  if (options.explicitPath !== undefined && options.explicitPath.trim().length > 0) {
    const filePath = resolve(resolvedCwd, options.explicitPath);
    return {
      filePath,
      workspaceDir: dirname(filePath),
      isGlobalDefault: false,
    };
  }

  const localResumePath = join(resolvedCwd, 'resume.md');
  const localMetaDir = join(resolvedCwd, '.agentcv');
  if (isExistingFile(localResumePath) || isExistingDirectory(localMetaDir)) {
    return {
      filePath: localResumePath,
      workspaceDir: resolvedCwd,
      isGlobalDefault: false,
    };
  }

  const resumesDir = join(resolvedCwd, 'resumes');
  if (isExistingDirectory(resumesDir)) {
    const mostRecent = findMostRecentMarkdownFile(resumesDir);
    if (mostRecent !== undefined) {
      return {
        filePath: mostRecent,
        workspaceDir: resumesDir,
        isGlobalDefault: false,
      };
    }
  }

  const workspaceDir = getGlobalDefaultWorkspaceDir(options.homeDir);
  return {
    filePath: join(workspaceDir, 'resume.md'),
    workspaceDir,
    isGlobalDefault: true,
  };
}
