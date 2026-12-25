import { resolve } from 'node:path';
import {
  MCP_HOST_IDS,
  detectInstalledMcpHosts,
  setupMcpHost,
  type McpHostId,
} from '../setup-mcp.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getStringFlag,
  parseCliArgs,
} from './args.js';
import { formatJson } from './shared.js';
import type { CommandContext } from './types.js';

function parseHostsFlag(raw: string | undefined): McpHostId[] {
  if (raw === undefined) {
    return detectInstalledMcpHosts()
      .filter((item) => item.detected)
      .map((item) => item.host);
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'all') {
    return [...MCP_HOST_IDS];
  }
  const parts = normalized
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    throw new Error(
      `Invalid --host value "${raw}". Use one of: ${MCP_HOST_IDS.join(', ')}, all.`,
    );
  }
  for (const part of parts) {
    if (!MCP_HOST_IDS.includes(part as McpHostId)) {
      throw new Error(
        `Unsupported --host "${part}". Supported hosts: ${MCP_HOST_IDS.join(', ')}, all.`,
      );
    }
  }
  return Array.from(new Set(parts as McpHostId[]));
}

export async function runSetupMcpCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, [
    'install-skills',
    'no-skills',
    'dry-run',
    'json',
  ]);
  assertAllowedFlags(parsed, [
    'host',
    'workspace',
    'install-skills',
    'no-skills',
    'dry-run',
    'json',
  ]);
  if (parsed.positionals.length > 0) {
    throw new Error(
      `setup-mcp does not accept positional arguments: ${parsed.positionals.join(' ')}`,
    );
  }

  const installSkillsFlag = getBooleanFlag(parsed, 'install-skills');
  const noSkillsFlag = getBooleanFlag(parsed, 'no-skills');
  if (installSkillsFlag && noSkillsFlag) {
    throw new Error('Cannot specify both --install-skills and --no-skills');
  }

  const hosts = parseHostsFlag(getStringFlag(parsed, 'host'));
  const isJson = getBooleanFlag(parsed, 'json');
  const dryRun = getBooleanFlag(parsed, 'dry-run');
  const workspaceRaw = getStringFlag(parsed, 'workspace');
  const workspaceDir = workspaceRaw
    ? resolve(context.cwd, workspaceRaw)
    : undefined;

  if (hosts.length === 0) {
    if (isJson) {
      context.stdout(
        formatJson({
          dryRun,
          hosts: [],
          skills: [],
          detectedHosts: [],
          message:
            'No supported AI hosts detected. Pass --host claude|cursor|codex|agy|all.',
        }),
      );
    } else {
      context.stdout(
        'No supported AI hosts detected. Pass --host claude|cursor|codex|agy|all to configure explicitly.\n',
      );
    }
    return 0;
  }

  const result = await setupMcpHost({
    hosts,
    ...(workspaceDir ? { workspaceDir } : {}),
    installSkills: !noSkillsFlag,
    dryRun,
  });

  if (isJson) {
    context.stdout(formatJson(result));
    return 0;
  }

  const prefix = dryRun ? '[dry-run] ' : '';
  context.stdout(
    `${prefix}Configured AgentCV MCP launcher at ${result.launcherPath} (runtime: ${result.runtime.kind} -> ${result.runtime.command})\n`,
  );
  for (const host of result.hosts) {
    context.stdout(
      `  - ${host.label}: ${host.action} (${host.configPath})\n`,
    );
  }
  for (const skill of result.skills) {
    context.stdout(
      `  - skill ${skill.skill}: ${skill.status} (${skill.targetDir})\n`,
    );
  }
  if (result.npxWarning && result.npxWarningMessage) {
    context.stderr(`Warning: ${result.npxWarningMessage}\n`);
  }
  return 0;
}
