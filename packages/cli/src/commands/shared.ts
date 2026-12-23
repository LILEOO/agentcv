import type { IconEntry } from '@agentcv/icons';

export interface IconSummary {
  slug: string;
  name: string;
  aliases: string[];
  category: IconEntry['category'];
  source: IconEntry['source'];
  format: IconEntry['format'];
  brandHex?: string;
  usage: string;
}

export function summarizeIcon(icon: IconEntry): IconSummary {
  return {
    slug: icon.slug,
    name: icon.name,
    aliases: [...icon.aliases],
    category: icon.category,
    source: icon.source,
    format: icon.format,
    ...(icon.brandHex ? { brandHex: icon.brandHex } : {}),
    usage: `icon:${icon.slug}`,
  };
}

export function formatJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}
