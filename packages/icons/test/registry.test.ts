import { afterEach, describe, expect, it } from 'vitest';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { builtinIcons, createIconRegistry } from '../src/index.js';
import { loadCustomIconsFromDir, saveCustomIconToDir } from '../src/node.js';

const CLEAN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>';

const tempDirs: string[] = [];

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'agentcv-icons-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

async function collectLocalImportGraph(entry: URL): Promise<Map<string, string>> {
  const visited = new Map<string, string>();
  const queue = [entry];

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current || visited.has(current.pathname)) continue;

    const source = await readFile(current, 'utf8');
    visited.set(current.pathname, source);

    for (const match of source.matchAll(/from\s+['"](\.\.?\/[^'"]+)['"]/g)) {
      let specifier = match[1];
      if (specifier.endsWith('.js')) specifier = `${specifier.slice(0, -3)}.ts`;
      queue.push(new URL(specifier, current));
    }
  }

  return visited;
}

describe('browser and Node entry split', () => {
  it('keeps the main browser entry import graph free of node:* modules', async () => {
    const graph = await collectLocalImportGraph(new URL('../src/index.ts', import.meta.url));

    expect(graph.size).toBeGreaterThan(1);
    for (const [path, source] of graph) {
      expect(source, path).not.toMatch(/['"]node:/);
      expect(source, path).not.toMatch(/from\s+['"]\.\/node(?:\.js)?['"]/);
    }
  });
});

describe('built-in icon registry', () => {
  const registry = createIconRegistry();

  it('includes curated tech-brand and contact-ui icons', () => {
    expect(builtinIcons.length).toBeGreaterThanOrEqual(130);
    expect(registry.list('tech-brand').length).toBeGreaterThanOrEqual(40);
    expect(registry.list('contact-ui').length).toBeGreaterThanOrEqual(30);

    for (const slug of [
      'github',
      'bytedance',
      'alibabacloud',
      'baidu',
      'huawei',
      'xiaomi',
      'wechat',
      'zhihu',
      'bilibili',
      'juejin',
      'gitee',
      'openai',
      'claude',
      'openjdk',
    ]) {
      expect(registry.get(slug)?.category, slug).toBe('tech-brand');
      expect(registry.get(slug)?.source, slug).toBe('builtin');
      expect(registry.get(slug)?.format, slug).toBe('svg');
    }

    for (const slug of [
      'phone',
      'mail',
      'map-pin',
      'globe',
      'link',
      'graduation-cap',
      'briefcase',
      'award',
      'trophy',
      'code',
      'terminal',
      'cpu',
      'database',
      'sparkles',
      'star',
      'book',
      'calendar',
      'user',
      'building',
      'folder',
      'file-text',
      'check-circle',
      'wrench',
      'layers',
      'flame',
      'zap',
      'rocket',
      'compass',
      'shield',
      'heart',
    ]) {
      expect(registry.get(slug)?.category, slug).toBe('contact-ui');
      expect(registry.get(slug)?.format, slug).toBe('svg');
    }
  });

  it('searches Chinese and English aliases case-insensitively', () => {
    expect(registry.search('字节')[0]?.slug).toBe('bytedance');
    expect(registry.search('字节跳动').map((icon) => icon.slug)).toContain('bytedance');
    expect(registry.search('CSDN')[0]?.slug).toBe('csdn');
    expect(registry.search('csdn')[0]?.slug).toBe('csdn');
    expect(registry.search('博客').map((icon) => icon.slug)).toContain('csdn');
    expect(registry.search('电话')[0]?.slug).toBe('phone');
    expect(registry.search('tel').map((icon) => icon.slug)).toContain('phone');
    expect(registry.search('邮箱').map((icon) => icon.slug)).toContain('mail');
    expect(registry.search('微信')[0]?.slug).toBe('wechat');
    expect(registry.search('B站')[0]?.slug).toBe('bilibili');
    expect(registry.search('GITHUB')[0]?.slug).toBe('github');
    expect(registry.search('开源').map((icon) => icon.slug)).toContain('github');
    expect(registry.search('阿里云').map((icon) => icon.slug)).toContain('alibabacloud');
    expect(registry.search('vue')[0]?.slug).toBe('vuedotjs');
    expect(registry.search('next.js')[0]?.slug).toBe('nextdotjs');
    expect(registry.search('美团')[0]?.slug).toBe('meituan');
    expect(registry.search('小红书')[0]?.slug).toBe('xiaohongshu');
    expect(registry.search('腾讯')[0]?.slug).toBe('qq');
    expect(registry.search('携程')[0]?.slug).toBe('tripdotcom');
    expect(registry.search('大疆')[0]?.slug).toBe('dji');
    expect(registry.search('力扣')[0]?.slug).toBe('leetcode');
    expect(registry.search('arxiv')[0]?.slug).toBe('arxiv');
    expect(registry.search('aws')[0]?.slug).toBe('aws');
    expect(registry.search('kafka')[0]?.slug).toBe('kafka');
  });

  it('ranks exact and prefix matches above substring matches', () => {
    const rankingRegistry = createIconRegistry([
      {
        slug: 'metazeta',
        name: 'Meta Zeta',
        aliases: [],
        category: 'custom',
        source: 'custom',
        format: 'svg',
        content: CLEAN_SVG,
      },
      {
        slug: 'zeta-plus',
        name: 'Zeta Plus',
        aliases: [],
        category: 'custom',
        source: 'custom',
        format: 'svg',
        content: CLEAN_SVG,
      },
      {
        slug: 'zeta',
        name: 'Zeta',
        aliases: [],
        category: 'custom',
        source: 'custom',
        format: 'svg',
        content: CLEAN_SVG,
      },
    ]);

    expect(rankingRegistry.search('zeta').slice(0, 3).map((icon) => icon.slug)).toEqual([
      'zeta',
      'zeta-plus',
      'metazeta',
    ]);
  });

  it('filters search by category and respects limit', () => {
    const contactIcons = registry.search('', { category: 'contact-ui' });
    expect(contactIcons.length).toBeGreaterThanOrEqual(30);
    expect(contactIcons.every((icon) => icon.category === 'contact-ui')).toBe(true);
    expect(registry.search('', { limit: 5 })).toHaveLength(5);
    expect(registry.search('github', { category: 'contact-ui' })).toEqual([]);
    expect(registry.search('definitely-no-such-icon')).toEqual([]);
  });
});

describe('inline HTML rendering', () => {
  const registry = createIconRegistry();

  it('renders SVG icons in brand mode by default with baseline alignment', () => {
    const html = registry.renderInlineHtml('github');

    expect(html).toContain('class="acv-icon"');
    expect(html).toContain('data-icon="github"');
    expect(html).toContain('<svg');
    expect(html).toMatch(/\bwidth="100%"/);
    expect(html).toMatch(/\bheight="100%"/);
    expect(html).toContain('var(--acv-icon-size,1.25em)');
    expect(html).toContain('vertical-align');
    expect(html.toLowerCase()).toContain('fill="#181717"');
    expect(html).toContain('</span>');
  });

  it('renders monochrome SVG icons with currentColor and no brand color', () => {
    const html = registry.renderInlineHtml('github', { colorMode: 'monochrome' });

    expect(html).toContain('currentColor');
    expect(html.toLowerCase()).not.toContain('#181717');
  });

  it('falls back to currentColor for contact-ui icons without a brand color', () => {
    const html = registry.renderInlineHtml('phone', { colorMode: 'brand' });

    expect(html).toContain('data-icon="phone"');
    expect(html).toContain('<svg');
    expect(html).toMatch(/\bwidth="100%"/);
    expect(html).toContain('currentColor');
  });

  it('uses brandHex when rendering custom filled SVGs in brand mode', () => {
    const customRegistry = createIconRegistry([
      {
        slug: 'acme',
        name: 'Acme',
        aliases: ['acme'],
        category: 'custom',
        source: 'custom',
        format: 'svg',
        content: CLEAN_SVG,
        brandHex: '#12AB34',
      },
    ]);

    const brand = customRegistry.renderInlineHtml('acme');
    const mono = customRegistry.renderInlineHtml('acme', { colorMode: 'monochrome' });

    expect(brand.toLowerCase()).toContain('fill="#12ab34"');
    expect(mono).toContain('fill="currentColor"');
    expect(mono.toLowerCase()).not.toContain('#12ab34');
  });

  it('renders custom image icons as safely escaped img tags', () => {
    const dataUri = 'data:image/png;base64,iVBORw0KGgo=';
    const imageRegistry = createIconRegistry([
      {
        slug: 'campus',
        name: 'Campus <Logo>',
        aliases: ['campus'],
        category: 'custom',
        source: 'custom',
        format: 'image',
        content: dataUri,
      },
    ]);

    const html = imageRegistry.renderInlineHtml('campus');

    expect(html).toContain('<img class="acv-icon-img" data-icon="campus"');
    expect(html).toContain(`src="${dataUri}"`);
    expect(html).toContain('alt="Campus &lt;Logo&gt;"');
    expect(html).toMatch(/\/>$/);
  });

  it('renders a safe, escaped fallback badge for unknown or malicious slugs', () => {
    expect(registry.renderInlineHtml('unknown-xyz')).toBe(
      '<span class="acv-icon-missing" data-icon="unknown-xyz">unknown-xyz</span>',
    );
    expect(() => registry.renderInlineHtml('')).not.toThrow();

    const xssSlug = '"><script>alert(1)</script>';
    const fallback = registry.renderInlineHtml(xssSlug);
    expect(fallback).not.toContain('<script>');
    expect(fallback).toContain('&lt;script&gt;');
    expect(fallback).toContain('data-icon="&quot;&gt;&lt;script&gt;');
  });

  it('overrides built-ins on register and refuses to register unsafe content', () => {
    const mutableRegistry = createIconRegistry();

    mutableRegistry.register({
      slug: 'github',
      name: 'GitHub Custom',
      aliases: ['custom git'],
      category: 'custom',
      source: 'custom',
      format: 'svg',
      content: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>',
    });

    expect(mutableRegistry.get('GitHub')?.source).toBe('custom');
    expect(mutableRegistry.get('github')?.name).toBe('GitHub Custom');
    expect(mutableRegistry.search('custom git')[0]?.slug).toBe('github');
    expect(mutableRegistry.renderInlineHtml('github')).toContain('<circle');

    mutableRegistry.register({
      slug: 'evil',
      name: 'Evil',
      aliases: [],
      category: 'custom',
      source: 'custom',
      format: 'svg',
      content: '<svg onload="alert(1)"><script>alert(1)</script></svg>',
    });
    mutableRegistry.register({
      slug: 'bad-image',
      name: 'Bad Image',
      aliases: [],
      category: 'custom',
      source: 'custom',
      format: 'image',
      content: 'javascript:alert(1)',
    });

    expect(mutableRegistry.get('evil')).toBeUndefined();
    expect(mutableRegistry.get('bad-image')).toBeUndefined();
    expect(mutableRegistry.renderInlineHtml('evil')).toBe(
      '<span class="acv-icon-missing" data-icon="evil">evil</span>',
    );
  });
});

describe('custom icon directory loading', () => {
  it('returns an empty array when the directory does not exist', async () => {
    const missing = join(tmpdir(), `agentcv-icons-missing-${Date.now()}-${Math.random()}`);
    await expect(loadCustomIconsFromDir(missing)).resolves.toEqual([]);
  });

  it('loads sanitized SVGs, PNG/WebP data URIs, and manifest metadata while skipping unsafe SVGs', async () => {
    const dir = await createTempDir();
    const webpBytes = Buffer.from('RIFF-test-webp-bytes');
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    await writeFile(join(dir, 'csdn.svg'), CLEAN_SVG, 'utf8');
    await writeFile(
      join(dir, 'evil.svg'),
      '<svg onload="alert(1)"><script>alert(1)</script></svg>',
      'utf8',
    );
    await writeFile(join(dir, 'zju.webp'), webpBytes);
    await writeFile(join(dir, 'avatar.png'), pngBytes);
    await writeFile(join(dir, 'notes.txt'), 'ignored', 'utf8');
    await writeFile(
      join(dir, 'manifest.json'),
      JSON.stringify({
        icons: {
          csdn: {
            name: 'CSDN Local',
            aliases: ['CSDN', '博客', '技术社区'],
            category: 'custom',
          },
          zju: {
            name: '浙江大学',
            aliases: ['浙大', 'zju'],
            category: 'custom',
          },
        },
      }),
      'utf8',
    );

    const entries = await loadCustomIconsFromDir(dir);
    const slugs = entries.map((entry) => entry.slug).sort();

    expect(slugs).toEqual(['avatar', 'csdn', 'zju']);
    expect(entries.every((entry) => entry.source === 'custom')).toBe(true);
    expect(entries.every((entry) => entry.category === 'custom')).toBe(true);

    const csdn = entries.find((entry) => entry.slug === 'csdn');
    expect(csdn?.format).toBe('svg');
    expect(csdn?.name).toBe('CSDN Local');
    expect(csdn?.aliases).toEqual(expect.arrayContaining(['CSDN', '博客']));
    expect(csdn?.content).toContain('<svg');
    expect(csdn?.content).not.toContain('<script');

    const zju = entries.find((entry) => entry.slug === 'zju');
    expect(zju?.format).toBe('image');
    expect(zju?.content).toBe(`data:image/webp;base64,${webpBytes.toString('base64')}`);

    const avatar = entries.find((entry) => entry.slug === 'avatar');
    expect(avatar?.format).toBe('image');
    expect(avatar?.content).toBe(`data:image/png;base64,${pngBytes.toString('base64')}`);

    const mergedRegistry = createIconRegistry(entries);
    expect(mergedRegistry.get('csdn')?.source).toBe('custom');
    expect(mergedRegistry.search('CSDN')[0]?.slug).toBe('csdn');
    expect(mergedRegistry.search('浙大')[0]?.slug).toBe('zju');

    const imageHtml = mergedRegistry.renderInlineHtml('zju');
    expect(imageHtml).toContain('<img class="acv-icon-img" data-icon="zju"');
    expect(imageHtml).toContain(`src="${zju?.content}"`);
    expect(imageHtml).toContain('alt="浙江大学"');
  });

  it('saves sanitized SVG and PNG custom icons and updates manifest.json', async () => {
    const dir = await createTempDir();

    const savedSvg = await saveCustomIconToDir(dir, {
      slug: 'tencent',
      format: 'svg',
      content: '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>',
      name: 'Tencent',
      aliases: ['腾讯', 'tencent'],
      category: 'custom',
    });
    const pngDataUri = 'data:image/png;base64,iVBORw0KGgo=';
    const savedPng = await saveCustomIconToDir(dir, {
      slug: 'logo',
      format: 'image',
      content: pngDataUri,
      name: 'Logo',
      aliases: ['标志'],
    });

    expect(savedSvg.source).toBe('custom');
    expect(savedSvg.content).toContain('<svg');
    expect(savedPng.format).toBe('image');
    expect(savedPng.content).toBe(pngDataUri);

    const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8')) as {
      icons: Record<string, { name?: string; aliases?: string[]; category?: string }>;
    };
    expect(manifest.icons.tencent?.aliases).toContain('腾讯');
    expect(manifest.icons.logo?.name).toBe('Logo');
    expect(manifest.icons.logo?.category).toBe('custom');

    const loaded = await loadCustomIconsFromDir(dir);
    expect(loaded.map((entry) => entry.slug).sort()).toEqual(['logo', 'tencent']);
    expect(loaded.find((entry) => entry.slug === 'tencent')?.name).toBe('Tencent');
    expect(loaded.find((entry) => entry.slug === 'logo')?.content).toBe(pngDataUri);
  });

  it('rejects unsafe SVGs, unsafe images, and path traversal when saving custom icons', async () => {
    const dir = await createTempDir();

    await expect(
      saveCustomIconToDir(dir, {
        slug: 'evil',
        format: 'svg',
        content: '<svg onload="alert(1)"></svg>',
      }),
    ).rejects.toThrow();
    await expect(access(join(dir, 'evil.svg'))).rejects.toThrow();

    await expect(
      saveCustomIconToDir(dir, {
        slug: 'bad-image',
        format: 'image',
        content: 'data:text/html;base64,PHNjcmlwdD4=',
      }),
    ).rejects.toThrow();

    await expect(
      saveCustomIconToDir(dir, {
        slug: '../escape',
        format: 'svg',
        content: CLEAN_SVG,
      }),
    ).rejects.toThrow();
  });
});
