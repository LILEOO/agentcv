import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  parseResumeMarkdown,
  updateFrontmatter,
} from '@agentcv/core';
import {
  RESUME_TEMPLATES,
  STYLE_SKINS,
  getResumeTemplate,
} from '@agentcv/templates';
import { runCli } from '../src/index.js';

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'agentcv-cli-'));
  tempDirs.push(dir);
  return dir;
}

interface CliRunResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function execute(
  args: string[],
  options: {
    cwd: string;
    exporter?: Record<string, unknown>;
    startMcpServer?: (options: { defaultFilePath?: string }) => Promise<void>;
  },
): Promise<CliRunResult> {
  let stdout = '';
  let stderr = '';
  const code = await runCli(args, {
    cwd: options.cwd,
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    exporter: options.exporter as never,
    startMcpServer: options.startMcpServer,
  });
  return { code, stdout, stderr };
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('agentcv CLI', () => {
  it('initializes a resume, protects existing files, and supports --force', async () => {
    const dir = createTempDir();
    const first = await execute(
      ['init', 'resume.md', '--template', 'classic-cn', '--json'],
      { cwd: dir },
    );
    expect(first.code).toBe(0);
    const payload = JSON.parse(first.stdout) as {
      path: string;
      template: string;
      revision: string;
    };
    expect(payload.path).toBe(join(dir, 'resume.md'));
    expect(payload.template).toBe('classic-cn');
    expect(payload.revision).toMatch(/^[0-9a-f]{64}$/);
    const initial = readFileSync(payload.path, 'utf8');
    expect(initial).toContain('template: classic-cn');

    const blocked = await execute(['init', 'resume.md', '--json'], {
      cwd: dir,
    });
    expect(blocked.code).toBe(1);
    expect(blocked.stderr).toMatch(/exists|force/i);
    expect(readFileSync(payload.path, 'utf8')).toBe(initial);

    const forced = await execute(
      ['init', 'resume.md', '--template', 'banner-modern', '--force', '--json'],
      { cwd: dir },
    );
    expect(forced.code).toBe(0);
    expect(readFileSync(payload.path, 'utf8')).toContain(
      'template: banner-modern',
    );
  });

  it('initializes from all 10 job templates and all 6 legacy skins', async () => {
    const dir = createTempDir();

    for (const template of RESUME_TEMPLATES) {
      const file = join(dir, `${template.id}.md`);
      const result = await execute(
        ['init', file, '--template', template.id, '--json'],
        { cwd: dir },
      );
      expect(result.code).toBe(0);
      const payload = JSON.parse(result.stdout) as { template: string };
      expect(payload.template).toBe(template.id);
      const content = readFileSync(file, 'utf8');
      expect(content).toBe(template.markdown);
      expect(parseResumeMarkdown(content).frontmatter.template).toBe(
        template.skinId,
      );
    }

    for (const skin of STYLE_SKINS) {
      const file = join(dir, `legacy-${skin.id}.md`);
      const result = await execute(
        ['init', file, '--template', skin.id, '--json'],
        { cwd: dir },
      );
      expect(result.code).toBe(0);
      const payload = JSON.parse(result.stdout) as { template: string };
      expect(payload.template).toBe(skin.id);
      const content = readFileSync(file, 'utf8');
      expect(content).toBe(getResumeTemplate(skin.id).markdown);
      expect(parseResumeMarkdown(content).frontmatter.template).toBe(skin.id);
    }
  });

  it('inspects a resume and emits machine-readable structure and metrics', async () => {
    const dir = createTempDir();
    await execute(['init', 'resume.md'], { cwd: dir });

    const inspected = await execute(['inspect', 'resume.md', '--json'], {
      cwd: dir,
    });
    expect(inspected.code).toBe(0);
    const body = JSON.parse(inspected.stdout) as {
      path: string;
      revision: string;
      template: string;
      sections: Array<{ id: string; title: string }>;
      wordCount: number;
      estimatedPages: number;
      diagnostics: unknown[];
    };
    expect(body.path).toBe(join(dir, 'resume.md'));
    expect(body.revision).toMatch(/^[0-9a-f]{64}$/);
    expect(body.template).toBe('agent-engineer');
    expect(body.sections.map((section) => section.id)).toContain(
      'sec-教育背景',
    );
    expect(body.wordCount).toBeGreaterThan(20);
    expect(body.estimatedPages).toBeGreaterThanOrEqual(1);
    expect(body.diagnostics).toEqual([]);
  });

  it('searches built-in icons and adds/search custom icons in .agentcv/icons', async () => {
    const dir = createTempDir();
    const searched = await execute(['icons', 'search', '字节', '--json'], {
      cwd: dir,
    });
    expect(searched.code).toBe(0);
    const searchBody = JSON.parse(searched.stdout) as {
      icons: Array<{ slug: string; usage: string }>;
    };
    expect(searchBody.icons[0]).toMatchObject({
      slug: 'bytedance',
      usage: 'icon:bytedance',
    });

    const iconFile = join(dir, 'zju.svg');
    writeFileSync(
      iconFile,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M2 2h20v20H2z"/></svg>',
      'utf8',
    );
    const added = await execute(
      [
        'icons',
        'add',
        iconFile,
        '--slug',
        'zju',
        '--name',
        '浙江大学',
        '--aliases',
        '浙大,ZJU',
        '--dir',
        dir,
        '--json',
      ],
      { cwd: dir },
    );
    expect(added.code).toBe(0);
    const addedBody = JSON.parse(added.stdout) as {
      slug: string;
      usage: string;
      aliases: string[];
    };
    expect(addedBody).toMatchObject({ slug: 'zju', usage: 'icon:zju' });
    expect(addedBody.aliases).toContain('浙大');
    expect(existsSync(join(dir, '.agentcv', 'icons', 'zju.svg'))).toBe(true);

    const customSearch = await execute(
      ['icons', 'search', '浙大', '--json'],
      { cwd: dir },
    );
    expect(customSearch.code).toBe(0);
    const customBody = JSON.parse(customSearch.stdout) as {
      icons: Array<{ slug: string }>;
    };
    expect(customBody.icons.some((icon) => icon.slug === 'zju')).toBe(true);
  });

  it('updates frontmatter style values via style set', async () => {
    const dir = createTempDir();
    await execute(['init', 'resume.md'], { cwd: dir });

    const styled = await execute(
      [
        'style',
        'set',
        'resume.md',
        '--template',
        'classic-cn',
        '--theme-color',
        '#123456',
        '--text-color',
        '#111111',
        '--font-size',
        '12.5',
        '--line-height',
        '1.5',
        '--margin-x',
        '10',
        '--margin-y',
        '9',
        '--section-gap',
        '6',
        '--justify',
        'false',
        '--json',
      ],
      { cwd: dir },
    );
    expect(styled.code).toBe(0);
    const result = JSON.parse(styled.stdout) as {
      revision: string;
      changed: string[];
    };
    expect(result.revision).toMatch(/^[0-9a-f]{64}$/);
    expect(result.changed.length).toBeGreaterThan(0);

    const parsed = parseResumeMarkdown(
      readFileSync(join(dir, 'resume.md'), 'utf8'),
    );
    expect(parsed.frontmatter.template).toBe('classic-cn');
    expect(parsed.frontmatter.style).toMatchObject({
      themeColor: '#123456',
      textColor: '#111111',
      fontSize: 12.5,
      lineHeight: 1.5,
      marginX: 10,
      marginY: 9,
      sectionGap: 6,
      justify: false,
    });
  });

  it('exports standalone HTML without needing Chromium', async () => {
    const dir = createTempDir();
    await execute(['init', 'resume.md'], { cwd: dir });
    const outPath = join(dir, 'dist', 'resume.html');

    const exported = await execute(
      [
        'export',
        'resume.md',
        '--format',
        'html',
        '--out',
        outPath,
        '--json',
      ],
      { cwd: dir },
    );
    expect(exported.code).toBe(0);
    const body = JSON.parse(exported.stdout) as {
      format: string;
      outputPath: string;
      byteLength: number;
    };
    expect(body.format).toBe('html');
    expect(body.outputPath).toBe(outPath);
    expect(body.byteLength).toBeGreaterThan(1000);
    const html = readFileSync(outPath, 'utf8');
    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('张启航');
  });

  it('supports injected fit and export handlers without launching Chromium', async () => {
    const dir = createTempDir();
    await execute(['init', 'resume.md'], { cwd: dir });
    const file = join(dir, 'resume.md');
    const original = readFileSync(file, 'utf8');

    const fitResumeOnePage = vi.fn(async (raw: string, options: { targetPages?: number } = {}) => {
      const parsed = parseResumeMarkdown(raw);
      const appliedStyle = { ...parsed.frontmatter.style, marginY: 8.5 };
      return {
        fitted: true,
        targetPages: options.targetPages ?? 1,
        targetHeightMm: 297,
        finalHeightMm: 250,
        overflowMm: 0,
        suggestedTrimLines: 0,
        appliedStyle,
        stepsTried: 2,
        updatedMarkdown: updateFrontmatter(raw, { style: appliedStyle }),
      };
    });
    const pdfBuffer = Buffer.from('%PDF-1.4\n% cli fake\n%%EOF\n');
    const exportResumePdf = vi.fn(async () => ({
      buffer: pdfBuffer,
      pageCount: 1,
      byteLength: pdfBuffer.length,
    }));
    const exporter = {
      fitResumeOnePage,
      exportResumePdf,
      exportResumePng: vi.fn(),
    };

    const dryRun = await execute(
      ['fit', 'resume.md', '--target-pages', '1', '--dry-run', '--json'],
      { cwd: dir, exporter },
    );
    expect(dryRun.code).toBe(0);
    const dryBody = JSON.parse(dryRun.stdout) as {
      applied: boolean;
      fitted: boolean;
    };
    expect(dryBody).toMatchObject({ applied: false, fitted: true });
    expect(readFileSync(file, 'utf8')).toBe(original);

    const applied = await execute(
      ['fit', 'resume.md', '--target-pages', '1', '--json'],
      { cwd: dir, exporter },
    );
    expect(applied.code).toBe(0);
    const appliedBody = JSON.parse(applied.stdout) as {
      applied: boolean;
      revision: string;
    };
    expect(appliedBody.applied).toBe(true);
    expect(
      parseResumeMarkdown(readFileSync(file, 'utf8')).frontmatter.style.marginY,
    ).toBe(8.5);
    expect(
      readFileSync(join(dir, '.agentcv', 'journal.jsonl'), 'utf8'),
    ).toContain('"source":"cli"');

    const outPdf = join(dir, 'resume.pdf');
    const pdfRun = await execute(
      ['export', 'resume.md', '--format', 'pdf', '--out', outPdf, '--json'],
      { cwd: dir, exporter },
    );
    expect(pdfRun.code).toBe(0);
    expect(exportResumePdf).toHaveBeenCalled();
    expect(JSON.parse(pdfRun.stdout)).toMatchObject({
      format: 'pdf',
      outputPath: outPdf,
      pageCount: 1,
    });
  });

  it('hands the optional default file to the MCP stdio starter', async () => {
    const dir = createTempDir();
    await execute(['init', 'resume.md'], { cwd: dir });
    const startMcpServer = vi.fn(async () => undefined);

    const result = await execute(['mcp', 'resume.md'], {
      cwd: dir,
      startMcpServer,
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe('');
    expect(startMcpServer).toHaveBeenCalledWith({
      defaultFilePath: join(dir, 'resume.md'),
      exporter: undefined,
    });
  });
});
