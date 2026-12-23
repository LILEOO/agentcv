import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { WorkspaceService } from '../workspace.js';
import {
  assertAllowedFlags,
  getBooleanFlag,
  getRequiredStringFlag,
  getStringFlag,
  parseCliArgs,
  parseFiniteNumber,
} from './args.js';
import { formatJson, summarizeIcon } from './shared.js';
import type { CommandContext } from './types.js';

const ICON_CATEGORIES = new Set(['tech-brand', 'contact-ui', 'custom']);

function resolveWorkspaceFile(cwd: string, dirFlag?: string): string {
  if (!dirFlag) return join(cwd, 'resume.md');
  const candidate = resolve(cwd, dirFlag);
  try {
    if (existsSync(candidate) && statSync(candidate).isFile()) {
      return candidate;
    }
  } catch {}
  if (extname(candidate).toLowerCase() === '.md') {
    return candidate;
  }
  return join(candidate, 'resume.md');
}

async function runSearchCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json']);
  assertAllowedFlags(parsed, ['json', 'category', 'limit', 'dir']);
  const query = parsed.positionals[0];
  if (!query) {
    throw new Error('icons search requires a query');
  }
  if (parsed.positionals.length > 1) {
    throw new Error('icons search accepts a single query');
  }

  const category = getStringFlag(parsed, 'category');
  if (category && !ICON_CATEGORIES.has(category)) {
    throw new Error(
      'category must be one of: tech-brand, contact-ui, custom',
    );
  }
  const limitRaw = getStringFlag(parsed, 'limit');
  const limit =
    limitRaw !== undefined
      ? parseFiniteNumber(limitRaw, 'limit', { min: 1, integer: true })
      : undefined;

  const workspace = new WorkspaceService(
    resolveWorkspaceFile(context.cwd, getStringFlag(parsed, 'dir')),
  );
  const registry = await workspace.loadIconRegistry();
  const icons = registry.search(query, {
    category: category as 'tech-brand' | 'contact-ui' | 'custom' | undefined,
    limit,
  });

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(
      formatJson({
        query,
        category: category ?? null,
        count: icons.length,
        icons: icons.map(summarizeIcon),
      }),
    );
  } else if (icons.length === 0) {
    context.stdout(`No icons found for "${query}"\n`);
  } else {
    context.stdout(
      `${icons
        .map(
          (icon) =>
            `${icon.slug} — ${icon.name} [${icon.category}] (icon:${icon.slug})`,
        )
        .join('\n')}\n`,
    );
  }
  return 0;
}

async function runAddCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const parsed = parseCliArgs(args, ['json']);
  assertAllowedFlags(parsed, ['json', 'slug', 'name', 'aliases', 'dir']);
  const sourcePathArg = parsed.positionals[0];
  if (!sourcePathArg) {
    throw new Error('icons add requires a source file path');
  }
  if (parsed.positionals.length > 1) {
    throw new Error('icons add accepts a single source file path');
  }

  const slug = getRequiredStringFlag(parsed, 'slug');
  const sourcePath = resolve(context.cwd, sourcePathArg);
  const data = readFileSync(sourcePath);
  const aliasesRaw = getStringFlag(parsed, 'aliases');
  const aliases = aliasesRaw
    ?.split(',')
    .map((alias) => alias.trim())
    .filter(Boolean);

  const workspace = new WorkspaceService(
    resolveWorkspaceFile(context.cwd, getStringFlag(parsed, 'dir')),
  );
  const icon = await workspace.addCustomIcon({
    slug,
    filename: basename(sourcePath),
    data,
    name: getStringFlag(parsed, 'name'),
    aliases,
  });

  if (getBooleanFlag(parsed, 'json')) {
    context.stdout(
      formatJson({
        ...icon,
        usage: `icon:${icon.slug}`,
      }),
    );
  } else {
    context.stdout(
      `Added icon:${icon.slug} (${icon.name}) to ${workspace.iconsDir}\n`,
    );
  }
  return 0;
}

export async function runIconsCommand(
  args: string[],
  context: CommandContext,
): Promise<number> {
  const subcommand = args[0];
  const rest = args.slice(1);
  if (subcommand === 'search') {
    return runSearchCommand(rest, context);
  }
  if (subcommand === 'add') {
    return runAddCommand(rest, context);
  }
  throw new Error('Usage: agentcv icons <search|add> ...');
}
