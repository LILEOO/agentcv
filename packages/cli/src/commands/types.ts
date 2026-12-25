import type { ExporterAdapter, ExporterAdapterOverrides } from '../exporter-adapter.js';
import type { DevServerHandle, DevServerOptions, startDevServer } from '../server.js';

export interface CliDependencies {
  cwd?: string;
  stdout?: (text: string) => void;
  stderr?: (text: string) => void;
  exporter?: ExporterAdapterOverrides;
  fitResumeOnePage?: ExporterAdapter['fitResumeOnePage'];
  startDevServer?: (options: DevServerOptions) => Promise<DevServerHandle>;
  startMcpServer?: (options: {
    defaultFilePath?: string;
    exporter?: ExporterAdapterOverrides;
  }) => Promise<unknown> | unknown;
  openBrowser?: (url: string) => Promise<boolean> | void;
  handleSignals?: boolean;
}

export interface CommandContext {
  cwd: string;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  deps: CliDependencies;
  getExporter: () => ExporterAdapter;
  startDevServer: typeof startDevServer;
}
