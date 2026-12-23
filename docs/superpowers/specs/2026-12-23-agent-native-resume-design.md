# AgentCV — Agent-Native 双模式开源简历工作台设计文档

> **状态**：待审校与用户确认  
> **日期**：2026-12-23  
> **建议协议**：MIT（无商用限制、无传染性，允许社区自由使用与二次开发）  
> **建议工作名**：`AgentCV`（CLI：`agentcv`，包前缀：`@agentcv/*`；名称为默认提议，用户可随时替换）

---

## 1. 项目定位与核心动机（Intent & Why）

当前主流开源与商业简历工具存在明显割裂：
- **人类向在线工具**（如 CodeCV 商业站、Magic Resume、Reactive Resume）：可视化排版与模板生态好，但数据锁在网页表单或私有数据库里，协议带有商用限制或架构极重，AI 只能作为侧边栏“套壳聊天框”介入，无法融入开发者日常的终端 Agent 工作流。
- **Agent / 开发者向工具**（如 RenderCV、Resumx、各类 Resume Skill）：纯代码/Markdown/YAML 驱动，适合 LLM 读写和 Git 管理，但缺乏对中文求职场景友好的精细排版（多列对齐、行内大厂/技术图标、高校校徽、证件照、智能一页）与人类顺手的所见即所得微调界面。

**AgentCV 的核心命题**：用**一份人类可读、Git 友好、Agent 原生的扩展 Markdown 文件（`resume.md`）作为唯一真相源**，同时提供：
1. **iPhone / Apple 风格的浏览器双模式工作台**（可视化块编辑 ↔ Markdown 源码编辑 1:1 无损同步，兼顾极致触控与桌面手感）；
2. **原生 Agent 操作面**（CLI + MCP Server + `SKILL.md`），让 Claude Code、Codex、Antigravity、OpenClaw 等任意 Agent 都能以结构化、安全、可撤销的方式读写简历、检索图标、调排版与导出矢量 PDF；
3. **人机实时协同**：本地模式下 Agent 改完文件，浏览器实时无刷新呈现并可一键撤销；人在浏览器里拖拽排序或微调边距，本地 `.md` 立即落盘，Agent 下一轮立即可见。

---

## 2. 目标、非目标与反目标（Goals / Non-Goals / Anti-Goals）

### 2.1 目标（Goals）
1. **单文件真相（Single Source of Truth）**：内容、多列排版、行内图标、局部配色、模板与页面样式全部收敛在单份 `resume.md`（YAML Frontmatter + 扩展 Markdown）中，支持标准 Git 版本管理。
2. **双模式无损互转**：可视化块编辑器（Visual）与 Markdown 源码编辑器（MD）共享同一份标准 AST，来回切换不丢排版、不污染 Git diff。
3. **一流的矢量图标与中文求职排版体验**：复刻并升级 CodeCV 最受好评的体验——行内基线对齐的 `icon:xxx` 图标库（支持中英文别名检索、自定义 SVG 上传）、浮动证件照与校徽、多列横排、徽章标签、细粒度间距字号调节、智能一页、6 套高频中文/技术模板（换肤不丢内容）。
4. **真矢量、ATS 友好导出**：PDF 输出保证文字可选、链接可点击、图标矢量无锯齿，彻底告别 `html2canvas` 截图式模糊 PDF。
5. **双运行形态**：
   - **本地协同模式**：`agentcv dev resume.md` 启动本地服务，供浏览器与终端 Agent 实时联动；
   - **纯静态模式**：零后端一键部署（GitHub Pages / Vercel），浏览器离线使用、本地持久化、原生打印导出矢量 PDF，最大化开源项目试用转化率。
6. **iPhone / Apple 质感**：克制、流畅、可打断的弹簧动效与半透明层级，桌面与移动端均无“粗糙网页感”。

### 2.2 非目标（Non-Goals，MVP 明确不做）
- 不做用户账号体系、云端数据库、多租户 SaaS 或付费/水印机制。
- 不在前端内置自带 API Key 的聊天式 AI 弹窗（优先把 MCP / CLI / Skill 做到极致，让用户直接用自己最强的外部 Agent 协作）。
- MVP 阶段不做微信小程序（但核心 AST、图标注册表与模板 Token 协议保持纯 TS/跨端无关设计，天然预留后续小程序接入能力）。
- 不做复杂自由画布型设计器（如 Figma 式任意拖拽文本框，简历排版优先保证结构清晰与 ATS 友好）。

### 2.3 反目标（Anti-Goals：即便功能能跑也视为失败）
- **有损往返**：Visual 模式切到 MD 再切回 Visual，导致用户的多列块、图标、注释或换行被改乱。
- **位图 PDF**：导出 PDF 变成整页图片、文字不可复制或被招聘系统（ATS）解析为空白。
- **双源漂移**：前端渲染器一套逻辑、CLI/MCP 导出另一套逻辑，导致所见非所得。
- **协议污染**：从非商用或强传染开源仓库（GPL/AGPL/PolyForm NC）直接复制代码。
- **伪 Apple 风**：在高频键盘操作上滥用慢动画、不做 `:active` 按压反馈、在移动端触发输入框自动缩放或粘滞 hover。

---

## 3. 工程约束与团队分工（Constraints）

1. **开源协议红线**：本项目采用 **MIT** 协议；所有直接依赖库须为 MIT / Apache-2.0 / ISC / BSD / CC0。外部参考仓库（如 `resumx/resumx`）仅允许拉取到 `/Users/leo/files/awesome` 作为只读参考，禁止混入非商用代码。
2. **执行分工（用户已明确指定）**：
   - **Antigravity（主控 + UI 负责人）**：架构设计、接口契约审定、**全部 `apps/web` UI 界面、Apple/Emil 动效交互打磨**（遵守本地热更新“边看边改”规则）以及最终真浏览器端到端验收。
   - **本地 `codex` CLI（模型：`workbuddy/deepseek-v4.1-flash`）**：承担所有非 UI 工程包的实现与测试——`packages/core`、`packages/icons`、`packages/templates`、`packages/exporter`、`packages/cli`、`packages/mcp`、`skills/agentcv`。每个包由明确的类型契约与红绿单测门禁约束。
3. **运行时环境（已验证）**：Node.js `v25.8.0`、pnpm `10.18.3`、Git `2.53.0`、`codex-cli 0.179.0`。Monorepo 需兼容 Node.js `>= 20`。
4. **文档真相源**：仓库正式初始化时同步接入 `living-truth`（创建 `docs/TRUTH.md` 与 `AGENTS.md` 指针），后续所有架构拍板与术语变更同步落盘。
5. **交付质量门禁**：
   - 内环：各核心包全量 Vitest 单测（含 AST 往返快照测试、MCP 工具契约测试、智能一页收敛测试）。
   - 外环：真实浏览器 Playwright E2E（覆盖双模式切换、图标插入、模板切换、Agent 改写热同步、本地与静态双模式、PDF 文字可选校验），内置 `0` 非预期 `4xx/5xx`、`<img>` 全部 `complete && naturalWidth > 0`、`0` Console 报错硬断言。

---

## 4. 方案对比与选型理由（Approaches & Open-Source Rationale）

### 4.1 为什么不直接 Fork 现有开源简历项目
| 候选项目 | Stars / 活跃度 | 协议 | 淘汰理由 |
|---|---|---|---|
| `acmenlei/codecv` | 1.0k · 2024-03 停更 | 魔改非商用 GPL | **非 OSI 开源**（禁止商用）；源码停留在老旧 Vue3 + `@textbus/editor` + `html2canvas` 位图导出，远落后于商业站 |
| `JOYCEQL/magic-resume` | 11.8k · 活跃 | Apache-2.0 + 禁商用附加条款 | **非真开源**（附带严格商业限制）；纯 JSON 表单架构，无 Markdown 双模式 |
| `reactive-resume/reactive-resume` | 46.8k · 活跃 | MIT | 重型 SaaS 架构（NestJS + DB + Auth + MinIO + 表单 JSON），与轻量本地/Agent-Native 定位背道而驰 |
| `Renovamen/oh-my-cv` | 1.1k · 2024-07 停更 | GPL-3.0 | 强传染协议；无可视化块编辑模式，无 Agent/MCP 层 |
| `xitanggg/open-resume` | 9.0k · 2024-10 停更 | AGPL-3.0 | 网络服务强传染；欧美纯表单 + `@react-pdf/renderer`，不适配中文排版 |
| `cosen1024/resume-builder-skill` | 58 · 活跃 | PolyForm 非商用 | 禁商用协议，仅参考其中文求职工作流理念 |

### 4.2 备选实现方案权衡
- **方案 A（已选定）**：**单文件真相（`.md`）+ 同构核心包（pnpm Monorepo）+ 三入口（Web 双模式 / CLI / MCP & Skill）**
  - *优势*：人机 100% 共享同一套 AST 与渲染内核，MIT 协议纯净，兼顾「本地 Agent 实时协同」与「零后端静态在线体验」，且天然拆分出 UI（Antigravity）与核心引擎（Codex）的清晰边界。
  - *代价*：需要一次性设计严谨的 Tiptap ↔ 扩展 Markdown 无损双向转换层。
- **方案 B（否决）**：以 `resumx/resumx`（Apache-2.0）为底层依赖，外包 Web UI + MCP
  - *权衡*：虽能省去部分 CLI/PDF 脚手架，但 `resumx` 面向欧美排版，不支持多列容器、行内图标、`!c`/`!bg` 局部染色、浮动证件照/校徽与中文智能一页；硬改上游会演变为沉重的魔改 Fork。
- **方案 C（否决）**：全栈 Web 平台（SQLite/Postgres + 内置 AI 聊天框 + HTTP API）
  - *权衡*：对非开发者开箱聊天更友好，但把简历锁进数据库，破坏 Git 版本管理与纯静态体验，且引入重型后端与对话状态维护成本。

### 4.3 复用的成熟 MIT/Apache/CC0 底层轮子
| 能力域 | 选用开源库（协议） | 选择理由（为何不选竞品） |
|---|---|---|
| 可视化块编辑 | **Tiptap / ProseMirror**（MIT） | CodeCV 商业站同款已验证底座，自定义 Block Node（多列卡片）与 Inline Atom Node（`icon:xxx`）最成熟；优于 Slate/Lexical 的自定义节点稳定性 |
| Markdown 源码编辑 | **CodeMirror 6**（MIT） | 体积远小于 Monaco，原生支持移动端触控，自定义语法高亮与自动补全（`icon:`）极轻快 |
| Markdown 解析/序列化 | **unified / remark**（MIT） | 标准 mdast 管线，浏览器与 Node.js 完全同构，适合构建确定性无损往返转换 |
| 图标数据源 | **双层注册表**：内置层 **simple-icons**（CC0）+ **lucide-react**（ISC）；自定义层 **本地 `.agentcv/icons/` 目录 + UI 上传**（支持 SVG / 透明 PNG） | 开源仓库本体 100% MIT/CC0 合规无商标隐患；个人自用大厂标（如腾讯/美团/CSDN）与高校校徽放在本地自定义层，同样走 `icon:<slug>` 与 MCP 检索 |
| UI 底层原语与动效 | **React 19 + Vite 6 + Tailwind CSS v4 + Base UI + Motion**（全 MIT） | Base UI 原生提供 `transform-origin` 触发点感知与无障碍键盘交互；Motion 提供 Apple 风格可打断弹簧物理动效 |
| 矢量 PDF 导出 | **Playwright Chromium**（Apache-2.0，用于 CLI/MCP/本地模式）+ **原生 `@media print`**（纯静态模式） | 100% 复用同一套 HTML+CSS 渲染输出，保证矢量清晰、文字可选、ATS 兼容 |

---

## 5. 核心数据契约：`resume.md` 单一真相规范

### 5.1 文件结构
每份简历是一个独立 UTF-8 `.md` 文件，由 **YAML Frontmatter** 与 **扩展 Markdown 正文** 组成：

```markdown
---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#c8433d"
  textColor: "#1f2328"
  fontFamily: "noto-sans-sc"
  fontSize: 13.5          # px
  lineHeight: 1.55        # ratio
  marginX: 14             # mm
  marginY: 12             # mm
  sectionGap: 10          # px
  justify: true
  targetPages: 1          # 期望页数提示（用于溢出提醒与 fit 求解目标；实际渲染严格按上述显式样式值执行）
  customCss: ""
avatar:
  src: "./assets/avatar.jpg"   # 本地相对路径 或 data:image/...（静态模式）
  shape: "rounded"             # rect | rounded | circle
  x: 170                       # mm（相对 A4 左上角）
  y: 10                        # mm
  width: 24                    # mm
  height: 30                   # mm
  visible: true
schoolBadge:
  src: ""
  shape: "strip"               # strip | circle
  x: 14                        # mm
  y: 8                         # mm
  width: 36                    # mm
  height: 12                   # mm
  visible: false
---

### !bg[*张启航 - Agent 开发工程师*](#e7f3f8)

共青团员 | 138-6620-7531 | zhangqihang@zju.edu.cn | icon:github github.com/qihang-agent

## !c[教育](#d44c47)!c[背景](#448361)

::: start
**浙江大学** `985` `C9`
:::
**本科（专业前 5%）**
:::
**计算机科学与技术专业**
:::
**2022.09 - 2026.06**
::: end

- **曾获奖项**：国家奖学金；全国大学生数学建模竞赛一等奖

## !c[实习](#d44c47)!c[经历](#448361)

::: start
icon:bytedance **字节跳动**
:::
**Flow 团队 - AI 应用架构组**
:::
**Agent 开发实习生**
:::
**2026.03 - 2026.06**
::: end

负责模块：豆包深思考模式任务编排引擎 `LangGraph` `Function Calling` `MCP协议`
```

### 5.2 扩展 Markdown 语法规范（与 CodeCV 习惯对齐并严密定义）
| 语法 | 语义 | 渲染与兜底规则 |
|---|---|---|
| `::: start` … `:::` … `::: end` | 水平多列 Flex 行（通常 2–4 列，首列左对齐、末列右对齐、中间列自适应） | 仅支持块级顶层使用（不嵌套）；若缺少 `::: end`，解析器报结构校验 warning 并按普通段落安全降级，不崩溃 |
| `icon:<slug>` | 行内矢量图标（如 `icon:bytedance`, `icon:github`, `icon:zju`） | 解析为行内原子节点，高度 `1.05em`、基线微调对齐；未命中的 `<slug>` 渲染为可点击替换的温和占位徽标（不吞掉原始 token） |
| `!c[text](#hex)` | 行内自定义前景色文本（支持相邻串联，如双色标题） | 仅接受合法 `#RGB`/`#RRGGBB` Hex 色值，防 XSS 注入 |
| `!bg[text](#hex)` | 行内/标题背景高亮块（内部可嵌套加粗/斜体） | 仅接受合法 Hex 色值，圆角柔和内边距 |
| `` `Tag` `` | 行内技能/荣誉胶囊标签 | 在简历主题 CSS 中映射为浅色底+主题色字的圆角 Pill Badge |
| 标准 Markdown | 标题（`#`/`##`/`###`）、加粗/斜体、有序/无序列表、链接、表格、分割线 | 完全按 CommonMark / GFM 语义保留 |

### 5.3 章节寻址与无损往返原则
- **章节切分模型（Section Addressing）**：
  - 首个 `##` 之前的顶部内容为固定章节 `id: "header"`（个人信息区）。
  - 每个 `##` 标题至下一个 `##` 之前的内容为一个独立章节，拥有确定性 `sectionId`（从纯文本标题去掉 `!c[...]` 等装饰后生成 slug，如 `教育背景` → `sec-教育背景`，重复标题自动附加 `-2` 后缀）以及 0-based `index`。
  - 所有预览区悬浮排序（↑ / ↓ / 删除）和 Agent 工具（`patch_section` / `reorder_sections` / `delete_section`）都基于同一套 `SectionModel` 操作，保证人机操作结果完全一致。
- **双向无损往返与 Diff 洁净契约（工程拍板）**：
  - `parseResumeMarkdown(md) -> ResumeDocument { frontmatter, ast, sections, rawSource, sectionSpans, diagnostics }`
  - `serializeResumeMarkdown(doc) -> string`
  - **Frontmatter 保真**：采用 CST 级 YAML 库（`yaml` Document API）原地修改字段，保留用户手写的 YAML 注释与键顺序。
  - **按章节范围局部拼接（Span-Tracked Splicing）**：MCP / CLI / 预览区的 `patch_section`、`reorder_sections`、`delete_section` 仅修改目标章节对应的原文区间，**未触碰章节保持原始字节不动**，保证 Git diff 极度干净。
  - **Visual ↔ MD 转换保真**：Tiptap 与 `ResumeDocument.ast` 通过专用双向适配器映射；HTML 注释（`<!-- ... -->`）作为不透明注释节点保留；编辑过的章节采用规范化序列化，二次往返结果 byte-for-byte 幂等。

---

## 6. 系统拓扑与 Monorepo 边界

```text
agentcv/
├── docs/
│   ├── TRUTH.md                       # Living Truth 项目真相（立项后初始化）
│   └── superpowers/specs/             # 设计文档与实施计划
├── packages/
│   ├── core/                          # [纯 TS, 零 DOM 依赖] Frontmatter/MD AST 解析、序列化、Section Patch、校验、智能一页参数求解
│   ├── icons/                         # [纯 TS] 矢量 SVG 注册表、中英文别名搜索、内置图标集编译脚本、自定义 SVG 校验器（防 XSS）
│   ├── templates/                     # [TS + CSS + MD] 6 套 Scoped CSS 模板皮肤、字体栈定义、Starter Markdown 样本
│   ├── exporter/                      # [Node TS] Playwright Chromium 矢量 PDF / 高清 PNG 导出与 A4 实际高度测量器
│   ├── cli/                           # [Node TS] `agentcv` 命令行 + 本地热同步 Server (HTTP + WebSocket + 文件监听 + 历史快照)
│   └── mcp/                           # [Node TS] MCP Server (stdio 优先，可选 Streamable HTTP)，复用 core + icons + exporter
├── apps/
│   └── web/                           # [React + Vite + Tailwind v4 + Tiptap + CodeMirror 6 + Motion + Base UI] Apple 风格双模式 UI
└── skills/
    └── agentcv/SKILL.md               # 给 Claude Code / Codex / OpenClaw 用的标准 Agent Skill
```

### 数据与状态 Owner 边界
| 领域 | 唯一 Owner | 约束 |
|---|---|---|
| 文档语法、AST、章节增删改排、样式 Schema 校验 | `packages/core` | Web、CLI、MCP 禁止各自写正则解析或拼接 `resume.md` |
| 图标索引、别名搜索、SVG 安全清洗 | `packages/icons` | 所有 SVG 入库/上传前经安全白名单清洗（禁止 `<script>` / `on*` 事件） |
| HTML/CSS 渲染结构（A4 画布 DOM 骨架 + Scoped CSS） | `packages/templates` + `packages/core` 共享渲染函数 | 浏览器预览与 Playwright PDF 导出渲染**完全同一套 HTML 结构与样式表** |
| 本地磁盘落盘、乐观并发控制（Revision Hash）、跨进程变更日志与历史快照 | `packages/cli` 的 WorkspaceService（被 CLI 与 MCP 共同调用） | 原子写入（写临时文件后 `rename`）+ 目录级文件锁（`.agentcv/.lock`），写入前校验 `expectedRevision`，同步追加 `.agentcv/journal.jsonl` 变更摘要供 `agentcv dev` 跨进程读取 |
| 静态模式本地持久化（IndexedDB） | `apps/web` 的 StorageAdapter | 通过统一 `DocumentRepository` 接口与本地 WebSocket 模式解耦，UI 组件无感切换 |

---

## 7. 关键子系统设计

### 7.1 本地协同模式 vs 纯静态模式（双模式运行时）
- **本地协同模式（`agentcv dev [resume.md]`）**：
  - 启动本地服务（默认 `http://127.0.0.1:4310`，端口占用自动递增），托管构建好的 `apps/web`（开发期代理 Vite）。
  - 提供 REST + WebSocket：
    - `GET /api/doc`：返回 `{ path, content, revision, parsed, historyCount }`
    - `PUT /api/doc`：携带 `{ content, expectedRevision, source: "web" | "agent", summary }`，原子落盘并在 `.agentcv/history/` 留增量快照（默认保留最近 50 份，可配）。
    - `POST /api/assets`：接收证件照/校徽/自定义 SVG 上传，存入 `.agentcv/assets/` 并返回相对路径（校验文件类型与大小上限 5MB）。
    - `POST /api/export/pdf` & `POST /api/export/png`：调用 `packages/exporter` 生成真矢量 PDF / 高清 PNG。
    - `WS /ws`：监听文件变更（`chokidar` 防抖 + hash 去重，避免自身写入触发回环）；外部 Agent 通过 MCP 改完文件后，`agentcv dev` 读取 `.agentcv/journal.jsonl` 中匹配新 revision 的变更摘要；若外部 Agent 未走 MCP 而是直接改了 `resume.md`，则本地对比上一份快照自动识别变动章节——两种途径均在 150ms 内热更新浏览器并弹出顶部毛玻璃轻提示（`Agent 已更新「实习经历」 · 查看 Diff / 撤销`）。
  - **并发冲突策略**：若客户端提交时的 `expectedRevision` 落后于磁盘最新版本，返回 `409 Conflict` 并附带最新内容与变更摘要，前端提供“保留我的 / 采用最新 / 查看对比”三选一，绝不静默丢数据。
- **纯静态模式（Zero-Backend）**：
  - 检测到无本地服务时自动切入 `StaticRepository`：多份简历存于浏览器 IndexedDB，内置 6 套模板一键创建；支持直接打开/保存本地 `.md` 文件（File System Access API + 通用上传/下载兜底）；证件照/校徽转压缩 WebP/PNG DataURL 或 IndexedDB Blob 存本地；PDF 导出走隔离 A4 `@media print` 原生矢量打印。

### 7.2 图标与徽章系统（`packages/icons`）
- **双层图标注册表架构（开源内置层 + 用户自定义层）**：
  1. **内置开源层（随 MIT 仓库发布，100% 合规零版权风险）**：
     - `tech-brand`：精选自 `simple-icons`（CC0）的科技品牌与技术栈矢量图标（如 `github`, `gitlab`, `bytedance`, `alibabacloud`, `baidu`, `huawei`, `xiaomi`, `google`, `apple`, `nvidia`, `python`, `typescript`, `react`, `vue`, `nextjs`, `docker`, `kubernetes`, `pytorch`, `langchain`, `huggingface`, `postgresql`, `redis` 等）。
     - `contact-ui`：精选自 `lucide`（ISC）的电话、邮箱、微信、定位、网站、学历、奖项、论文、星星等通用简历图标。
     - **兜底徽章**：未命中的 `icon:<slug>` 渲染为温和可点击替换的圆角首字母/占位徽标，不吞掉原始 token。
  2. **用户自定义层（本地 `.agentcv/icons/` 目录 + UI 上传 + `agentcv icons add`，不进入开源仓库本体）**：
     - 支持放入个人自用的大厂与平台标（如腾讯、美团、京东、CSDN、OpenAI、Microsoft 等）及高校标，接受**安全清洗后的 SVG** 或**高清透明 PNG/WebP**（优先使用官方公开矢量 SVG 以保证 PDF 无限清晰；无矢量源时支持透明高分图或通过图像生成工具定制装饰图标）。
     - 支持可选 `.agentcv/icons/manifest.json` 配置中英文检索别名与分类；加载后与内置图标享受完全一致的 `icon:<slug>` 行内渲染与 MCP `search_icons` 检索能力。
     - 高校校徽同时保留 CodeCV 同款的独立上传浮层（`schoolBadge`，支持长条形/圆形自由拖拽缩放）。
- **搜索体验**：中英文别名混合检索（搜“字节”/“byte”命中 `bytedance`；自定义层配置别名后搜“腾讯”/“CSDN”/“浙大”即可命中）。
- **渲染一致性**：内联 `<svg>`（或自定义高分图标 `<img>`）统一按 `1.05em` 高度基线微调对齐；矢量图标支持 `brand`（品牌原色）与 `monochrome`（跟随 `currentColor`）一键切换。

### 7.3 模板体系与「智能一页」算法
- **首批 6 套内置模板（全 Scoped CSS + Starter Markdown）**：
  1. `agent-engineer`：Agent / AI 开发工程师（紧凑单栏、双色 H2、多列头、高信息密度技术徽章）
  2. `classic-cn`：大厂校招 / 社招通用经典（清晰分割线、沉稳商务配色、适配全行业）
  3. `banner-modern`：顶栏色块现代风（深蓝/墨绿顶栏反白姓名与联系方式，适合产品/前端/运营）
  4. `sidebar-two-col`：每节左标签（`##` 章节标题固定窄左栏）右内容（正文宽右栏）的双栏横排结构（纯 Scoped CSS 映射到现有扁平 `SectionModel`，换肤零配置、零数据丢失，适合 3 年以上社招与管理岗）
  5. `academic-cn`：考研复试 / 科研学术风（含初试成绩表/论文发表/科研竞赛分区）
  6. `dark-geek`：暗黑终端极客风（深色底 + 代码高亮点缀，适合开源作者/安全/底层工程师）
- **智能一页（Auto-Fit One Page）确定性求解语义（工程拍板）**：
  - **渲染永远由显式样式驱动**：Web 预览与 Playwright PDF 导出严格按照 Frontmatter 中的 `marginY`、`sectionGap`、`lineHeight`、`fontSize` 渲染，**不在渲染期隐式缩放**，彻底杜绝预览与 PDF 漂移。
  - **智能一页是显式求解动作**（点击 UI「智能一页」按钮 / CLI `agentcv fit` / MCP `fit_one_page`）：测量当前 A4 实际内容高度 $H_{\text{actual}}$ 与目标单页安全高度 $H_{\text{target}} = 297\text{mm} \times \text{targetPages}$，按视觉破坏度从低到高的**四阶梯度**自动步进求解，并将收敛后的显式样式值**写回 Frontmatter**（写前自动存历史快照，支持一键回退）：
    1. 压缩上下页边距 `marginY`（下限 `8mm`）
    2. 压缩模块间距 `sectionGap` 与列表项间距（下限 `4px`）
    3. 压缩行高 `lineHeight`（下限 `1.32`）
    4. 微调正文字号 `fontSize`（下限 `11.5px`）
  - 若四阶全部触底仍溢出超过目标页数：**绝不强行缩放变形或裁切文字**，返回结构化结果 `{ fitted: false, overflowMm, suggestedTrimLines }`——UI 温和提示“内容超出约 X 行，建议精简”，MCP 返回值直接指引 Agent 精简冗余描述。
- **中文字体策略**：提供系统字体优先栈（苹果苹方/冬青黑体/思源黑体/思源宋体/霞鹜文楷等本地字体检测 + 可选本地字体目录加载），无强制外网字体阻塞，保证离线环境与 Playwright PDF 导出秒级稳定。

### 7.4 Agent-Native 接口（CLI + MCP + Skill）
#### CLI 命令（均支持 `--json` 机器可读输出）
- `agentcv init [file] --template <name>`：初始化一份可运行的简历 `.md`
- `agentcv dev [file] [--port 4310] [--open]`：启动本地实时协同工作台
- `agentcv inspect [file] --json`：返回章节结构、字数统计、页数评估与语法诊断
- `agentcv icons search <query> --json`：检索可用图标 `slug`
- `agentcv style set [file] --template ... --theme-color ...`：更新 Frontmatter 样式
- `agentcv fit [file]`：执行智能一页收敛并回报是否成功及溢出估算
- `agentcv export [file] --format pdf|png|html --out <path>`：导出矢量 PDF / PNG / 独立 HTML
- `agentcv mcp [file]`：以 stdio 模式启动 MCP Server（可选绑定默认简历路径）

#### MCP Server 工具集（`packages/mcp`）
> **目标文件解析优先级（所有读写/导出 Tool 均支持可选 `path?: string`）**：Tool 参数 `path` > `agentcv mcp [file]` 启动参数 > 环境变量 `AGENTCV_FILE` > 当前工作目录 `./resume.md`。这样既支持项目内零配置单文件协作，也支持全局注册一个 MCP Server 跨仓库操作任意简历。

| Tool | 核心参数 | 行为与返回值 |
|---|---|---|
| `read_resume` | `path?` | 返回 `path`, `revision`, `frontmatter`, `sections[]`, `rawMarkdown`, `diagnostics` |
| `patch_section` | `path?`, `sectionId`, `markdown`, `expectedRevision`, `summary?` | 精准替换单个章节正文（保留其他章节原始字节与 Frontmatter），返回新 `revision` + diff 摘要 |
| `add_section` | `path?`, `title`, `markdown`, `afterSectionId?`, `expectedRevision` | 新增章节并自动同步预览 |
| `delete_section` | `path?`, `sectionId`, `expectedRevision` | 删除指定章节（自动生成可回退快照） |
| `reorder_sections` | `path?`, `sectionIds[]`, `expectedRevision` | 重排全部章节顺序 |
| `update_style` | `path?`, `patch`（模板/主题色/边距/字体/证件照开关等）, `expectedRevision` | 局部更新 Frontmatter 样式（保留注释） |
| `search_icons` | `query`, `category?`, `limit?` | 返回匹配图标的 `slug`、名称、分类与用法 `icon:<slug>` |
| `fit_one_page` | `path?`, `apply?: boolean` | 用真实排版引擎测量溢出，求解最优显式样式；`apply: true` 时写回 Frontmatter，返回 `{ fitted, overflowMm, appliedStyle }` |
| `export_resume` | `path?`, `format: "pdf" \| "png"`, `outputPath?` | 导出矢量 PDF/PNG 并返回路径、页数与文件大小 |
| `list_templates` | — | 返回所有内置模板 ID、适用场景与配色说明 |

#### Agent Skill（`skills/agentcv/SKILL.md`）
- 面向 Claude Code / Codex / OpenClaw 等终端 Agent：定义标准简历协作 SOP——先 `read_resume` 读现状 → 严禁编造经历与数据（缺失指标必须反问用户）→ 用 `search_icons` 选精准大厂/技术图标 → 用 `patch_section` 局部修改 → 调 `fit_one_page` 控一页 → `export_resume` 导出验证。

### 7.5 iPhone / Apple 风格 Web UI 规范（`apps/web`）
严格遵循 `/apple-design`、`/emil-design-eng` 与 `/mobile-native`：
- **桌面双栏架构与多页预览策略（工程拍板）**：
  - 桌面端**无论 Visual 还是 MD 模式均采用左右分栏**：左侧在 Tiptap 块编辑与 CodeMirror 6 源码之间瞬切（`⌘+M`），右侧始终由共享的 `packages/templates` 渲染引擎实时呈现 A4 纸张——既保持所见即所印、彻底消除预览与 PDF 漂移，也让编辑器不受 6 套模板复杂布局干扰。
  - A4 预览画布采用**连续 A4 宽画布 + 柔和虚线 `297mm` 分页参考线 + 顶部实时页数/溢出胶囊**（如 `1 / 1 页` 或 `超出 38mm · 一键智能一页`），避免脆弱的客户端 DOM 拆页黑魔法，真实分页由 `@media print` / Playwright Chromium 精确完成。
- **视觉与材质**：
  - 顶栏与悬浮工具条采用 Apple 风格半透明毛玻璃（`backdrop-filter: blur(20px) saturate(180%)` + 1px 微亮内描边），内容在下方流畅滚动，拒绝死板厚重边框与花哨渐变。
  - 浅色（暖纸白画布背景 `#f5f5f7` + 纯白 A4 纸张微柔阴影）与深色模式无缝切换，对比度与文字清晰度优先。
  - A4 纸张区保持绝对克制与精准（所见即所印），一切工具控件围绕纸张轻盈浮现。
- **物理感与克制微交互**：
  - 全部按钮按压即时反馈（`:active { transform: scale(0.97) }`，100–160ms `cubic-bezier(0.23, 1, 0.32, 1)`）。
  - 键盘快捷键切换（`⌘+M` 切 Visual/MD、`⌘+S` 保存、`⌘+K` 图标/命令面板）**零入场动画**，毫秒级响应。
  - Popover（颜色、字号、图标选择器）从触发按钮处缩放展开（`transform-origin` 感知）；移动端样式面板与模板抽屉采用可跟手拖拽、速度继承、中途可打断的弹簧 Bottom Sheet（`damping: 1.0`，轻甩带惯性投影）。
  - 全面支持 `prefers-reduced-motion` 与 `prefers-reduced-transparency`。
- **移动端原生触控基线**：
  - `100dvh` 视口、`viewport-fit=cover` + `env(safe-area-inset-*)`、`-webkit-tap-highlight-color: transparent`、移动端输入框字号 `>= 16px`（绝不禁用缩放）、所有 hover 样式包裹在 `@media (hover: hover) and (pointer: fine)` 中。
- **人机协同可视化细节**：
  - Visual 模式下，多列 `::: start` 渲染为优雅的可编辑卡片列，`icon:xxx` 渲染为可点击更换的行内芯片，支持 `/icon` 与 `/cols` 斜杠命令。
  - 预览区悬停任一模块浮现极简胶囊操作（上移 / 下移 / 删除）；Agent 写入时触发顶部灵动轻通知，支持一键查看变更并回滚上一快照。

---

## 8. 决策归属清单（已拍板 vs 我方提议 vs 交由实现阶段决策）

### 用户已明确拍板
- 采用 **方案 A**：单文件真相（`.md`）+ 同构核心包（pnpm Monorepo）+ 三入口（Web / CLI / MCP）。
- **iPhone / Apple 风格 UI**，保留 CodeCV 级别的双模式编辑（可视化块编辑 ↔ Markdown 源码）、高质感图标/校徽体系与多场景模板。
- **双层图标策略**：开源仓库仅内置合规开源图标（`simple-icons` + `lucide`），个人自用大厂/平台标（如腾讯、美团、CSDN 等）与高校标走本地自定义图标层（`.agentcv/icons/` + UI 上传，支持 SVG 与高清透明图）。
- 轮子不重复造，外部参考可拉至 `/Users/leo/files/awesome`，但不盲目复用带商用限制或过时的开源项目。
- **分工**：UI 界面由 Antigravity 负责打磨，非 UI 核心执行交由本地 `codex`（DeepSeek v4.1 Flash）。
- 接入 `living-truth`；微信小程序后续再做，不入 MVP。

### 我方工程拍板（审阅设计文档时如有异议可直接调整）
1. **桌面双栏架构**：无论 Visual 还是 MD 模式，左侧切编辑器（Tiptap / CodeMirror 6），右侧始终是共享模板引擎渲染的 A4 实时预览，杜绝预览与 PDF 漂移。
2. **Diff 洁净往返**：Frontmatter 用 CST 级 `yaml` Document API 保留注释；MCP/CLI/预览区的章节修改用源码区间拼接，未动章节保持原始字节不动；Visual 编辑支持 HTML 注释节点并保证二次序列化幂等。
3. **智能一页为显式求解写回**：渲染严格读取 Frontmatter 显式样式值（不再做隐式渲染期缩放），点击「智能一页」或调用 `fit_one_page` 时测量并把收敛参数写回 Frontmatter（自动留快照可撤销）。
4. **MCP 多文件与跨进程热同步**：所有 MCP 工具均支持可选 `path?`（默认回退启动参数 → `AGENTCV_FILE` → `./resume.md`）；跨进程通过原子落盘 + 文件锁 + `.agentcv/journal.jsonl` 与 `agentcv dev` 联动，实现精确变更提示与一键撤销。
5. **`sidebar-two-col` 采用纯 CSS 每节左标签右内容映射**：与现有扁平 `SectionModel` 零配置兼容，保证 6 套模板无损互切。
6. **Web 多页预览采用连续 A4 宽画布 + `297mm` 虚线分页参考线**：避免脆弱的浏览器拆页 DOM 黑魔法，真实分页交给 `@media print` / Playwright Chromium。
7. **默认工作名与协议**：`AgentCV`（CLI `agentcv`），**MIT** 开源协议，首批内置 6 套模板，不内置网页聊天框，本地快照保留最近 50 份。

### 明确交由后续计划与实现阶段决策（Left to the Builder）
- 内部目录细分、ESLint/Prettier/Biome 与 Vitest 具体配置。
- `packages/icons` 构建期打包与按需懒加载 chunk 切分策略（保证首屏体积轻快）。
- `packages/exporter` 复用系统已装 Chromium 与 Playwright Chromium 的探测优先级。
- `apps/web` 内状态管理库选型（如 Zustand vs React Context）及具体 Tailwind v4 Token 命名。
- 与 `codex exec` 对接的自动化任务编排脚本细节（如 `-s workspace-write` 与测试验证门禁）。
