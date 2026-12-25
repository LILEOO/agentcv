# AgentCV 当前真相

> 本文件是项目当前真相；`docs/superpowers/` 等其他文档只是历史记录，冲突时以本文件为准。

## 1. 定位与主流程
- AgentCV 是采用 **PolyForm Noncommercial License 1.0.0**（非商用免费，商用需作者 `kurtallison8956@gmail.com` 书面授权）的、**文件优先（Markdown-First）**、**人机同构**的 Agent-Native 简历工作台，以单份扩展 Markdown 文件（`resume.md`）为唯一真相源，同时服务人类浏览器双模式编辑（Apple/iPhone 风格 Visual ↔ MD）与外部 Agent（CLI + MCP + `SKILL.md`）协同修改及真矢量 PDF 导出。

### 核心术语与避用词
- **单文件真相（`resume.md`）**：每份简历都是由 YAML Frontmatter（样式/风格/浮层坐标）与扩展 Markdown 正文构成的独立 `.md` 文件（避用：数据库简历、表单 JSON 主存储）。
- **岗位模板（Resume Template）**：带完整行业/岗位范本内容与推荐默认风格的简历起点，用于「模板中心」新建或套用（避用：把纯 CSS 换肤叫模板）。
- **视觉风格（Style Skin）**：6 套纯 Scoped CSS 排版皮肤，用于「风格与排版」面板无损换肤，绝不修改简历正文（避用：皮肤与范本混为一谈）。
- **多简历工作区（My Resumes）**：本地目录多 `.md` 简历文件集合（删除安全移入 `.agentcv/trash/`）与静态模式 IndexedDB 多文档集合，无数量上限。
- **双层图标注册表**：仓库内置合规开源层（`simple-icons` + `lucide`）与本地自定义层（`.agentcv/icons/` + UI 上传）组成的统一 `icon:<slug>` 体系（避用：私有 iconfont CDN）。
- **显式智能一页**：通过测量真实 A4 高度按四阶梯度求解并把收敛后的显式样式值写回 Frontmatter 的动作（避用：渲染期隐式缩放）。

### 系统拓扑与 Owner 边界
```mermaid
flowchart LR
  Pages["GitHub Pages (纯静态试用)"] --> Web["apps/web (React 19 + Vite 6)"]
  Desktop["apps/desktop (Electron · DMG / EXE)"] -->|"主进程直启 loopback"| DevSrv["packages/cli (WorkspaceService)"]
  Desktop -->|"注入 ExporterAdapter"| ElecExp["Electron 内置 Chromium"]
  Desktop -->|"ELECTRON_RUN_AS_NODE=1"| Agent["外部 Agent (CLI / MCP / run-mcp.mjs)"]
  NPX["packages/agentcv (npx agentcv)"] --> DevSrv
  NPX --> Agent
  Web <-->|"HTTP + WS /ws"| DevSrv
  Agent <-->|"原子锁 + journal.jsonl"| DevSrv
  Agent -.->|"runtime.json / active-workspace.json"| Desktop
  DevSrv <-->|"单文件真相"| File[("resume.md + .agentcv/")]
  Web --> Core["packages/core + icons + templates"]
  DevSrv --> Core
  DevSrv --> Exp["packages/exporter (playwright-core)"]
  Web -.->|"无后端纯静态模式"| IDB[("IndexedDB + @media print")]
```

| 核心数据 / 能力 | 唯一写入 Owner | 允许调用方 / 禁止跨层路径 | 契约方式 |
|---|---|---|---|
| 文档语法、AST、章节拼接、样式 Schema | `packages/core` | 允许：web / cli / mcp / templates；禁止：其他包各自正则改 `resume.md` | 同构 TS API |
| 图标注册、别名检索、SVG XSS 清洗 | `packages/icons` | 允许：templates / web / cli / mcp；禁止：未清洗 SVG 直接注入 DOM | 同构 TS API |
| A4 HTML/CSS 共享渲染骨架 | `packages/templates` | 允许：web 预览、exporter PDF、desktop 导出；禁止：预览与导出各写一套 DOM/CSS | `renderResumeHtml()` |
| 磁盘原子落盘、409 冲突保护、快照与 journal | `packages/cli` (`WorkspaceService`) | 允许：cli / mcp / local HTTP API / desktop；禁止：绕过锁和版本校验直写 | 文件锁 + 原子 rename |
| 共享活跃工作区指针（`~/.agentcv/active-workspace.json`） | `packages/cli` (`workspace-pointer`) | `apps/desktop` 切目录/简历经此模块原子写入；`setup-mcp --workspace` 通过宿主 `AGENTCV_FILE` 固定目标工作区以免劫持运行中的桌面端；`packages/mcp` 按次只读 | 原子 rename JSON |
| 外部 AI 宿主配置与启动器（`setup-mcp` / `~/.agentcv/run-mcp.mjs` / `install-state.json`） | `packages/cli` (`setup-mcp`) | CLI 命令与 `apps/desktop` IPC/启动自愈共用同一实现；禁止桌面端与 CLI 双套配置合并 | `setupMcpHost()` / `syncInstalledMcpHosts()` |
| 桌面端壳、窗口状态（`desktop-state.json`）与运行时发现（`~/.agentcv/runtime.json`） | `apps/desktop` (`StateStore` / `RuntimeRegistry` / `ElectronExporterAdapter`) | 启动写 `runtime.json`（`0600`）、退出删除；`packages/mcp` 仅校验 `pid` 与 token 后委托导出或离线 `--export-worker` | `ExporterAdapter` + loopback token |
| 自包含 npm 单包组装（`agentcv`） | `packages/agentcv` | 仅聚合 `packages/*` + `apps/web/dist` + `skills/*`；禁止在包内编写业务逻辑 | `esbuild` 单文件产物 |

## 2. 当前生效规则
### 开源与版权红线
- 本仓库对外发布协议为 **PolyForm Noncommercial License 1.0.0**（个人非商业免费，任何商业用途须经作者 `kurtallison8956@gmail.com` 书面同意）；所有上游直接依赖须保持 MIT / Apache-2.0 / ISC / BSD / CC0 干净宽松协议，严禁引入 `codecv`、`magic-resume`、`oh-my-cv`、`open-resume`、`cosen1024/resume-builder-skill` 代码。
- 内置矢量图标库包含 139 个合规开源图标（105 个 `simple-icons` CC0 科技/大厂/技术栈图标 + 34 个 `lucide` ISC 通用图标）；未收录于 `simple-icons` 的个人自用商标或高校校徽存本地自定义层 `.agentcv/icons/`（已入 `.gitignore`），绝不提交未授权素材进公开仓库。

### 渲染与导出
- 桌面端 Visual 与 MD 模式均采用左编右览分栏；Web 预览与 Playwright PDF 严格读取 Frontmatter 显式样式值，禁止 `html2canvas` 位图式 PDF 导出。
- 工程执行分工：Antigravity 负责 `apps/web` UI 质感打磨（`/apple-design` + `/emil-design-eng` + `/mobile-native`）与 E2E 终验；本地 `codex`（`workbuddy/deepseek-v4.1-flash`）负责 `packages/*` 非 UI 核心工程。

## 3. ⛔ 已废弃 / 明确不做
- 账号体系 / 云端数据库 / 付费去水印 → 保持本地文件优先 + 零后端静态模式。
- 网页内置套壳 AI 聊天框 → 专注 CLI + MCP + `SKILL.md` 让外部强 Agent 协同。
- 微信小程序（MVP 阶段） → 暂不做，通过纯 TS 核心包与样式 Token 预留后续兼容能力。

## 4. ⚠️ 代码与真相不一致（待清理）
（暂无）

## 5. 拍板记录
| 日期 | 决定 | 否决了什么 | 原因 |
|---|---|---|---|
| 2026-12-23 | 方案 A：单文件 `.md` + 同构 Monorepo + Web/CLI/MCP 三入口（MIT） | Fork `codecv`/`magic-resume`、绑定 `resumx` 上游、重型全栈 SaaS | 规避非商用协议污染与欧美语法局限，保证人机同构与纯静态可试用 |
| 2026-12-23 | 双层图标注册表（开源内置层 + 本地 `.agentcv/icons/` 自定义层） | 将未授权国内大厂/高校原版 SVG 直接内置进 MIT 仓库 | 开源仓库零商标风险，同时个人本地可自由使用大厂/CSDN/校徽图标 |
| 2026-12-23 | 显式智能一页写回 Frontmatter + 跨进程 `.agentcv/journal.jsonl` 联动 | 渲染期隐式缩放、脆弱的跨进程 IPC 代理 | 杜绝 Web 预览与 PDF 漂移，兼容 MCP 与直接磁盘编辑两种 Agent 途径 |
| 2026-12-23 | 岗位模板（10 套满页原创 MIT 范本）与视觉风格（6 套无损 CSS 皮肤）解耦，并支持无限份「我的简历」多文档工作区 | 模板与皮肤混为一体、直接抄袭 CodeCV 版权文本、单文件固定工作台 | 对齐用户选模板心智、杜绝 MIT 仓库版权风险、满足多岗位投递与 Agent 多版本派生 |
| 2026-12-23 | V2.1：整页统一图标倍率 `style.iconScale`（默认 `1.25`，范围 `0.85~1.80`）落盘 Frontmatter；「我的简历」与「模板中心」升级为方案 A 独立全屏页（Hash 路由 `#/resumes`、`#/templates`、`#/editor`） | 写死 `1.05em` 或逐个图标独立尺寸语法、毛玻璃模态弹窗承载模板中心与我的简历 | 让图标默认更清晰且整页统一可调，释放完整视口浏览多简历与 10 套模板画廊，同时保持编辑器顶栏清爽与静态部署零配置 |
| 2026-12-23 | 仓库对外发布协议切换为 **PolyForm Noncommercial License 1.0.0**（商业授权联系 `kurtallison8956@gmail.com`），并通过方式 A 重建干净初始历史推送至公开仓库 | 继续使用 MIT 允许无条件商用、在 MIT 上硬拼非商用条款 | 保护作者商业化权利（个人求职免费，商用须书面授权），同时保持所有上游依赖为宽松开源协议以确保双协议商业授权合法无负担 |
| 2026-12-25 | 产品化双通道分发：自包含 `npx agentcv` 单包（`esbuild`）+ **Electron** 桌面端（`electron-vite` + `electron-builder` + `electron-updater`），内置 Chromium 经 `ExporterAdapter`（含离线 `--export-worker`）零 Chrome 依赖导出，配合 GitHub Actions 免签名双端出包与 GitHub Pages 演示站 | Tauri v2 + Sidecar、Electrobun、Pake（`tw93/Pake`）、仅发 `npx` 不做桌面端 | 内置 Chromium 彻底消除 macOS/Windows 双内核排版差异与本机 Chrome/Node 依赖，`ELECTRON_RUN_AS_NODE=1` 免重写托管 13 个 MCP 工具；Pake 无法托管本地服务，Tauri/Electrobun 默认 WebView 缺跨端一致 `printToPDF` |
