import { Menu, shell, type MenuItemConstructorOptions } from 'electron';
import type { DesktopMenuCommand } from './ipc.js';

export interface BuildDesktopMenuOptions {
  isMac: boolean;
  sendCommand: (cmd: DesktopMenuCommand) => void;
  onSwitchWorkspace: () => void;
  onOpenMarkdown: () => void;
  onRevealInFolder: () => void;
  onCheckForUpdates: () => void;
}

const GITHUB_REPO_URL = 'https://github.com/LILEOO/agentcv';

export function buildDesktopMenu(options: BuildDesktopMenuOptions): Menu {
  const { isMac, sendCommand } = options;

  const template: MenuItemConstructorOptions[] = [];

  if (isMac) {
    template.push({
      label: 'AgentCV',
      submenu: [
        { role: 'about', label: '关于 AgentCV' },
        {
          label: '检查更新…',
          click: () => options.onCheckForUpdates(),
        },
        { type: 'separator' },
        {
          label: '接入 AI Agent…',
          click: () => sendCommand('open-agent-connect'),
        },
        { type: 'separator' },
        { role: 'services' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 AgentCV' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '显示全部' },
        { type: 'separator' },
        { role: 'quit', label: '退出 AgentCV' },
      ],
    });
  }

  template.push(
    {
      label: '文件',
      submenu: [
        {
          label: '新建简历',
          accelerator: 'CmdOrCtrl+N',
          click: () => sendCommand('new-resume'),
        },
        {
          label: '切换工作区文件夹…',
          accelerator: 'CmdOrCtrl+Shift+O',
          click: () => options.onSwitchWorkspace(),
        },
        {
          label: '打开本地 .md 文件…',
          accelerator: 'CmdOrCtrl+O',
          click: () => options.onOpenMarkdown(),
        },
        {
          label: '导入 Markdown…',
          click: () => sendCommand('import-md'),
        },
        { type: 'separator' },
        {
          label: '导出 PDF',
          accelerator: 'CmdOrCtrl+E',
          click: () => sendCommand('export-pdf'),
        },
        {
          label: '导出高清 PNG',
          accelerator: 'CmdOrCtrl+Shift+E',
          click: () => sendCommand('export-png'),
        },
        { type: 'separator' },
        {
          label: isMac ? '在 Finder 中显示' : '在文件夹中显示',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => options.onRevealInFolder(),
        },
        { type: 'separator' },
        isMac ? { role: 'close', label: '关闭窗口' } : { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '视图',
      submenu: [
        {
          label: '切换可视化 / MD 源码',
          accelerator: 'CmdOrCtrl+M',
          click: () => sendCommand('toggle-editor-mode'),
        },
        {
          label: '收起 / 展开编辑区',
          accelerator: 'CmdOrCtrl+\\',
          click: () => sendCommand('toggle-editor-collapsed'),
        },
        {
          label: '智能一页',
          click: () => sendCommand('fit-one-page'),
        },
        {
          label: '切换浅色 / 深色外观',
          click: () => sendCommand('toggle-theme'),
        },
        { type: 'separator' },
        {
          label: '放大预览',
          accelerator: 'CmdOrCtrl+=',
          click: () => sendCommand('zoom-in'),
        },
        {
          label: '缩小预览',
          accelerator: 'CmdOrCtrl+-',
          click: () => sendCommand('zoom-out'),
        },
        {
          label: '重置缩放',
          accelerator: 'CmdOrCtrl+0',
          click: () => sendCommand('zoom-reset'),
        },
        { type: 'separator' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
    {
      label: 'AI Agent',
      submenu: [
        {
          label: '接入 AI Agent (MCP + Skill)…',
          click: () => sendCommand('open-agent-connect'),
        },
      ],
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '检查更新…',
          click: () => options.onCheckForUpdates(),
        },
        {
          label: '访问 GitHub 仓库',
          click: () => {
            void shell.openExternal(GITHUB_REPO_URL);
          },
        },
      ],
    },
  );

  return Menu.buildFromTemplate(template);
}
