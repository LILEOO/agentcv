import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  RevisionConflictError,
  WorkspaceService,
  type ExporterAdapter,
} from '@agentcv/cli';
import { createDesktopAwareExporter } from './desktop-exporter-bridge.js';
import {
  createMcpToolHandlers,
  createPathResolver,
  mcpToolDescriptions,
  mcpToolInputSchemas,
  type McpToolDependencies,
} from './tools.js';

export interface McpServerOptions extends McpToolDependencies {
  defaultFilePath?: string;
  exporter?: Partial<ExporterAdapter>;
  cwd?: string;
}

function successResult(value: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(value, null, 2),
      },
    ],
  };
}

function errorResult(error: unknown) {
  if (error instanceof RevisionConflictError) {
    return {
      isError: true,
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              error: 'Revision conflict',
              statusCode: 409,
              currentRevision: error.currentRevision,
              currentContent: error.currentContent,
              latestSummary: error.latestSummary,
              message: error.message,
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  const statusCode =
    typeof (error as { statusCode?: unknown } | null)?.statusCode === 'number'
      ? (error as { statusCode: number }).statusCode
      : undefined;
  return {
    isError: true,
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(
          {
            error: error instanceof Error ? error.message : String(error),
            ...(statusCode !== undefined ? { statusCode } : {}),
          },
          null,
          2,
        ),
      },
    ],
  };
}

async function runTool<T>(handler: () => Promise<T>) {
  try {
    return successResult(await handler());
  } catch (error) {
    return errorResult(error);
  }
}

export function createAgentCvMcpServer(
  options: McpServerOptions = {},
): McpServer {
  const server = new McpServer(
    { name: 'agentcv', version: '0.1.0' },
    {
      instructions:
        'List or create resumes from job templates, read the active resume before editing, preserve untouched sections with patch_section, duplicate for JD tailoring, search icons before inserting icon:<slug>, fit to target pages, then export.',
    },
  );
  const handlers = createMcpToolHandlers(options);

  server.registerTool(
    'read_resume',
    {
      title: 'Read resume',
      description: mcpToolDescriptions.read_resume,
      inputSchema: mcpToolInputSchemas.read_resume.shape,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.read_resume(args)),
  );

  server.registerTool(
    'patch_section',
    {
      title: 'Patch section',
      description: mcpToolDescriptions.patch_section,
      inputSchema: mcpToolInputSchemas.patch_section.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.patch_section(args)),
  );

  server.registerTool(
    'add_section',
    {
      title: 'Add section',
      description: mcpToolDescriptions.add_section,
      inputSchema: mcpToolInputSchemas.add_section.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.add_section(args)),
  );

  server.registerTool(
    'delete_section',
    {
      title: 'Delete section',
      description: mcpToolDescriptions.delete_section,
      inputSchema: mcpToolInputSchemas.delete_section.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.delete_section(args)),
  );

  server.registerTool(
    'reorder_sections',
    {
      title: 'Reorder sections',
      description: mcpToolDescriptions.reorder_sections,
      inputSchema: mcpToolInputSchemas.reorder_sections.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.reorder_sections(args)),
  );

  server.registerTool(
    'update_style',
    {
      title: 'Update style',
      description: mcpToolDescriptions.update_style,
      inputSchema: mcpToolInputSchemas.update_style.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.update_style(args)),
  );

  server.registerTool(
    'search_icons',
    {
      title: 'Search icons',
      description: mcpToolDescriptions.search_icons,
      inputSchema: mcpToolInputSchemas.search_icons.shape,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.search_icons(args)),
  );

  server.registerTool(
    'fit_one_page',
    {
      title: 'Fit one page',
      description: mcpToolDescriptions.fit_one_page,
      inputSchema: mcpToolInputSchemas.fit_one_page.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.fit_one_page(args)),
  );

  server.registerTool(
    'export_resume',
    {
      title: 'Export resume',
      description: mcpToolDescriptions.export_resume,
      inputSchema: mcpToolInputSchemas.export_resume.shape,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.export_resume(args)),
  );

  server.registerTool(
    'list_templates',
    {
      title: 'List templates',
      description: mcpToolDescriptions.list_templates,
      inputSchema: mcpToolInputSchemas.list_templates.shape,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.list_templates(args)),
  );

  server.registerTool(
    'list_resumes',
    {
      title: 'List resumes',
      description: mcpToolDescriptions.list_resumes,
      inputSchema: mcpToolInputSchemas.list_resumes.shape,
      annotations: {
        readOnlyHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.list_resumes(args)),
  );

  server.registerTool(
    'create_resume_from_template',
    {
      title: 'Create resume from template',
      description: mcpToolDescriptions.create_resume_from_template,
      inputSchema: mcpToolInputSchemas.create_resume_from_template.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) =>
      runTool(() => handlers.create_resume_from_template(args)),
  );

  server.registerTool(
    'duplicate_resume',
    {
      title: 'Duplicate resume',
      description: mcpToolDescriptions.duplicate_resume,
      inputSchema: mcpToolInputSchemas.duplicate_resume.shape,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (args) => runTool(() => handlers.duplicate_resume(args)),
  );

  const resolvePath = createPathResolver(
    options.defaultFilePath,
    options.cwd,
    {
      homeDir: options.homeDir,
      readRuntime: options.readRuntime,
    },
  );
  server.registerResource(
    'resume-current',
    'resume://current',
    {
      title: 'Current Resume',
      description: 'Current resume file as raw Markdown.',
      mimeType: 'text/markdown',
    },
    async (uri) => {
      const workspace = new WorkspaceService(resolvePath());
      const doc = await workspace.read();
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/markdown',
            text: doc.content,
          },
        ],
      };
    },
  );

  return server;
}

export async function startMcpStdioServer(
  options: McpServerOptions = {},
): Promise<{ server: McpServer; transport: StdioServerTransport }> {
  const exporter =
    options.exporter ??
    createDesktopAwareExporter({
      homeDir: options.homeDir,
    });
  const server = createAgentCvMcpServer({
    ...options,
    exporter,
  });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return { server, transport };
}

export const startAgentCvMcpServer = startMcpStdioServer;
export const runMcpStdioServer = startMcpStdioServer;
