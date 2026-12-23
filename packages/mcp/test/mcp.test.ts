import { afterEach, describe, expect, it } from 'vitest';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  computeRevision,
  parseResumeMarkdown,
  updateFrontmatter,
} from '@agentcv/core';
import { RevisionConflictError, WorkspaceService } from '@agentcv/cli';
import { getResumeTemplate } from '@agentcv/templates';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  MCP_TOOL_NAMES,
  createAgentCvMcpServer,
  createMcpToolHandlers,
  mcpToolInputSchemas,
} from '../src/index.js';

const tempDirs: string[] = [];
const originalAgentCvFile = process.env.AGENTCV_FILE;

function createTempDir(prefix = 'agentcv-mcp-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createResumeFixture(): { dir: string; file: string; initial: string } {
  const dir = createTempDir();
  const file = join(dir, 'resume.md');
  const initial = [
    '---',
    'schemaVersion: 1',
    'template: agent-engineer',
    'style:',
    '  themeColor: "#c8433d" # keep-comment',
    '  textColor: "#1f2328"',
    '  fontSize: 13.5',
    '  lineHeight: 1.55',
    '  marginX: 14',
    '  marginY: 12',
    '  sectionGap: 10',
    '  justify: true',
    '  targetPages: 1',
    '  customCss: ""',
    '---',
    '',
    '# 张启航',
    '',
    '联系 | icon:github github.com/qihang',
    '',
    '## 教育背景',
    '',
    '- 原始教育字节  保留尾随空格   ',
    '- 教育第二行',
    '',
    '## 实习经历',
    '',
    '- 原始实习字节  不可改动   ',
    '- 实习第二行',
    '',
    '## 项目经历',
    '',
    '- 原始项目字节',
    '',
  ].join('\n');
  writeFileSync(file, initial, 'utf8');
  return { dir, file, initial };
}

function createFakeExporter() {
  const pdfBuffer = Buffer.from('%PDF-1.4\n% fake mcp pdf\n%%EOF\n');
  const pngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
  ]);

  const fitResumeOnePage = async (
    rawMarkdown: string,
    options: { targetPages?: number } = {},
  ) => {
    const parsed = parseResumeMarkdown(rawMarkdown);
    const appliedStyle = { ...parsed.frontmatter.style, marginY: 9 };
    return {
      fitted: true,
      targetPages: options.targetPages ?? 1,
      targetHeightMm: 297,
      finalHeightMm: 255,
      overflowMm: 0,
      suggestedTrimLines: 0,
      appliedStyle,
      stepsTried: 3,
      updatedMarkdown: updateFrontmatter(rawMarkdown, {
        style: appliedStyle,
      }),
    };
  };

  const exportResumePdf = async (
    doc: unknown,
    options: { outputPath?: string } = {},
  ) => {
    if (options.outputPath) {
      mkdirSync(dirname(options.outputPath), { recursive: true });
      writeFileSync(options.outputPath, pdfBuffer);
    }
    return {
      buffer: pdfBuffer,
      pageCount: 1,
      byteLength: pdfBuffer.length,
      ...(options.outputPath ? { outputPath: options.outputPath } : {}),
    };
  };

  const exportResumePng = async (
    doc: unknown,
    options: { outputPath?: string } = {},
  ) => {
    if (options.outputPath) {
      mkdirSync(dirname(options.outputPath), { recursive: true });
      writeFileSync(options.outputPath, pngBuffer);
    }
    return {
      buffer: pngBuffer,
      width: 10,
      height: 14,
      byteLength: pngBuffer.length,
      ...(options.outputPath ? { outputPath: options.outputPath } : {}),
    };
  };

  return {
    fitResumeOnePage,
    exportResumePdf,
    exportResumePng,
    pdfBuffer,
    pngBuffer,
  };
}

function readJournal(dir: string): Array<Record<string, unknown>> {
  const journalPath = join(dir, '.agentcv', 'journal.jsonl');
  if (!existsSync(journalPath)) return [];
  return readFileSync(journalPath, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

function sectionSlices(content: string): Map<string, string> {
  const parsed = parseResumeMarkdown(content);
  return new Map(
    parsed.sections.map((section) => [
      section.id,
      content.slice(section.span.start, section.span.end),
    ]),
  );
}

afterEach(() => {
  if (originalAgentCvFile === undefined) {
    delete process.env.AGENTCV_FILE;
  } else {
    process.env.AGENTCV_FILE = originalAgentCvFile;
  }
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('AgentCV MCP tool registry', () => {
  it('executes the core tool workflow, preserves untouched bytes, handles 409, and writes journal entries', async () => {
    const { dir, file, initial } = createResumeFixture();
    const fakeExporter = createFakeExporter();
    const handlers = createMcpToolHandlers({
      cwd: dir,
      defaultFilePath: file,
      exporter: fakeExporter,
    });
    const originalSlices = sectionSlices(initial);

    const read = await handlers.read_resume({});
    expect(read).toMatchObject({
      path: file,
      revision: computeRevision(initial),
      rawMarkdown: initial,
    });
    expect(read.frontmatter.template).toBe('agent-engineer');
    expect(read.sections.map((section) => section.id)).toEqual([
      'header',
      'sec-教育背景',
      'sec-实习经历',
      'sec-项目经历',
    ]);
    expect(read.diagnostics).toEqual([]);

    const templates = await handlers.list_templates({});
    expect(templates.templates).toHaveLength(10);
    expect(templates.skins).toHaveLength(6);
    expect(templates.templates.map((template) => template.id)).toEqual([
      'agent-dev',
      'multimodal-llm',
      'ai-fullstack',
      'backend-java-go',
      'frontend-mobile',
      'senior-architect',
      'ai-product-manager',
      'cs-grad-interview',
      'bank-mt-finance',
      'systems-dark-geek',
    ]);
    expect(templates.skins.map((skin) => skin.id)).toEqual([
      'agent-engineer',
      'classic-cn',
      'banner-modern',
      'sidebar-two-col',
      'academic-cn',
      'dark-geek',
    ]);
    expect(templates.templates[0]).toMatchObject({
      id: 'agent-dev',
      name: 'Agent 开发工程师',
      roleTitle: 'Agent 开发工程师',
      category: 'ai-agent',
      categoryLabel: 'AI / Agent',
      skinId: 'agent-engineer',
      themeColor: '#c8433d',
    });
    expect(Array.isArray(templates.templates[0]!.tags)).toBe(true);
    expect(templates.templates[0]!.description.length).toBeGreaterThan(0);
    expect(templates.skins[0]).toMatchObject({
      id: 'agent-engineer',
      defaultThemeColor: '#c8433d',
    });
    for (const item of [
      ...templates.templates,
      ...templates.skins,
    ] as Array<Record<string, unknown>>) {
      expect(Object.prototype.hasOwnProperty.call(item, 'starterMarkdown')).toBe(
        false,
      );
      expect(Object.prototype.hasOwnProperty.call(item, 'markdown')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(item, 'css')).toBe(false);
    }

    const icons = await handlers.search_icons({ query: '字节', limit: 5 });
    expect(icons.icons[0]).toMatchObject({
      slug: 'bytedance',
      category: 'tech-brand',
      usage: 'icon:bytedance',
    });

    const patch = await handlers.patch_section({
      path: file,
      sectionId: 'sec-教育背景',
      markdown: '- 精简后的教育经历\n- 保留事实',
      expectedRevision: read.revision,
      summary: '精简教育背景',
    });
    expect(patch.revision).toBe(
      computeRevision(readFileSync(file, 'utf8')),
    );
    const afterPatch = parseResumeMarkdown(readFileSync(file, 'utf8'));
    expect(
      afterPatch.sections.find((section) => section.id === 'sec-教育背景')
        ?.bodyMarkdown,
    ).toContain('精简后的教育经历');
    const patchedContent = readFileSync(file, 'utf8');
    expect(patchedContent).toContain(originalSlices.get('sec-实习经历')!);
    expect(patchedContent).toContain(originalSlices.get('sec-项目经历')!);
    expect(patchedContent).toContain(originalSlices.get('header')!);
    const patchedEducationSlice =
      sectionSlices(patchedContent).get('sec-教育背景')!;

    await expect(
      handlers.patch_section({
        path: file,
        sectionId: 'sec-教育背景',
        markdown: '- 基于旧版本覆盖',
        expectedRevision: read.revision,
        summary: 'stale patch',
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      currentRevision: patch.revision,
      currentContent: patchedContent,
      latestSummary: '精简教育背景',
    });
    expect(readFileSync(file, 'utf8')).toBe(patchedContent);

    const added = await handlers.add_section({
      path: file,
      title: '开源贡献',
      markdown: '- AgentCV',
      afterSectionId: 'sec-项目经历',
      expectedRevision: patch.revision,
      summary: '新增开源贡献',
    });
    expect(added.sectionId).toBe('sec-开源贡献');
    const afterAdd = readFileSync(file, 'utf8');
    expect(afterAdd).toContain('## 开源贡献');
    expect(afterAdd).toContain(originalSlices.get('sec-实习经历')!);
    expect(afterAdd).toContain(originalSlices.get('sec-项目经历')!);

    const currentIds = parseResumeMarkdown(afterAdd)
      .sections.slice(1)
      .map((section) => section.id);
    const reorderedIds = [
      'sec-项目经历',
      'sec-开源贡献',
      'sec-实习经历',
      'sec-教育背景',
    ];
    expect([...currentIds].sort()).toEqual([...reorderedIds].sort());
    const reordered = await handlers.reorder_sections({
      path: file,
      sectionIds: reorderedIds,
      expectedRevision: added.revision,
      summary: '调整章节顺序',
    });
    const afterReorder = readFileSync(file, 'utf8');
    expect(
      parseResumeMarkdown(afterReorder)
        .sections.slice(1)
        .map((section) => section.id),
    ).toEqual(reorderedIds);
    for (const sectionId of ['header', 'sec-实习经历', 'sec-项目经历']) {
      expect(afterReorder).toContain(originalSlices.get(sectionId)!);
    }
    expect(afterReorder).toContain(patchedEducationSlice);

    const deleted = await handlers.delete_section({
      path: file,
      sectionId: 'sec-开源贡献',
      expectedRevision: reordered.revision,
      summary: '删除开源贡献',
    });
    const afterDelete = readFileSync(file, 'utf8');
    expect(afterDelete).not.toContain('## 开源贡献');
    expect(afterDelete).toContain(originalSlices.get('sec-实习经历')!);
    expect(afterDelete).toContain(originalSlices.get('sec-项目经历')!);

    const beforeStyle = readFileSync(file, 'utf8');
    const bodyStartBeforeStyle = beforeStyle.indexOf('# 张启航');
    const styled = await handlers.update_style({
      path: file,
      patch: {
        template: 'classic-cn',
        style: {
          themeColor: '#123456',
          marginY: 10,
          justify: false,
        },
      },
      expectedRevision: deleted.revision,
      summary: '切换经典模板',
    });
    const afterStyle = readFileSync(file, 'utf8');
    expect(afterStyle).toContain('# keep-comment');
    expect(afterStyle.slice(afterStyle.indexOf('# 张启航'))).toBe(
      beforeStyle.slice(bodyStartBeforeStyle),
    );
    expect(parseResumeMarkdown(afterStyle).frontmatter).toMatchObject({
      template: 'classic-cn',
      style: {
        themeColor: '#123456',
        marginY: 10,
        justify: false,
      },
    });

    const fitDry = await handlers.fit_one_page({
      path: file,
      targetPages: 1,
      apply: false,
    });
    expect(fitDry).toMatchObject({
      fitted: true,
      overflowMm: 0,
      applied: false,
      appliedStyle: { marginY: 9 },
    });
    expect(parseResumeMarkdown(readFileSync(file, 'utf8')).frontmatter.style.marginY).toBe(
      10,
    );

    const fitted = await handlers.fit_one_page({
      path: file,
      targetPages: 1,
      apply: true,
    });
    expect(fitted).toMatchObject({
      fitted: true,
      overflowMm: 0,
      applied: true,
      appliedStyle: { marginY: 9 },
    });
    expect(
      parseResumeMarkdown(readFileSync(file, 'utf8')).frontmatter.style.marginY,
    ).toBe(9);

    const pdfPath = join(dir, 'exports', 'resume.pdf');
    const exported = await handlers.export_resume({
      path: file,
      format: 'pdf',
      outputPath: pdfPath,
    });
    expect(exported).toMatchObject({
      format: 'pdf',
      outputPath: pdfPath,
      pageCount: 1,
      byteLength: fakeExporter.pdfBuffer.length,
    });
    expect(existsSync(pdfPath)).toBe(true);
    expect(readFileSync(pdfPath).subarray(0, 4).toString('ascii')).toBe('%PDF');

    const pngPath = join(dir, 'exports', 'resume.png');
    const exportedPng = await handlers.export_resume({
      path: file,
      format: 'png',
      outputPath: pngPath,
    });
    expect(exportedPng).toMatchObject({
      format: 'png',
      outputPath: pngPath,
      width: 10,
      height: 14,
    });
    expect(existsSync(pngPath)).toBe(true);

    const journal = readJournal(dir);
    const mutationSummaries = new Set(journal.map((entry) => entry.summary));
    for (const summary of [
      '精简教育背景',
      '新增开源贡献',
      '调整章节顺序',
      '删除开源贡献',
      '切换经典模板',
      '智能一页',
    ]) {
      expect(mutationSummaries.has(summary)).toBe(true);
    }
    expect(journal.every((entry) => entry.source === 'agent')).toBe(true);
    const revisions = new Set(journal.map((entry) => entry.revision));
    expect(revisions.has(styled.revision)).toBe(true);
    expect(revisions.has(fitted.revision)).toBe(true);
  });

  it('resolves paths with tool arg > defaultFilePath > AGENTCV_FILE > cwd/resume.md', async () => {
    const toolDir = createTempDir('agentcv-tool-');
    const defaultDir = createTempDir('agentcv-default-');
    const envDir = createTempDir('agentcv-env-');
    const cwdDir = createTempDir('agentcv-cwd-');
    const toolFile = join(toolDir, 'resume.md');
    const defaultFile = join(defaultDir, 'resume.md');
    const envFile = join(envDir, 'resume.md');
    const cwdFile = join(cwdDir, 'resume.md');
    for (const [file, marker] of [
      [toolFile, 'TOOL'],
      [defaultFile, 'DEFAULT'],
      [envFile, 'ENV'],
      [cwdFile, 'CWD'],
    ] as const) {
      writeFileSync(
        file,
        `---\ntemplate: agent-engineer\n---\n\n# ${marker}\n`,
        'utf8',
      );
    }

    try {
      const handlers = createMcpToolHandlers({
        cwd: cwdDir,
        defaultFilePath: defaultFile,
      });
      expect((await handlers.read_resume({ path: toolFile })).path).toBe(
        toolFile,
      );
      expect((await handlers.read_resume({})).path).toBe(defaultFile);

      process.env.AGENTCV_FILE = envFile;
      const envHandlers = createMcpToolHandlers({ cwd: cwdDir });
      expect((await envHandlers.read_resume({})).path).toBe(envFile);

      delete process.env.AGENTCV_FILE;
      expect((await envHandlers.read_resume({})).path).toBe(cwdFile);
    } finally {
      if (originalAgentCvFile === undefined) {
        delete process.env.AGENTCV_FILE;
      } else {
        process.env.AGENTCV_FILE = originalAgentCvFile;
      }
    }
  });

  it('validates tool input schemas before running handlers', async () => {
    const { dir, file } = createResumeFixture();
    expect(
      mcpToolInputSchemas.patch_section.safeParse({
        sectionId: 'sec-教育背景',
        markdown: '- 新内容',
        expectedRevision: 'abc',
      }).success,
    ).toBe(true);
    expect(
      mcpToolInputSchemas.patch_section.safeParse({
        sectionId: 'sec-教育背景',
        markdown: '- 新内容',
      }).success,
    ).toBe(false);
    expect(
      mcpToolInputSchemas.export_resume.safeParse({ format: 'docx' }).success,
    ).toBe(false);

    const handlers = createMcpToolHandlers({ cwd: dir, defaultFilePath: file });
    await expect(
      handlers.search_icons({ query: 'x', category: 'invalid' as never }),
    ).rejects.toThrow();
  });

  it('persists style.iconScale through update_style', async () => {
    const { dir, file } = createResumeFixture();
    expect(
      mcpToolInputSchemas.update_style.safeParse({
        patch: { style: { iconScale: 1.45 } },
        expectedRevision: 'rev',
      }).success,
    ).toBe(true);
    expect(
      mcpToolInputSchemas.update_style.safeParse({
        patch: { style: { iconScale: 2.5 } },
        expectedRevision: 'rev',
      }).success,
    ).toBe(false);

    const handlers = createMcpToolHandlers({ cwd: dir, defaultFilePath: file });
    const before = await handlers.read_resume({});
    const updated = await handlers.update_style({
      path: file,
      patch: { style: { iconScale: 1.45 } },
      expectedRevision: before.revision,
      summary: '调整图标倍率',
    });

    expect(updated.style.iconScale).toBe(1.45);
    expect(updated.revision).toBe(computeRevision(readFileSync(file, 'utf8')));
    expect(updated.summary).toBe('调整图标倍率');

    const raw = readFileSync(file, 'utf8');
    expect(raw).toContain('iconScale: 1.45');
    expect(raw).toContain('# keep-comment');
    expect(parseResumeMarkdown(raw).frontmatter.style.iconScale).toBe(1.45);
    expect(raw.slice(raw.indexOf('# 张启航'))).toBe(
      before.rawMarkdown.slice(before.rawMarkdown.indexOf('# 张启航')),
    );
  });

  it('lists, creates from job templates, and duplicates workspace resumes', async () => {
    const { dir, file } = createResumeFixture();
    writeFileSync(join(dir, 'README.md'), '# Workspace docs\n', 'utf8');
    writeFileSync(join(dir, '.draft.md'), '# Hidden\n', 'utf8');
    writeFileSync(
      join(dir, 'other.md'),
      '---\ntemplate: classic-cn\n---\n\n# Other Resume\n',
      'utf8',
    );
    const handlers = createMcpToolHandlers({
      cwd: dir,
      defaultFilePath: file,
    });

    const listed = await handlers.list_resumes({});
    expect(listed.dir).toBe(dir);
    expect(listed.activeFileName).toBe('resume.md');
    expect(listed.resumes.map((resume) => resume.fileName)).toEqual(
      expect.arrayContaining(['resume.md', 'other.md']),
    );
    expect(listed.resumes.map((resume) => resume.fileName)).not.toContain(
      'README.md',
    );
    expect(listed.resumes.map((resume) => resume.fileName)).not.toContain(
      '.draft.md',
    );
    expect(
      listed.resumes.find((resume) => resume.fileName === 'resume.md'),
    ).toMatchObject({ active: true });

    const created = await handlers.create_resume_from_template({
      templateId: 'backend-java-go',
    });
    expect(created).toMatchObject({
      fileName: 'resume-2.md',
      templateId: 'backend-java-go',
    });
    expect(created.path).toBe(join(dir, 'resume-2.md'));
    expect(created.revision).toBe(
      computeRevision(readFileSync(created.path, 'utf8')),
    );
    expect(readFileSync(created.path, 'utf8')).toBe(
      getResumeTemplate('backend-java-go').markdown,
    );
    expect(parseResumeMarkdown(readFileSync(created.path, 'utf8')).frontmatter.template)
      .toBe('classic-cn');

    const named = await handlers.create_resume_from_template({
      dir,
      name: 'frontend',
      templateId: 'frontend-mobile',
    });
    expect(named.fileName).toBe('frontend.md');
    expect(named.templateId).toBe('frontend-mobile');

    const duplicate = await handlers.duplicate_resume({
      path: named.path,
      newName: 'frontend-jd',
    });
    expect(duplicate).toMatchObject({
      fileName: 'frontend-jd.md',
      revision: named.revision,
      title: named.title,
    });
    expect(duplicate.path).toBe(join(dir, 'frontend-jd.md'));
    expect(readFileSync(duplicate.path, 'utf8')).toBe(
      readFileSync(named.path, 'utf8'),
    );

    await expect(
      handlers.duplicate_resume({
        path: named.path,
        newName: '../escape',
      }),
    ).rejects.toThrow();
  });
});

describe('AgentCV MCP server protocol surface', () => {
  it('registers the exact 13 tools and resume://current resource', async () => {
    const { dir, file, initial } = createResumeFixture();
    const fakeExporter = createFakeExporter();
    const server = createAgentCvMcpServer({
      defaultFilePath: file,
      exporter: fakeExporter,
    });
    const client = new Client({ name: 'agentcv-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const listed = await client.listTools();
      expect(listed.tools.map((tool) => tool.name).sort()).toEqual(
        [
          'add_section',
          'create_resume_from_template',
          'delete_section',
          'duplicate_resume',
          'export_resume',
          'fit_one_page',
          'list_resumes',
          'list_templates',
          'patch_section',
          'read_resume',
          'reorder_sections',
          'search_icons',
          'update_style',
        ].sort(),
      );
      expect([...MCP_TOOL_NAMES].sort()).toEqual(
        listed.tools.map((tool) => tool.name).sort(),
      );
      for (const tool of listed.tools) {
        expect(tool.inputSchema.type).toBe('object');
      }

      const patchTool = listed.tools.find(
        (tool) => tool.name === 'patch_section',
      );
      expect(patchTool?.inputSchema.properties).toHaveProperty('sectionId');
      expect(patchTool?.inputSchema.properties).toHaveProperty('markdown');
      expect(patchTool?.inputSchema.properties).toHaveProperty(
        'expectedRevision',
      );
      expect(patchTool?.inputSchema.properties).toHaveProperty('path');
      expect(patchTool?.inputSchema.required).toEqual(
        expect.arrayContaining(['sectionId', 'markdown', 'expectedRevision']),
      );
      expect(patchTool?.inputSchema.required).not.toContain('path');

      const readResult = await client.callTool({
        name: 'read_resume',
        arguments: {},
      });
      const readPayload = JSON.parse(
        (readResult.content as Array<{ type: string; text: string }>)[0]!.text,
      ) as { path: string; revision: string };
      expect(readPayload.path).toBe(file);
      expect(readPayload.revision).toBe(computeRevision(initial));

      const resource = await client.readResource({ uri: 'resume://current' });
      expect(resource.contents[0]?.mimeType).toBe('text/markdown');
      expect(
        'text' in resource.contents[0]! &&
          resource.contents[0].text,
      ).toBe(initial);

      const patched = await client.callTool({
        name: 'patch_section',
        arguments: {
          sectionId: 'sec-教育背景',
          markdown: '- 通过协议修改',
          expectedRevision: readPayload.revision,
          summary: 'MCP 协议修改教育背景',
        },
      });
      expect(patched.isError).not.toBe(true);
      const patchedPayload = JSON.parse(
        (patched.content as Array<{ type: string; text: string }>)[0]!.text,
      ) as { revision: string };
      const diskAfterPatch = readFileSync(file, 'utf8');

      await expect(
        handlersGuardConflict(fakeExporter, file, readPayload.revision),
      ).resolves.toMatchObject({ isError: true });
      expect(readFileSync(file, 'utf8')).toBe(diskAfterPatch);

      const conflict = await client.callTool({
        name: 'patch_section',
        arguments: {
          sectionId: 'sec-教育背景',
          markdown: '- 过期覆盖',
          expectedRevision: readPayload.revision,
        },
      });
      expect(conflict.isError).toBe(true);
      const conflictPayload = JSON.parse(
        (conflict.content as Array<{ type: string; text: string }>)[0]!.text,
      ) as Record<string, unknown>;
      expect(conflictPayload).toMatchObject({
        statusCode: 409,
        currentRevision: patchedPayload.revision,
        currentContent: diskAfterPatch,
        latestSummary: 'MCP 协议修改教育背景',
      });
      expect(readFileSync(file, 'utf8')).toBe(diskAfterPatch);
    } finally {
      await client.close().catch(() => undefined);
      await server.close().catch(() => undefined);
    }
  });
});

async function handlersGuardConflict(
  exporter: ReturnType<typeof createFakeExporter>,
  file: string,
  staleRevision: string,
): Promise<unknown> {
  const handlers = createMcpToolHandlers({
    defaultFilePath: file,
    exporter,
  });
  try {
    await handlers.patch_section({
      sectionId: 'sec-教育背景',
      markdown: '- 直接调用过期覆盖',
      expectedRevision: staleRevision,
    });
    return { isError: false };
  } catch (error) {
    expect(error).toBeInstanceOf(RevisionConflictError);
    return { isError: true };
  }
}
