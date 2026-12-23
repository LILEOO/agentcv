# AgentCV V2.1 设计文档：独立整页工作区与整页图标统一缩放

## 1. 目标与动机
- **图标更清晰且可整页统一调节**：现有行内图标写死 `1.05em` 偏小；默认放大至 `1.25em`，并在 Frontmatter `style` 中新增整页级 `iconScale`（`0.85 ~ 1.80`，步进 `0.05`），通过「风格与排版」面板一个滑块统一控制整份简历的所有内置与自定义图标，同时同步到 Web 预览、Playwright PDF 与 Agent CLI/MCP。
- **「我的简历」与「模板中心」升级为独立整页**：彻底移除覆盖在编辑器之上的毛玻璃弹窗，让多简历管理与 10 套岗位模板画廊拥有完整视口空间与清晰的页面层级。

## 2. 范围与边界（Non-Goals / Anti-Goals）
- **保留为编辑器内浮层**：`风格与排版`、`证件照 / 校徽`、`历史版本`、`插入图标` 需要对照右侧 A4 预览实时微调，不拆成独立页面。
- **不做逐个图标独立字号语法**：严禁为单个 `icon:<slug>` 发明复杂行内尺寸语法，保持 Markdown 正文干净简洁。
- **不做重型服务端路由**：采用前端 Hash 路由（`#/editor`、`#/resumes`、`#/templates`），保证本地 CLI 服务与纯静态部署（GitHub Pages / Vercel）零配置兼容，并支持浏览器前进/后退。

## 3. 架构方案（Approaches）
- **方案 A（已选定）：两级页面模型（文件库独立顶栏 ↔ 全屏编辑器）**
  - `#/resumes`（我的简历）与 `#/templates`（模板中心）共享简洁应用顶栏（`AgentCV` 标识 + `我的简历` / `模板中心` 切换 + `返回当前编辑` / `导入 .md` / 深浅色切换），把全部纵向与横向空间留给大缩略图网格。
  - `#/editor`（全屏分栏编辑器）保持专注排版，顶栏左上角提供 `← 我的简历` 返回按钮，中部保留 `模板中心` 直达入口。
  - 启动 `agentcv dev <file>` 默认直接进入 `#/editor`（保持 CLI 与 Agent 工作流零额外点击；访问 `#/resumes` 或 `#/templates` 可直达对应整页）。
- **方案 B（否决）：三页常驻同一套全局 Tab 顶栏**
  - 会挤压原本工具项密集的编辑器顶栏或迫使增加双层顶栏，牺牲纵向 A4 预览高度。

## 4. 核心改动与数据契约
1. **`packages/core`（Schema 唯一 Owner）**：
   - `ResumeStyle` 新增 `iconScale: number`（默认值 `1.25`，合法范围 `0.85 ~ 1.80`），兼容旧文档缺省值自动回落 `1.25`。
   - `updateFrontmatter` 与 `parseResumeMarkdown` 自动解析并保留 `style.iconScale`。
2. **`packages/templates`（共享渲染唯一 Owner）**：
   - `renderResumeHtml()` 在 `.acv-page` 注入 `--acv-icon-size: <iconScale>em`。
   - `.acv-icon`、`.acv-icon svg`、`.acv-icon-img` 与 `.acv-icon-missing` 统一读取 `var(--acv-icon-size, 1.25em)`，保证 SVG 与自定义图片图标、Web 预览与 Playwright PDF 100% 同源一致。
3. **`packages/cli` & `packages/mcp`**：
   - 核验 `update_style` / `patchStyle` 透传并校验 `iconScale`，允许外部 Agent 直接调整整份简历图标大小。
4. **`apps/web`（UI 与页面路由）**：
   - 新增轻量 Hash 视图状态（`#/editor`、`#/resumes`、`#/templates`），切换页面前若存在未落盘草稿立即触发静默保存。
   - 新增 `WorkspaceNav.tsx`（列表/模板页共享顶栏），将 `MyResumesModal` 升级为 `MyResumesPage.tsx`，将 `TemplateGalleryModal` 升级为 `TemplateGalleryPage.tsx`（更大 A4 缩略图、标题完整不截断、响应式多列布局、无毛玻璃弹窗壳）。
   - `TopBar.tsx` 左上角改为 `← 我的简历` 导航按钮；`StylePopover.tsx` 滑块区新增「图标大小」滑块（`0.85x ~ 1.80x`，显示 `1.25×` 及快捷双击/点击复位默认）。
   - `VisualEditor.tsx` 编辑器内联图标同步响应 `iconScale`，保持所见即所得。

## 5. 验收标准
- 默认打开简历时，行内图标以 `1.25em` 清晰呈现；在「风格与排版」拖动「图标大小」滑块，预览即时变化并写入 `.md` Frontmatter，刷新与导出 PDF 均保持一致。
- 点击 `← 我的简历` 与 `模板中心` 均进入独立全屏页面（无弹窗遮罩），浏览器前进/后退正常，切换或新建简历后无缝进入 `#/editor`。
- 全仓单测、构建与 Playwright E2E（含真浏览器 `0` 报错与 `0` 4xx/5xx 断言）全部通过。
