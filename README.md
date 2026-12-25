<div align="center">

# AgentCV

**源码开放（非商用免费）· 文件优先（Markdown-First）· 人机同构的 Agent-Native 简历工作台**

让人在 Apple 级双模式界面中丝滑排版，让 AI Agent 通过 CLI / MCP / Skill 精准协作改写，共同维护同一份纯文本 `.md` 简历，一键导出真矢量、ATS 友好的高清 PDF。

[![License: PolyForm Noncommercial 1.0.0](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-orange.svg)](LICENSE)
[![CI](https://github.com/LILEOO/agentcv/actions/workflows/ci.yml/badge.svg)](https://github.com/LILEOO/agentcv/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MCP](https://img.shields.io/badge/MCP-13%20Tools-6d28d9)](packages/mcp)
[![Icons](https://img.shields.io/badge/Built--in%20Icons-139%20CC0%2FISC-c8433d)](packages/icons)

[快速开始](#快速开始) · [核心特性](#核心特性) · [AI Agent 接入（MCP + Skill）](#接入-ai-agentmcp--skill) · [扩展 Markdown 语法](#扩展-markdown-语法) · [139+ 矢量图标体系](#双层矢量图标体系内置-139-个--本地自定义) · [架构与开发](#monorepo-架构)

</div>

---

## 界面预览

### 1. 双模式分屏编辑器（可视化块编辑 ↔ Markdown 源码 · 可拖拽缩放 / 一键收起）
![AgentCV Workbench Editor](docs/assets/workbench-editor.png)

### 2. 模板中心独立整页（10 套原创满页岗位范本 · 真实 A4 缩略图）
![AgentCV Template Gallery](docs/assets/template-gallery.png)

### 3. 我的简历独立整页（无限多简历工作区 · 副本派生 · 回收站保护）
![AgentCV My Resumes](docs/assets/my-resumes.png)

---

## 核心特性

- **单一真相源（Markdown-First）**：每份简历都是由 YAML Frontmatter（风格、主题色、字体、页边距、图标倍率、证件照/校徽坐标）与扩展 Markdown 正文构成的独立 `.md` 文件——人类可读、Git 可版本管理、Agent 读写零门槛。
- **双模式无损编辑（Visual ↔ MD）**：
  - **可视化块编辑（Tiptap）**：多列横排卡片、行内矢量图标芯片、`/icon` 与 `/cols` 斜杠命令、拖拽调整证件照/校徽。
  - **Markdown 源码编辑（CodeMirror 6）**：自定义语法高亮、`icon:` 中英文别名自动补全。
  - **`⌘ + M` 零动画瞬切**：二次往返 byte-for-byte 幂等；支持 `24% ~ 62%` 1:1 拖拽分屏与 `⌘ + \` 一键收起编辑区专注看简历。
- **「岗位模板」与「视觉风格」彻底解耦**：
  - **10 套原创满页岗位模板**：覆盖 Agent 开发工程师、多模态大模型算法、AI 全栈、后端（Java/Go）、前端/跨端、资深架构师、AI 产品经理、计算机学硕考研复试、银行管培生/金融风控、开源极客/系统底层。
  - **6 套纯 Scoped CSS 无损皮肤**：`agent-engineer`、`classic-cn`、`banner-modern`、`sidebar-two-col`、`academic-cn`、`dark-geek`，随时一键换肤不丢失任何已写内容。
  - **整页统一图标倍率（`style.iconScale`）**：默认 `1.25×`，滑块支持 `0.85× ~ 1.80×` 整页统一缩放，Web 预览、PDF 导出与 MCP 完全一致。
- **无限份「我的简历」多文档工作区**：独立全屏页管理多份简历（针对不同 JD 一键创建副本、重命名、导入 `.md` 并兼容 CodeCV 导出格式、软删除安全移入 `.agentcv/trash/`），支持浏览器前进/后退（`#/editor`、`#/resumes`、`#/templates`）。
- **Agent-Native 三位一体（CLI + MCP + Skill）**：
  - 13 个结构化 MCP 工具 + `resume://current` 资源，精准按章节区间 `patch_section` 改写，保留未改章节与 YAML 注释原字节。
  - 跨进程原子文件锁 + `409` 乐观并发冲突保护 + `.agentcv/history/` 50 份快照 + `.agentcv/journal.jsonl` 实时通知浏览器弹出撤销胶囊。
- **真矢量 PDF 与四阶「智能一页」**：基于 Playwright Chromium 导出文字可选、字体内嵌、ATS 友好的矢量 PDF 与高 DPI PNG，杜绝 `html2canvas` 模糊位图；四阶梯度求解器自动收敛至目标页数并写回 Frontmatter。
- **双运行形态**：本地 `agentcv dev` 与终端 Agent 实时协同；同时支持零后端纯静态部署（IndexedDB 多简历离线存储 + 浏览器原生矢量打印）。

---

## 快速开始

三种零克隆入口，按使用习惯任选其一：

### 1. 下载桌面版（推荐 · 零 Node / 零 Chrome 依赖）

前往 [GitHub Releases](https://github.com/LILEOO/agentcv/releases/latest) 下载对应平台安装包：

- **macOS**：`AgentCV-<version>-arm64.dmg`（Apple Silicon）或 `AgentCV-<version>-x64.dmg`（Intel）
- **Windows**：`AgentCV-Setup-<version>-x64.exe`（安装向导）或 `AgentCV-Portable-<version>-x64.exe`（绿色便携版）

桌面端内置 Chromium 与 MCP 服务，默认工作区位于 `~/Documents/AgentCV/`（Windows 为 `%USERPROFILE%\Documents\AgentCV\`），开箱即可编辑、智能一页并导出真矢量 PDF。

> **免签名首次打开指引**：macOS 首次请右键点击 `AgentCV.app → 打开`，若仍提示无法验证或已损坏，执行 `xattr -cr /Applications/AgentCV.app`。Windows 若弹出 SmartScreen，点击「更多信息 → 仍要运行」。

### 2. 一行命令立即体验（`npx agentcv`）

需要本机已安装 Node.js `>= 20`：

```bash
# 自动初始化 ~/Documents/AgentCV/resume.md 并打开本地工作台（当前目录已有 resume.md 时直接打开）
npx agentcv

# 一键将 AgentCV MCP + 内置 Skill 接入 Claude Code / Cursor / Codex / Antigravity
npx agentcv setup-mcp
```

> 若希望 MCP 离线毫秒级冷启动，推荐全局安装：`npm i -g agentcv`（或直接使用桌面版内置一键接入）。

### 3. 0 秒在线试玩（GitHub Pages）

打开 [https://lileoo.github.io/agentcv/](https://lileoo.github.io/agentcv/) 直接在浏览器体验（纯前端 IndexedDB 多简历存储 + 浏览器原生矢量打印，数据保留在本机浏览器）。

### 常用 CLI 命令

```bash
# 打开指定简历文件（可加 --no-open 禁用自动打开浏览器）
npx agentcv ./my-resume.md --port 4390

# 基于 10 套岗位模板初始化新简历（如 agent-dev / backend-java-go / cs-grad-interview）
npx agentcv init ./my-resume.md --template agent-dev

# 检索内置 + 自定义矢量图标（支持中英文别名）
npx agentcv icons search 字节
npx agentcv icons search 美团

# 添加个人自定义 SVG / PNG 图标到本地 .agentcv/icons/
npx agentcv icons add ./custom-logo.svg --slug mylogo --name 我的图标 --aliases 校徽,公司

# 一键四阶「智能一页」排版收敛并写回 Frontmatter
npx agentcv fit ./my-resume.md

# 导出真矢量 PDF 或高 DPI PNG
npx agentcv export ./my-resume.md --format pdf --out my-resume.pdf
npx agentcv export ./my-resume.md --format png --out my-resume.png
```

---

## 接入 AI Agent（MCP + Skill）

### 1. 一键自动配置（推荐）

- **桌面端**：打开应用顶栏「接入 AI Agent」弹窗，点击对应宿主一键写入配置并同步内置 Skill（无系统 Node.js 时自动使用桌面端内置运行时）。
- **命令行**：执行 `npx agentcv setup-mcp`（支持 `--host claude|cursor|codex|agy|all`、`--workspace <dir>`、`--install-skills|--no-skills`、`--dry-run`）。

### 2. 手动配置 MCP Server（可选）

也可在 **Claude Code / Codex / Cursor / Antigravity** 等客户端中手动加入：

```json
{
  "mcpServers": {
    "agentcv": {
      "command": "npx",
      "args": ["-y", "--package=agentcv", "agentcv-mcp", "/absolute/path/to/resumes/my-resume.md"]
    }
  }
}
```

### 3. 内置 Agent Skill

[skills/agentcv/SKILL.md](skills/agentcv/SKILL.md)（及 [skills/agentcv-coach/SKILL.md](skills/agentcv-coach/SKILL.md)）会随桌面端与 `setup-mcp` 自动安装，规范 Agent 遵循「先读后改、严禁编造经历、先查图标再插入、按章节局部 `patch_section`、`fit_one_page` 收敛、导出校验」的完整闭环。

### 4. 13 个结构化 MCP 工具一览

| 工具名 | 作用 |
|---|---|
| `list_resumes` | 列出当前工作目录下所有 `.md` 简历与元数据 |
| `create_resume_from_template` | 基于 10 套岗位模板新建一份简历文件 |
| `duplicate_resume` | 为特定岗位 JD 派生简历副本 |
| `list_templates` | 查询 10 套岗位模板与 6 套无损 CSS 视觉风格 |
| `read_resume` | 读取当前简历 Frontmatter、章节列表、revision 与正文 |
| `patch_section` | 仅替换指定章节正文，原字节保留其他章节与 YAML 注释（带乐观锁防覆盖） |
| `add_section` | 新增章节并插入指定位置 |
| `delete_section` | 删除指定章节 |
| `reorder_sections` | 重排简历章节顺序 |
| `update_style` | 局部更新皮肤、主题色、字体、边距、字号与 `iconScale` 图标倍率 |
| `search_icons` | 中英文别名检索内置 139 个与本地自定义矢量图标 |
| `fit_one_page` | 测量真实 A4 渲染高度并执行四阶智能一页收敛 |
| `export_resume` | 导出真矢量 PDF 或高清 PNG |

---

## 扩展 Markdown 语法

AgentCV 完整兼容标准 GFM Markdown，并扩展了面向中文高密度简历的轻量语法（兼容 CodeCV 导出的 `.md` 文件）：

| 语法 | 效果说明 | 示例 |
|---|---|---|
| `icon:<slug>` | 行内矢量图标（随 `style.iconScale` 统一缩放） | `icon:bytedance **字节跳动**` |
| `::: start ... ::: ... ::: end` | 自适应多列横排（公司/部门/职位/时间） | 见下方示例 |
| `` `Tag` `` | 行内技术栈 / 荣誉胶囊徽章 | `` `LangGraph` `MCP` `985` `` |
| `!c[文本](#hex)` | 主题色或自定义色文字 | `!c[核心成果](#c8433d)` |
| `!bg[文本](#hex)` | 浅色高亮背景胶囊 | `!bg[*Agent 开发工程师*](#e7f3f8)` |

```markdown
---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#c8433d"
  fontSize: 13.5
  lineHeight: 1.42
  marginX: 12
  marginY: 11
  sectionGap: 8
  iconScale: 1.25
  justify: true
  targetPages: 1
---

# 张启航

!bg[Agent 开发工程师 · 2026 届本科](#e7f3f8)

icon:phone 138-6620-7531 | icon:mail zhangqihang@example.com | icon:github github.com/qihang-agent

## 实习经历

::: start
icon:bytedance **字节跳动**
:::
**Flow 团队 - AI 应用架构组**
:::
**Agent 开发实习生**
:::
**2026.03 - 2026.09**
::: end

- 负责多智能体任务编排，基于 `LangGraph` 与 `MCP` 统一接入 40+ 工具，复杂任务成功率提升至 **89%**。
```

---

## 双层矢量图标体系（内置 139 个 + 本地自定义）

1. **内置合规开源层（139 个矢量 SVG，零外链依赖）**：
   - **105 个科技大厂 / 平台 / 技术栈品牌图标**（来源 `simple-icons` CC0-1.0，支持中英文别名秒搜）：
     - **中国互联网与硬件**：`bytedance`（字节跳动）、`alibaba`（阿里巴巴）、`alibabacloud`（阿里云）、`alipay`（支付宝/蚂蚁）、`taobao`（淘宝）、`meituan`（美团）、`qq`（腾讯 QQ）、`wechat`（微信）、`xiaohongshu`（小红书）、`kuaishou`（快手）、`baidu`（百度）、`huawei`（华为）、`harmonyos`（鸿蒙）、`xiaomi`（小米）、`dji`（大疆）、`tripdotcom`（携程）、`netease`（网易）、`oppo`、`honor`、`lenovo`、`bilibili`（B站）、`zhihu`（知乎）、`csdn`、`juejin`（掘金）、`gitee`、`weibo`、`douban`、`apifox`、`antdesign`
     - **全球科技与 AI**：`google`、`apple`、`meta`、`amazon`、`aws`、`nvidia`、`tesla`、`intel`、`amd`、`qualcomm`、`arm`、`netflix`、`uber`、`stripe`、`openai`、`claude`、`anthropic`、`googlegemini`、`huggingface`、`langchain`、`ollama`、`perplexity`、`vercel`、`cloudflare`、`supabase`、`notion`、`linear`、`figma`、`github`、`gitlab`、`x`、`youtube`、`tiktok`、`discord`、`telegram`
     - **学术与工程栈**：`arxiv`、`semanticscholar`、`kaggle`、`leetcode`、`python`、`typescript`、`go`、`rust`、`cplusplus`、`openjdk`、`swift`、`kotlin`、`react`、`vuedotjs`、`nextdotjs`、`flutter`、`tailwindcss`、`vite`、`nodedotjs`、`spring`、`springboot`、`fastapi`、`pydantic`、`pytorch`、`docker`、`kubernetes`、`linux`、`postgresql`、`mysql`、`redis`、`mongodb`、`kafka`、`elasticsearch`、`nginx`、`graphql`、`grafana`、`prometheus`、`opentelemetry`、`jenkins`、`githubactions`
   - **34 个通用简历 UI 图标**（来源 `lucide` ISC）：`phone`、`mail`、`map-pin`、`globe`、`link`、`graduation-cap`、`briefcase`、`award`、`trophy`、`code`、`terminal`、`cpu`、`database`、`sparkles`、`star` 等。
2. **本地自定义层（`.agentcv/icons/` + Web 图标库一键上传）**：
   - 对于未收录于 `simple-icons` 的特定品牌标（如腾讯企业标、高校校徽、竞赛徽章等），直接拖入网页「图标库」弹窗或运行 `agentcv icons add` 即可本地使用，自动执行 SVG XSS 清洗并无缝导出矢量 PDF。

---

## Monorepo 架构

| 包 / 目录 | 职责 |
|---|---|
| [`packages/core`](packages/core) | 零 Node 依赖同构核心：扩展 Markdown AST、CST YAML 保注释更新、章节区间精准拼接、四阶智能一页求解器 |
| [`packages/icons`](packages/icons) | 139 个内置矢量图标注册表、中英文别名检索、SVG XSS 清洗器、本地自定义图标加载器 |
| [`packages/templates`](packages/templates) | 10 套原创满页岗位模板、6 套无损 Scoped CSS 视觉皮肤、前后端共享的 A4 HTML/CSS 渲染器 |
| [`packages/exporter`](packages/exporter) | 按需动态加载的 Playwright Chromium / 系统 Edge 真矢量 PDF / 高 DPI PNG 导出与真实 A4 高度测量 |
| [`packages/cli`](packages/cli) | `WorkspaceService`（原子锁、409 冲突保护、50 份快照、`journal.jsonl`）、`workspace-pointer`、`setup-mcp`、本地 HTTP/WS 服务与 CLI |
| [`packages/mcp`](packages/mcp) | 13 个标准 MCP 工具与 `resume://current` 资源（支持按次动态工作区解析） |
| [`packages/agentcv`](packages/agentcv) | 自包含 `npx agentcv` 单包分发组装产物（`esbuild` + `web-dist` + `skills`） |
| [`apps/web`](apps/web) | React 19 + Vite 6 + Tailwind v4 + Tiptap + CodeMirror 6 独立整页与双模式前端工作台 |
| [`apps/desktop`](apps/desktop) | Electron（`electron-vite` + `electron-builder`）双端桌面客户端，内置 Chromium 导出与免 Node MCP 托管 |
| [`skills/agentcv`](skills/agentcv) | 外部 AI Agent 协作 SOP Skill（含 `agentcv-coach` 简历辅导 Skill） |

---

## 从源码构建与开发

### 环境要求
- **Node.js** `>= 20`
- **pnpm** `>= 9`

```bash
git clone https://github.com/LILEOO/agentcv.git
cd agentcv

# 安装依赖并构建全部子包与前端产物
pnpm install
pnpm build

# 启动 Web 开发模式 / 桌面端开发模式
pnpm dev:web
pnpm dev:desktop

# 全仓类型检查与全量测试
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm --filter @agentcv/desktop test:e2e

# 本地打包桌面端 / 自包含 CLI 单包
pnpm pack:mac
pnpm pack:win
pnpm pack:cli
```

欢迎阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 参与贡献。

---

## 商标与版权声明

- 本项目源码、10 套岗位模板范本与 6 套排版皮肤均采用 **[PolyForm Noncommercial License 1.0.0](LICENSE)** 发布（不可商用，商业使用须经作者书面同意）。
- 内置品牌矢量图标来源于 [Simple Icons](https://simpleicons.org/)（CC0 1.0 Public Domain）与 [Lucide](https://lucide.dev/)（ISC License）；所有品牌商标归其各自所有者所有，仅用于个人简历中的履历标识展示。

## 许可协议与商业授权（License & Commercial Use）

本项目采用 **[PolyForm Noncommercial License 1.0.0](LICENSE)**：

- **免费允许（非商业用途）**：个人制作与投递自己的简历、个人学习与研究、非营利学术用途、个人本地自部署使用。
- **禁止未经授权的商业用途**：未经作者书面同意，不得将本项目（或其修改/衍生版本）用于任何商业用途，包括但不限于：对外提供商业化托管/SaaS 服务、集成进商业软件或企业商业化运营、转售/收费模板打包或付费培训分发。
- **商业授权联系**：如需商业使用、企业内部部署或商业合作，请联系作者获取书面商业授权：**[kurtallison8956@gmail.com](mailto:kurtallison8956@gmail.com)**。

Copyright © 2026 LILEOO (AgentCV). All commercial rights reserved.
