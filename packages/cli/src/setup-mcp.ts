import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import {
  dirname,
  join,
  posix,
  resolve,
  win32,
} from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getAgentCvHomeDir,
  writeFileAtomic,
} from './workspace-pointer.js';

export const MCP_HOST_IDS = ['claude', 'cursor', 'codex', 'agy'] as const;
export type McpHostId = (typeof MCP_HOST_IDS)[number];

const BUNDLED_SKILL_NAMES = ['agentcv', 'agentcv-coach'] as const;
const NPX_WARNING_MESSAGE =
  'Detected temporary npx execution. Run `npm i -g agentcv` or install the AgentCV desktop app for instant offline MCP startup.';

const HOST_LABELS: Record<McpHostId, string> = {
  claude: 'Claude Code',
  cursor: 'Cursor',
  codex: 'Codex CLI',
  agy: 'Antigravity (agy)',
};

export interface ResolveRuntimeOptions {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  electronExecPath?: string;
  pathExists?: (candidate: string) => boolean;
  nodeCandidates?: string[];
}

export interface ExternalNodeRuntime {
  command: string;
  env?: Record<string, string>;
  kind: 'node' | 'electron';
}

export interface DetectedMcpHost {
  host: McpHostId;
  label: string;
  configPath: string;
  skillsDir: string;
  detected: boolean;
  configured: boolean;
  configExists: boolean;
}

export interface McpServerEntry {
  command: string;
  args: string[];
  env?: Record<string, string>;
}

export interface SetupMcpHostResult {
  host: McpHostId;
  label: string;
  configPath: string;
  action: 'created' | 'updated' | 'unchanged' | 'planned';
  entry: McpServerEntry;
}

export interface SkillInstallResult {
  skill: (typeof BUNDLED_SKILL_NAMES)[number];
  targetDir: string;
  status: 'installed' | 'updated' | 'unchanged' | 'planned';
}

export interface ManagedMcpHostRecord {
  host: McpHostId;
  configPath: string;
  runtimeKind: 'node' | 'electron';
  command: string;
  launcherPath: string;
  skillsInstalled: boolean;
  skillsDir?: string;
  updatedAt: string;
}

export interface AgentCvInstallState {
  schemaVersion: 1;
  launcherPath: string;
  desktopMcpEntryPath?: string;
  desktopElectronExecPath?: string;
  cliMcpEntryPath?: string;
  npxFallback: boolean;
  hosts: Partial<Record<McpHostId, ManagedMcpHostRecord>>;
  updatedAt: string;
}

export interface SetupMcpOptions {
  hosts: McpHostId[];
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  workspaceDir?: string;
  installSkills?: boolean;
  dryRun?: boolean;
  skillsSourceDir?: string;
  desktopMcpEntryPath?: string;
  desktopElectronExecPath?: string;
  cliMcpEntryPath?: string;
  currentExecPath?: string;
  nodeCandidates?: string[];
  pathExists?: (candidate: string) => boolean;
}

export interface SetupMcpResult {
  dryRun: boolean;
  launcherPath: string;
  installStatePath: string;
  runtime: ExternalNodeRuntime;
  npxWarning: boolean;
  npxWarningMessage?: string;
  hosts: SetupMcpHostResult[];
  skills: SkillInstallResult[];
}

export interface SyncMcpOptions {
  homeDir?: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  desktopMcpEntryPath?: string;
  desktopElectronExecPath?: string;
  nodeCandidates?: string[];
  pathExists?: (candidate: string) => boolean;
}

export interface SyncMcpResult {
  updatedHosts: McpHostId[];
  skippedHosts: Array<{ host: McpHostId; reason: string }>;
  launcherUpdated: boolean;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function getInstallStatePath(homeDir?: string): string {
  return join(getAgentCvHomeDir(homeDir), 'install-state.json');
}

export function getMcpLauncherPath(homeDir?: string): string {
  return join(getAgentCvHomeDir(homeDir), 'run-mcp.mjs');
}

export function getHostConfigPath(
  host: McpHostId,
  homeDir = homedir(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  switch (host) {
    case 'claude': {
      const claudeDir = env.CLAUDE_CONFIG_DIR?.trim();
      return claudeDir
        ? join(claudeDir, '.claude.json')
        : join(homeDir, '.claude.json');
    }
    case 'cursor':
      return join(homeDir, '.cursor', 'mcp.json');
    case 'codex': {
      const codexHome = env.CODEX_HOME?.trim();
      return codexHome
        ? join(codexHome, 'config.toml')
        : join(homeDir, '.codex', 'config.toml');
    }
    case 'agy': {
      const agyDir = env.AGY_CONFIG_DIR?.trim();
      return agyDir
        ? join(agyDir, 'mcp_config.json')
        : join(homeDir, '.gemini', 'config', 'mcp_config.json');
    }
  }
}

export function getHostSkillsDir(
  host: McpHostId,
  homeDir = homedir(),
  env: NodeJS.ProcessEnv = process.env,
): string {
  switch (host) {
    case 'claude': {
      const claudeDir = env.CLAUDE_CONFIG_DIR?.trim();
      return join(claudeDir || join(homeDir, '.claude'), 'skills');
    }
    case 'cursor':
    case 'codex':
      return join(homeDir, '.agents', 'skills');
    case 'agy': {
      const agyDir = env.AGY_CONFIG_DIR?.trim();
      return agyDir
        ? join(agyDir, 'skills')
        : join(homeDir, '.gemini', 'config', 'skills');
    }
  }
}

export function isEphemeralNpxPath(targetPath: string): boolean {
  if (!targetPath) return false;
  const normalized = targetPath.replace(/\\/g, '/').toLowerCase();
  return (
    normalized.includes('/_npx/') || normalized.includes('/npm-cache/_npx/')
  );
}

function getDefaultNodeCandidates(
  platform: NodeJS.Platform,
  env: NodeJS.ProcessEnv,
): string[] {
  const pathSep = platform === 'win32' ? ';' : ':';
  const pathJoin = platform === 'win32' ? win32.join : posix.join;
  const binaryName = platform === 'win32' ? 'node.exe' : 'node';
  const rawPath = env.PATH ?? env.Path ?? '';
  const candidates: string[] = [];

  for (const segment of rawPath.split(pathSep)) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    candidates.push(pathJoin(trimmed, binaryName));
  }

  if (platform === 'win32') {
    const programFiles = env.PROGRAMFILES ?? env.ProgramFiles;
    const programFilesX86 = env['PROGRAMFILES(X86)'];
    const localAppData = env.LOCALAPPDATA;
    if (programFiles) candidates.push(win32.join(programFiles, 'nodejs', 'node.exe'));
    if (programFilesX86) {
      candidates.push(win32.join(programFilesX86, 'nodejs', 'node.exe'));
    }
    if (localAppData) {
      candidates.push(win32.join(localAppData, 'Programs', 'nodejs', 'node.exe'));
    }
  } else {
    candidates.push('/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node');
  }

  return Array.from(new Set(candidates));
}

function getMacHelperCandidates(electronExecPath: string): string[] {
  const match = /^(.*\.app)\/Contents\/MacOS\/[^/]+$/.exec(electronExecPath);
  if (!match) return [electronExecPath];
  const appBundle = match[1]!;
  const appName = posix.basename(appBundle, '.app');
  return Array.from(
    new Set([
      `${appBundle}/Contents/Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper`,
      `${appBundle}/Contents/Frameworks/${appName} Helper.app/Contents/MacOS/${appName} Helper`,
      electronExecPath,
    ]),
  );
}

export function resolveExternalNodeRuntime(
  options: ResolveRuntimeOptions = {},
): ExternalNodeRuntime {
  const platform = options.platform ?? process.platform;
  const env = options.env ?? process.env;
  const exists = options.pathExists ?? existsSync;

  const nodeCandidates =
    options.nodeCandidates !== undefined
      ? options.nodeCandidates
      : getDefaultNodeCandidates(platform, env);

  for (const candidate of nodeCandidates) {
    if (candidate && exists(candidate)) {
      return { command: candidate, kind: 'node' };
    }
  }

  const electronExecPath = options.electronExecPath?.trim();
  if (electronExecPath) {
    const electronCandidates =
      platform === 'darwin'
        ? getMacHelperCandidates(electronExecPath)
        : [electronExecPath];
    for (const candidate of electronCandidates) {
      if (candidate && exists(candidate)) {
        return {
          command: candidate,
          env: { ELECTRON_RUN_AS_NODE: '1' },
          kind: 'electron',
        };
      }
    }
  }

  throw new Error(
    'Could not locate a Node.js runtime or AgentCV desktop executable to launch MCP.',
  );
}

function resolveDefaultCliMcpEntryPath(): string | undefined {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(moduleDir, 'mcp.mjs'),
    resolve(moduleDir, '../mcp.mjs'),
    resolve(moduleDir, '../../mcp/dist/bin.js'),
    resolve(moduleDir, '../../mcp/dist/index.js'),
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

function resolveDefaultSkillsSourceDir(): string | undefined {
  const moduleDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(moduleDir, '../skills'),
    resolve(moduleDir, '../../skills'),
    resolve(moduleDir, '../../../skills'),
  ];
  return candidates.find((dir) =>
    BUNDLED_SKILL_NAMES.every((skill) =>
      existsSync(join(dir, skill, 'SKILL.md')),
    ),
  );
}

function findWorkspaceResumeFile(workspaceDir: string): string {
  const resolvedDir = resolve(workspaceDir);
  const direct = join(resolvedDir, 'resume.md');
  if (existsSync(direct)) return direct;

  try {
    const entries = readdirSync(resolvedDir, { withFileTypes: true });
    let bestPath: string | undefined;
    let bestMtimeMs = -Infinity;
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) {
        continue;
      }
      const fullPath = join(resolvedDir, entry.name);
      const mtimeMs = statSync(fullPath).mtimeMs;
      if (mtimeMs > bestMtimeMs) {
        bestMtimeMs = mtimeMs;
        bestPath = fullPath;
      }
    }
    if (bestPath) return bestPath;
  } catch {
    // Fall back to default resume.md inside the requested workspaceDir.
  }
  return direct;
}

export function buildMcpLauncherScript(): string {
  return `#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

function readInstallState() {
  try {
    const statePath = join(homedir(), '.agentcv', 'install-state.json');
    if (!existsSync(statePath)) return null;
    const parsed = JSON.parse(readFileSync(statePath, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function isEphemeralNpxPath(targetPath) {
  if (typeof targetPath !== 'string' || !targetPath) return false;
  const normalized = targetPath.replace(/\\\\/g, '/').toLowerCase();
  return normalized.includes('/_npx/') || normalized.includes('/npm-cache/_npx/');
}

function parseDefaultFilePath(args) {
  const fileIndex = args.indexOf('--file');
  if (fileIndex >= 0 && typeof args[fileIndex + 1] === 'string') {
    return args[fileIndex + 1];
  }
  if (args[0] && !args[0].startsWith('-')) {
    return args[0];
  }
  return undefined;
}

async function tryImportEntry(entryPath, args) {
  const mod = await import(pathToFileURL(entryPath).href);
  const start =
    mod.startMcpStdioServer ??
    mod.startAgentCvMcpServer ??
    mod.runMcpStdioServer;
  if (typeof start === 'function') {
    const defaultFilePath = parseDefaultFilePath(args);
    await start(defaultFilePath ? { defaultFilePath } : {});
  }
}

async function main() {
  const args = process.argv.slice(2);
  const state = readInstallState();

  const desktopEntry =
    typeof state?.desktopMcpEntryPath === 'string'
      ? state.desktopMcpEntryPath
      : undefined;
  if (desktopEntry && existsSync(desktopEntry)) {
    if (
      typeof state?.desktopElectronExecPath === 'string' &&
      state.desktopElectronExecPath &&
      !process.env.AGENTCV_DESKTOP_ELECTRON_PATH
    ) {
      process.env.AGENTCV_DESKTOP_ELECTRON_PATH = state.desktopElectronExecPath;
    }
    await tryImportEntry(desktopEntry, args);
    return;
  }

  const cliEntry =
    typeof state?.cliMcpEntryPath === 'string'
      ? state.cliMcpEntryPath
      : undefined;
  if (cliEntry && !isEphemeralNpxPath(cliEntry) && existsSync(cliEntry)) {
    await tryImportEntry(cliEntry, args);
    return;
  }

  const npxArgs = ['-y', '--package=agentcv', 'agentcv-mcp', ...args];
  let child;
  if (process.platform === 'win32') {
    const npxCliBesideNode = join(
      dirname(process.execPath),
      'node_modules',
      'npm',
      'bin',
      'npx-cli.js',
    );
    if (existsSync(npxCliBesideNode)) {
      child = spawn(process.execPath, [npxCliBesideNode, ...npxArgs], {
        stdio: 'inherit',
        env: process.env,
      });
    } else {
      const quote = (value) => {
        const str = String(value);
        if (str.includes('"')) {
          throw new Error(
            'Windows npx launcher argument cannot contain double quotes.',
          );
        }
        return \`"\${str}"\`;
      };
      const cmdLine = \`"\${['npx', ...npxArgs].map(quote).join(' ')}"\`;
      child = spawn('cmd.exe', ['/d', '/s', '/c', cmdLine], {
        stdio: 'inherit',
        env: process.env,
        windowsVerbatimArguments: true,
      });
    }
  } else {
    child = spawn('npx', npxArgs, {
      stdio: 'inherit',
      env: process.env,
    });
  }
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
  child.on('error', (error) => {
    process.stderr.write(
      \`agentcv run-mcp error: \${error instanceof Error ? error.message : String(error)}\\n\`,
    );
    process.exit(1);
  });
}

main().catch((error) => {
  process.stderr.write(
    \`agentcv run-mcp error: \${error instanceof Error ? error.message : String(error)}\\n\`,
  );
  process.exit(1);
});
`;
}

function readInstallState(homeDir?: string): AgentCvInstallState | null {
  const statePath = getInstallStatePath(homeDir);
  if (!existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(statePath, 'utf8'));
    if (!isPlainObject(parsed) || parsed.schemaVersion !== 1) return null;
    if (typeof parsed.launcherPath !== 'string') return null;
    if (!isPlainObject(parsed.hosts)) return null;
    return parsed as unknown as AgentCvInstallState;
  } catch {
    return null;
  }
}

function buildMcpEntry(
  runtime: ExternalNodeRuntime,
  launcherPath: string,
  extraEnv?: Record<string, string>,
): McpServerEntry {
  const mergedEnv: Record<string, string> = {
    ...(extraEnv ?? {}),
    ...(runtime.env ?? {}),
  };
  return {
    command: runtime.command,
    args: [launcherPath],
    ...(Object.keys(mergedEnv).length > 0 ? { env: mergedEnv } : {}),
  };
}

function parseJsonHostConfig(configPath: string): Record<string, unknown> {
  if (!existsSync(configPath)) {
    return {};
  }
  const raw = readFileSync(configPath, 'utf8');
  if (!raw.trim()) {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Malformed JSON in ${configPath}: ${detail}. Please fix the file manually; AgentCV left it untouched.`,
    );
  }
  if (!isPlainObject(parsed)) {
    throw new Error(
      `Invalid JSON root in ${configPath}: expected an object. Please fix the file manually; AgentCV left it untouched.`,
    );
  }
  if (parsed.mcpServers !== undefined && !isPlainObject(parsed.mcpServers)) {
    throw new Error(
      `Invalid "mcpServers" field in ${configPath}: expected an object. Please fix the file manually; AgentCV left it untouched.`,
    );
  }
  return parsed;
}

function escapeTomlBasicString(value: string): string {
  let result = '"';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    const ch = value[i]!;
    if (ch === '\\') {
      result += '\\\\';
    } else if (ch === '"') {
      result += '\\"';
    } else if (code === 0x08) {
      result += '\\b';
    } else if (code === 0x09) {
      result += '\\t';
    } else if (code === 0x0a) {
      result += '\\n';
    } else if (code === 0x0c) {
      result += '\\f';
    } else if (code === 0x0d) {
      result += '\\r';
    } else if (code < 0x20 || code === 0x7f) {
      result += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      result += ch;
    }
  }
  result += '"';
  return result;
}

function formatTomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : escapeTomlBasicString(key);
}

function parseTomlKeyPath(
  input: string,
  startIndex: number,
  isEnd: (ch: string | undefined, idx: number) => boolean,
): { segments: string[]; endIndex: number } | null {
  let i = startIndex;
  const segments: string[] = [];

  while (true) {
    while (i < input.length && (input[i] === ' ' || input[i] === '\t')) {
      i += 1;
    }
    if (isEnd(input[i], i)) {
      break;
    }

    const ch = input[i];
    if (ch === '"') {
      i += 1;
      let seg = '';
      let endQuote = false;
      while (i < input.length) {
        if (input[i] === '\\' && i + 1 < input.length) {
          seg += input[i + 1]!;
          i += 2;
          continue;
        }
        if (input[i] === '"') {
          i += 1;
          endQuote = true;
          break;
        }
        seg += input[i]!;
        i += 1;
      }
      if (!endQuote) return null;
      segments.push(seg);
    } else if (ch === "'") {
      i += 1;
      const endIdx = input.indexOf("'", i);
      if (endIdx < 0) return null;
      segments.push(input.slice(i, endIdx));
      i = endIdx + 1;
    } else {
      const segStart = i;
      while (i < input.length && /[A-Za-z0-9_-]/.test(input[i]!)) {
        i += 1;
      }
      if (i === segStart) return null;
      segments.push(input.slice(segStart, i));
    }

    while (i < input.length && (input[i] === ' ' || input[i] === '\t')) {
      i += 1;
    }
    if (input[i] === '.') {
      i += 1;
      while (i < input.length && (input[i] === ' ' || input[i] === '\t')) {
        i += 1;
      }
      if (isEnd(input[i], i)) return null;
      continue;
    }
    if (isEnd(input[i], i)) {
      break;
    }
    return null;
  }

  if (segments.length === 0) return null;
  return { segments, endIndex: i };
}

function parseTomlKeySegments(lhs: string): string[] | null {
  const parsed = parseTomlKeyPath(lhs, 0, (ch) => ch === undefined);
  return parsed ? parsed.segments : null;
}

function parseTomlHeaderSegments(
  line: string,
  configPath: string,
): { segments: string[]; isArrayTable: boolean } | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('[')) return null;

  const isArrayTable = trimmed.startsWith('[[');
  const openLen = isArrayTable ? 2 : 1;
  const closeToken = isArrayTable ? ']]' : ']';

  const parsed = parseTomlKeyPath(trimmed, openLen, (_ch, idx) =>
    trimmed.startsWith(closeToken, idx),
  );
  if (!parsed || !trimmed.startsWith(closeToken, parsed.endIndex)) {
    throw new Error(
      `Malformed TOML table header in ${configPath}: ${trimmed}. Please fix the file manually; AgentCV left it untouched.`,
    );
  }
  const rest = trimmed.slice(parsed.endIndex + closeToken.length).trim();
  if (rest.length > 0 && !rest.startsWith('#')) {
    throw new Error(
      `Malformed TOML table header in ${configPath}: ${trimmed}. Please fix the file manually; AgentCV left it untouched.`,
    );
  }

  return { segments: parsed.segments, isArrayTable };
}

function advanceTomlValueState(
  line: string,
  state: { multilineBasic: boolean; multilineLiteral: boolean; bracketDepth: number },
  configPath: string,
): void {
  let i = 0;
  let inBasic = false;
  let inLiteral = false;

  while (i < line.length) {
    if (state.multilineBasic) {
      if (line[i] === '\\') {
        i += 2;
        continue;
      }
      if (line.startsWith('"""', i)) {
        state.multilineBasic = false;
        i += 3;
        continue;
      }
      i += 1;
      continue;
    }

    if (state.multilineLiteral) {
      if (line.startsWith("'''", i)) {
        state.multilineLiteral = false;
        i += 3;
        continue;
      }
      i += 1;
      continue;
    }

    if (inBasic) {
      if (line[i] === '\\') {
        i += 2;
        continue;
      }
      if (line[i] === '"') {
        inBasic = false;
      }
      i += 1;
      continue;
    }

    if (inLiteral) {
      if (line[i] === "'") {
        inLiteral = false;
      }
      i += 1;
      continue;
    }

    const ch = line[i]!;
    if (ch === '#') {
      return;
    }
    if (line.startsWith('"""', i)) {
      state.multilineBasic = true;
      i += 3;
      continue;
    }
    if (line.startsWith("'''", i)) {
      state.multilineLiteral = true;
      i += 3;
      continue;
    }
    if (ch === '"') {
      inBasic = true;
      i += 1;
      continue;
    }
    if (ch === "'") {
      inLiteral = true;
      i += 1;
      continue;
    }
    if (ch === '[') {
      state.bracketDepth += 1;
      i += 1;
      continue;
    }
    if (ch === ']') {
      state.bracketDepth = Math.max(0, state.bracketDepth - 1);
      i += 1;
      continue;
    }
    i += 1;
  }

  if (inBasic || inLiteral) {
    throw new Error(
      `Malformed TOML (unclosed string) in ${configPath}: ${line.trim()}. Please fix the file manually; AgentCV left it untouched.`,
    );
  }
}

interface TomlSection {
  headerSegments: string[] | null;
  isArrayTable: boolean;
  keyAssignments: string[][];
  lines: string[];
}

function parseTomlSections(raw: string, configPath: string): TomlSection[] {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const sections: TomlSection[] = [
    { headerSegments: null, isArrayTable: false, keyAssignments: [], lines: [] },
  ];
  const valueState = {
    multilineBasic: false,
    multilineLiteral: false,
    bracketDepth: 0,
  };

  for (const line of lines) {
    const inContinuedValue =
      valueState.multilineBasic ||
      valueState.multilineLiteral ||
      valueState.bracketDepth > 0;

    if (!inContinuedValue) {
      const trimmed = line.trim();
      if (trimmed.length === 0 || trimmed.startsWith('#')) {
        sections[sections.length - 1]!.lines.push(line);
        continue;
      }
      if (trimmed.startsWith('[')) {
        const parsedHeader = parseTomlHeaderSegments(line, configPath);
        if (parsedHeader) {
          sections.push({
            headerSegments: parsedHeader.segments,
            isArrayTable: parsedHeader.isArrayTable,
            keyAssignments: [],
            lines: [line],
          });
          continue;
        }
      }
      const eqIndex = trimmed.indexOf('=');
      if (eqIndex <= 0) {
        throw new Error(
          `Malformed TOML line in ${configPath}: ${trimmed}. Please fix the file manually; AgentCV left it untouched.`,
        );
      }
      const lhs = trimmed.slice(0, eqIndex).trim();
      const rhs = trimmed.slice(eqIndex + 1);
      const keySegments = parseTomlKeySegments(lhs);
      if (!keySegments) {
        throw new Error(
          `Malformed TOML key in ${configPath}: ${trimmed}. Please fix the file manually; AgentCV left it untouched.`,
        );
      }
      advanceTomlValueState(rhs, valueState, configPath);
      const currentSection = sections[sections.length - 1]!;
      currentSection.keyAssignments.push(keySegments);
      currentSection.lines.push(line);
      continue;
    }

    advanceTomlValueState(line, valueState, configPath);
    sections[sections.length - 1]!.lines.push(line);
  }

  if (
    valueState.multilineBasic ||
    valueState.multilineLiteral ||
    valueState.bracketDepth > 0
  ) {
    throw new Error(
      `Malformed TOML (unclosed string or array) in ${configPath}. Please fix the file manually; AgentCV left it untouched.`,
    );
  }

  return sections;
}

function isAgentCvTomlPath(segments: string[] | null): boolean {
  return Boolean(
    segments &&
      segments.length >= 2 &&
      segments[0] === 'mcp_servers' &&
      segments[1] === 'agentcv',
  );
}

function isAgentCvTomlSection(section: TomlSection): boolean {
  if (section.isArrayTable) return false;
  const segments = section.headerSegments;
  if (!segments || segments.length < 2) return false;
  return (
    segments[0] === 'mcp_servers' &&
    segments[1] === 'agentcv' &&
    (segments.length === 2 || (segments.length === 3 && segments[2] === 'env'))
  );
}

function renderCodexAgentCvBlock(entry: McpServerEntry, eol: string): string[] {
  const lines = [
    '[mcp_servers.agentcv]',
    `command = ${escapeTomlBasicString(entry.command)}`,
    `args = [${entry.args.map(escapeTomlBasicString).join(', ')}]`,
  ];
  if (entry.env && Object.keys(entry.env).length > 0) {
    lines.push('', '[mcp_servers.agentcv.env]');
    for (const [key, value] of Object.entries(entry.env)) {
      lines.push(`${formatTomlKey(key)} = ${escapeTomlBasicString(value)}`);
    }
  }
  return lines.join('\n').split('\n').map((line) => line.replace(/\r/g, '')).join(eol).split(eol);
}

function extractExistingAgentCvFileFromToml(raw: string, configPath: string): string | undefined {
  let sections: TomlSection[];
  try {
    sections = parseTomlSections(raw, configPath);
  } catch {
    return undefined;
  }
  for (const section of sections) {
    if (
      !section.isArrayTable &&
      section.headerSegments &&
      section.headerSegments.length === 3 &&
      section.headerSegments[0] === 'mcp_servers' &&
      section.headerSegments[1] === 'agentcv' &&
      section.headerSegments[2] === 'env'
    ) {
      for (const line of section.lines.slice(1)) {
        const basicMatch =
          /^\s*AGENTCV_FILE\s*=\s*"((?:\\.|[^"\\])*)"(?:\s*(?:#.*)?)?$/.exec(
            line,
          );
        if (basicMatch) {
          try {
            return JSON.parse(`"${basicMatch[1]!}"`) as string;
          } catch {
            return undefined;
          }
        }
        const literalMatch =
          /^\s*AGENTCV_FILE\s*=\s*'([^']*)'(?:\s*(?:#.*)?)?$/.exec(line);
        if (literalMatch) {
          return literalMatch[1]!;
        }
      }
    }
  }
  return undefined;
}

function extractTrailingHeaderComments(lines: string[]): string[] {
  let idx = lines.length - 1;
  while (idx > 0 && lines[idx]!.trim() === '') {
    idx -= 1;
  }
  const commentEnd = idx;
  while (idx > 0 && lines[idx]!.trim().startsWith('#')) {
    idx -= 1;
  }
  if (idx === commentEnd) {
    return [];
  }
  return lines.slice(idx + 1);
}

function hasAgentCvTomlConflict(sections: TomlSection[]): string | null {
  for (const section of sections) {
    if (section.isArrayTable && isAgentCvTomlPath(section.headerSegments)) {
      return `Conflicting array table "[[${section.headerSegments!.join('.')}]]"`;
    }
    if (isAgentCvTomlSection(section)) {
      continue;
    }
    const prefix = section.headerSegments ?? [];
    for (const keySegments of section.keyAssignments) {
      const fullPath = [...prefix, ...keySegments];
      if (isAgentCvTomlPath(fullPath)) {
        return `Conflicting inline "${fullPath.join('.')}" entry`;
      }
    }
  }
  return null;
}

function mergeCodexToml(
  raw: string,
  entry: McpServerEntry,
  configPath: string,
): string {
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  if (!raw.trim()) {
    return `${renderCodexAgentCvBlock(entry, eol).join(eol)}${eol}`;
  }

  const sections = parseTomlSections(raw, configPath);
  const conflict = hasAgentCvTomlConflict(sections);
  if (conflict) {
    throw new Error(
      `${conflict} in ${configPath}. Please migrate it to [mcp_servers.agentcv] manually; AgentCV left it untouched.`,
    );
  }

  const blockLines = renderCodexAgentCvBlock(entry, eol);
  const firstAgentCvIndex = sections.findIndex((section) =>
    isAgentCvTomlSection(section),
  );

  const outputSections: TomlSection[] = [];
  let inserted = false;

  for (let i = 0; i < sections.length; i += 1) {
    const section = sections[i]!;
    if (isAgentCvTomlSection(section)) {
      if (i === firstAgentCvIndex && !inserted) {
        outputSections.push({
          headerSegments: ['mcp_servers', 'agentcv'],
          isArrayTable: false,
          keyAssignments: [],
          lines: [...blockLines, ''],
        });
        inserted = true;
      }
      const nextSection = sections[i + 1];
      if (nextSection && !isAgentCvTomlSection(nextSection)) {
        const trailingComments = extractTrailingHeaderComments(section.lines);
        if (trailingComments.length > 0) {
          outputSections.push({
            headerSegments: null,
            isArrayTable: false,
            keyAssignments: [],
            lines: trailingComments,
          });
        }
      }
      continue;
    }
    outputSections.push(section);
  }

  const parts = outputSections.flatMap((section) => section.lines);
  if (!inserted) {
    while (parts.length > 0 && parts[parts.length - 1]!.trim() === '') {
      parts.pop();
    }
    if (parts.length > 0) {
      parts.push('');
    }
    parts.push(...blockLines);
  } else {
    while (parts.length > 0 && parts[parts.length - 1]!.trim() === '') {
      parts.pop();
    }
  }

  return `${parts.join(eol)}${eol}`;
}

function isHostConfigured(host: McpHostId, configPath: string): boolean {
  if (!existsSync(configPath)) return false;
  try {
    if (host === 'codex') {
      const sections = parseTomlSections(readFileSync(configPath, 'utf8'), configPath);
      return sections.some(
        (section) =>
          section.headerSegments &&
          section.headerSegments[0] === 'mcp_servers' &&
          section.headerSegments[1] === 'agentcv',
      );
    }
    const parsed = parseJsonHostConfig(configPath);
    return isPlainObject(parsed.mcpServers) && 'agentcv' in parsed.mcpServers;
  } catch {
    return false;
  }
}

export function detectInstalledMcpHosts(
  homeDir = homedir(),
  env: NodeJS.ProcessEnv = process.env,
): DetectedMcpHost[] {
  return MCP_HOST_IDS.map((host) => {
    const configPath = getHostConfigPath(host, homeDir, env);
    const skillsDir = getHostSkillsDir(host, homeDir, env);
    const configExists = existsSync(configPath);
    const detected =
      configExists ||
      (host === 'claude' &&
        (existsSync(join(homeDir, '.claude')) ||
          Boolean(env.CLAUDE_CONFIG_DIR?.trim()))) ||
      (host === 'cursor' && existsSync(join(homeDir, '.cursor'))) ||
      (host === 'codex' && existsSync(join(homeDir, '.codex'))) ||
      (host === 'agy' &&
        (existsSync(dirname(configPath)) ||
          Boolean(env.AGY_CONFIG_DIR?.trim())));

    return {
      host,
      label: HOST_LABELS[host],
      configPath,
      skillsDir,
      detected,
      configured: configExists ? isHostConfigured(host, configPath) : false,
      configExists,
    };
  });
}

interface PreparedHostConfig {
  host: McpHostId;
  label: string;
  configPath: string;
  nextRaw: string;
  action: 'created' | 'updated' | 'unchanged' | 'planned';
  entry: McpServerEntry;
}

function prepareHostConfig(
  host: McpHostId,
  configPath: string,
  entry: McpServerEntry,
  dryRun: boolean,
): PreparedHostConfig {
  const existed = existsSync(configPath);
  let previousRaw = '';
  let nextRaw: string;

  if (host === 'codex') {
    previousRaw = existed ? readFileSync(configPath, 'utf8') : '';
    nextRaw = mergeCodexToml(previousRaw, entry, configPath);
  } else {
    const parsed = parseJsonHostConfig(configPath);
    previousRaw = existed ? readFileSync(configPath, 'utf8') : '';
    const prevServers = isPlainObject(parsed.mcpServers)
      ? parsed.mcpServers
      : {};
    const nextConfig: Record<string, unknown> = {
      ...parsed,
      mcpServers: {
        ...prevServers,
        agentcv: entry,
      },
    };
    nextRaw = `${JSON.stringify(nextConfig, null, 2)}\n`;
  }

  const action = dryRun
    ? 'planned'
    : existed && previousRaw === nextRaw
      ? 'unchanged'
      : existed
        ? 'updated'
        : 'created';

  return {
    host,
    label: HOST_LABELS[host],
    configPath,
    nextRaw,
    action,
    entry,
  };
}

function applyHostConfig(
  host: McpHostId,
  configPath: string,
  entry: McpServerEntry,
  dryRun: boolean,
): 'created' | 'updated' | 'unchanged' | 'planned' {
  const prepared = prepareHostConfig(host, configPath, entry, dryRun);
  if (!dryRun && (prepared.action === 'created' || prepared.action === 'updated')) {
    writeFileAtomic(configPath, prepared.nextRaw);
  }
  return prepared.action;
}

function getExistingPinnedWorkspaceFile(
  host: McpHostId,
  configPath: string,
): string | undefined {
  if (!existsSync(configPath)) return undefined;
  try {
    if (host === 'codex') {
      return extractExistingAgentCvFileFromToml(
        readFileSync(configPath, 'utf8'),
        configPath,
      );
    }
    const parsed = parseJsonHostConfig(configPath);
    const servers = isPlainObject(parsed.mcpServers) ? parsed.mcpServers : undefined;
    const agentcv = servers && isPlainObject(servers.agentcv) ? servers.agentcv : undefined;
    const env = agentcv && isPlainObject(agentcv.env) ? agentcv.env : undefined;
    return typeof env?.AGENTCV_FILE === 'string' && env.AGENTCV_FILE.trim().length > 0
      ? env.AGENTCV_FILE
      : undefined;
  } catch {
    return undefined;
  }
}

function validateSkillsSource(explicitSourceDir?: string): string {
  const sourceDir = explicitSourceDir ?? resolveDefaultSkillsSourceDir();
  if (!sourceDir || !existsSync(sourceDir)) {
    throw new Error(
      'Could not locate bundled AgentCV skills directory (expected skills/agentcv and skills/agentcv-coach).',
    );
  }
  for (const skillName of BUNDLED_SKILL_NAMES) {
    const srcSkillMd = join(sourceDir, skillName, 'SKILL.md');
    if (!existsSync(srcSkillMd)) {
      throw new Error(`Missing bundled skill file: ${srcSkillMd}`);
    }
  }
  return sourceDir;
}

function installSkillsForHosts(
  hosts: McpHostId[],
  homeDir: string,
  env: NodeJS.ProcessEnv,
  dryRun: boolean,
  sourceDir: string,
): SkillInstallResult[] {
  const targetDirs = Array.from(
    new Set(hosts.map((host) => getHostSkillsDir(host, homeDir, env))),
  );
  const results: SkillInstallResult[] = [];

  for (const targetDir of targetDirs) {
    for (const skillName of BUNDLED_SKILL_NAMES) {
      const src = join(sourceDir, skillName);
      const srcSkillMd = join(src, 'SKILL.md');
      const dest = join(targetDir, skillName);
      const destSkillMd = join(dest, 'SKILL.md');
      const existed = existsSync(destSkillMd);

      if (dryRun) {
        results.push({ skill: skillName, targetDir, status: 'planned' });
        continue;
      }

      if (
        existed &&
        readFileSync(destSkillMd, 'utf8') === readFileSync(srcSkillMd, 'utf8')
      ) {
        results.push({ skill: skillName, targetDir, status: 'unchanged' });
        continue;
      }

      cpSync(src, dest, { recursive: true, force: true });
      results.push({
        skill: skillName,
        targetDir,
        status: existed ? 'updated' : 'installed',
      });
    }
  }

  return results;
}

export async function setupMcpHost(
  options: SetupMcpOptions,
): Promise<SetupMcpResult> {
  if (!Array.isArray(options.hosts) || options.hosts.length === 0) {
    throw new Error('At least one MCP host must be specified.');
  }
  const uniqueHosts = Array.from(new Set(options.hosts));
  for (const host of uniqueHosts) {
    if (!MCP_HOST_IDS.includes(host)) {
      throw new Error(
        `Unsupported MCP host "${host}". Supported hosts: ${MCP_HOST_IDS.join(', ')}.`,
      );
    }
  }

  const homeDir = options.homeDir ?? homedir();
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const dryRun = options.dryRun === true;
  const installSkills = options.installSkills ?? true;
  const exists = options.pathExists ?? existsSync;

  const existingState = readInstallState(homeDir);
  const launcherPath = getMcpLauncherPath(homeDir);
  const installStatePath = getInstallStatePath(homeDir);

  const desktopMcpEntryPath =
    options.desktopMcpEntryPath ?? existingState?.desktopMcpEntryPath;
  const desktopElectronExecPath =
    options.desktopElectronExecPath ?? existingState?.desktopElectronExecPath;

  const runtime = resolveExternalNodeRuntime({
    platform,
    env,
    electronExecPath: desktopElectronExecPath,
    pathExists: exists,
    nodeCandidates: options.nodeCandidates,
  });

  const detectedCliMcpEntryPath =
    options.cliMcpEntryPath ?? resolveDefaultCliMcpEntryPath();
  const currentExecPath = options.currentExecPath ?? process.argv[1] ?? '';
  const hasDesktopEntry = Boolean(
    desktopMcpEntryPath && exists(desktopMcpEntryPath),
  );
  const isEphemeralCli =
    !hasDesktopEntry &&
    (isEphemeralNpxPath(detectedCliMcpEntryPath ?? '') ||
      isEphemeralNpxPath(currentExecPath));

  const stableCliMcpEntryPath =
    detectedCliMcpEntryPath && !isEphemeralNpxPath(detectedCliMcpEntryPath)
      ? detectedCliMcpEntryPath
      : existingState?.cliMcpEntryPath &&
          !isEphemeralNpxPath(existingState.cliMcpEntryPath)
        ? existingState.cliMcpEntryPath
        : undefined;

  const npxWarning = isEphemeralCli || (!hasDesktopEntry && !stableCliMcpEntryPath);

  const workspaceExtraEnv =
    options.workspaceDir && options.workspaceDir.trim().length > 0
      ? { AGENTCV_FILE: findWorkspaceResumeFile(options.workspaceDir) }
      : undefined;

  const entry = buildMcpEntry(runtime, launcherPath, workspaceExtraEnv);

  const preparedHosts: PreparedHostConfig[] = uniqueHosts.map((host) =>
    prepareHostConfig(
      host,
      getHostConfigPath(host, homeDir, env),
      entry,
      dryRun,
    ),
  );

  const validatedSkillsSourceDir = installSkills
    ? validateSkillsSource(options.skillsSourceDir)
    : undefined;

  let skillResults: SkillInstallResult[] = [];
  if (dryRun) {
    skillResults = installSkills
      ? installSkillsForHosts(
          uniqueHosts,
          homeDir,
          env,
          true,
          validatedSkillsSourceDir!,
        )
      : [];
  } else {
    writeFileAtomic(launcherPath, buildMcpLauncherScript(), 0o755);

    for (const prepared of preparedHosts) {
      if (prepared.action === 'created' || prepared.action === 'updated') {
        writeFileAtomic(prepared.configPath, prepared.nextRaw);
      }
    }

    skillResults = installSkills
      ? installSkillsForHosts(
          uniqueHosts,
          homeDir,
          env,
          false,
          validatedSkillsSourceDir!,
        )
      : [];

    const now = new Date().toISOString();
    const updatedHosts: Partial<Record<McpHostId, ManagedMcpHostRecord>> = {
      ...(existingState?.hosts ?? {}),
    };
    for (const prepared of preparedHosts) {
      updatedHosts[prepared.host] = {
        host: prepared.host,
        configPath: prepared.configPath,
        runtimeKind: runtime.kind,
        command: runtime.command,
        launcherPath,
        skillsInstalled: installSkills,
        ...(installSkills
          ? { skillsDir: getHostSkillsDir(prepared.host, homeDir, env) }
          : {}),
        updatedAt: now,
      };
    }

    const nextState: AgentCvInstallState = {
      schemaVersion: 1,
      launcherPath,
      ...(desktopMcpEntryPath ? { desktopMcpEntryPath } : {}),
      ...(desktopElectronExecPath ? { desktopElectronExecPath } : {}),
      ...(stableCliMcpEntryPath ? { cliMcpEntryPath: stableCliMcpEntryPath } : {}),
      npxFallback: npxWarning,
      hosts: updatedHosts,
      updatedAt: now,
    };
    writeFileAtomic(installStatePath, `${JSON.stringify(nextState, null, 2)}\n`);
  }

  const hostResults: SetupMcpHostResult[] = preparedHosts.map((prepared) => ({
    host: prepared.host,
    label: prepared.label,
    configPath: prepared.configPath,
    action: prepared.action,
    entry: prepared.entry,
  }));

  return {
    dryRun,
    launcherPath,
    installStatePath,
    runtime,
    npxWarning,
    ...(npxWarning ? { npxWarningMessage: NPX_WARNING_MESSAGE } : {}),
    hosts: hostResults,
    skills: skillResults,
  };
}

export async function syncInstalledMcpHosts(
  options: SyncMcpOptions = {},
): Promise<SyncMcpResult> {
  const homeDir = options.homeDir ?? homedir();
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const exists = options.pathExists ?? existsSync;

  const state = readInstallState(homeDir);
  if (!state) {
    return { updatedHosts: [], skippedHosts: [], launcherUpdated: false };
  }

  const launcherPath = getMcpLauncherPath(homeDir);
  const nextLauncherSource = buildMcpLauncherScript();
  const prevLauncherSource = existsSync(launcherPath)
    ? readFileSync(launcherPath, 'utf8')
    : null;
  const launcherUpdated = prevLauncherSource !== nextLauncherSource;
  if (launcherUpdated) {
    writeFileAtomic(launcherPath, nextLauncherSource, 0o755);
  }

  const desktopMcpEntryPath =
    options.desktopMcpEntryPath ?? state.desktopMcpEntryPath;
  const desktopElectronExecPath =
    options.desktopElectronExecPath ?? state.desktopElectronExecPath;

  const runtime = resolveExternalNodeRuntime({
    platform,
    env,
    electronExecPath: desktopElectronExecPath,
    pathExists: exists,
    nodeCandidates: options.nodeCandidates,
  });

  const updatedHosts: McpHostId[] = [];
  const skippedHosts: Array<{ host: McpHostId; reason: string }> = [];
  const nextHosts: Partial<Record<McpHostId, ManagedMcpHostRecord>> = {
    ...state.hosts,
  };
  const now = new Date().toISOString();

  for (const host of Object.keys(state.hosts) as McpHostId[]) {
    const record = state.hosts[host];
    if (!record) continue;
    const configPath = record.configPath || getHostConfigPath(host, homeDir, env);
    const preservedFile = getExistingPinnedWorkspaceFile(host, configPath);
    const entry = buildMcpEntry(
      runtime,
      launcherPath,
      preservedFile ? { AGENTCV_FILE: preservedFile } : undefined,
    );

    try {
      const action = applyHostConfig(host, configPath, entry, false);
      if (
        action === 'updated' ||
        action === 'created' ||
        record.command !== runtime.command ||
        record.runtimeKind !== runtime.kind ||
        record.launcherPath !== launcherPath
      ) {
        updatedHosts.push(host);
      }
      nextHosts[host] = {
        ...record,
        configPath,
        runtimeKind: runtime.kind,
        command: runtime.command,
        launcherPath,
        updatedAt: now,
      };
    } catch (error) {
      skippedHosts.push({
        host,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const hasDesktopEntry = Boolean(
    desktopMcpEntryPath && exists(desktopMcpEntryPath),
  );
  const nextState: AgentCvInstallState = {
    ...state,
    launcherPath,
    ...(desktopMcpEntryPath ? { desktopMcpEntryPath } : {}),
    ...(desktopElectronExecPath ? { desktopElectronExecPath } : {}),
    npxFallback:
      hasDesktopEntry || Boolean(state.cliMcpEntryPath) ? false : state.npxFallback,
    hosts: nextHosts,
    updatedAt: now,
  };
  writeFileAtomic(
    getInstallStatePath(homeDir),
    `${JSON.stringify(nextState, null, 2)}\n`,
  );

  return {
    updatedHosts,
    skippedHosts,
    launcherUpdated:
      launcherUpdated ||
      desktopMcpEntryPath !== state.desktopMcpEntryPath ||
      desktopElectronExecPath !== state.desktopElectronExecPath,
  };
}
