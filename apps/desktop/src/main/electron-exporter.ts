import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { BrowserWindow } from 'electron';
import {
  parseResumeMarkdown,
  solveAutoFit,
  updateFrontmatter,
  type ResumeStyle,
} from '@agentcv/core';
import {
  countPdfPages,
  readPngDimensions,
  renderStandaloneResume,
} from '@agentcv/exporter/render';
import type { ExporterAdapter } from '@agentcv/cli';

const A4_WIDTH_PX = 794;
const A4_HEIGHT_PX = 1123;
const MM_PER_PX = 25.4 / 96;

let exportQueue: Promise<void> = Promise.resolve();

function runSerialized<T>(task: () => Promise<T>): Promise<T> {
  const result = exportQueue.then(task, task);
  exportQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

interface OneTimeHtmlServer {
  url: string;
  close: () => Promise<void>;
}

async function startOneTimeHtmlServer(html: string): Promise<OneTimeHtmlServer> {
  const token = randomBytes(24).toString('hex');
  const routePath = `/render/${token}`;
  const htmlBuffer = Buffer.from(html, 'utf8');
  let consumed = false;

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (reqUrl.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.method !== 'GET' || reqUrl.pathname !== routePath || consumed) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    consumed = true;
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': String(htmlBuffer.length),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(htmlBuffer);
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  });

  const address = server.address() as AddressInfo;
  const url = `http://127.0.0.1:${address.port}${routePath}`;
  let closed = false;

  return {
    url,
    close: async () => {
      if (closed) return;
      closed = true;
      server.closeAllConnections?.();
      await new Promise<void>((resolveClose) => {
        server.close(() => resolveClose());
      });
    },
  };
}

async function waitForPageReady(win: BrowserWindow): Promise<void> {
  await win.webContents.executeJavaScript(
    `(async () => {
      const delay = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));
      if (document.fonts) {
        await Promise.race([
          document.fonts.ready.catch(() => undefined),
          delay(5000),
        ]);
      }
      const images = Array.from(document.images);
      await Promise.all(
        images.map((image) => {
          if (image.complete) return Promise.resolve();
          return new Promise((resolve) => {
            const finish = () => {
              window.clearTimeout(timer);
              resolve();
            };
            const timer = window.setTimeout(finish, 5000);
            image.addEventListener('load', finish, { once: true });
            image.addEventListener('error', finish, { once: true });
          });
        }),
      );
      await Promise.all(
        images.map((image) =>
          Promise.race([
            image.decode().catch(() => undefined),
            delay(2000),
          ]),
        ),
      );
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    })()`,
  );
}

async function withHiddenExportWindow<T>(
  html: string,
  fn: (win: BrowserWindow) => Promise<T>,
): Promise<T> {
  return runSerialized(async () => {
    const htmlServer = await startOneTimeHtmlServer(html);
    let win: BrowserWindow | null = null;
    try {
      win = new BrowserWindow({
        show: false,
        width: A4_WIDTH_PX,
        height: A4_HEIGHT_PX,
        useContentSize: true,
        skipTaskbar: true,
        paintWhenInitiallyHidden: true,
        webPreferences: {
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

      await win.loadURL(htmlServer.url);
      await waitForPageReady(win);
      return await fn(win);
    } finally {
      if (win && !win.isDestroyed()) {
        win.destroy();
      }
      await htmlServer.close();
    }
  });
}

async function writeOutputFile(
  buffer: Buffer,
  outputPath: string,
): Promise<void> {
  const absolutePath = path.resolve(outputPath);
  await mkdir(path.dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, buffer);
}

async function measureStyleCandidatePx(
  win: BrowserWindow,
  style: Pick<ResumeStyle, 'marginY' | 'sectionGap' | 'lineHeight' | 'fontSize'>,
): Promise<number> {
  const payload = JSON.stringify({
    marginY: style.marginY,
    sectionGap: style.sectionGap,
    lineHeight: style.lineHeight,
    fontSize: style.fontSize,
  });

  return win.webContents.executeJavaScript(
    `(() => {
      const { marginY, sectionGap, lineHeight, fontSize } = ${payload};
      const element = document.querySelector('.acv-page');
      if (!element) {
        throw new Error('Rendered resume is missing .acv-page');
      }
      element.style.setProperty('--acv-margin-y', marginY + 'mm');
      element.style.setProperty('--acv-section-gap', sectionGap + 'px');
      element.style.setProperty('--acv-line-height', String(lineHeight));
      element.style.setProperty('--acv-font-size', fontSize + 'px');

      const previousMinHeight = element.style.getPropertyValue('min-height');
      const previousPriority = element.style.getPropertyPriority('min-height');
      element.style.setProperty('min-height', '0px', 'important');
      const height = element.getBoundingClientRect().height;

      if (previousMinHeight) {
        element.style.setProperty('min-height', previousMinHeight, previousPriority);
      } else {
        element.style.removeProperty('min-height');
      }
      return height;
    })()`,
  ) as Promise<number>;
}

export function createElectronExporter(): ExporterAdapter {
  return {
    async fitResumeOnePage(rawMarkdown, opts = {}) {
      const doc = parseResumeMarkdown(rawMarkdown);
      const html = renderStandaloneResume(doc, opts);

      return withHiddenExportWindow(html, async (win) => {
        const measureHeightMm = async (
          candidate: ResumeStyle,
        ): Promise<number> => {
          const heightPx = await measureStyleCandidatePx(win, candidate);
          return heightPx * MM_PER_PX;
        };

        const result = await solveAutoFit(
          doc.frontmatter.style,
          measureHeightMm,
          opts.targetPages,
        );
        const updatedMarkdown = updateFrontmatter(rawMarkdown, {
          style: result.appliedStyle,
        });

        return {
          ...result,
          updatedMarkdown,
        };
      });
    },

    async exportResumePdf(doc, opts = {}) {
      const html = renderStandaloneResume(doc, opts);
      const pdfBytes = await withHiddenExportWindow(html, async (win) => {
        return win.webContents.printToPDF({
          pageSize: 'A4',
          printBackground: true,
          preferCSSPageSize: true,
          margins: {
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
          },
        });
      });

      const buffer = Buffer.from(pdfBytes);
      const pageCount = countPdfPages(buffer);

      if (opts.outputPath) {
        await writeOutputFile(buffer, opts.outputPath);
      }

      return {
        buffer,
        pageCount,
        byteLength: buffer.length,
        ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
      };
    },

    async exportResumePng(doc, opts = {}) {
      const html = renderStandaloneResume(doc, opts);
      const requestedScale = opts.deviceScaleFactor;
      const deviceScaleFactor =
        typeof requestedScale === 'number' &&
        Number.isFinite(requestedScale) &&
        requestedScale > 0
          ? requestedScale
          : 2;

      const screenshot = await withHiddenExportWindow(html, async (win) => {
        const pageRect = (await win.webContents.executeJavaScript(
          `(() => {
            const element = document.querySelector('.acv-page');
            if (!element) {
              throw new Error('Rendered resume is missing .acv-page');
            }
            const rect = element.getBoundingClientRect();
            return {
              x: Math.max(0, rect.left + window.scrollX),
              y: Math.max(0, rect.top + window.scrollY),
              width: Math.max(1, Math.ceil(rect.width)),
              height: Math.max(1, Math.ceil(rect.height)),
            };
          })()`,
        )) as { x: number; y: number; width: number; height: number };

        const targetWidth = Math.max(A4_WIDTH_PX, Math.ceil(pageRect.x + pageRect.width));
        const targetHeight = Math.max(1, Math.ceil(pageRect.y + pageRect.height));
        const dbg = win.webContents.debugger;
        let attached = false;

        try {
          dbg.attach('1.3');
          attached = true;
          await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
            width: targetWidth,
            height: targetHeight,
            deviceScaleFactor,
            mobile: false,
          });
          await win.webContents.executeJavaScript(
            'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))',
          );
          const response = (await dbg.sendCommand('Page.captureScreenshot', {
            format: 'png',
            captureBeyondViewport: true,
            clip: {
              x: pageRect.x,
              y: pageRect.y,
              width: pageRect.width,
              height: pageRect.height,
              scale: 1,
            },
          })) as { data: string };
          return Buffer.from(response.data, 'base64');
        } finally {
          if (attached && !win.isDestroyed()) {
            try {
              await dbg.sendCommand('Emulation.clearDeviceMetricsOverride');
            } catch {
              // Best-effort reset before detach
            }
            try {
              dbg.detach();
            } catch {
              // Window may already be tearing down
            }
          }
        }
      });

      const buffer = Buffer.from(screenshot);
      const { width, height } = readPngDimensions(buffer);

      if (opts.outputPath) {
        await writeOutputFile(buffer, opts.outputPath);
      }

      return {
        buffer,
        width,
        height,
        ...(opts.outputPath ? { outputPath: opts.outputPath } : {}),
      };
    },
  };
}
