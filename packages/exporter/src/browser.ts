import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';

interface ViewportSize {
  width: number;
  height: number;
}

export interface BrowserPageOptions {
  viewport?: ViewportSize;
  deviceScaleFactor?: number;
}

interface CachedBrowserCandidate {
  revision: number;
  kindPriority: number;
  executablePath: string;
}

interface ExecutableCandidate {
  executablePath: string;
  configured: boolean;
}

const A4_VIEWPORT: ViewportSize = { width: 794, height: 1123 };
const CACHE_DIR_PATTERN = /^(chromium|chromium_headless_shell|chromium-headless-shell)-(\d+)$/;

function isExistingFile(filePath: string): boolean {
  try {
    return existsSync(filePath) && statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function expandHome(input: string): string {
  if (input === '~') return homedir();
  if (input.startsWith('~/') || input.startsWith('~\\')) {
    return path.join(homedir(), input.slice(2));
  }
  return input;
}

function getSystemExecutableCandidates(): string[] {
  if (process.platform === 'darwin') {
    return [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      path.join(
        homedir(),
        'Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      ),
      path.join(
        homedir(),
        'Applications/Chromium.app/Contents/MacOS/Chromium',
      ),
    ];
  }

  if (process.platform === 'win32') {
    const roots = [
      process.env.PROGRAMFILES,
      process.env['PROGRAMFILES(X86)'],
      process.env.LOCALAPPDATA,
    ].filter((value): value is string => Boolean(value));

    return roots.flatMap((root) => [
      path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(root, 'Chromium', 'Application', 'chrome.exe'),
      path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    ]);
  }

  return [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
  ];
}

function getPlaywrightCacheRoots(): string[] {
  const roots = new Set<string>();
  const configuredRoot = process.env.PLAYWRIGHT_BROWSERS_PATH?.trim();
  if (configuredRoot && configuredRoot !== '0') {
    roots.add(path.resolve(expandHome(configuredRoot)));
  }

  const home = homedir();
  roots.add(path.join(home, 'Library', 'Caches', 'ms-playwright'));
  roots.add(path.join(home, '.cache', 'ms-playwright'));

  if (process.platform === 'win32' && process.env.LOCALAPPDATA) {
    roots.add(path.join(process.env.LOCALAPPDATA, 'ms-playwright'));
  }

  return Array.from(roots);
}

function getExecutableNames(): Set<string> {
  return new Set(
    process.platform === 'win32'
      ? [
          'chrome.exe',
          'Google Chrome for Testing.exe',
          'Chromium.exe',
          'chrome-headless-shell.exe',
          'headless_shell.exe',
        ]
      : [
          'chrome',
          'Google Chrome for Testing',
          'Chromium',
          'chrome-headless-shell',
          'headless_shell',
        ],
  );
}

function getKnownCacheBinaryPaths(
  dirPath: string,
  headlessShell: boolean,
): string[] {
  const relativePaths = headlessShell
    ? [
        'chrome-headless-shell-mac-arm64/chrome-headless-shell',
        'chrome-headless-shell-mac-x64/chrome-headless-shell',
        'chrome-headless-shell-linux64/chrome-headless-shell',
        'chrome-headless-shell-win64/chrome-headless-shell.exe',
      ]
    : [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
        'chrome-linux/chrome',
        'chrome-linux64/chrome',
        'chrome-win/chrome.exe',
        'chrome-win64/chrome.exe',
      ];

  return relativePaths.map((relativePath) =>
    path.join(dirPath, ...relativePath.split('/')),
  );
}

function findExecutableInCacheDir(
  dirPath: string,
  headlessShell: boolean,
): string | undefined {
  for (const candidate of getKnownCacheBinaryPaths(dirPath, headlessShell)) {
    if (isExistingFile(candidate)) return candidate;
  }

  const executableNames = getExecutableNames();
  const queue: Array<{ dirPath: string; depth: number }> = [
    { dirPath, depth: 0 },
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;

    let entries;
    try {
      entries = readdirSync(current.dirPath, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current.dirPath, entry.name);
      if (entry.isFile() && executableNames.has(entry.name)) {
        return fullPath;
      }
      if (
        entry.isDirectory() &&
        current.depth < 5 &&
        entry.name !== 'resources' &&
        !entry.name.endsWith('.lproj')
      ) {
        queue.push({ dirPath: fullPath, depth: current.depth + 1 });
      }
    }
  }

  return undefined;
}

function getCachedChromiumCandidates(): CachedBrowserCandidate[] {
  const candidates: CachedBrowserCandidate[] = [];

  for (const cacheRoot of getPlaywrightCacheRoots()) {
    let entries;
    try {
      entries = readdirSync(cacheRoot, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const match = CACHE_DIR_PATTERN.exec(entry.name);
      if (!match) continue;

      const headlessShell =
        match[1] === 'chromium_headless_shell' ||
        match[1] === 'chromium-headless-shell';
      const executablePath = findExecutableInCacheDir(
        path.join(cacheRoot, entry.name),
        headlessShell,
      );
      if (!executablePath) continue;

      candidates.push({
        revision: Number.parseInt(match[2], 10),
        kindPriority: match[1] === 'chromium' ? 1 : 2,
        executablePath,
      });
    }
  }

  candidates.sort(
    (left, right) =>
      right.revision - left.revision ||
      right.kindPriority - left.kindPriority ||
      left.executablePath.localeCompare(right.executablePath),
  );

  return candidates;
}

function getExecutableCandidates(): ExecutableCandidate[] {
  const configuredPath = process.env.AGENTCV_CHROME_PATH?.trim();
  if (configuredPath) {
    const resolvedPath = path.resolve(expandHome(configuredPath));
    if (isExistingFile(resolvedPath)) {
      return [{ executablePath: resolvedPath, configured: true }];
    }
  }

  const candidates: ExecutableCandidate[] = [];
  const seenPaths = new Set<string>();
  const addCandidate = (executablePath: string, configured = false) => {
    if (seenPaths.has(executablePath) || !isExistingFile(executablePath)) {
      return;
    }
    seenPaths.add(executablePath);
    candidates.push({ executablePath, configured });
  };

  for (const candidate of getSystemExecutableCandidates()) {
    addCandidate(candidate);
  }
  for (const candidate of getCachedChromiumCandidates()) {
    addCandidate(candidate.executablePath);
  }

  return candidates;
}

export function resolveChromiumExecutablePath(): string | undefined {
  return getExecutableCandidates()[0]?.executablePath;
}

export async function launchHeadlessBrowser(): Promise<Browser> {
  const candidates = getExecutableCandidates();
  if (candidates.length === 0) {
    throw new Error(
      'Failed to launch headless Chromium. Install Chrome/Chromium or set AGENTCV_CHROME_PATH.',
    );
  }

  let chromium;
  try {
    ({ chromium } = await import('playwright-core'));
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `playwright-core is required to launch headless Chromium. Install playwright-core or use the AgentCV desktop app. Underlying error: ${detail}`,
      { cause: error },
    );
  }

  let lastError: unknown;
  for (const candidate of candidates) {
    const argumentSets: Array<string[] | undefined> = [
      undefined,
      ['--no-zygote', '--single-process'],
    ];

    for (const args of argumentSets) {
      try {
        return await chromium.launch({
          headless: true,
          executablePath: candidate.executablePath,
          ...(args ? { args } : {}),
        });
      } catch (error) {
        lastError = error;
      }
    }

    if (candidate.configured) break;
  }

  const detail =
    lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(
    `Failed to launch headless Chromium from detected browser binaries: ${detail}`,
    { cause: lastError },
  );
}

export async function withBrowserPageWithOptions<T>(
  options: BrowserPageOptions,
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  const browser = await launchHeadlessBrowser();
  let context: BrowserContext | undefined;

  try {
    context = await browser.newContext({
      viewport: options.viewport ?? A4_VIEWPORT,
      ...(options.deviceScaleFactor !== undefined
        ? { deviceScaleFactor: options.deviceScaleFactor }
        : {}),
    });
    const page = await context.newPage();
    try {
      return await fn(page);
    } finally {
      await page.close().catch(() => undefined);
    }
  } finally {
    if (context) {
      await context.close().catch(() => undefined);
    }
    await browser.close().catch(() => undefined);
  }
}

export function withBrowserPage<T>(
  fn: (page: Page) => Promise<T>,
): Promise<T> {
  return withBrowserPageWithOptions({}, fn);
}

export async function loadHtmlDocument(
  page: Page,
  html: string,
): Promise<void> {
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  await page.evaluate(async () => {
    const delay = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    if (document.fonts) {
      await Promise.race([
        document.fonts.ready.catch(() => undefined),
        delay(5000),
      ]);
    }

    const images = Array.from(document.images);
    await Promise.all(
      images.map((image) => {
        if (image.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const finish = () => {
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, 5000);
          image.addEventListener('load', finish, { once: true });
          image.addEventListener('error', finish, { once: true });
        });
      }),
    );

    await Promise.all(
      images.map((image) =>
        Promise.race([
          image.decode().catch(() => undefined),
          delay(2000),
        ]),
      ),
    );
  });
}
