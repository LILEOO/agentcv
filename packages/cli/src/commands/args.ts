export interface ParsedCliArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parseCliArgs(
  tokens: string[],
  booleanFlags: string[] = [],
): ParsedCliArgs {
  const booleans = new Set(booleanFlags);
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  let literalMode = false;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]!;
    if (literalMode) {
      positionals.push(token);
      continue;
    }
    if (token === '--') {
      literalMode = true;
      continue;
    }
    if (token.startsWith('--') && token.length > 2) {
      const equalsIndex = token.indexOf('=');
      const key =
        equalsIndex >= 0 ? token.slice(2, equalsIndex) : token.slice(2);
      if (!key) {
        throw new Error(`Invalid option: ${token}`);
      }

      if (booleans.has(key)) {
        if (equalsIndex >= 0) {
          const rawValue = token.slice(equalsIndex + 1).toLowerCase();
          if (rawValue !== 'true' && rawValue !== 'false') {
            throw new Error(`--${key} must be true or false`);
          }
          flags[key] = rawValue === 'true';
        } else {
          flags[key] = true;
        }
        continue;
      }

      if (equalsIndex >= 0) {
        flags[key] = token.slice(equalsIndex + 1);
        continue;
      }

      const next = tokens[index + 1];
      if (next === undefined) {
        throw new Error(`Missing value for --${key}`);
      }
      flags[key] = next;
      index += 1;
      continue;
    }
    if (token.startsWith('-') && token !== '-') {
      throw new Error(`Unknown option: ${token}`);
    }
    positionals.push(token);
  }

  return { positionals, flags };
}

export function assertAllowedFlags(
  parsed: ParsedCliArgs,
  allowed: string[],
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(parsed.flags)) {
    if (!allowedSet.has(key)) {
      throw new Error(`Unknown option: --${key}`);
    }
  }
}

export function getStringFlag(
  parsed: ParsedCliArgs,
  key: string,
): string | undefined {
  const value = parsed.flags[key];
  if (value === undefined) return undefined;
  if (typeof value === 'boolean') {
    throw new Error(`--${key} requires a value`);
  }
  return value;
}

export function getRequiredStringFlag(
  parsed: ParsedCliArgs,
  key: string,
): string {
  const value = getStringFlag(parsed, key);
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing required option --${key}`);
  }
  return value;
}

export function getBooleanFlag(
  parsed: ParsedCliArgs,
  key: string,
): boolean {
  return parsed.flags[key] === true;
}

export function parseFiniteNumber(
  raw: string,
  label: string,
  options: { min?: number; integer?: boolean } = {},
): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a finite number`);
  }
  if (options.integer && !Number.isInteger(value)) {
    throw new Error(`${label} must be an integer`);
  }
  if (options.min !== undefined && value < options.min) {
    throw new Error(`${label} must be >= ${options.min}`);
  }
  return value;
}
