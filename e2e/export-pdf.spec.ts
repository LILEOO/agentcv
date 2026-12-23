import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCli, startDevServer } from '../packages/cli/dist/index.js';

test('export pipeline: HTTP /api/export/pdf + CLI export produce real vector PDF and crisp PNG', async () => {
  const workDir = mkdtempSync(join(tmpdir(), 'agentcv-e2e-export-'));
  const resumePath = join(workDir, 'resume.md');
  const cliPdfPath = join(workDir, 'out-cli.pdf');
  const cliPngPath = join(workDir, 'out-cli.png');

  const initCode = await runCli(['init', resumePath, '--template', 'agent-engineer']);
  expect(initCode).toBe(0);

  const server = await startDevServer({ filePath: resumePath, port: 0 });
  try {
    // 1. HTTP API vector PDF export
    const pdfRes = await fetch(`${server.url}/api/export/pdf`, { method: 'POST' });
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers.get('content-type')).toContain('application/pdf');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(pdfBuf.byteLength).toBeGreaterThan(5000);
    expect(pdfBuf.toString('latin1')).toContain('/Font');

    // 2. CLI vector PDF + PNG export on host
    const expPdfCode = await runCli(['export', resumePath, '--format', 'pdf', '--out', cliPdfPath]);
    expect(expPdfCode).toBe(0);
    const cliPdfBuf = readFileSync(cliPdfPath);
    expect(cliPdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(cliPdfBuf.toString('latin1')).toContain('/Font');

    const expPngCode = await runCli(['export', resumePath, '--format', 'png', '--out', cliPngPath]);
    expect(expPngCode).toBe(0);
    const cliPngBuf = readFileSync(cliPngPath);
    expect(cliPngBuf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
  } finally {
    await server.close();
    rmSync(workDir, { recursive: true, force: true });
  }
});
