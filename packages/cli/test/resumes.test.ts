import { afterEach, describe, expect, it } from 'vitest';
import type http from 'node:http';
import { Readable } from 'node:stream';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { computeRevision, parseResumeMarkdown } from '@agentcv/core';
import { getResumeTemplate } from '@agentcv/templates';
import {
  createDevServerRuntime,
  createResumeFile,
  duplicateResumeFile,
  isIgnoredWorkspaceMarkdown,
  listWorkspaceResumes,
  renameResumeFile,
  sanitizeResumeFilename,
  trashResumeFile,
  type DevServerBroadcast,
  type DevServerRuntime,
} from '../src/index.js';
import { WorkspaceService } from '../src/workspace.js';

const tempDirs: string[] = [];

function createTempDir(prefix = 'agentcv-resumes-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeResumeFile(
  dir: string,
  fileName: string,
  title: string,
  template = 'agent-engineer',
): string {
  const file = join(dir, fileName);
  writeFileSync(
    file,
    [
      '---',
      'schemaVersion: 1',
      `template: ${template}`,
      '---',
      '',
      `# ${title}`,
      '',
      '## 教育背景',
      '',
      `- ${fileName} 内容`,
      '',
    ].join('\n'),
    'utf8',
  );
  return file;
}

interface TestResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer;
  json<T>(): T;
}

function createResponseSink(): {
  res: http.ServerResponse;
  snapshot: () => TestResponse;
} {
  let statusCode = 200;
  let headersSent = false;
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];

  const res = {
    get headersSent() {
      return headersSent;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name.toLowerCase()] = Array.isArray(value)
        ? value.join(', ')
        : String(value);
      return res;
    },
    writeHead(
      status: number,
      responseHeaders?: Record<string, string | number | readonly string[]>,
    ) {
      statusCode = status;
      if (responseHeaders) {
        for (const [name, value] of Object.entries(responseHeaders)) {
          headers[name.toLowerCase()] = Array.isArray(value)
            ? value.join(', ')
            : String(value);
        }
      }
      headersSent = true;
      return res;
    },
    end(chunk?: string | Buffer | Uint8Array) {
      if (typeof chunk === 'string') {
        chunks.push(Buffer.from(chunk));
      } else if (chunk !== undefined) {
        chunks.push(Buffer.from(chunk));
      }
      headersSent = true;
      return res;
    },
  } as unknown as http.ServerResponse;

  return {
    res,
    snapshot: () => ({
      statusCode,
      headers: { ...headers },
      body: Buffer.concat(chunks),
      json<T>() {
        return JSON.parse(Buffer.concat(chunks).toString('utf8')) as T;
      },
    }),
  };
}

async function request(
  runtime: DevServerRuntime,
  method: string,
  url: string,
  body?: unknown,
): Promise<TestResponse> {
  const stream = new Readable({ read() {} });
  if (body !== undefined) {
    stream.push(Buffer.from(JSON.stringify(body), 'utf8'));
  }
  stream.push(null);

  const req = Object.assign(stream, {
    method,
    url,
    headers: {},
  }) as unknown as http.IncomingMessage;
  const { res, snapshot } = createResponseSink();
  await runtime.handleRequest(req, res);
  return snapshot();
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('workspace resume manager', () => {
  it('lists top-level resumes, ignores workspace docs, parses titles, and sorts newest first', () => {
    const dir = createTempDir();
    const oldFile = writeResumeFile(
      dir,
      'zeta.md',
      '!c[教育](#c8433d)背景',
      'classic-cn',
    );
    const newestFile = join(dir, 'resume.md');
    const newestContent = [
      '---',
      'template: agent-engineer',
      '---',
      '',
      '# !c[王小明](#c8433d) icon:github **Agent 工程师**',
      '',
      '## 教育背景',
      '',
      '- 最新简历',
      '',
    ].join('\n');
    writeFileSync(newestFile, newestContent, 'utf8');
    const fallbackFile = join(dir, 'fallback.md');
    writeFileSync(fallbackFile, 'No heading here\n', 'utf8');
    writeFileSync(join(dir, 'README.md'), 'workspace readme\n', 'utf8');
    writeFileSync(join(dir, 'Agents.MD'), 'agent instructions\n', 'utf8');
    writeFileSync(join(dir, '.draft.md'), 'hidden draft\n', 'utf8');
    mkdirSync(join(dir, 'nested'));
    writeFileSync(join(dir, 'nested', 'nested.md'), '# Nested\n', 'utf8');

    const oldTime = new Date('2026-01-01T00:00:00.000Z');
    const middleTime = new Date('2026-02-01T00:00:00.000Z');
    const newestTime = new Date('2026-03-01T00:00:00.000Z');
    utimesSync(oldFile, oldTime, oldTime);
    utimesSync(fallbackFile, middleTime, middleTime);
    utimesSync(newestFile, newestTime, newestTime);

    const resumes = listWorkspaceResumes(dir, newestFile);
    expect(resumes.map((resume) => resume.fileName)).toEqual([
      'resume.md',
      'fallback.md',
      'zeta.md',
    ]);
    expect(resumes[0]).toMatchObject({
      id: 'resume.md',
      fileName: 'resume.md',
      path: newestFile,
      title: '王小明 Agent 工程师',
      template: 'agent-engineer',
      active: true,
      content: newestContent,
    });
    expect(resumes[1]).toMatchObject({
      fileName: 'fallback.md',
      title: 'fallback',
      template: 'agent-engineer',
      active: false,
    });
    expect(resumes[2]).toMatchObject({
      fileName: 'zeta.md',
      title: '教育背景',
      template: 'classic-cn',
      active: false,
    });
    for (const resume of resumes) {
      expect(new Date(resume.createdAt).toISOString()).toBe(resume.createdAt);
      expect(new Date(resume.updatedAt).toISOString()).toBe(resume.updatedAt);
    }

    const activeReadme = listWorkspaceResumes(
      dir,
      join(dir, 'README.md'),
    );
    expect(activeReadme.map((resume) => resume.fileName)).toContain('README.md');
    expect(activeReadme.find((resume) => resume.fileName === 'README.md')).toMatchObject({
      active: true,
      title: 'README',
    });
    expect(activeReadme.map((resume) => resume.fileName)).not.toContain(
      'Agents.MD',
    );
  });

  it('sanitizes filenames and rejects empty or traversal names', () => {
    expect(sanitizeResumeFilename(' 我的/简历\\v2?.md ')).toBe(
      '我的-简历-v2.md',
    );
    expect(sanitizeResumeFilename('plain')).toBe('plain.md');
    expect(sanitizeResumeFilename('already.MD')).toBe('already.md');
    expect(() => sanitizeResumeFilename('')).toThrow();
    expect(() => sanitizeResumeFilename('../escape.md')).toThrow();
    expect(() => sanitizeResumeFilename('..\\escape.md')).toThrow();

    expect(isIgnoredWorkspaceMarkdown('readme.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('AGENTS.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('Claude.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('CHANGELOG.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('CONTRIBUTING.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('license.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('.hidden.md')).toBe(true);
    expect(isIgnoredWorkspaceMarkdown('resume.md')).toBe(false);
  });

  it('creates, duplicates, renames, and trashes resumes without escaping the workspace', () => {
    const dir = createTempDir();
    const outsideDir = createTempDir('agentcv-outside-');
    const outsideFile = writeResumeFile(outsideDir, 'outside.md', 'Outside');

    const first = createResumeFile({
      workspaceRoot: dir,
      templateId: 'backend-java-go',
    });
    expect(first.fileName).toBe('resume.md');
    expect(parseResumeMarkdown(first.content).frontmatter.template).toBe(
      'classic-cn',
    );

    const second = createResumeFile({
      workspaceRoot: dir,
      name: 'resume',
      markdown: '# Second\n',
    });
    expect(second.fileName).toBe('resume-2.md');
    expect(second.title).toBe('Second');

    const third = createResumeFile({
      workspaceRoot: dir,
      name: 'resume.md',
      markdown: '# Third\n',
    });
    expect(third.fileName).toBe('resume-3.md');

    const duplicate = duplicateResumeFile({
      workspaceRoot: dir,
      sourceFileName: 'resume.md',
      newName: 'tailored.md',
    });
    expect(duplicate.fileName).toBe('tailored.md');
    expect(duplicate.content).toBe(first.content);

    const duplicateAgain = duplicateResumeFile({
      workspaceRoot: dir,
      sourceFileName: 'tailored.md',
      newName: 'tailored.md',
    });
    expect(duplicateAgain.fileName).toBe('tailored-2.md');

    const renamed = renameResumeFile({
      workspaceRoot: dir,
      fileName: 'tailored-2.md',
      newName: 'backend.md',
    });
    expect(renamed.fileName).toBe('backend.md');
    expect(existsSync(join(dir, 'tailored-2.md'))).toBe(false);
    expect(readFileSync(renamed.path, 'utf8')).toBe(first.content);

    expect(() =>
      renameResumeFile({
        workspaceRoot: dir,
        fileName: 'backend.md',
        newName: 'resume.md',
      }),
    ).toThrowError(
      expect.objectContaining({ statusCode: 409 }),
    );
    expect(readFileSync(join(dir, 'resume.md'), 'utf8')).toBe(first.content);

    expect(() =>
      duplicateResumeFile({
        workspaceRoot: dir,
        sourceFileName: outsideFile,
        newName: 'stolen.md',
      }),
    ).toThrow();
    expect(() =>
      renameResumeFile({
        workspaceRoot: dir,
        fileName: 'backend.md',
        newName: '../escape.md',
      }),
    ).toThrow();

    const trashed = trashResumeFile({
      workspaceRoot: dir,
      fileName: 'backend.md',
    });
    expect(trashed.trashedPath.startsWith(join(dir, '.agentcv', 'trash'))).toBe(
      true,
    );
    expect(existsSync(trashed.trashedPath)).toBe(true);
    expect(readFileSync(trashed.trashedPath, 'utf8')).toBe(first.content);
    expect(existsSync(join(dir, 'backend.md'))).toBe(false);
    expect(trashed.remaining.map((resume) => resume.fileName)).not.toContain(
      'backend.md',
    );
  });
});

describe('dev server multi-resume HTTP API', () => {
  it('runs the full create, duplicate, select, rename, and safe-delete lifecycle', async () => {
    const dir = createTempDir();
    const initialFile = writeResumeFile(dir, 'resume.md', 'Initial');
    writeResumeFile(dir, 'second.md', 'Second');
    const runtime = await createDevServerRuntime({ filePath: initialFile });
    const broadcasts: DevServerBroadcast[] = [];
    runtime.subscribe((event) => broadcasts.push(event));

    const listed = await request(runtime, 'GET', '/api/resumes');
    expect(listed.statusCode).toBe(200);
    expect(listed.json<{ activeFileName: string; resumes: Array<{ fileName: string }> }>())
      .toMatchObject({
        activeFileName: 'resume.md',
        resumes: expect.arrayContaining([
          expect.objectContaining({ fileName: 'resume.md', active: true }),
          expect.objectContaining({ fileName: 'second.md', active: false }),
        ]),
      });

    const created = await request(runtime, 'POST', '/api/resumes', {
      name: 'tailored',
      templateId: 'backend-java-go',
      select: true,
    });
    expect(created.statusCode).toBe(201);
    const createdBody = created.json<{
      resume: { fileName: string; active: boolean; template: string };
      activeFileName: string;
      doc: { path: string; content: string; revision: string };
    }>();
    expect(createdBody).toMatchObject({
      resume: {
        fileName: 'tailored.md',
        active: true,
        template: 'classic-cn',
      },
      activeFileName: 'tailored.md',
    });
    expect(createdBody.doc.path).toBe(join(dir, 'tailored.md'));
    expect(parseResumeMarkdown(createdBody.doc.content).frontmatter.template).toBe(
      'classic-cn',
    );
    expect(broadcasts.at(-1)).toMatchObject({
      type: 'doc_updated',
      revision: createdBody.doc.revision,
    });

    const duplicated = await request(runtime, 'POST', '/api/resumes/duplicate', {
      fileName: 'tailored.md',
      newName: 'variant.md',
      select: true,
    });
    expect(duplicated.statusCode).toBe(201);
    const duplicatedBody = duplicated.json<{
      resume: { fileName: string; active: boolean };
      activeFileName: string;
    }>();
    expect(duplicatedBody).toMatchObject({
      resume: { fileName: 'variant.md', active: true },
      activeFileName: 'variant.md',
    });

    const activeAfterDuplicate = await request(runtime, 'GET', '/api/doc');
    const activeDuplicateDoc = activeAfterDuplicate.json<{
      path: string;
      content: string;
      revision: string;
    }>();
    expect(activeDuplicateDoc.path).toBe(join(dir, 'variant.md'));
    expect(activeDuplicateDoc.content).toBe(createdBody.doc.content);

    const selected = await request(runtime, 'POST', '/api/resumes/select', {
      fileName: 'resume.md',
    });
    expect(selected.statusCode).toBe(200);
    const selectedBody = selected.json<{
      path: string;
      fileName: string;
      content: string;
      revision: string;
      parsed: unknown;
      historyCount: number;
    }>();
    expect(selectedBody).toMatchObject({
      path: join(dir, 'resume.md'),
      fileName: 'resume.md',
      revision: computeRevision(readFileSync(join(dir, 'resume.md'), 'utf8')),
    });
    expect(selectedBody.parsed).toBeTruthy();
    expect(typeof selectedBody.historyCount).toBe('number');

    const updatedResume = readFileSync(join(dir, 'resume.md'), 'utf8').replace(
      '- resume.md 内容',
      '- 新版本内容',
    );
    const put = await request(runtime, 'PUT', '/api/doc', {
      content: updatedResume,
      expectedRevision: selectedBody.revision,
      source: 'web',
      summary: '更新切换后的简历',
    });
    expect(put.statusCode).toBe(200);
    expect(readFileSync(join(dir, 'resume.md'), 'utf8')).toBe(updatedResume);
    expect(readFileSync(join(dir, 'variant.md'), 'utf8')).toBe(
      createdBody.doc.content,
    );

    const renamed = await request(runtime, 'POST', '/api/resumes/rename', {
      fileName: 'resume.md',
      newName: 'primary.md',
    });
    expect(renamed.statusCode).toBe(200);
    const renamedBody = renamed.json<{
      resume: { fileName: string; active: boolean };
      activeFileName: string;
    }>();
    expect(renamedBody).toMatchObject({
      resume: { fileName: 'primary.md', active: true },
      activeFileName: 'primary.md',
    });
    expect(existsSync(join(dir, 'resume.md'))).toBe(false);
    expect(existsSync(join(dir, 'primary.md'))).toBe(true);

    const renameConflict = await request(runtime, 'POST', '/api/resumes/rename', {
      fileName: 'tailored.md',
      newName: 'primary.md',
    });
    expect(renameConflict.statusCode).toBe(409);

    const traversal = await request(runtime, 'POST', '/api/resumes/select', {
      fileName: '../outside.md',
    });
    expect(traversal.statusCode).toBe(400);

    const deleted = await request(
      runtime,
      'DELETE',
      '/api/resumes/primary.md',
    );
    expect(deleted.statusCode).toBe(200);
    const deletedBody = deleted.json<{
      trashedPath: string;
      activeFileName: string;
      doc: { path: string; content: string };
    }>();
    expect(existsSync(deletedBody.trashedPath)).toBe(true);
    expect(existsSync(join(dir, 'primary.md'))).toBe(false);
    expect(deletedBody.activeFileName).not.toBe('primary.md');
    expect(deletedBody.doc.path).toBe(
      join(dir, deletedBody.activeFileName),
    );

    const beforeLastDelete = await request(runtime, 'GET', '/api/resumes');
    const remainingNames = beforeLastDelete.json<{
      resumes: Array<{ fileName: string }>;
    }>().resumes.map((resume) => resume.fileName);
    for (const fileName of remainingNames) {
      const response = await request(
        runtime,
        'DELETE',
        `/api/resumes/${encodeURIComponent(fileName)}`,
      );
      expect(response.statusCode).toBe(200);
    }

    const recreated = await request(runtime, 'GET', '/api/resumes');
    const recreatedBody = recreated.json<{
      activeFileName: string;
      resumes: Array<{ fileName: string; active: boolean; title: string }>;
    }>();
    expect(recreatedBody.activeFileName).toBe('resume.md');
    expect(recreatedBody.resumes).toHaveLength(1);
    expect(recreatedBody.resumes[0]).toMatchObject({
      fileName: 'resume.md',
      active: true,
      title: '张启航',
    });
    expect(readFileSync(join(dir, 'resume.md'), 'utf8')).toBe(
      getResumeTemplate('agent-dev').markdown,
    );
  });

  it('tracks only the active resume after switching and picks up external agent writes', async () => {
    const dir = createTempDir();
    const firstFile = writeResumeFile(dir, 'resume.md', 'First');
    const secondFile = writeResumeFile(dir, 'second.md', 'Second');
    const runtime = await createDevServerRuntime({ filePath: firstFile });
    const broadcasts: DevServerBroadcast[] = [];
    const watchedPaths: string[] = [];
    runtime.subscribe((event) => broadcasts.push(event));
    runtime.onActiveFileChange((nextPath) => watchedPaths.push(nextPath));

    const selected = await request(runtime, 'POST', '/api/resumes/select', {
      fileName: 'second.md',
    });
    expect(selected.statusCode).toBe(200);
    const selectedBody = selected.json<{
      path: string;
      revision: string;
    }>();
    expect(selectedBody.path).toBe(secondFile);
    expect(runtime.filePath).toBe(secondFile);
    expect(watchedPaths).toEqual([secondFile]);

    const httpContent = readFileSync(secondFile, 'utf8').replace(
      '- second.md 内容',
      '- 浏览器写入当前简历',
    );
    const put = await request(runtime, 'PUT', '/api/doc', {
      content: httpContent,
      expectedRevision: selectedBody.revision,
      source: 'web',
      summary: '浏览器写入当前简历',
    });
    const putBody = put.json<{ revision: string }>();
    expect(put.statusCode).toBe(200);
    const broadcastsAfterWrite = broadcasts.length;
    runtime.handleFileChange(secondFile);
    expect(broadcasts).toHaveLength(broadcastsAfterWrite);

    const externalContent = httpContent.replace(
      '- 浏览器写入当前简历',
      '- 外部 Agent 写入第二份简历',
    );
    const externalWorkspace = new WorkspaceService(secondFile);
    const externalWrite = await externalWorkspace.writeAtomic({
      content: externalContent,
      expectedRevision: putBody.revision,
      source: 'agent',
      summary: '外部更新当前简历',
    });
    runtime.handleFileChange(secondFile);
    runtime.handleFileChange(secondFile);
    const externalEvents = broadcasts.filter(
      (event) => event.revision === externalWrite.revision,
    );
    expect(externalEvents).toHaveLength(1);
    expect(externalEvents[0]).toMatchObject({
      type: 'doc_updated',
      revision: externalWrite.revision,
      content: externalContent,
      source: 'agent',
      summary: '外部更新当前简历',
    });

    const oldContent = readFileSync(firstFile, 'utf8').replace(
      '- resume.md 内容',
      '- 旧简历不应触发当前事件',
    );
    writeFileSync(firstFile, oldContent, 'utf8');
    const beforeOldChange = broadcasts.length;
    runtime.handleFileChange(firstFile);
    expect(broadcasts).toHaveLength(beforeOldChange);
  });
});
