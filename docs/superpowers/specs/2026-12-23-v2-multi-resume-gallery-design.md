# AgentCV V2 Design — Multi-Resume Workspace, 10-Template A4 Gallery, Style Decoupling & Resizable Split Pane

> **Status**: Approved by user (2026-12-23)  
> **Scope**: Upgrade AgentCV MVP from single-file workbench + 6 skin drawer to full multi-resume workspace + 10 full-page MIT-original job templates + 6 decoupled CSS style skins + Apple resizable/collapsible split pane.

## 1. Core Decisions
1. **Decouple Resume Templates (Content Blueprints) from Style Skins (Pure CSS Themes)**:
   - `STYLE_SKINS` (6 pure CSS skins: `agent-engineer`, `classic-cn`, `banner-modern`, `sidebar-two-col`, `academic-cn`, `dark-geek`) live inside「风格与排版」and switch visual appearance with zero content loss.
   - `RESUME_TEMPLATES` (10 full-page, CodeCV-density, 100% MIT-original Chinese/tech job blueprints) live in a full-viewport frosted-glass「模板中心」A4 thumbnail gallery with category filters.
   - Backward compatibility: `frontmatter.template` continues to identify the active CSS skin ID; `TEMPLATE_CATALOG` and `getTemplate()` remain exported alongside new `STYLE_SKINS`, `RESUME_TEMPLATES`, `getResumeTemplate()`, and `getStyleSkin()`.
2. **Unlimited "我的简历" Multi-Resume Workspace (Local & Static)**:
   - Local mode manages all resume `.md` files in the workspace root directory (ignoring `README.md`, `AGENTS.md`, `LICENSE`, `docs/`, `packages/`, `apps/`, `skills/`, `.agentcv/`). Supports list, switch active file, create from template, duplicate, rename, import `.md` (including CodeCV-exported `.md`), and safe delete (move to `.agentcv/trash/`).
   - Static mode upgrades IndexedDB to store `resumes[]` + `activeId` with identical unlimited CRUD.
   - CLI/MCP exposes `/api/resumes/*` HTTP endpoints plus 3 new MCP tools (`list_resumes`, `create_resume_from_template`, `duplicate_resume`).
3. **Resizable & Collapsible Split Pane + Icon Boundary Spacing**:
   - Drag handle between editor and A4 preview (`24%`–`62%`, 1:1 Pointer Capture, double-click resets to `42%`, persisted in `localStorage`).
   - One-click collapse/expand left editor (`⌘+\`) for focused full-width A4 review.
   - Auto-pad spaces around inserted `icon:<slug>` tokens when adjacent to non-whitespace characters so icons never glue into surrounding text (`753icon:github1`).

## 2. The 10 Full-Page Original MIT Resume Templates
1. `agent-dev` — Agent 开发工程师（AI / Agent · skin: `agent-engineer`）
2. `multimodal-llm` — 多模态大模型算法工程师（AI 算法 / 科研 · skin: `agent-engineer`）
3. `ai-fullstack` — AI 应用全栈开发工程师（AI 应用 / 全栈 · skin: `banner-modern`）
4. `backend-java-go` — 后端开发工程师（Java / Go）（互联网技术 · skin: `classic-cn`）
5. `frontend-mobile` — 前端 / 移动端开发工程师（互联网技术 · skin: `banner-modern`）
6. `senior-architect` — 资深技术专家 / 架构师（社招 / 管理 · skin: `sidebar-two-col`）
7. `ai-product-manager` — 高级产品经理 / AI 产品（产品 · skin: `sidebar-two-col`）
8. `cs-grad-interview` — 计算机学硕考研复试简历（考研 / 学术 · skin: `academic-cn`）
9. `bank-mt-finance` — 银行管培生 / 金融风控（金融 / 银行 · skin: `classic-cn`）
10. `systems-dark-geek` — 开源极客 / 系统安全工程师（系统 / 极客 · skin: `dark-geek`）
