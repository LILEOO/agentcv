import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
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
import { runCli } from '../src/commands/run.js';
import {
  buildMcpLauncherScript,
  detectInstalledMcpHosts,
  getHostConfigPath,
  resolveExternalNodeRuntime,
  setupMcpHost,
  syncInstalledMcpHosts,
} from '../src/setup-mcp.js';

const tempDirs: string[] = [];

function createTempDir(prefix = 'agentcv-setup-mcp-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createFakeSkillsSource(root: string): string {
  const skillsDir = join(root, 'skills');
  mkdirSync(join(skillsDir, 'agentcv'), { recursive: true });
  mkdirSync(join(skillsDir, 'agentcv-coach', 'references'), { recursive: true });
  writeFileSync(join(skillsDir, 'agentcv', 'SKILL.md'), '# agentcv skill v1\n', 'utf8');
  writeFileSync(join(skillsDir, 'agentcv-coach', 'SKILL.md'), '# agentcv-coach skill v1\n', 'utf8');
  writeFileSync(
    join(skillsDir, 'agentcv-coach', 'references', 'rubric.md'),
    '# rubric\n',
    'utf8',
  );
  return skillsDir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('setup-mcp host merging & runtime resolution', () => {
  it('merges JSON host configs (claude, cursor, agy) preserving unrelated mcpServers and respecting env overrides', async () => {
    const homeDir = createTempDir('agentcv-home-');
    const claudeDir = join(homeDir, 'custom claude 配置');
    const agyDir = join(homeDir, 'custom agy 配置');
    const env = {
      CLAUDE_CONFIG_DIR: claudeDir,
      AGY_CONFIG_DIR: agyDir,
    };

    const claudeConfigPath = join(claudeDir, '.claude.json');
    mkdirSync(claudeDir, { recursive: true });
    writeFileSync(
      claudeConfigPath,
      JSON.stringify(
        {
          theme: 'dark',
          mcpServers: {
            existing: { command: 'node', args: ['/path/to/other.js'] },
          },
        },
        null,
        2,
      ),
      'utf8',
    );

    const stableMcpPath = join(homeDir, 'lib', 'agentcv', 'dist', 'mcp.mjs');
    mkdirSync(join(homeDir, 'lib', 'agentcv', 'dist'), { recursive: true });
    writeFileSync(stableMcpPath, 'export async function startMcpStdioServer() {}\n', 'utf8');

    const result = await setupMcpHost({
      hosts: ['claude', 'cursor', 'agy'],
      homeDir,
      env,
      installSkills: false,
      cliMcpEntryPath: stableMcpPath,
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) =>
        candidate === '/usr/local/bin/node' || candidate === stableMcpPath,
    });

    expect(result.npxWarning).toBe(false);
    expect(result.launcherPath).toBe(join(homeDir, '.agentcv', 'run-mcp.mjs'));
    expect(existsSync(result.launcherPath)).toBe(true);

    const claudeJson = JSON.parse(readFileSync(claudeConfigPath, 'utf8'));
    expect(claudeJson.theme).toBe('dark');
    expect(claudeJson.mcpServers.existing).toEqual({
      command: 'node',
      args: ['/path/to/other.js'],
    });
    expect(claudeJson.mcpServers.agentcv).toEqual({
      command: '/usr/local/bin/node',
      args: [result.launcherPath],
    });

    const cursorConfigPath = join(homeDir, '.cursor', 'mcp.json');
    expect(existsSync(cursorConfigPath)).toBe(true);
    expect(JSON.parse(readFileSync(cursorConfigPath, 'utf8')).mcpServers.agentcv).toEqual({
      command: '/usr/local/bin/node',
      args: [result.launcherPath],
    });

    const agyConfigPath = join(agyDir, 'mcp_config.json');
    expect(existsSync(agyConfigPath)).toBe(true);
    expect(JSON.parse(readFileSync(agyConfigPath, 'utf8')).mcpServers.agentcv).toEqual({
      command: '/usr/local/bin/node',
      args: [result.launcherPath],
    });
  });

  it('merges Codex TOML config preserving top-level keys, comments, and unrelated [mcp_servers.*] tables', async () => {
    const homeDir = createTempDir('agentcv-codex-home-');
    const codexDir = join(homeDir, '.codex');
    mkdirSync(codexDir, { recursive: true });
    const configPath = join(codexDir, 'config.toml');

    const initialToml = [
      '# User top-level settings',
      'model = "gpt-5"',
      'approval_policy = "on-request"',
      '',
      '[mcp_servers.other]',
      'command = "uvx"',
      'args = ["other-mcp"]',
      '',
      '[mcp_servers.other.env]',
      'FOO = "bar"',
      '',
      '[mcp_servers.agentcv]',
      'command = "/old/path/node"',
      'args = ["/old/run-mcp.mjs"]',
      '',
      '[mcp_servers.agentcv.env]',
      'OLD_KEY = "stale"',
      '',
      '[projects."/Users/demo/my project"]',
      'trust_level = "trusted"',
      '',
    ].join('\n');
    writeFileSync(configPath, initialToml, 'utf8');

    const winExe = 'C:\\Users\\张 三\\Apps\\AgentCV\\AgentCV.exe';
    await setupMcpHost({
      hosts: ['codex'],
      homeDir,
      env: {},
      platform: 'win32',
      installSkills: false,
      nodeCandidates: [],
      desktopElectronExecPath: winExe,
      desktopMcpEntryPath: 'C:\\Users\\张 三\\Apps\\AgentCV\\resources\\mcp-server\\mcp.mjs',
      pathExists: (candidate) => candidate === winExe,
    });

    const updated = readFileSync(configPath, 'utf8');
    expect(updated).toContain('# User top-level settings');
    expect(updated).toContain('model = "gpt-5"');
    expect(updated).toContain('approval_policy = "on-request"');
    expect(updated).toContain('[mcp_servers.other]\ncommand = "uvx"\nargs = ["other-mcp"]');
    expect(updated).toContain('[mcp_servers.other.env]\nFOO = "bar"');
    expect(updated).toContain('[projects."/Users/demo/my project"]\ntrust_level = "trusted"');
    expect(updated).not.toContain('/old/path/node');
    expect(updated).not.toContain('OLD_KEY = "stale"');
    expect(updated).toContain('[mcp_servers.agentcv]');
    expect(updated).toContain('command = "C:\\\\Users\\\\张 三\\\\Apps\\\\AgentCV\\\\AgentCV.exe"');
    expect(updated).toContain('[mcp_servers.agentcv.env]');
    expect(updated).toContain('ELECTRON_RUN_AS_NODE = "1"');
    // Ensure only one [mcp_servers.agentcv] header exists
    expect(updated.match(/^\[mcp_servers\.agentcv\]$/gm)).toHaveLength(1);
    expect(updated.match(/^\[mcp_servers\.agentcv\.env\]$/gm)).toHaveLength(1);

    // Updating again with plain node should cleanly drop stale [mcp_servers.agentcv.env]
    await setupMcpHost({
      hosts: ['codex'],
      homeDir,
      env: {},
      installSkills: false,
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) => candidate === '/usr/local/bin/node',
    });
    const secondUpdate = readFileSync(configPath, 'utf8');
    expect(secondUpdate).toContain('command = "/usr/local/bin/node"');
    expect(secondUpdate).not.toContain('[mcp_servers.agentcv.env]');
    expect(secondUpdate).toContain('[mcp_servers.other.env]\nFOO = "bar"');
  });

  it('refuses to overwrite malformed JSON in ~/.cursor/mcp.json and keeps original bytes intact (Review Focus #1)', async () => {
    const homeDir = createTempDir('agentcv-malformed-');
    const cursorDir = join(homeDir, '.cursor');
    mkdirSync(cursorDir, { recursive: true });
    const cursorPath = join(cursorDir, 'mcp.json');
    const brokenContent = '{\n  "mcpServers": { "other": { "command": "npx" },\n';
    writeFileSync(cursorPath, brokenContent, 'utf8');

    await expect(
      setupMcpHost({
        hosts: ['cursor'],
        homeDir,
        env: {},
        installSkills: false,
        nodeCandidates: ['/usr/local/bin/node'],
        pathExists: (candidate) => candidate === '/usr/local/bin/node',
      }),
    ).rejects.toThrow(/\.cursor[/\\]mcp\.json/);

    expect(readFileSync(cursorPath, 'utf8')).toBe(brokenContent);
  });

  it('refuses to overwrite malformed Codex TOML and keeps original bytes intact', async () => {
    const homeDir = createTempDir('agentcv-malformed-toml-');
    const codexDir = join(homeDir, '.codex');
    mkdirSync(codexDir, { recursive: true });
    const codexPath = join(codexDir, 'config.toml');
    const brokenToml = '[mcp_servers.other\ncommand = "uvx"\n';
    writeFileSync(codexPath, brokenToml, 'utf8');

    await expect(
      setupMcpHost({
        hosts: ['codex'],
        homeDir,
        env: {},
        installSkills: false,
        nodeCandidates: ['/usr/local/bin/node'],
        pathExists: (candidate) => candidate === '/usr/local/bin/node',
      }),
    ).rejects.toThrow(/config\.toml/);

    expect(readFileSync(codexPath, 'utf8')).toBe(brokenToml);
  });

  it('resolves plain node first, falling back to macOS AgentCV Helper or Windows AgentCV.exe', () => {
    const macMain = '/Applications/AgentCV.app/Contents/MacOS/AgentCV';
    const macHelper =
      '/Applications/AgentCV.app/Contents/Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper';

    expect(
      resolveExternalNodeRuntime({
        platform: 'darwin',
        nodeCandidates: ['/opt/homebrew/bin/node'],
        electronExecPath: macMain,
        pathExists: (candidate) =>
          candidate === '/opt/homebrew/bin/node' || candidate === macHelper,
      }),
    ).toEqual({
      command: '/opt/homebrew/bin/node',
      kind: 'node',
    });

    expect(
      resolveExternalNodeRuntime({
        platform: 'darwin',
        nodeCandidates: [],
        electronExecPath: macMain,
        pathExists: (candidate) => candidate === macHelper || candidate === macMain,
      }),
    ).toEqual({
      command: macHelper,
      env: { ELECTRON_RUN_AS_NODE: '1' },
      kind: 'electron',
    });

    const winExe = 'C:\\Program Files\\AgentCV\\AgentCV.exe';
    expect(
      resolveExternalNodeRuntime({
        platform: 'win32',
        nodeCandidates: [],
        electronExecPath: winExe,
        pathExists: (candidate) => candidate === winExe,
      }),
    ).toEqual({
      command: winExe,
      env: { ELECTRON_RUN_AS_NODE: '1' },
      kind: 'electron',
    });

    expect(() =>
      resolveExternalNodeRuntime({
        platform: 'darwin',
        nodeCandidates: [],
        pathExists: () => false,
      }),
    ).toThrow(/node|AgentCV/i);
  });

  it('detects ephemeral _npx execution, writes npx fallback into run-mcp.mjs, and sets npxWarning', async () => {
    const homeDir = createTempDir('agentcv-npx-home-');
    const npxMcpPath = join(
      homeDir,
      '.npm',
      '_npx',
      'abcdef1234',
      'node_modules',
      'agentcv',
      'dist',
      'mcp.mjs',
    );

    const result = await setupMcpHost({
      hosts: ['cursor'],
      homeDir,
      env: {},
      installSkills: false,
      cliMcpEntryPath: npxMcpPath,
      currentExecPath: npxMcpPath,
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) => candidate === '/usr/local/bin/node',
    });

    expect(result.npxWarning).toBe(true);
    expect(result.npxWarningMessage).toMatch(/npm i -g agentcv/i);

    const launcherCode = readFileSync(result.launcherPath, 'utf8');
    expect(launcherCode).toContain('npx');
    expect(launcherCode).toContain('--package=agentcv');
    expect(launcherCode).toContain('agentcv-mcp');
    expect(launcherCode).not.toContain(npxMcpPath);
    expect(launcherCode).not.toContain('abcdef1234');

    const installState = JSON.parse(
      readFileSync(join(homeDir, '.agentcv', 'install-state.json'), 'utf8'),
    );
    expect(installState.npxFallback).toBe(true);
    expect(installState.cliMcpEntryPath).toBeUndefined();
  });

  it('executes recorded desktop mcp.mjs via generated run-mcp.mjs and propagates electron path', async () => {
    const homeDir = createTempDir('agentcv-launcher-exec-');
    const desktopMcpDir = join(homeDir, 'AgentCV App', 'resources', 'mcp-server');
    mkdirSync(desktopMcpDir, { recursive: true });
    const desktopMcpEntryPath = join(desktopMcpDir, 'mcp.mjs');
    const desktopElectronExecPath = join(homeDir, 'AgentCV App', 'AgentCV');
    writeFileSync(
      desktopMcpEntryPath,
      `export async function startMcpStdioServer() {\n  console.log(JSON.stringify({ ok: true, electron: process.env.AGENTCV_DESKTOP_ELECTRON_PATH || '' }));\n}\n`,
      'utf8',
    );

    const result = await setupMcpHost({
      hosts: ['cursor'],
      homeDir,
      env: {},
      installSkills: false,
      desktopMcpEntryPath,
      desktopElectronExecPath,
      nodeCandidates: [process.execPath],
      pathExists: (candidate) =>
        candidate === process.execPath ||
        candidate === desktopMcpEntryPath ||
        candidate === desktopElectronExecPath,
    });

    const output = execFileSync(process.execPath, [result.launcherPath], {
      encoding: 'utf8',
      env: { ...process.env, HOME: homeDir, USERPROFILE: homeDir },
    });
    expect(JSON.parse(output.trim())).toEqual({
      ok: true,
      electron: desktopElectronExecPath,
    });
  });

  it('syncInstalledMcpHosts updates stale Electron paths in install-state.json and host configs', async () => {
    const homeDir = createTempDir('agentcv-sync-');
    const oldMacMain = '/Applications/Old/AgentCV.app/Contents/MacOS/AgentCV';
    const oldMacHelper =
      '/Applications/Old/AgentCV.app/Contents/Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper';
    const oldDesktopMcp =
      '/Applications/Old/AgentCV.app/Contents/Resources/mcp-server/mcp.mjs';

    const newMacMain = '/Applications/New/AgentCV.app/Contents/MacOS/AgentCV';
    const newMacHelper =
      '/Applications/New/AgentCV.app/Contents/Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper';
    const newDesktopMcp =
      '/Applications/New/AgentCV.app/Contents/Resources/mcp-server/mcp.mjs';

    // Add unrelated MCP server in cursor first
    const cursorDir = join(homeDir, '.cursor');
    mkdirSync(cursorDir, { recursive: true });
    writeFileSync(
      join(cursorDir, 'mcp.json'),
      JSON.stringify({ mcpServers: { keepme: { command: 'echo', args: ['hi'] } } }, null, 2),
      'utf8',
    );

    await setupMcpHost({
      hosts: ['cursor', 'codex'],
      homeDir,
      env: {},
      platform: 'darwin',
      installSkills: false,
      nodeCandidates: [],
      desktopElectronExecPath: oldMacMain,
      desktopMcpEntryPath: oldDesktopMcp,
      pathExists: (candidate) =>
        candidate === oldMacHelper || candidate === oldMacMain || candidate === oldDesktopMcp,
    });

    const syncResult = await syncInstalledMcpHosts({
      homeDir,
      env: {},
      platform: 'darwin',
      nodeCandidates: [],
      desktopElectronExecPath: newMacMain,
      desktopMcpEntryPath: newDesktopMcp,
      pathExists: (candidate) =>
        candidate === newMacHelper || candidate === newMacMain || candidate === newDesktopMcp,
    });

    expect(syncResult.updatedHosts.sort()).toEqual(['codex', 'cursor']);
    expect(syncResult.launcherUpdated).toBe(true);

    const installState = JSON.parse(
      readFileSync(join(homeDir, '.agentcv', 'install-state.json'), 'utf8'),
    );
    expect(installState.desktopElectronExecPath).toBe(newMacMain);
    expect(installState.desktopMcpEntryPath).toBe(newDesktopMcp);
    expect(installState.hosts.cursor.command).toBe(newMacHelper);
    expect(installState.hosts.codex.command).toBe(newMacHelper);

    const cursorJson = JSON.parse(readFileSync(join(cursorDir, 'mcp.json'), 'utf8'));
    expect(cursorJson.mcpServers.keepme).toEqual({ command: 'echo', args: ['hi'] });
    expect(cursorJson.mcpServers.agentcv.command).toBe(newMacHelper);

    const codexToml = readFileSync(join(homeDir, '.codex', 'config.toml'), 'utf8');
    expect(codexToml).toContain(`command = "${newMacHelper}"`);
    expect(codexToml).not.toContain('/Applications/Old/');
  });

  it('installs both agentcv and agentcv-coach skills when enabled, and writes zero files on --dry-run', async () => {
    const homeDir = createTempDir('agentcv-skills-');
    const skillsSourceDir = createFakeSkillsSource(createTempDir('agentcv-skills-src-'));

    const dryRunResult = await setupMcpHost({
      hosts: ['claude', 'cursor', 'codex', 'agy'],
      homeDir,
      env: {},
      installSkills: true,
      dryRun: true,
      skillsSourceDir,
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) => candidate === '/usr/local/bin/node',
    });

    expect(dryRunResult.dryRun).toBe(true);
    expect(dryRunResult.hosts).toHaveLength(4);
    expect(dryRunResult.skills.length).toBeGreaterThanOrEqual(2);
    expect(existsSync(join(homeDir, '.agentcv'))).toBe(false);
    expect(existsSync(getHostConfigPath('claude', homeDir, {}))).toBe(false);
    expect(existsSync(getHostConfigPath('cursor', homeDir, {}))).toBe(false);
    expect(existsSync(getHostConfigPath('codex', homeDir, {}))).toBe(false);
    expect(existsSync(getHostConfigPath('agy', homeDir, {}))).toBe(false);
    expect(existsSync(join(homeDir, '.claude', 'skills', 'agentcv', 'SKILL.md'))).toBe(false);

    const applied = await setupMcpHost({
      hosts: ['claude', 'cursor', 'codex', 'agy'],
      homeDir,
      env: {},
      installSkills: true,
      skillsSourceDir,
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) => candidate === '/usr/local/bin/node',
    });

    expect(applied.dryRun).toBe(false);
    for (const skillTarget of [
      join(homeDir, '.claude', 'skills'),
      join(homeDir, '.agents', 'skills'),
      join(homeDir, '.gemini', 'config', 'skills'),
    ]) {
      expect(existsSync(join(skillTarget, 'agentcv', 'SKILL.md'))).toBe(true);
      expect(existsSync(join(skillTarget, 'agentcv-coach', 'SKILL.md'))).toBe(true);
      expect(existsSync(join(skillTarget, 'agentcv-coach', 'references', 'rubric.md'))).toBe(
        true,
      );
    }

    const detected = detectInstalledMcpHosts(homeDir, {});
    expect(detected.every((entry) => entry.detected && entry.configured)).toBe(true);
  });

  it('wires setup-mcp CLI flags (--host, --workspace, --install-skills, --no-skills, --dry-run, --json)', async () => {
    const cwd = createTempDir('agentcv-cli-cwd-');
    const homeDir = createTempDir('agentcv-cli-home-');
    const workspaceDir = join(cwd, 'my 简历 ws');
    mkdirSync(workspaceDir, { recursive: true });
    writeFileSync(join(workspaceDir, 'resume.md'), '# Demo\n', 'utf8');

    const prevHome = process.env.HOME;
    const prevUserProfile = process.env.USERPROFILE;
    process.env.HOME = homeDir;
    process.env.USERPROFILE = homeDir;

    try {
      const stdout: string[] = [];
      const stderr: string[] = [];
      const deps = {
        cwd,
        stdout: (text: string) => stdout.push(text),
        stderr: (text: string) => stderr.push(text),
      };

      const codeDry = await runCli(
        [
          'setup-mcp',
          '--host',
          'cursor',
          '--workspace',
          workspaceDir,
          '--install-skills',
          '--dry-run',
          '--json',
        ],
        deps,
      );
      expect(codeDry, stderr.join('')).toBe(0);
      const parsed = JSON.parse(stdout.join(''));
      expect(parsed.dryRun).toBe(true);
      expect(parsed.hosts[0].host).toBe('cursor');
      expect(parsed.hosts[0].entry.env?.AGENTCV_FILE).toBe(join(workspaceDir, 'resume.md'));
      expect(existsSync(join(homeDir, '.cursor', 'mcp.json'))).toBe(false);

      stderr.length = 0;
      const codeConflict = await runCli(
        ['setup-mcp', '--host', 'cursor', '--install-skills', '--no-skills'],
        deps,
      );
      expect(codeConflict).toBe(1);
      expect(stderr.join('')).toMatch(/install-skills|no-skills/i);

      stderr.length = 0;
      const codeBadHost = await runCli(['setup-mcp', '--host', 'invalid'], deps);
      expect(codeBadHost).toBe(1);
      expect(stderr.join('')).toMatch(/host/i);
    } finally {
      if (prevHome === undefined) delete process.env.HOME;
      else process.env.HOME = prevHome;
      if (prevUserProfile === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = prevUserProfile;
    }
  });

  it('wraps Windows cmd.exe /d /s /c npx invocation in an extra outer pair of quotes without "" escaping', () => {
    const launcher = buildMcpLauncherScript();
    expect(launcher).not.toContain('replaceAll(\'"\', \'""\')');
    expect(launcher).toContain("const cmdLine = `\"${['npx', ...npxArgs].map(quote).join(' ')}\"`;");
    expect(launcher).toContain("spawn('cmd.exe', ['/d', '/s', '/c', cmdLine]");

    // Extract and evaluate the exact quote + cmdLine logic from the generated script
    const snippetMatch =
      /const quote = \(value\) => \{[\s\S]*?\};\s*const cmdLine = `[^`]+`;/.exec(
        launcher,
      );
    expect(snippetMatch).not.toBeNull();
    const buildCmdLine = new Function(
      'npxArgs',
      `${snippetMatch![0]}\nreturn cmdLine;`,
    ) as (args: string[]) => string;

    const cmdLine = buildCmdLine([
      '-y',
      '--package=agentcv',
      'agentcv-mcp',
      'C:\\Users\\张 三\\resume.md',
    ]);
    // Per cmd /? /S rules, cmd.exe strips the single leading and trailing double quote.
    expect(cmdLine.startsWith('"')).toBe(true);
    expect(cmdLine.endsWith('"')).toBe(true);
    const afterCmdSStrip = cmdLine.slice(1, -1);
    expect(afterCmdSStrip).toBe(
      '"npx" "-y" "--package=agentcv" "agentcv-mcp" "C:\\Users\\张 三\\resume.md"',
    );
    expect(() =>
      buildCmdLine(['-y', 'bad"arg']),
    ).toThrow(/double quotes/i);
  });

  it('preflights all host configs and skills source before writing any file', async () => {
    const homeDir = createTempDir('agentcv-tx-home-');
    const claudePath = join(homeDir, '.claude.json');
    const cursorDir = join(homeDir, '.cursor');
    const cursorPath = join(cursorDir, 'mcp.json');
    const originalClaude = JSON.stringify(
      { mcpServers: { keep: { command: 'node', args: ['keep.js'] } } },
      null,
      2,
    );
    const brokenCursor = '{ "mcpServers": { ';
    mkdirSync(cursorDir, { recursive: true });
    writeFileSync(claudePath, originalClaude, 'utf8');
    writeFileSync(cursorPath, brokenCursor, 'utf8');

    await expect(
      setupMcpHost({
        hosts: ['claude', 'cursor'],
        homeDir,
        env: {},
        installSkills: false,
        nodeCandidates: ['/usr/local/bin/node'],
        pathExists: (candidate) => candidate === '/usr/local/bin/node',
      }),
    ).rejects.toThrow(/\.cursor[/\\]mcp\.json/);

    expect(readFileSync(claudePath, 'utf8')).toBe(originalClaude);
    expect(readFileSync(cursorPath, 'utf8')).toBe(brokenCursor);
    expect(existsSync(join(homeDir, '.agentcv', 'run-mcp.mjs'))).toBe(false);
    expect(existsSync(join(homeDir, '.agentcv', 'install-state.json'))).toBe(false);

    // Also fail cleanly without mutating hosts when skillsSourceDir is missing/incomplete
    const validCursor = '{}';
    writeFileSync(cursorPath, validCursor, 'utf8');
    await expect(
      setupMcpHost({
        hosts: ['claude', 'cursor'],
        homeDir,
        env: {},
        installSkills: true,
        skillsSourceDir: join(homeDir, 'missing-skills'),
        nodeCandidates: ['/usr/local/bin/node'],
        pathExists: (candidate) => candidate === '/usr/local/bin/node',
      }),
    ).rejects.toThrow(/skills/i);

    expect(readFileSync(claudePath, 'utf8')).toBe(originalClaude);
    expect(readFileSync(cursorPath, 'utf8')).toBe(validCursor);
    expect(existsSync(join(homeDir, '.agentcv', 'run-mcp.mjs'))).toBe(false);
  });

  it('handles Codex TOML edge cases: trailing comments, unclosed strings, dotted/array conflicts, and single-quoted AGENTCV_FILE sync', async () => {
    const homeDir = createTempDir('agentcv-toml-edge-');
    const codexDir = join(homeDir, '.codex');
    mkdirSync(codexDir, { recursive: true });
    const codexPath = join(codexDir, 'config.toml');

    // 1. Preserve comment directly before the next header after [mcp_servers.agentcv]
    writeFileSync(
      codexPath,
      [
        '[mcp_servers.agentcv]',
        'command = "/old/node"',
        'args = ["/old/run-mcp.mjs"]',
        '',
        '[mcp_servers.agentcv.env]',
        "AGENTCV_FILE = 'C:\\Users\\demo\\resume.md'",
        '',
        '# Comment about other',
        '[mcp_servers.other]',
        'command = "uvx"',
        '',
      ].join('\n'),
      'utf8',
    );

    // Record managed codex host in install-state.json so syncInstalledMcpHosts picks it up
    const launcherPath = join(homeDir, '.agentcv', 'run-mcp.mjs');
    mkdirSync(join(homeDir, '.agentcv'), { recursive: true });
    writeFileSync(
      join(homeDir, '.agentcv', 'install-state.json'),
      JSON.stringify(
        {
          schemaVersion: 1,
          launcherPath,
          npxFallback: false,
          hosts: {
            codex: {
              host: 'codex',
              configPath: codexPath,
              runtimeKind: 'electron',
              command: '/old/AgentCV',
              launcherPath,
              skillsInstalled: false,
              updatedAt: new Date().toISOString(),
            },
          },
          updatedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      'utf8',
    );

    // 4. Single-quoted AGENTCV_FILE must be preserved during syncInstalledMcpHosts
    await syncInstalledMcpHosts({
      homeDir,
      env: {},
      nodeCandidates: ['/usr/local/bin/node'],
      pathExists: (candidate) => candidate === '/usr/local/bin/node',
    });

    const afterSync = readFileSync(codexPath, 'utf8');
    expect(afterSync).toContain('# Comment about other\n[mcp_servers.other]\ncommand = "uvx"');
    expect(afterSync).toContain('[mcp_servers.agentcv.env]');
    expect(afterSync).toContain('AGENTCV_FILE = "C:\\\\Users\\\\demo\\\\resume.md"');

    // 2. Reject unclosed single-line basic and literal strings without touching bytes
    for (const broken of [
      '[mcp_servers.other]\ncommand = "unclosed\n',
      "[mcp_servers.other]\ncommand = 'unclosed\n",
    ]) {
      writeFileSync(codexPath, broken, 'utf8');
      await expect(
        setupMcpHost({
          hosts: ['codex'],
          homeDir,
          env: {},
          installSkills: false,
          nodeCandidates: ['/usr/local/bin/node'],
          pathExists: (candidate) => candidate === '/usr/local/bin/node',
        }),
      ).rejects.toThrow(/unclosed string/i);
      expect(readFileSync(codexPath, 'utf8')).toBe(broken);
    }

    // 3. Reject dotted subkeys, quoted dotted segments, and [[mcp_servers.agentcv]] array tables
    for (const conflicting of [
      'mcp_servers.agentcv.command = "old"\n',
      '[mcp_servers]\nagentcv.command = "old"\n',
      'mcp_servers."agentcv" = { command = "old" }\n',
      '[[mcp_servers.agentcv]]\ncommand = "old"\n',
    ]) {
      writeFileSync(codexPath, conflicting, 'utf8');
      await expect(
        setupMcpHost({
          hosts: ['codex'],
          homeDir,
          env: {},
          installSkills: false,
          nodeCandidates: ['/usr/local/bin/node'],
          pathExists: (candidate) => candidate === '/usr/local/bin/node',
        }),
      ).rejects.toThrow(/conflicting/i);
      expect(readFileSync(codexPath, 'utf8')).toBe(conflicting);
    }
  });
});
