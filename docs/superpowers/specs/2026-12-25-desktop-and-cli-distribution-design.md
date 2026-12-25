# AgentCV 产品化分发设计：`npx` 一行体验 + macOS/Windows Electron 桌面端

- **日期**：2026-12-25
- **状态**：Approved（用户已审批，进入实施规划）
- **决策依据**：与用户确认采用 **方案 A（双通道并举：`npx agentcv` + Electron 桌面端）**，配合 GitHub Actions 双端自动出包（免签名可用、预留证书 Secrets 槽位）与 GitHub Pages 零安装试玩页。
- **真相源约束**：完全遵守 [docs/TRUTH.md](../../TRUTH.md)——单文件 `.md` 为唯一真相源、真矢量 PDF 与预览零漂移、不做账号/云库/网页内置套壳 AI 聊天框、对外协议保持 **PolyForm Noncommercial License 1.0.0** 且所有上游直接依赖严格限定在 **MIT / Apache-2.0 / ISC / BSD / CC0**。

---

## 1. 意图与背景（Intent & Why）

当前 AgentCV 已具备完整的双模式编辑、10 套岗位模板、6 套无损视觉皮肤、无限多简历工作区、13 个 MCP 工具与真矢量 PDF 导出能力，但用户（包括作者自己换设备与外部开源用户）想使用它时，必须执行：

```bash
git clone ... && pnpm install && pnpm build && node packages/cli/dist/bin.js init ... && node packages/cli/dist/bin.js dev ...
```

这种「源码仓库级」启动门槛导致两个核心痛点：
1. **每次使用都很麻烦**：需要本地装好 Node.js ≥ 20、pnpm ≥ 9、拉仓库、全量编译，并在终端手动维护常驻进程。
2. **缺少独立软件的产品感**：无法像成熟开源桌面工具一样直接下载 `.dmg` / `.exe` 双击安装放进应用列表，也无法用一行命令立即体验。

本设计的目标是将 AgentCV 升级为**开箱即用、产品化分发**的本地优先桌面工作台与零克隆 CLI 工具，覆盖三类渐进式体验入口：
- **0 秒在线体验**：GitHub Pages 静态演示站（复用已有 `StaticRepository` IndexedDB 模式）。
- **一行命令本地完整体验**：`npx agentcv`（无需克隆源码或手动构建，自动初始化工作区并打开浏览器；附 `agentcv setup-mcp` 一行挂载 AI Agent）。
- **双平台原生安装包**：GitHub Releases 提供 **macOS `.dmg`（Apple Silicon + Intel）** 与 **Windows `.exe`（NSIS 安装向导 + 绿色便携版）**，双击安装、零终端、零系统 Node/Chrome 依赖即可完成编辑、智能一页与真矢量 PDF 导出。

---

## 2. 目标、非目标与反目标（Goals / Non-Goals / Anti-Goals）

### Goals（必须达成）
1. **一行命令秒开**：发布单一自包含 npm 包 `agentcv`（已验证 npm 名称可用），在任意目录执行 `npx agentcv` 即可自动准备简历工作区、自动避让占用端口并拉起默认浏览器；支持 `agentcv setup-mcp` 一行配置外部 AI Agent（Claude Code / Cursor / Codex / Antigravity）。
2. **双平台原生感桌面客户端（`apps/desktop`）**：
   - macOS（arm64 + x64）`.dmg` + `.zip` 与 Windows（x64）NSIS `.exe` + Portable `.exe`。
   - 桌面端内置 Chromium 直接承担真矢量 PDF、2x 高清 PNG 与四阶「智能一页」测量，**彻底摆脱对本机 Chrome / Playwright 缓存的外部依赖**。
   - 具备完整桌面产品体验：macOS 融合式透明标题栏（红绿灯安全区）、Windows 深浅主题同步标题栏、窗口状态持久化、单实例锁、原生菜单与快捷键、工作区目录切换、双击/拖入 `.md` 打开、原生另存为导出对话框、应用内「接入 AI Agent」引导弹窗（免系统 Node 直连 MCP）与基于 GitHub Releases 的更新检查。
3. **跨平台自动化发布**：推送 `v*.*.*` Git Tag 触发 GitHub Actions，自动完成质量门禁、macOS/Windows 双端打包、生成 SHA-256 校验并发布到 GitHub Releases，同时按配置发布 `agentcv` 至 npm；推送 `main` 自动更新 GitHub Pages 试玩站。
4. **保持 100% 向下兼容**：现有 Monorepo 开发流（`pnpm build` / `pnpm test` / `pnpm test:e2e`）、`resume.md` 文件格式、`.agentcv/` 目录结构与 13 个 MCP 工具契约全部不变。

### Non-Goals（明确不做）
- **不做系统托盘后台常驻与开机自启**：简历制作属于按需使用工具，关闭窗口（Windows 直接退出、macOS 遵循系统习惯可 Dock 重新唤起或 `⌘Q` 退出）更清爽、不占后台内存。
- **不做内置套壳 AI 聊天框 / 模型 Key 管理**：遵守 `docs/TRUTH.md` 第 3 栏，专注让外部强 Agent 通过 MCP + `SKILL.md` 协同。
- **不做账号体系、云同步或付费墙**：坚持本地文件优先。
- **本期不提供 Linux 安装包与微软/苹果应用商店上架**：聚焦 macOS 与 Windows 的 GitHub Releases 分发；Linux 开发者可通过 `npx agentcv` 直接使用。
- **本期不采购付费代码签名证书**：CI 必须支持无证书零阻塞出包，同时预留标准签名/公证 Secrets 槽位，后续填入密钥即可自动升级为签名公证版。

### Anti-Goals（即便能跑也算失败的情况）
- **「套壳 localhost」半成品**：新电脑没装 Chrome/Node 时点导出 PDF 报错、打开外部链接把主窗口跳转走、macOS 红绿灯压住顶栏「我的简历」按钮、裸跑 `npx agentcv` 直接在用户 `~` 主目录乱建 `.agentcv/` 垃圾文件夹。
- **预览与导出漂移**：桌面端与 CLI 导出的 PDF 出现位图化（非矢量文字）或与 `renderResumeHtml()` 渲染排版不一致。
- **破坏双协议商业授权清晰度**：引入 GPL/AGPL 或其他受限协议依赖，或整壳搬运外部重型业务代码带来不可控依赖。

---

## 3. 硬约束（Constraints）

1. **开源协议红线**：
   - 对外发布协议保持 `PolyForm-Noncommercial-1.0.0`（`packages/agentcv` 与 `apps/desktop` 均须携带 `LICENSE`）。
   - 所有新增直接依赖仅允许 MIT / Apache-2.0 / ISC / BSD / CC0（已核验：`electron` MIT、`electron-vite` MIT、`electron-builder` MIT、`electron-updater` MIT、`esbuild` MIT）。
2. **工程与运行时约束**：
   - Node.js ≥ 20、pnpm ≥ 9、TypeScript 5.8。
   - **零原生 C++ Addon**：已核验 `packages/core`、`packages/icons`、`packages/templates`、`packages/cli`（`chokidar` v4 + `ws`）、`packages/mcp` 均为纯 JS/TS，无 `node-gyp` 依赖；桌面打包阶段不得引入需要平台原生编译的包，以保证 pnpm monorepo + GitHub Actions 双端打包稳定。
   - **Windows 路径兼容**：所有文件路径拼接/截取不得硬编码 `/`（修复现有 `apps/web/src/repositories/local.ts` 中 `data.path.split('/').pop()` 等潜在 Windows 反斜杠问题）。
3. **无签名分发约束**：
   - 未签名 macOS `.app` 下载后受 Gatekeeper Quarantine 拦截，且 Squirrel.Mac 无法自动原地替换未签名应用——更新机制必须区分「已签名可原地更新」与「未签名检测新版并引导跳转 Releases 下载」。

---

## 4. 方案对比与开源选型依据（Approaches & Open-Source Selection）

### 4.1 候选整体方案对比

| 方案 | 核心思路 | 权衡与取舍 | 结论 |
|---|---|---|---|
| **方案 A（已选）** | `npx agentcv` 自包含单包 + **Electron** 桌面端（`electron-vite` + `electron-builder`）+ 内置 Chromium 导出 + GitHub Actions 双端出包 + GitHub Pages 演示 | 安装包约 90–120MB（内置 Chromium + Node）；但换取零 Chrome/Node 外部依赖、macOS/Windows 100% 相同渲染引擎、零重写复用全部本地服务与 MCP | **采纳** |
| **方案 B** | Tauri v2（Rust）+ Node/Bun 编译 Sidecar + 依赖本机 Chrome/Edge 导出 PDF | 包体约 35–55MB；但 macOS(WebKit) 与 Windows(WebView2) 双内核排版细节有差异、macOS 无原生静默 `printToPDF` 导致未装 Chrome 的用户导出失效，且需维护 Rust + 三平台 Sidecar 交叉编译 | 否决 |
| **方案 C** | 仅发布 `npx agentcv` + GitHub Pages，暂不做桌面端 | 交付快、零安装包维护；但无法满足双击安装 `.dmg` / `.exe` 的独立产品感诉求 | 否决 |

### 4.2 开源组件选型依据（为什么选它而不是同类）

| 能力 | 选定开源项目（协议） | 对比被否决开源项目 | 关键选择理由 |
|---|---|---|---|
| **桌面壳运行时** | **Electron**（MIT） | Tauri v2、Electrobun、Pake (`tw93/Pake`)、Wails | ① **PDF/智能一页决定胜负**：Electron 内置 Chromium，通过隐藏 `BrowserWindow` + `printToPDF` / CDP 截图直接注入现有 `ExporterAdapter`，彻底消除本机 Chrome 依赖且双端渲染完全一致；② **Node 同构免重写**：主进程原生跑 `packages/cli`，还能借 `ELECTRON_RUN_AS_NODE=1` 让外部 Agent 免装系统 Node 跑 `agentcv-mcp`；③ Pake 仅能套 URL/静态页无法托管本地服务与文件监听；Electrobun 默认 WebView 同缺跨端一致 `printToPDF`，开 CEF 体积逼近 Electron 且生态年轻；Wails 需用 Go 重写本地服务。 |
| **桌面构建工具** | **`electron-vite`**（MIT） | Electron Forge 内置模板、`vite-plugin-electron` | `apps/web` 已是 Vite 6 + React 19 + pnpm Monorepo；`electron-vite` 原生分离 Main / Preload / Renderer 构建，支持隔离产物输出与快速 HMR，且不改造现有 `apps/web` 目录结构。 |
| **安装包与更新** | **`electron-builder`** + **`electron-updater`**（MIT） | Electron Forge Makers | 对 Windows NSIS（自定义安装目录/桌面快捷方式）+ Portable 双格式、macOS DMG 布局、pnpm 产物打包、GitHub Releases 自动发布与差量更新支持最成熟。 |
| **CLI 单包打包** | **`esbuild`**（MIT） | 发布 6 个独立 `@agentcv/*` npm 包、Webpack | 单包打包将 `@agentcv/*` 与纯 JS 依赖树摇打进 `cli.mjs` / `mcp.mjs`（如 `simple-icons` 仅保留实际引用的 105 个图标），`npx agentcv` 外部仅需安装 `playwright-core`，下载更快且无多包版本锁步失败风险。 |
| **本地参考工程** | 仅借鉴 [opentv/desktop](file:///Users/leo/files/awesome/opentv/desktop)（Apache-2.0）的工程模式 | 整壳复制 `opentv/desktop` | `opentv/desktop` 含 80+ 文件深度耦合视频/FFmpeg/多环境代理；仅吸收其 3 个高价值实践：① `ELECTRON_RUN_AS_NODE=1` 免系统 Node 托管 MCP；② `~/.agentcv/run-mcp.mjs` 固定入口 + `setup-mcp` 多宿主一键注册；③ `electron-builder.yml` 双端产物与本地打包脚本规范。 |

---

## 5. 系统拓扑、数据契约与 Owner 边界

### 5.1 整体拓扑

```mermaid
flowchart TB
  subgraph Dist["三类分发入口"]
    Pages["GitHub Pages (纯静态试用)"]
    NPX["npx agentcv (packages/agentcv 单包)"]
    Desktop["Electron 桌面端 (apps/desktop · DMG / EXE)"]
  end

  subgraph Runtime["核心运行时 (既有唯一真相层)"]
    Web["apps/web (React 19 + Vite 6)"]
    CLI["packages/cli (WorkspaceService + HTTP/WS)"]
    MCP["packages/mcp (13 MCP Tools)"]
    Core["packages/core + icons + templates"]
  end

  subgraph Export["双引擎导出适配器 (ExporterAdapter)"]
    ElecExp["Electron 内置 Chromium (printToPDF + CDP PNG + 测量)"]
    PwExp["packages/exporter (playwright-core + 系统 Chrome/Edge)"]
  end

  Disk[("本地简历工作区<br/>默认 ~/Documents/AgentCV/<br/>*.md + .agentcv/")]
  Agent["外部 AI Agent<br/>(Claude Code / Cursor / Codex / Antigravity)"]

  Pages --> Web
  NPX --> CLI
  NPX --> MCP
  Desktop -->|"主进程直启 loopback"| CLI
  Desktop -->|"注入 ExporterAdapter"| ElecExp
  Desktop -->|"ELECTRON_RUN_AS_NODE=1"| MCP
  Desktop -->|"加载 http://127.0.0.1:<port>"| Web

  CLI --> Core
  CLI --> PwExp
  CLI <--> Disk
  MCP <-->|"原子锁 + journal.jsonl"| Disk
  MCP -.->|"桌面运行中可委托内置导出"| Desktop
  Agent <-->|"stdio (~/.agentcv/run-mcp.mjs)"| MCP
```

### 5.2 新增 / 变更 Owner 边界表（与 `docs/TRUTH.md` 对齐）

| 核心数据 / 能力 | 唯一写入 Owner | 允许调用方 / 禁止跨层路径 | 契约方式 |
|---|---|---|---|
| 桌面窗口偏好与最近目录（`desktop-state.json`） | `apps/desktop`（主进程 `StateStore`） | 仅允许主进程读写窗口坐标与 `recentWorkspaces`；禁止 MCP/CLI 读取或写入业务简历内容 | JSON 文件（Electron `userData` 目录） |
| 桌面运行时发现文件（`~/.agentcv/runtime.json`） | `apps/desktop`（主进程 `RuntimeRegistry`） | 主进程启动写入、切目录/切简历同步、退出删除；`packages/mcp` 仅只读发现并校验 `pid` 与 `token` | `0600` 权限 JSON 文件 |
| 共享活跃工作区指针（`~/.agentcv/active-workspace.json`） | `packages/cli`（`workspace-pointer` 模块） | `apps/desktop` 切换工作区/活跃简历与 `setup-mcp --workspace` 经此模块原子更新；`packages/mcp` 按次动态只读 | 原子 rename JSON 文件 |
| 外部 AI 宿主 MCP 配置、安装状态与托管启动器（`~/.agentcv/run-mcp.mjs` + `install-state.json`） | `packages/cli`（`setup-mcp` 模块） | CLI 命令与 `apps/desktop` IPC / 启动路径自愈均调用同一实现；禁止桌面端与 CLI 各写一套配置合并逻辑 | 同构 TS 函数（`setupMcpHost()` / `syncInstalledMcpHosts()`） |
| 桌面端零依赖导出实现 | `apps/desktop`（`ElectronExporterAdapter` + `--export-worker`） | 通过 `startDevServer({ exporter })` 注入，及供离线 MCP 按需拉起一次性无界面 worker；禁止绕过 `@agentcv/core` 的 `solveAutoFit` 或 `@agentcv/templates` 的 `renderResumeHtml` | 实现 `ExporterAdapter` 接口 |
| 按需动态加载的 CLI 导出器（`packages/exporter`） | `packages/cli` / `packages/mcp` | `packages/cli` 与 `packages/mcp` 改为按需 `await import('@agentcv/exporter')` 懒加载，禁止顶层静态 `import` 引入 `playwright-core`，确保桌面端单文件 `mcp.mjs` 彻底零 `playwright-core` 依赖 | 延迟动态导入 + `ExporterAdapter` |
| 自包含 npm 分发包组装 | `packages/agentcv`（构建脚本） | 聚合 `packages/*` + `apps/web/dist` + `skills/*`；禁止在 `packages/agentcv` 内编写业务逻辑 | `esbuild` 产物 + `package.json` |

### 5.3 核心状态数据形状与非法状态约束

1. **`desktop-state.json`**（位于 `app.getPath('userData')/desktop-state.json`）：
   ```ts
   interface DesktopState {
     schemaVersion: 1;
     workspaceDir: string;          // 必须为存在的绝对目录路径；失效时自动回退至 ~/Documents/AgentCV
     activeFileName?: string;       // 必须为 workspaceDir 顶层 .md 文件名，不含路径分隔符
     recentWorkspaces: string[];    // 最多保留 8 个去重绝对路径
     windowBounds?: { x: number; y: number; width: number; height: number; isMaximized?: boolean };
   }
   ```
   - **非法状态约束**：恢复窗口坐标前必须用 `screen.getDisplayMatching()` 校验窗口至少有可见区域位于当前连接的显示器内，防止外接屏拔掉后窗口落在屏幕外；`workspaceDir` 不存在或不可写时回退默认目录并弹提示。

2. **`~/.agentcv/runtime.json`**（`mode: 0o600`，仅桌面运行期存在）：
   ```ts
   interface DesktopRuntimeInfo {
     pid: number;
     port: number;
     baseUrl: string;               // 严格限定 http://127.0.0.1:<port>
     workspaceDir: string;
     activeFilePath: string;
     internalToken: string;         // 每次启动生成 32 字节随机 hex，仅用于内部导出委托鉴权
     electronExecPath: string;      // 用于离线 export-worker（macOS 指向主二进制，启动后立即 app.dock?.hide()）
     appVersion: string;
     startedAt: string;
   }
   ```
   - **非法状态约束**：调用方必须先校验 `baseUrl` 为 `127.0.0.1`、带 `X-AgentCV-Internal-Token` 请求 `/api/internal/health` 通过后才可委托导出；主进程切换工作区或切换活跃简历时同步刷新 `workspaceDir` / `activeFilePath`；正常退出时删除该文件，异常崩溃遗留的过期文件由下次启动覆盖或被健康探针判定为不可达并静默降级。

3. **`~/.agentcv/active-workspace.json`**（跨重启持久化的共享指针）：
   ```ts
   interface ActiveWorkspacePointer {
     schemaVersion: 1;
     workspaceDir: string;          // 绝对路径
     activeFilePath: string;        // workspaceDir 下活跃 .md 绝对路径
     updatedAt: string;
     updatedBy: 'desktop' | 'cli';
   }
   ```
   - **非法状态约束**：`activeFilePath` 必须位于 `workspaceDir` 顶层且以 `.md` 结尾；读取方发现路径已失效时自动回退至 `~/Documents/AgentCV/resume.md`。

4. **`packages/mcp` 路径按次动态解析优先级**（每次工具调用实时解析，不再只在进程启动时静态固化）：
   1. 工具入参显式指定的 `path` / `dir`（最高优先级）
   2. MCP 进程显式绑定的固定路径（`agentcv mcp ./specific.md` 传入的 `defaultFilePath` 或环境变量 `AGENTCV_FILE`——确保用户在某个 Git 仓库内显式绑定的会话不会被同时开着的桌面端劫持）
   3. 存活桌面端的 `~/.agentcv/runtime.json`（校验 `pid` 存活后取 `activeFilePath` / `workspaceDir`）
   4. 持久化的 `~/.agentcv/active-workspace.json`（桌面端退出后仍保持指向用户最后切换的工作区与简历）
   5. 默认兜底：`~/Documents/AgentCV/resume.md`（若存在）或当前目录 `./resume.md`。

---

## 6. 模块设计详述

### 6.1 模块一：一行命令体验与自包含 CLI（`packages/cli` + `packages/agentcv`）

#### A. 零污染默认工作区与智能启动（`npx agentcv`）
改进 `packages/cli` 的 `dev` / 空参入口行为：
- **默认路径解析规则**（优先级从高到低）：
  1. 显式传入文件路径：`npx agentcv ./path/to/cv.md` → 使用该文件（所在目录作为工作区）。
  2. 空参运行且当前目录存在 `./resume.md` 或 `./.agentcv/` → 使用当前目录的 `resume.md`（保持与老用法完全兼容）。
  3. 空参运行且当前目录存在 `./resumes/*.md`（如仓库根目录运行）→ 使用 `./resumes/` 中最近修改的 `.md`。
  4. 其他任意目录空参运行（如用户在 `~` 或 `/tmp` 直接敲 `npx agentcv`）→ 自动使用 **`~/Documents/AgentCV/resume.md`**（Windows 为 `%USERPROFILE%\Documents\AgentCV\resume.md`），首次运行若目录内无 `.md` 自动用默认 `agent-dev` 模板初始化，**绝不污染用户当前工作目录**。
- **自动打开浏览器**：默认在服务就绪后自动调用系统默认浏览器打开 `server.url`（macOS `open`、Windows `cmd /c start`、Linux `xdg-open`）；提供 `--no-open` 与 `--json`（`--json` 时默认不弹浏览器）供自动化脚本使用。
- **内置前端产物自动发现**：`dev.ts` 静态资源查找顺序增加相对于包入口的 `../web-dist`（发布包内位置），兼容源码仓内的 `apps/web/dist`。

#### B. 统一 `agentcv setup-mcp` 一键接入外部 AI Agent
在 `packages/cli` 新增子命令（桌面端复用同一模块，避免双套逻辑）：
```bash
agentcv setup-mcp [--host claude|cursor|codex|agy|all] [--workspace <dir>] [--install-skills] [--dry-run] [--json]
```
- **托管启动器 `~/.agentcv/run-mcp.mjs` 与运行时解析策略**（借鉴 [opentv/server/mcp/hosts.ts](file:///Users/leo/files/awesome/opentv/server/mcp/hosts.ts) 的 `resolveExternalNodeRuntime` 实战模式）：
  - **宿主 `command` 选择规则**：
    1. 优先探测系统 `PATH` 与常见安装路径是否存在普通 `node`（`node` / `node.exe`）：若存在，写入宿主配置 `command: "<nodePath>", args: ["~/.agentcv/run-mcp.mjs"]`（零 Dock 图标闪烁、不受桌面端移动/卸载影响）。
    2. 若系统**未安装 Node.js**（仅装了 AgentCV 桌面端）：写入宿主配置指向桌面端内置运行时——macOS 优先使用 `Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper`（避免 Dock 弹跳），Windows 指向 `AgentCV.exe`，配合 `env: { ELECTRON_RUN_AS_NODE: "1" }` 与 `args: ["~/.agentcv/run-mcp.mjs"]`。
    3. **桌面端启动自愈**：将所有由 AgentCV 写入的宿主记录保存在 `~/.agentcv/install-state.json`；每次桌面端启动时自动比对当前应用路径与已登记路径，若应用升级/移动（特别是 Windows Portable 换路径），自动静默调用 `syncInstalledMcpHosts()` 刷新 `~/.agentcv/run-mcp.mjs` 目标及已绑定的 Electron 路径。卸载桌面端后，若改用 CLI 则重跑 `agentcv setup-mcp` 切回系统 `node`。
  - **`run-mcp.mjs` 内部目标解析顺序**（零配置漂移）：
    1. 若 `~/.agentcv/install-state.json` 记录了有效存在的桌面端 `resources/mcp-server/mcp.mjs`，直接加载执行（并传递桌面端可执行路径供离线导出 worker 使用）。
    2. 否则若当前为全局或固定目录安装的 `agentcv`（非 `~/.npm/_npx/` 临时缓存路径），直接加载该稳定 `mcp.mjs`。
    3. 若用户仅通过临时 `npx agentcv setup-mcp` 运行且未装桌面端/未全局安装：`run-mcp.mjs` 明确记录以 `npx -y --package=agentcv agentcv-mcp` 作为启动回退，并在命令输出中**显式提示用户**「推荐执行 `npm i -g agentcv` 或安装桌面端，以获得免联网毫秒级 MCP 冷启动」。
- **支持宿主与非破坏式合并**（只增改 `agentcv` 项，严禁覆盖用户其他 MCP 配置）：
  - **Claude Code**：`~/.claude.json`（尊重 `CLAUDE_CONFIG_DIR`）
  - **Cursor**：`~/.cursor/mcp.json`
  - **Antigravity (`agy`)**：`~/.gemini/config/mcp_config.json`（尊重 `AGY_CONFIG_DIR`）
  - **Codex CLI**：`~/.codex/config.toml`（安全段落更新 `[mcp_servers.agentcv]`）
- **同步挂载内置 Skill**：默认（或开启 `--install-skills`）将打包内置的 `skills/agentcv` 与 `skills/agentcv-coach` 复制到对应宿主的 Skill 目录（如 `~/.agents/skills/` / `~/.claude/skills/` / `~/.gemini/config/skills/`，已存在时比对版本提示更新），并可选执行一次真实 MCP `initialize` + `tools/list` 握手校验。

#### C. 单一自包含 npm 包 `packages/agentcv`
- 包名：`agentcv`，协议：`PolyForm-Noncommercial-1.0.0`，`bin` 暴露 `agentcv` 与 `agentcv-mcp`。
- 构建流程：
  1. 先完成 `pnpm -r build`（含 `apps/web/dist`）。
  2. `esbuild` 将 `@agentcv/cli` 与 `@agentcv/mcp` 及全部内部包 + 纯 JS 依赖打包为 `dist/cli.mjs` 与 `dist/mcp.mjs`（仅将 `playwright-core` 设为 external 并列为 `dependencies`）。
  3. 拷贝 `apps/web/dist` → `packages/agentcv/web-dist/`、`skills/` → `packages/agentcv/skills/`、根 `LICENSE` 与精简 `README.md` 入包。
- **Windows 兼容增强**：
  - 在 `packages/exporter/src/browser.ts` 的 Windows 系统浏览器候选中补入 **Microsoft Edge**（`msedge.exe`，位于 `Program Files (x86)\Microsoft\Edge\Application\msedge.exe` 等标准路径），使未装 Chrome 的 Windows 机器通过 `npx agentcv` 也能直接导出真矢量 PDF。
  - 修复 `apps/web/src/repositories/local.ts` 中硬编码 `split('/')` 改为 `split(/[/\\]/)`。

---

### 6.2 模块二：Electron 桌面客户端（`apps/desktop`）

#### A. 目录结构与构建打包方案
采用 **`electron-vite` + `electron-builder` + `electron-updater`**，在 Monorepo 中新增 `apps/desktop`：

```text
apps/desktop/
├── package.json                 # electron, electron-vite, electron-builder, electron-updater
├── electron.vite.config.ts      # Main + Preload 打包（内联 @agentcv/*，外部化 electron）
├── electron-builder.yml         # macOS DMG/ZIP (arm64+x64) & Windows NSIS/Portable (x64)
├── build/                       # 应用图标 icon.svg -> icon.icns / icon.ico / icon.png, entitlements.mac.plist
├── scripts/
│   ├── build-icons.mjs          # 从矢量品牌 SVG 生成全尺寸桌面图标资源
│   └── stage-resources.mjs      # 组装 web-dist、mcp-server/mcp.mjs、skills、LICENSE 进 resources/
└── src/
    ├── main/
    │   ├── index.ts             # 生命周期、单实例锁、open-file / Windows 启动参数处理
    │   ├── state-store.ts       # desktop-state.json 读写与窗口边界校验
    │   ├── server-host.ts       # 启动/切换 startDevServer、写入 ~/.agentcv/runtime.json
    │   ├── electron-exporter.ts # 内置 Chromium ExporterAdapter（printToPDF / CDP PNG / 测量）
    │   ├── menu.ts              # macOS / Windows 原生菜单与快捷键
    │   ├── ipc.ts               # 严格白名单 IPC 处理器（工作区/另存为/MCP 配置/更新）
    │   └── updater.ts           # GitHub Releases 更新检查（区分签名原地更新 vs 未签名跳转下载）
    └── preload/
        └── index.ts             # contextBridge 暴露类型安全的 window.agentcvDesktop
```

- **Renderer 复用策略**：桌面端不复制一份 React 源码，直接加载本地 loopback 服务托管的 `apps/web/dist`（开发态 `electron-vite dev` 时直连 `apps/web` Vite HMR 端口 `5173` + 本地 API 代理）。这样 Web、CLI、Desktop 三端前端始终只有一份代码。
- **pnpm 零符号链接坑打包策略**：`electron-vite` 将 Main/Preload 所需的全部 `@agentcv/*` 和纯 JS 依赖打成单文件产物；`stage-resources.mjs` 用 `esbuild` 单独打出 `resources/mcp-server/mcp.mjs`（同样零外部 `node_modules` 依赖）并拷贝 `apps/web/dist` 与 `skills/`。`electron-builder` 仅打包编译产物与 `extraResources`，彻底绕开 pnpm `.pnpm/` symlink 与 `asar` 解包问题。

#### B. 内置 Chromium 零依赖导出器（`electron-exporter.ts`）
实现 `packages/cli` 现有的 `ExporterAdapter` 接口，通过 `startDevServer({ exporter })` 直接注入：
1. **串行互斥队列**：导出与智能一页共用串行锁，防止并发弹窗或隐藏窗口泄漏；所有操作包在 `try/finally` 确保隐藏窗口必销毁。
2. **HTML 加载通道**：复用 `renderStandaloneResume(doc, opts)` 生成含内联 `data:` 资源的完整 HTML；由本地 loopback 服务提供带一次性随机 token 的内存只读路由 `GET /api/internal/render/:token`（读取即焚），隐藏 `BrowserWindow` 加载该 loopback URL（规避 Chromium `data:` URL 长度上限与 `file://` 安全限制），再等待 `document.fonts.ready` 与图片 `decode()` 完成。
3. **`exportResumePdf`**：
   - 调用 `win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } })`。
   - 复用现有 PDF 页数统计逻辑返回 `{ buffer, pageCount, byteLength }`，输出 100% 真矢量、文字可选、ATS 友好 PDF。
4. **`fitResumeOnePage`**：
   - 在隐藏 `BrowserWindow`（viewport `794×1123`）中加载文档，通过 `webContents.executeJavaScript()` 复用与 `packages/exporter/src/measure.ts` 完全相同的 DOM 高度测量与 CSS 变量探针（`--acv-margin-y`、`--acv-section-gap`、`--acv-line-height`、`--acv-font-size`），交由 `@agentcv/core` 的 `solveAutoFit()` 四阶求解并写回 Frontmatter。
5. **`exportResumePng`**：
   - 使用 `win.webContents.debugger`（CDP `1.3`）调用 `Emulation.setDeviceMetricsOverride({ width: 794, height: measuredHeightPx, deviceScaleFactor: 2, mobile: false })` + `Page.captureScreenshot({ format: 'png', captureBeyondViewport: true })`，保证即使在低分辨率笔记本屏幕上也能导出完整无截断的 2x Retina A4 PNG。

#### C. 桌面端与外部 AI Agent 协同（真零 `playwright-core` + 离线内置导出 worker）
- **彻底解耦 `playwright-core`**：将 `packages/cli/src/exporter-adapter.ts` 与 `packages/mcp/src/tools.ts` 中对 `@agentcv/exporter` 的顶层静态 `import` 改为**按需动态 `await import('@agentcv/exporter')`**。由此，桌面端 `resources/mcp-server/mcp.mjs` 彻底摆脱 `playwright-core`（零 `node_modules` 解包），桌面端与 CLI 双形态均不互相牵制。
- 桌面端内置独立打包的 `resources/mcp-server/mcp.mjs` 与 `resources/skills/`。
- 用户在顶栏「接入 AI Agent」弹窗点击一键配置，复用 `packages/cli` 的 `setupMcpHost()`（宿主 `command` 解析、启动自愈与 `~/.agentcv/active-workspace.json` 同步规则见 5.3 与 6.1.B），无系统 Node.js 的电脑同样可零障碍调用全部 13 个 MCP 工具。
- **桌面托管 MCP 的双态导出闭环（在线委托 + 离线内置 worker）**：
  1. **桌面端运行中**：MCP 调用 `fit_one_page` 或 `export_resume` 时，优先读 `~/.agentcv/runtime.json` 并携带 `X-AgentCV-Internal-Token` 委托给桌面端内部 loopback 端点执行（复用热启动中的内置 Chromium，毫秒级响应）。
  2. **桌面端已关闭（离线）**：其余 11 个读写/模板/图标工具直接原地读写磁盘；遇到 `fit_one_page` 或 `export_resume` 时，桌面托管的 `mcp.mjs` 以**一次性无界面 worker 模式**拉起内置 Electron 主二进制（`AgentCV --export-worker`，启动早期即跳过单实例锁，macOS 立即 `app.dock?.hide()`，Windows `show: false, skipTaskbar: true`，通过 stdin/stdout JSON 协议复用 `electron-exporter.ts` 完成测量/导出后立即退出）。
  3. **纯 CLI（无桌面端）场景**：沿用懒加载的 `@agentcv/exporter`（`playwright-core` + 系统 Chrome/Edge）。
  - 结论：只要安装了桌面端，**无论桌面窗口开着还是关着、无论电脑有没有装 Chrome 或 Node.js**，外部 AI Agent 调用全部 13 个 MCP 工具均 100% 可用。

#### D. 原生桌面体验打磨（「产品感」核心细节）
1. **窗口与标题栏融合**：
   - **macOS**：`titleBarStyle: 'hiddenInset'`、`trafficLightPosition: { x: 14, y: 18 }`。`apps/web` 检测 `window.agentcvDesktop?.platform === 'darwin'` 时，在 `TopBar` 与 `WorkspaceNav` 左侧自动留出 `78px` 安全边距，头部空白区启用 `-webkit-app-region: drag`，所有按钮/输入框/标签设 `no-drag`，完整延续 Apple 极简毛玻璃视觉。
   - **Windows**：`titleBarStyle: 'hidden'` + `titleBarOverlay`（高度与顶栏对齐，并在前端切换浅色/深色主题时通过 IPC 实时同步 `setTitleBarOverlay` 的背景色与图标色），顶栏右侧自动留出 Windows 窗口控制按钮安全区（`138px`）。
   - **启动防白屏**：窗口初始 `show: false`，预设与当前系统深浅色一致的 `backgroundColor`（`#f5f5f7` / `#111113`），监听 `ready-to-show` 后平滑展示。
2. **本地工作区与文件关联**：
   - 首次启动自动创建并打开 `~/Documents/AgentCV/`（若为空自动生成一份示例简历，确保打开即满屏可用而非空白报错）。
   - 顶栏/「我的简历」页增加当前目录胶囊（仅桌面端显示），支持：「切换工作区文件夹…」「在 Finder / 资源管理器中显示」「打开本地 `.md` 文件…」「最近使用的工作区」。
   - 支持系统级 `.md` 右键「打开方式 → AgentCV」（macOS `CFBundleDocumentTypes` + `open-file` 事件，Windows `fileAssociations` + `second-instance` 命令行参数），以及直接将 `.md` 文件拖入应用窗口打开（若文件在当前工作区外，询问「切换到该文件所在目录」或「复制到当前工作区」）。
3. **原生导出另存为**：
   - 桌面端点击「导出 PDF / PNG / MD」时，改为弹出系统原生 `dialog.showSaveDialog`（默认文件名取简历标题，记住上次导出目录），保存完成后显示带「在 Finder / 文件夹中显示」快捷按钮的轻量 Toast（不再走浏览器静默丢进 `Downloads`）。
4. **原生菜单与安全防护**：
   - 完整 macOS/Windows 应用菜单：新建简历、切换工作区、导入 Markdown、导出 PDF/PNG、切换 Visual/MD（`⌘M`/`Ctrl+M`）、智能一页、检查更新、接入 AI Agent。
   - 严格安全基线：`contextIsolation: true`、`nodeIntegration: false`、`sandbox: true`；拦截 `setWindowOpenHandler` 与 `will-navigate`，所有外部 `http/https/mailto` 链接交由系统默认浏览器打开，禁止在应用内导航到非 loopback 源。
5. **应用内更新检查（适配免签名现实）**：
   - `updater.ts` 通过 `electron-updater`（GitHub Releases provider）检查新版本。
   - **Windows NSIS 与已签名 macOS**：支持应用内下载并在退出/点击重启时安装更新。
   - **未签名 macOS（当前阶段）与 Windows Portable**：检测到新版本后展示温和顶部横幅/菜单提示，提供「查看更新日志 / 前往下载新版」按钮直达 GitHub Releases 页面，避免触发 Squirrel.Mac 签名校验报错。

---

### 6.3 模块三：跨平台 CI/CD 自动发布与 GitHub Pages

1. **`.github/workflows/release.yml`**（触发条件：推送 `v*.*.*` Tag 或手动 `workflow_dispatch`）：
   - **`verify` Job（ubuntu-latest）**：跑全仓 `typecheck`、`build`、全量 Vitest 单测、`packages/agentcv` 打包与 `npm pack` 离线冒烟校验。
   - **`build-mac` Job（macos-15）**：构建 `apps/desktop`，产出 `AgentCV-<ver>-arm64.dmg`、`AgentCV-<ver>-x64.dmg` 及对应 `.zip` / `latest-mac.yml`。
     - 当 `CSC_LINK` / `APPLE_ID` 等 Secrets 未配置时，显式设置 `CSC_IDENTITY_AUTO_DISCOVERY=false` 进行免签名干净出包；一旦后续配置完整 Secrets，自动切换为签名 + Apple Notarization。
   - **`build-win` Job（windows-latest）**：构建 `apps/desktop`，产出 `AgentCV-Setup-<ver>-x64.exe`（NSIS 安装器）、`AgentCV-Portable-<ver>-x64.exe` 及 `latest.yml`（同样支持可选 `WIN_CSC_LINK` 自动签名）。
   - **`publish-release` Job**：汇聚双端产物，生成 `SHA256SUMS.txt`，创建 GitHub Release，并在 Release 说明正文自动附带「免签名首次打开指引」（macOS 右键打开 / `xattr -cr /Applications/AgentCV.app`；Windows SmartScreen「更多信息 → 仍要运行」）。
   - **`publish-npm` Job**：若仓库已配置 `NPM_TOKEN`（或 OIDC Trusted Publishing），自动发布 `packages/agentcv` 为 `agentcv@<ver>`；未配置则明确跳过不阻塞桌面发布。
2. **`.github/workflows/pages.yml`**（触发条件：推送 `main`）：
   - `apps/web/vite.config.ts` 支持 `base: process.env.VITE_BASE_PATH || '/'`。
   - 以 `VITE_BASE_PATH=/agentcv/` 构建纯静态版 `apps/web/dist`，部署至 GitHub Pages，为 README 提供「0 秒在线试用」入口。
3. **README.md 入口重排**：
   - 将「快速开始」升级为三大零门槛入口：① **下载桌面版（macOS `.dmg` / Windows `.exe`）**（含免签名首次打开两行指引）；② **一行命令体验（`npx agentcv` + `agentcv setup-mcp`）**；③ **浏览器 0 秒在线试玩（GitHub Pages）**。原 `git clone` 编译步骤下移至「从源码构建与开发」章节。

---

## 7. 验证与交付门禁

实施阶段须满足以下真实运行验证（禁止仅凭单测/Mock 宣告完成）：
1. **CLI 自包含单包真实隔离验收**：执行 `npm pack` 生成 `agentcv-*.tgz`，在**仓库外的干净临时目录**解压安装并执行 `agentcv --no-open` 与 `agentcv setup-mcp --dry-run`，验证：
   - 零外部源码依赖下启动成功；
   - 默认不污染任意 cwd，正确定位/初始化工作区；
   - 访问本地页面 `0` 非预期 4xx/5xx、`0` Console 报错、全部可见图标与预览正常渲染；
   - 真矢量 PDF 导出与 `fit` 命令真实通过。
2. **Electron 桌面端真实运行 E2E（Playwright `_electron.launch()`）**：
   - 在本机真实拉起打包/构建后的 Electron 窗口；
   - 硬断言：`0` Console 报错、`0` 非预期 4xx/5xx、可见 `<img>` 均 `complete && naturalWidth > 0`；
   - 在**禁用外部 Chrome（设置无效 `AGENTCV_CHROME_PATH`）**条件下，验证 Electron 内置 `ExporterAdapter` 成功完成：① 真矢量 PDF 导出（校验 `%PDF-` 头、非空文本层、页数）；② 2x PNG 导出（校验 PNG IHDR 宽高）；③ 四阶 `fitOnePage` 收敛并写回磁盘；
   - 验证工作区目录切换、重启后持久化记忆、外部修改 `.md` 触发实时刷新以及 `ELECTRON_RUN_AS_NODE=1` 运行 `mcp.mjs` 的真实 MCP `initialize` + `tools/list` 握手；
   - 边看边改视觉验收：截图确认 macOS 隐藏标题栏下红绿灯不遮挡 `TopBar` / `WorkspaceNav` 任何按钮，深浅色切换及「接入 AI Agent」弹窗布局无溢出。
3. **本机安装包实际打包验证**：在当前 macOS 环境实际跑通 `pnpm --filter @agentcv/desktop pack:mac` 生成可安装的 `.dmg`，校验 `.app` 内 `resources/` 完整且无断链 pnpm symlink；Windows 构建由 GitHub Actions `windows-latest` 验证通过。

---

## 8. 设计师预设决策与留给实施者的空间

### 已由设计阶段预设的合理默认值与工程拍板（审批时可随时调整）
1. **默认简历目录**：`~/Documents/AgentCV/`（Windows 为 `%USERPROFILE%\Documents\AgentCV\`），桌面端与空参 `npx agentcv` 共享同一目录。
2. **npm 单包名称**：`agentcv`（当前 npm registry 空闲；若发布时被占用可回退 `@lileoo/agentcv`）。
3. **系统托盘与自启**：不做后台常驻托盘与开机自启，保持按需工具轻盈感。
4. **未签名 macOS 更新策略**：检测 GitHub Releases 新版本后给出「前往下载新版」引导，不强制调用会因未签名报错的自动替换。
5. **桌面端彻底去除 `playwright-core` + 离线 MCP 导出 worker**（Builder Check 补齐项）：通过懒加载解耦 `@agentcv/exporter`，桌面端关闭时由托管 MCP 以一次性无界面 `--export-worker` 模式调用内置 Electron 完成导出，实现全场景免 Chrome/免 `playwright-core`。
6. **MCP 宿主启动器解析策略**（Builder Check 补齐项）：优先复用系统 `node` + `~/.agentcv/run-mcp.mjs`；无系统 Node 机器自动回退 macOS Electron Helper / Windows Electron（`ELECTRON_RUN_AS_NODE=1`），并在桌面端启动时对移动/升级后的路径自愈；纯临时 `npx` 运行 `setup-mcp` 时提示全局安装或安装桌面端。
7. **MCP 动态跟随工作区优先级**（Builder Check 补齐项）：显式工具参数 > 显式绑定的 CLI/环境变量 > 存活桌面端 `runtime.json` > 持久化 `~/.agentcv/active-workspace.json` > 默认目录，既保证在桌面端切工作区后对话中的 Agent 实时跟随，又绝不劫持用户在独立 Git 仓库里显式绑定的简历会话。
8. **`docs/TRUTH.md` 同步时机**：随实施里程碑完成同步更新系统拓扑图、Owner 边界表与第 5 栏拍板记录。

### 留给实施计划（`writing-plans`）与构建者的自主空间
- 品牌图标 `icon.svg` 的具体几何路径设计与生成脚本实现细节（沿用 AgentCV 苹果极简文档+红/蓝点缀风格）。
- `electron-vite` 与 `esbuild` 的具体构建脚本参数拆解、代码分块方式。
- `TopBar` / `WorkspaceNav` 桌面端工作区胶囊与「接入 AI Agent」弹窗的具体 Tailwind 样式细节（实施期按本机实时预览「边看边改」打磨）。
- 三个里程碑的垂直切片任务编排（遵循 `AGENTS.md` 与跨层曳光弹规范）。
