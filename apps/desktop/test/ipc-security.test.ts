import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  BrowserWindow: class {},
  app: { getPath: () => '/tmp' },
  dialog: {},
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() },
  shell: {},
}));

import { assertTrustedSender } from '../src/main/ipc.js';

describe('IPC assertTrustedSender', () => {
  const allowedOrigin = 'http://127.0.0.1:4390';

  it('accepts a matching loopback senderFrame origin', () => {
    expect(() =>
      assertTrustedSender(
        { senderFrame: { url: 'http://127.0.0.1:4390/#/editor' } as Electron.WebFrameMain },
        allowedOrigin,
      ),
    ).not.toThrow();
  });

  it('rejects missing or empty senderFrame.url without falling back to sender.getURL()', () => {
    const fakeSender = { getURL: () => 'http://127.0.0.1:4390/#/editor' };
    expect(() =>
      assertTrustedSender(
        { senderFrame: null, sender: fakeSender } as unknown as Electron.IpcMainInvokeEvent,
        allowedOrigin,
      ),
    ).toThrow(/missing or empty senderFrame/i);

    expect(() =>
      assertTrustedSender(
        {
          senderFrame: { url: '' } as Electron.WebFrameMain,
          sender: fakeSender,
        } as unknown as Electron.IpcMainInvokeEvent,
        allowedOrigin,
      ),
    ).toThrow(/missing or empty senderFrame/i);
  });

  it('rejects malformed and cross-origin senderFrame URLs', () => {
    expect(() =>
      assertTrustedSender(
        { senderFrame: { url: 'not-a-url' } as Electron.WebFrameMain },
        allowedOrigin,
      ),
    ).toThrow(/invalid sender url/i);

    expect(() =>
      assertTrustedSender(
        { senderFrame: { url: 'https://evil.example/' } as Electron.WebFrameMain },
        allowedOrigin,
      ),
    ).toThrow(/untrusted origin/i);

    expect(() =>
      assertTrustedSender(
        { senderFrame: { url: 'http://127.0.0.1:9999/' } as Electron.WebFrameMain },
        allowedOrigin,
      ),
    ).toThrow(/untrusted origin/i);
  });
});
