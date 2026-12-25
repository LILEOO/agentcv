import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import {
  basename,
  dirname,
  extname,
  join,
  resolve,
} from 'node:path';
import { z } from 'zod';
import {
  addSection,
  computeRevision,
  deleteSection,
  parseResumeMarkdown,
  patchSection,
  reorderSections,
  updateFrontmatter,
  type ResumeFrontmatterPatch,
} from '@agentcv/core';
import type {
  ExportResumePdfResult,
  ExportResumePngResult,
  FitResumeOnePageResult,
} from '@agentcv/exporter';
import type { IconEntry } from '@agentcv/icons';
import {
  RESUME_TEMPLATES,
  STYLE_SKINS,
  getResumeTemplate,
} from '@agentcv/templates';
import {
  WorkspaceService,
  createResumeFile,
  duplicateResumeFile,
  getGlobalDefaultWorkspaceDir,
  isProcessAlive,
  isTopLevelMarkdownInDir,
  listWorkspaceResumes,
  readActiveWorkspacePointer,
  readDesktopRuntime,
  resolveExporterAdapter,
  type ExporterAdapter,
  type JournalEntry,
  type ResumeSummary,
} from '@agentcv/cli';

export const MCP_TOOL_NAMES = [
  'read_resume',
  'patch_section',
  'add_section',
  'delete_section',
  'reorder_sections',
  'update_style',
  'search_icons',
  'fit_one_page',
  'export_resume',
  'list_templates',
  'list_resumes',
  'create_resume_from_template',
  'duplicate_resume',
] as const;

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

const pathField = z.string().min(1).optional();
const summaryField = z.string().optional();
const expectedRevisionField = z.string().min(1);

const overlayPatchSchema = z
  .object({
    src: z.string(),
    shape: z.enum(['rect', 'rounded', 'circle', 'strip']),
    x: z.number(),
    y: z.number(),
    width: z.number(),
    height: z.number(),
    visible: z.boolean(),
  })
  .partial()
  .passthrough();

const stylePatchSchema = z
  .object({
    themeColor: z.string(),
    textColor: z.string(),
    fontFamily: z.string(),
    fontSize: z.number(),
    lineHeight: z.number(),
    marginX: z.number(),
    marginY: z.number(),
    sectionGap: z.number(),
    justify: z.boolean(),
    targetPages: z.number(),
    iconScale: z.number().min(0.85).max(1.8),
    customCss: z.string(),
  })
  .partial()
  .passthrough();

const frontmatterPatchSchema = z
  .object({
    schemaVersion: z.number(),
    template: z.string(),
    style: stylePatchSchema,
    avatar: overlayPatchSchema,
    schoolBadge: overlayPatchSchema,
  })
  .partial()
  .passthrough();

export const mcpToolInputSchemas = {
  read_resume: z.object({
    path: pathField,
  }),
  patch_section: z.object({
    path: pathField,
    sectionId: z.string().min(1),
    markdown: z.string(),
    expectedRevision: expectedRevisionField,
    summary: summaryField,
  }),
  add_section: z.object({
    path: pathField,
    title: z.string().min(1),
    markdown: z.string(),
    afterSectionId: z.string().min(1).optional(),
    expectedRevision: expectedRevisionField,
    summary: summaryField,
  }),
  delete_section: z.object({
    path: pathField,
    sectionId: z.string().min(1),
    expectedRevision: expectedRevisionField,
    summary: summaryField,
  }),
  reorder_sections: z.object({
    path: pathField,
    sectionIds: z.array(z.string().min(1)).min(1),
    expectedRevision: expectedRevisionField,
    summary: summaryField,
  }),
  update_style: z.object({
    path: pathField,
    patch: frontmatterPatchSchema,
    expectedRevision: expectedRevisionField,
    summary: summaryField,
  }),
  search_icons: z.object({
    path: pathField,
    query: z.string(),
    category: z.enum(['tech-brand', 'contact-ui', 'custom']).optional(),
    limit: z.number().int().positive().optional(),
  }),
  fit_one_page: z.object({
    path: pathField,
    targetPages: z.number().int().positive().optional(),
    apply: z.boolean().optional(),
  }),
  export_resume: z.object({
    path: pathField,
    format: z.enum(['pdf', 'png']),
    outputPath: z.string().min(1).optional(),
  }),
  list_templates: z.object({}),
  list_resumes: z.object({
    dir: z.string().min(1).optional(),
  }),
  create_resume_from_template: z.object({
    dir: z.string().min(1).optional(),
    name: z.string().min(1).optional(),
    templateId: z.string().min(1).optional(),
  }),
  duplicate_resume: z.object({
    path: pathField,
    newName: z.string().min(1).optional(),
  }),
} as const;

export type McpToolInputs = {
  [K in keyof typeof mcpToolInputSchemas]: z.infer<
    (typeof mcpToolInputSchemas)[K]
  >;
};

export const mcpToolDescriptions: Record<McpToolName, string> = {
  read_resume:
    'Read the current resume Markdown, revision, frontmatter, sections, and diagnostics.',
  patch_section:
    'Replace one section body via span-tracked splicing while preserving untouched sections byte-for-byte.',
  add_section:
    'Add a new section at the end or after a specific section, returning the new section id.',
  delete_section:
    'Delete one non-header section and create a restorable history snapshot.',
  reorder_sections:
    'Reorder every non-header section using the exact requested sectionIds array.',
  update_style:
    'Patch frontmatter template, style tokens, or avatar/schoolBadge properties with comment preservation.',
  search_icons:
    'Search built-in and local custom icons by Chinese/English name or alias before inserting icon:<slug>.',
  fit_one_page:
    'Measure real A4 layout and solve explicit style values; set apply:true to write them back.',
  export_resume:
    'Export a vector PDF or high-resolution PNG to outputPath (or next to the resume).',
  list_templates:
    'List the 10 job-template blueprints and 6 decoupled visual CSS skins with their IDs and metadata.',
  list_resumes:
    'List resume Markdown files in the workspace directory, including title, job skin, active state, and timestamps.',
  create_resume_from_template:
    'Create a new resume Markdown file from any of the 10 job-template blueprints without overwriting existing files.',
  duplicate_resume:
    'Duplicate a resume in its own workspace directory for JD-specific tailoring without overwriting existing files.',
};

export interface RuntimePointerLike {
  pid: number;
  activeFilePath: string;
  workspaceDir: string;
}

export interface PathResolverOptions {
  homeDir?: string;
  readRuntime?: () => RuntimePointerLike | null;
}

export interface McpToolDependencies {
  defaultFilePath?: string;
  exporter?: Partial<ExporterAdapter>;
  cwd?: string;
  homeDir?: string;
  readRuntime?: () => RuntimePointerLike | null;
}

export interface IconSearchResult {
  slug: string;
  name: string;
  aliases: string[];
  category: IconEntry['category'];
  source: IconEntry['source'];
  format: IconEntry['format'];
  brandHex?: string;
  usage: string;
}

function summarizeIcon(icon: IconEntry): IconSearchResult {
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

function normalizedOptional(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createPathResolver(
  defaultFilePath?: string,
  cwd?: string,
  options: PathResolverOptions = {},
): (toolPath?: string) => string {
  return (toolPath?: string): string => {
    const baseCwd = cwd ? resolve(cwd) : process.cwd();
    const explicitToolPath = normalizedOptional(toolPath);
    if (explicitToolPath) {
      return resolve(baseCwd, explicitToolPath);
    }

    const pinnedDefaultPath = normalizedOptional(defaultFilePath);
    if (pinnedDefaultPath) {
      return resolve(baseCwd, pinnedDefaultPath);
    }

    const pinnedEnvPath = normalizedOptional(process.env.AGENTCV_FILE);
    if (pinnedEnvPath) {
      return resolve(baseCwd, pinnedEnvPath);
    }

    const runtime = options.readRuntime
      ? options.readRuntime()
      : readDesktopRuntime(options.homeDir);
    if (
      runtime &&
      isProcessAlive(runtime.pid) &&
      typeof runtime.activeFilePath === 'string' &&
      typeof runtime.workspaceDir === 'string' &&
      isTopLevelMarkdownInDir(runtime.workspaceDir, runtime.activeFilePath)
    ) {
      return resolve(runtime.activeFilePath);
    }

    const pointer = readActiveWorkspacePointer(options.homeDir);
    if (pointer && existsSync(pointer.activeFilePath)) {
      return resolve(pointer.activeFilePath);
    }

    const globalDefault = join(
      getGlobalDefaultWorkspaceDir(options.homeDir),
      'resume.md',
    );
    if (existsSync(globalDefault)) {
      return globalDefault;
    }

    return resolve(baseCwd, 'resume.md');
  };
}

function writeBufferIfMissing(outputPath: string, buffer: Buffer): void {
  if (existsSync(outputPath)) return;
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, buffer);
}

export interface McpToolHandlers {
  read_resume(args?: McpToolInputs['read_resume']): Promise<{
    path: string;
    revision: string;
    frontmatter: ReturnType<typeof parseResumeMarkdown>['frontmatter'];
    sections: ReturnType<typeof parseResumeMarkdown>['sections'];
    rawMarkdown: string;
    diagnostics: ReturnType<typeof parseResumeMarkdown>['diagnostics'];
    historyCount: number;
  }>;
  patch_section(args: McpToolInputs['patch_section']): Promise<{
    path: string;
    revision: string;
    previousRevision: string;
    snapshotId: string | null;
    sectionId: string;
    diffSummary: string;
    summary: string;
    journalEntry: JournalEntry;
  }>;
  add_section(args: McpToolInputs['add_section']): Promise<{
    path: string;
    revision: string;
    previousRevision: string;
    snapshotId: string | null;
    sectionId: string;
    summary: string;
    journalEntry: JournalEntry;
  }>;
  delete_section(args: McpToolInputs['delete_section']): Promise<{
    path: string;
    revision: string;
    previousRevision: string;
    snapshotId: string | null;
    sectionId: string;
    summary: string;
    journalEntry: JournalEntry;
  }>;
  reorder_sections(args: McpToolInputs['reorder_sections']): Promise<{
    path: string;
    revision: string;
    previousRevision: string;
    snapshotId: string | null;
    sectionIds: string[];
    summary: string;
    journalEntry: JournalEntry;
  }>;
  update_style(args: McpToolInputs['update_style']): Promise<{
    path: string;
    revision: string;
    previousRevision: string;
    snapshotId: string | null;
    template: string;
    style: ReturnType<typeof parseResumeMarkdown>['frontmatter']['style'];
    summary: string;
    journalEntry: JournalEntry;
  }>;
  search_icons(args: McpToolInputs['search_icons']): Promise<{
    query: string;
    category: IconEntry['category'] | null;
    count: number;
    icons: IconSearchResult[];
  }>;
  fit_one_page(
    args?: McpToolInputs['fit_one_page'],
  ): Promise<
    FitResumeOnePageResult & {
      path: string;
      applied: boolean;
      revision: string;
      snapshotId: string | null;
      journalEntry?: JournalEntry;
    }
  >;
  export_resume(args: McpToolInputs['export_resume']): Promise<{
    path: string;
    format: 'pdf' | 'png';
    outputPath: string;
    byteLength: number;
    pageCount?: number;
    width?: number;
    height?: number;
  }>;
  list_templates(args?: McpToolInputs['list_templates']): Promise<{
    templates: Array<{
      id: string;
      name: string;
      roleTitle: string;
      category: string;
      categoryLabel: string;
      skinId: string;
      themeColor: string;
      description: string;
      tags: string[];
    }>;
    skins: Array<{
      id: string;
      name: string;
      description: string;
      tags: string[];
      defaultThemeColor: string;
    }>;
  }>;
  list_resumes(args?: McpToolInputs['list_resumes']): Promise<{
    dir: string;
    activeFileName: string | null;
    resumes: ResumeSummary[];
  }>;
  create_resume_from_template(
    args?: McpToolInputs['create_resume_from_template'],
  ): Promise<{
    path: string;
    fileName: string;
    revision: string;
    templateId: string;
    title: string;
  }>;
  duplicate_resume(
    args?: McpToolInputs['duplicate_resume'],
  ): Promise<{
    path: string;
    fileName: string;
    revision: string;
    title: string;
  }>;
}

export function createMcpToolHandlers(
  deps: McpToolDependencies = {},
): McpToolHandlers {
  const resolvePath = createPathResolver(deps.defaultFilePath, deps.cwd, {
    homeDir: deps.homeDir,
    readRuntime: deps.readRuntime,
  });
  const exporter = resolveExporterAdapter(deps.exporter);
  const baseCwd = deps.cwd ? resolve(deps.cwd) : process.cwd();

  return {
    async read_resume(rawArgs = {}) {
      const input = mcpToolInputSchemas.read_resume.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      return {
        path: doc.path,
        revision: doc.revision,
        frontmatter: doc.parsed.frontmatter,
        sections: doc.parsed.sections,
        rawMarkdown: doc.content,
        diagnostics: doc.parsed.diagnostics,
        historyCount: doc.historyCount,
      };
    },

    async patch_section(rawArgs) {
      const input = mcpToolInputSchemas.patch_section.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const patched = patchSection(
        doc.content,
        input.sectionId,
        input.markdown,
      );
      const write = await workspace.writeAtomic({
        content: patched.content,
        expectedRevision: input.expectedRevision,
        source: 'agent',
        summary: input.summary ?? patched.diffSummary,
        sectionId: input.sectionId,
      });
      return {
        path: filePath,
        revision: write.revision,
        previousRevision: write.journalEntry.previousRevision,
        snapshotId: write.snapshotId,
        sectionId: input.sectionId,
        diffSummary: patched.diffSummary,
        summary: write.journalEntry.summary,
        journalEntry: write.journalEntry,
      };
    },

    async add_section(rawArgs) {
      const input = mcpToolInputSchemas.add_section.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const added = addSection(doc.content, {
        title: input.title,
        markdown: input.markdown,
        afterSectionId: input.afterSectionId,
      });
      const write = await workspace.writeAtomic({
        content: added.content,
        expectedRevision: input.expectedRevision,
        source: 'agent',
        summary: input.summary ?? `Added section "${input.title}"`,
        sectionId: added.sectionId,
      });
      return {
        path: filePath,
        revision: write.revision,
        previousRevision: write.journalEntry.previousRevision,
        snapshotId: write.snapshotId,
        sectionId: added.sectionId,
        summary: write.journalEntry.summary,
        journalEntry: write.journalEntry,
      };
    },

    async delete_section(rawArgs) {
      const input = mcpToolInputSchemas.delete_section.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const deleted = deleteSection(doc.content, input.sectionId);
      const write = await workspace.writeAtomic({
        content: deleted.content,
        expectedRevision: input.expectedRevision,
        source: 'agent',
        summary: input.summary ?? `Deleted section "${input.sectionId}"`,
        sectionId: input.sectionId,
      });
      return {
        path: filePath,
        revision: write.revision,
        previousRevision: write.journalEntry.previousRevision,
        snapshotId: write.snapshotId,
        sectionId: input.sectionId,
        summary: write.journalEntry.summary,
        journalEntry: write.journalEntry,
      };
    },

    async reorder_sections(rawArgs) {
      const input = mcpToolInputSchemas.reorder_sections.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const reordered = reorderSections(doc.content, input.sectionIds);
      const write = await workspace.writeAtomic({
        content: reordered.content,
        expectedRevision: input.expectedRevision,
        source: 'agent',
        summary: input.summary ?? 'Reordered resume sections',
      });
      return {
        path: filePath,
        revision: write.revision,
        previousRevision: write.journalEntry.previousRevision,
        snapshotId: write.snapshotId,
        sectionIds: input.sectionIds,
        summary: write.journalEntry.summary,
        journalEntry: write.journalEntry,
      };
    },

    async update_style(rawArgs) {
      const input = mcpToolInputSchemas.update_style.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const updated = updateFrontmatter(
        doc.content,
        input.patch as ResumeFrontmatterPatch,
      );
      const write = await workspace.writeAtomic({
        content: updated,
        expectedRevision: input.expectedRevision,
        source: 'agent',
        summary: input.summary ?? 'Updated resume style',
      });
      const parsed = parseResumeMarkdown(updated);
      return {
        path: filePath,
        revision: write.revision,
        previousRevision: write.journalEntry.previousRevision,
        snapshotId: write.snapshotId,
        template: parsed.frontmatter.template,
        style: parsed.frontmatter.style,
        summary: write.journalEntry.summary,
        journalEntry: write.journalEntry,
      };
    },

    async search_icons(rawArgs) {
      const input = mcpToolInputSchemas.search_icons.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const registry = await workspace.loadIconRegistry();
      const icons = registry.search(input.query, {
        category: input.category,
        limit: input.limit ?? 20,
      });
      return {
        query: input.query,
        category: input.category ?? null,
        count: icons.length,
        icons: icons.map(summarizeIcon),
      };
    },

    async fit_one_page(rawArgs = {}) {
      const input = mcpToolInputSchemas.fit_one_page.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const icons = await workspace.loadIconRegistry();
      const fit = await exporter.fitResumeOnePage(doc.content, {
        icons,
        baseDir: dirname(filePath),
        ...(input.targetPages !== undefined
          ? { targetPages: input.targetPages }
          : {}),
      });

      if (input.apply === true) {
        const write = await workspace.writeAtomic({
          content: fit.updatedMarkdown,
          expectedRevision: doc.revision,
          source: 'agent',
          summary: '智能一页',
        });
        return {
          ...fit,
          path: filePath,
          applied: true,
          revision: write.revision,
          snapshotId: write.snapshotId,
          journalEntry: write.journalEntry,
        };
      }

      return {
        ...fit,
        path: filePath,
        applied: false,
        revision: doc.revision,
        snapshotId: null,
      };
    },

    async export_resume(rawArgs) {
      const input = mcpToolInputSchemas.export_resume.parse(rawArgs);
      const filePath = resolvePath(input.path);
      const workspace = new WorkspaceService(filePath);
      const doc = await workspace.read();
      const icons = await workspace.loadIconRegistry();
      const baseDir = dirname(filePath);
      const defaultStem = basename(filePath, extname(filePath)) || 'resume';
      const outputPath = input.outputPath
        ? resolve(baseCwd, input.outputPath)
        : join(baseDir, `${defaultStem}.${input.format}`);

      if (input.format === 'pdf') {
        const result: ExportResumePdfResult =
          await exporter.exportResumePdf(doc.parsed, {
            icons,
            baseDir,
            outputPath,
          });
        writeBufferIfMissing(outputPath, result.buffer);
        return {
          path: filePath,
          format: 'pdf',
          outputPath,
          byteLength: result.byteLength ?? result.buffer.length,
          pageCount: result.pageCount,
        };
      }

      const result: ExportResumePngResult = await exporter.exportResumePng(
        doc.parsed,
        {
          icons,
          baseDir,
          outputPath,
        },
      );
      writeBufferIfMissing(outputPath, result.buffer);
      return {
        path: filePath,
        format: 'png',
        outputPath,
        byteLength: result.buffer.length,
        width: result.width,
        height: result.height,
      };
    },

    async list_templates(rawArgs = {}) {
      mcpToolInputSchemas.list_templates.parse(rawArgs);
      return {
        templates: RESUME_TEMPLATES.map((template) => ({
          id: template.id,
          name: template.name,
          roleTitle: template.roleTitle,
          category: template.category,
          categoryLabel: template.categoryLabel,
          skinId: template.skinId,
          themeColor: template.themeColor,
          description: template.description,
          tags: [...template.tags],
        })),
        skins: STYLE_SKINS.map((skin) => ({
          id: skin.id,
          name: skin.name,
          description: skin.description,
          tags: [...skin.tags],
          defaultThemeColor: skin.defaultThemeColor,
        })),
      };
    },

    async list_resumes(rawArgs = {}) {
      const input = mcpToolInputSchemas.list_resumes.parse(rawArgs);
      const defaultFilePath = resolvePath();
      const defaultDirectory = dirname(defaultFilePath);
      const directory = input.dir
        ? resolve(baseCwd, input.dir)
        : defaultDirectory;
      const usesDefaultDirectory =
        resolve(directory) === resolve(defaultDirectory);
      const resumes = listWorkspaceResumes(
        directory,
        usesDefaultDirectory ? defaultFilePath : undefined,
      );
      return {
        dir: directory,
        activeFileName: usesDefaultDirectory
          ? basename(defaultFilePath)
          : null,
        resumes,
      };
    },

    async create_resume_from_template(rawArgs = {}) {
      const input = mcpToolInputSchemas.create_resume_from_template.parse(
        rawArgs,
      );
      const directory = input.dir
        ? resolve(baseCwd, input.dir)
        : dirname(resolvePath());
      const template = getResumeTemplate(input.templateId ?? 'agent-dev');
      const resume = createResumeFile({
        workspaceRoot: directory,
        templateId: template.id,
        ...(input.name !== undefined ? { name: input.name } : {}),
      });
      return {
        path: resume.path,
        fileName: resume.fileName,
        revision: computeRevision(resume.content),
        templateId: template.id,
        title: resume.title,
      };
    },

    async duplicate_resume(rawArgs = {}) {
      const input = mcpToolInputSchemas.duplicate_resume.parse(rawArgs);
      const sourcePath = resolvePath(input.path);
      const resume = duplicateResumeFile({
        workspaceRoot: dirname(sourcePath),
        sourceFileName: basename(sourcePath),
        ...(input.newName !== undefined
          ? { newName: input.newName }
          : {}),
      });
      return {
        path: resume.path,
        fileName: resume.fileName,
        revision: computeRevision(resume.content),
        title: resume.title,
      };
    },
  };
}
