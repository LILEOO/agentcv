# AgentCV MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Follow this plan task-by-task respecting the DAG dependencies and execution ownership split: **Antigravity** owns Task 1 (tracer-bullet skeleton), Tasks 7–8 (`apps/web` Apple-style UI with live visual iteration), and Task 9 (real-browser E2E release gate); **local `codex` CLI (`workbuddy/deepseek-v4.1-flash`)** executes AFK non-UI engineering packages (Tasks 2–6) via `codex exec -s workspace-write` against each task's exact interfaces and TDD gates. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **AgentCV** (MIT), a Markdown-first, Agent-Native open-source resume workbench with a single-file `.md` source of truth, Apple/iPhone-style Visual↔Markdown dual-mode Web UI (both local live co-editing and zero-backend static mode), dual-layer vector icon registry, 6 Scoped CSS templates, deterministic one-page fit solver, vector PDF export, CLI, MCP Server, and `SKILL.md`.

**Architecture:** pnpm Monorepo with isomorphic TypeScript packages (`@agentcv/core`, `@agentcv/icons`, `@agentcv/templates`, `@agentcv/exporter`, `@agentcv/cli`, `@agentcv/mcp`) plus `apps/web` (React 19 + Vite 6 + Tailwind CSS v4 + Tiptap + CodeMirror 6 + Base UI + Motion). A single shared HTML+CSS template renderer drives both the right-hand A4 Web preview and headless Playwright Chromium PDF export, guaranteeing zero preview-vs-PDF drift; cross-process Agent↔Web coordination uses atomic writes, advisory locks, revision hashes, and `.agentcv/journal.jsonl`.

**Tech Stack:** Node.js `>=20` (verified `v25.8.0`), pnpm `10.x`, TypeScript 5.8, Vitest, Playwright, `unified`/`remark`, `yaml` (CST Document API), `simple-icons`, `lucide-react`, `@modelcontextprotocol/sdk`, `chokidar`, React 19, Vite 6, Tailwind CSS v4, Tiptap (ProseMirror), CodeMirror 6, `@base-ui-components/react`, `motion`.

**Spec:** `docs/superpowers/specs/2026-12-23-agent-native-resume-design.md`

---

## Global Constraints

- **License (MIT):** All shipped code and direct dependencies must be MIT / Apache-2.0 / ISC / BSD / CC0. Never copy code from `acmenlei/codecv`, `JOYCEQL/magic-resume`, `Renovamen/oh-my-cv`, `xitanggg/open-resume`, or `cosen1024/resume-builder-skill`. Optional read-only reference clones (e.g., `resumx/resumx`) live strictly under `/Users/leo/files/awesome`.
- **Single Source of Truth:** `packages/core` owns all Markdown/Frontmatter parsing, serialization, section patching, and style validation; `packages/templates` + `packages/core` own the shared A4 HTML/CSS render pipeline used by both `apps/web` and `packages/exporter`.
- **Dual-Layer Icons:** Ship only `simple-icons` (CC0) + `lucide` (ISC) in the MIT repository; user-supplied brand logos (Tencent, Meituan, CSDN, etc.) and school emblems live strictly in the local/uploaded custom layer (`.agentcv/icons/` or IndexedDB), never committed to the MIT repo.
- **No Bitmap PDF:** Never use `html2canvas` or raster screenshots for PDF generation. PDF output must preserve selectable vector text and clickable links (`@page { size: A4; margin: 0; }`).
- **UI Execution & Craft:** `apps/web` is crafted by Antigravity with live dev preview (iterate-while-seeing) following `/apple-design`, `/emil-design-eng`, and `/mobile-native` (`:active scale(0.97)`, zero animation on keyboard shortcuts, `@media (hover: hover) and (pointer: fine)`, `100dvh`, `16px` mobile inputs, `prefers-reduced-motion`).
- **Living Truth:** Onboard `docs/TRUTH.md` and `AGENTS.md` in Task 1; keep them synchronized on architectural/boundary milestones.
- **Real-Environment Gate:** Every E2E check enforces `0` unexpected `4xx/5xx` requests, all visible `<img>` satisfy `complete && naturalWidth > 0`, and `0` console/page errors.

---

## Review Focus

1. **Malformed extended Markdown (`::: start` without `::: end`, invalid hex in `!c[x](javascript:...)` or `!bg[x](#xyz)`):** Must never throw or inject HTML/CSS; degrades to safe plain text and emits structured `diagnostics` warnings (pinned in **Task 2**).
2. **Malicious custom SVG upload (`<script>`, `<foreignObject>`, `onload=`, external `xlink:href`):** Must be stripped/rejected by `sanitizeSvg()` before saving to `.agentcv/icons/` or injecting into preview DOM (pinned in **Task 3**).
3. **Concurrent Agent + Web edits & self-write watcher loops:** Stale `expectedRevision` returns `409 Conflict` with latest content and summary (never silent overwrite); `chokidar` ignores own-write hash to prevent reload loops (pinned in **Task 6**).
4. **Severely overflowing resume (2.5+ pages) passed to `fitOnePage`:** Stops at readable floor bounds (`marginY >= 8mm`, `sectionGap >= 4px`, `lineHeight >= 1.32`, `fontSize >= 11.5px`) and returns `{ fitted: false, overflowMm, suggestedTrimLines }` without scaling or clipping text (pinned in **Task 2** & **Task 5**).
5. **Round-trip fidelity with YAML comments, HTML comments (`<!-- keep -->`), unknown `icon:missing`, and untouched sections:** Preserves YAML comments via `yaml` CST, keeps untouched sections' exact bytes on `patchSection`, preserves HTML comments & unknown icons across `MD -> Visual -> MD`, and is byte-for-byte idempotent on second Visual save (pinned in **Task 2** & **Task 7**).

---

## Execution DAG & File Structure Overview

```text
Task 1 [HITL · Antigravity]  Tracer Bullet: Monorepo + Living Truth + Minimal Core/Template/CLI/Web E2E
   ├──► Task 2 [AFK · Codex]   packages/core (Extended MD AST, CST YAML, Span Splicing, Auto-Fit Solver)
   └──► Task 3 [AFK · Codex]   packages/icons (Dual-Layer Registry, CN/EN Alias Search, SVG Sanitizer)
            │
            ▼ (Depends on 2, 3)
        Task 4 [AFK · Codex]   packages/templates (6 Scoped CSS Skins, Shared HTML Renderer, 6 Starters)
            │
            ▼ (Depends on 2, 3, 4)
        Task 5 [AFK · Codex]   packages/exporter (Playwright Vector PDF/PNG + Real A4 Height Measurement)
            │
            ▼ (Depends on 4, 5)
        Task 6 [AFK · Codex]   packages/cli + packages/mcp + skills/agentcv/SKILL.md (WorkspaceService, 10 MCP Tools)
            │
            ▼ (Depends on 4, 6)
        Task 7 [HITL · Antigravity] apps/web Dual-Mode Editor (Tiptap Visual ↔ CodeMirror 6 MD + Hover Reorder)
            │
            ▼ (Depends on 7)
        Task 8 [HITL · Antigravity] apps/web Apple/iPhone Craft, Overlays, Static Mode & Mobile Bottom Sheet
            │
            ▼ (Depends on 8)
        Task 9 [HITL · Antigravity] Real-Environment Playwright E2E Suite & Release Verification
```

### Target Repository Layout
- `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `LICENSE` (MIT), `.gitignore`, `AGENTS.md`, `docs/TRUTH.md`
- `packages/core/src/`: `types.ts`, `frontmatter.ts`, `parser.ts`, `serializer.ts`, `sections.ts`, `autofit.ts`, `index.ts`
- `packages/icons/src/`: `types.ts`, `sanitize.ts`, `builtin.ts`, `custom-loader.ts`, `registry.ts`, `index.ts`
- `packages/templates/src/`: `types.ts`, `renderer.ts`, `themes/*.css`, `starters/*.md`, `index.ts`
- `packages/exporter/src/`: `browser.ts`, `measure.ts`, `pdf.ts`, `index.ts`
- `packages/cli/src/`: `workspace.ts`, `server.ts`, `commands/*.ts`, `bin.ts`, `index.ts`
- `packages/mcp/src/`: `tools.ts`, `server.ts`, `index.ts`
- `skills/agentcv/SKILL.md`
- `apps/web/src/`: `main.tsx`, `App.tsx`, `repositories/` (`local.ts`, `static.ts`, `types.ts`), `editors/` (`VisualEditor.tsx`, `MarkdownEditor.tsx`, `tiptap-adapter.ts`, `extensions/*.ts`), `components/` (`TopBar.tsx`, `PreviewPane.tsx`, `StylePopover.tsx`, `IconPickerModal.tsx`, `TemplateDrawer.tsx`, `OverlayLayer.tsx`, `AgentToast.tsx`, `MobileSheet.tsx`)
- `e2e/`: `local-coedit.spec.ts`, `static-mode.spec.ts`, `export-pdf.spec.ts`

---

### Task 1: Tracer Bullet — Monorepo Bootstrap, Living Truth & End-to-End Live Sync Skeleton

**Depends on:** None  
**Mode:** HITL (Pause for human skeleton check after real-browser E2E)  
**Owner:** Antigravity

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.workspace.ts`, `LICENSE`, `.gitignore`, `AGENTS.md`, `docs/TRUTH.md`
- Create: `packages/core/package.json`, `packages/core/src/types.ts`, `packages/core/src/index.ts`, `packages/core/test/smoke.test.ts`
- Create: `packages/templates/package.json`, `packages/templates/src/index.ts`, `packages/templates/src/themes/agent-engineer.css`, `packages/templates/src/starters/agent-engineer.md`
- Create: `packages/cli/package.json`, `packages/cli/src/server.ts`, `packages/cli/src/bin.ts`, `packages/cli/test/server.test.ts`
- Create: `apps/web/package.json`, `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/src/styles/apple.css`, `apps/web/src/App.tsx`, `apps/web/src/main.tsx`

**Interfaces:**
- Produces (`@agentcv/core` v0 — same signature expanded in Task 2):
  - `ResumeStyle`, `ResumeFrontmatter`, `ResumeDocument`, `parseResumeMarkdown(raw: string): ResumeDocument`, `computeRevision(raw: string): string`
- Produces (`@agentcv/templates` v0 — expanded in Task 4):
  - `renderResumeHtml(doc: ResumeDocument, opts?: { standalone?: boolean }): { html: string; css: string }`, `AGENT_ENGINEER_STARTER: string`
- Produces (`@agentcv/cli` v0):
  - `startDevServer(opts: { filePath: string; port?: number }): Promise<{ url: string; close: () => Promise<void> }>` exposing `GET /api/doc`, `PUT /api/doc`, `WS /ws`

- [ ] **Step 1: Initialize Git repo, MIT `LICENSE`, pnpm workspace, `tsconfig.base.json`, and `living-truth` (`docs/TRUTH.md` + `AGENTS.md`)**
  - Fill `docs/TRUTH.md` using `living-truth/templates/TRUTH.md` with Section 1 (positioning, core terms, Mermaid topology + Owner table ≤ 40 lines), Section 2 (active rules), Section 3 (Non-Goals), Section 5 (Approach A & dual-layer icons rulings); write `AGENTS.md` using `living-truth/templates/agents-snippet.md`.
  - Add `.agentcv/history/`, `.agentcv/icons/`, `.agentcv/.lock`, `.agentcv/journal.jsonl`, `node_modules/`, `dist/` to `.gitignore`.

- [ ] **Step 2: Write failing smoke tests for minimal `@agentcv/core` parser and `@agentcv/cli` dev server**

```ts
// packages/core/test/smoke.test.ts
import { describe, it, expect } from 'vitest';
import { parseResumeMarkdown, computeRevision } from '../src/index.js';

describe('core tracer bullet', () => {
  it('parses frontmatter template and computes deterministic revision', () => {
    const raw = '---\ntemplate: agent-engineer\n---\n\n## 教育背景\n\n- 浙江大学\n';
    const doc = parseResumeMarkdown(raw);
    expect(doc.frontmatter.template).toBe('agent-engineer');
    expect(computeRevision(raw)).toHaveLength(64);
  });
});
```

```ts
// packages/cli/test/server.test.ts
import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startDevServer } from '../src/server.js';

describe('cli dev server tracer bullet', () => {
  it('serves GET /api/doc and persists PUT /api/doc to disk', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'agentcv-'));
    const file = join(dir, 'resume.md');
    writeFileSync(file, '---\ntemplate: agent-engineer\n---\n# Hi\n', 'utf8');
    const srv = await startDevServer({ filePath: file, port: 0 });
    try {
      const res1 = await fetch(`${srv.url}/api/doc`);
      const body1 = await res1.json();
      expect(body1.content).toContain('# Hi');
      const res2 = await fetch(`${srv.url}/api/doc`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ content: '---\ntemplate: agent-engineer\n---\n# Updated\n', expectedRevision: body1.revision }),
      });
      expect(res2.status).toBe(200);
    } finally {
      await srv.close();
    }
  });
});
```

- [ ] **Step 3: Run tests to verify failure**
  - Run: `pnpm install && pnpm --filter @agentcv/core test && pnpm --filter @agentcv/cli test`
  - Expected: FAIL (modules not implemented yet).

- [ ] **Step 4: Implement minimal `@agentcv/core`, `@agentcv/templates` (`agent-engineer` v0), `@agentcv/cli` (`GET/PUT /api/doc` + `chokidar` `WS /ws`), and minimal `apps/web` (Apple frosted top bar + CodeMirror 6 left pane + live A4 preview right pane with Vite `/api` & `/ws` proxy)**

- [ ] **Step 5: Run unit tests and typecheck**
  - Run: `pnpm -r test && pnpm -r typecheck`
  - Expected: PASS (0 errors).

- [ ] **Step 6: Real-environment Tracer-Bullet E2E Verification**
  - Start real local server + Vite dev preview, open in built-in browser:
    1. Edit Markdown in left pane → verify right A4 preview updates live and disk `resume.md` persists on refresh.
    2. Externally append a bullet to `resume.md` from terminal → verify browser updates via WebSocket without manual reload.
    3. Verify `0` unexpected `4xx/5xx`, `0` Console errors, clean Apple translucent split layout screenshot.

- [ ] **Step 7: Commit**
  - Run: `git add -A && git commit -m "feat: bootstrap AgentCV monorepo tracer bullet and living-truth"`

---

### Task 2: Complete `@agentcv/core` — Extended Markdown AST, CST YAML, Section Splicing & Auto-Fit Solver

**Depends on:** `[Task 1]`  
**Mode:** AFK (Parallelizable with Task 3)  
**Owner:** Codex (`workbuddy/deepseek-v4.1-flash`)

**Files:**
- Modify/Create: `packages/core/src/types.ts`
- Create: `packages/core/src/frontmatter.ts`, `packages/core/src/parser.ts`, `packages/core/src/serializer.ts`, `packages/core/src/sections.ts`, `packages/core/src/autofit.ts`
- Modify: `packages/core/src/index.ts`
- Test: `packages/core/test/parser.test.ts`, `packages/core/test/frontmatter.test.ts`, `packages/core/test/sections.test.ts`, `packages/core/test/autofit.test.ts`

**Interfaces:**
- Consumes: `ResumeStyle`, `ResumeFrontmatter` skeleton from Task 1
- Produces (`@agentcv/core` stable API):
  - `parseResumeMarkdown(raw: string): ResumeDocument`
  - `serializeResumeMarkdown(doc: ResumeDocument): string`
  - `updateFrontmatter(raw: string, patch: Partial<ResumeFrontmatter>): string` (CST comment-preserving via `yaml` `parseDocument`)
  - `patchSection(raw: string, sectionId: string, newBodyMarkdown: string): { content: string; diffSummary: string }`
  - `addSection(raw: string, input: { title: string; markdown: string; afterSectionId?: string }): { content: string; sectionId: string }`
  - `deleteSection(raw: string, sectionId: string): { content: string }`
  - `reorderSections(raw: string, sectionIds: string[]): { content: string }`
  - `solveAutoFit(style: ResumeStyle, measureHeightMm: (candidate: ResumeStyle) => Promise<number> | number, targetPages?: number): Promise<AutoFitResult>`

- [ ] **Step 1: Write failing unit tests covering all spec contracts + Review Focus #1, #4, #5**

```ts
// packages/core/test/parser.test.ts
it('parses ::: start multi-column, icon:<slug>, !c[text](#hex), !bg[text](#hex), pill tags, and HTML comments', () => {
  // asserts AST nodes for multiColumn, iconToken, colorText, bgHighlight, inlineCode, htmlComment
  // asserts serializeResumeMarkdown(parseResumeMarkdown(x)) is idempotent on 2nd pass
});

it('degrades safely on unclosed ::: start and rejects non-hex !c[x](javascript:alert(1)) with diagnostics', () => {
  // Review Focus #1: no throw, emits structured DiagnosticWarning, no unsafe color value in AST
});
```

```ts
// packages/core/test/frontmatter.test.ts
it('preserves YAML inline comments and key order when updating style tokens', () => {
  // Review Focus #5: `# px` and `# mm` comments survive updateFrontmatter()
});
```

```ts
// packages/core/test/sections.test.ts
it('patchSection modifies only target section span and leaves untouched sections byte-identical', () => {
  // Review Focus #5: untouched section with quirky spacing/bullets stays byte-for-byte identical
  // deterministic sectionId generation (header, sec-教育背景, duplicate suffix -2)
});
```

```ts
// packages/core/test/autofit.test.ts
it('steps down marginY -> sectionGap -> lineHeight -> fontSize in exact 4-stage priority and stops at floor bounds', async () => {
  // Review Focus #4: floor bounds (8mm, 4px, 1.32, 11.5px); 2.5-page overflow returns fitted:false + overflowMm + suggestedTrimLines
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `pnpm --filter @agentcv/core test`
  - Expected: FAIL.

- [ ] **Step 3: Implement `frontmatter.ts`, `parser.ts`, `serializer.ts`, `sections.ts`, `autofit.ts` and export from `index.ts`**
  - Use `yaml` (`parseDocument`) for CST frontmatter updates; `unified` + `remark-parse` + `remark-gfm` + `remark-stringify` with custom syntax extensions for `::: start / ::: / ::: end`, `icon:<slug>`, `!c[text](#hex)`, `!bg[text](#hex)` (strict `/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/` validation).
  - Track exact byte/character `SectionSpan` offsets on `parseResumeMarkdown` so `patchSection`/`reorderSections`/`deleteSection` splice raw text without reformatting untouched sections.
  - Implement 4-stage `solveAutoFit` with binary/step convergence strictly respecting floor bounds (`marginY >= 8`, `sectionGap >= 4`, `lineHeight >= 1.32`, `fontSize >= 11.5`).

- [ ] **Step 4: Run tests and typecheck**
  - Run: `pnpm --filter @agentcv/core test && pnpm --filter @agentcv/core typecheck`
  - Expected: PASS (all green).

- [ ] **Step 5: Commit**
  - Run: `git add packages/core && git commit -m "feat(core): add extended markdown AST, CST frontmatter, section splicing, and autofit solver"`

---

### Task 3: Dual-Layer Vector Icon Registry (`@agentcv/icons`)

**Depends on:** `[Task 1]`  
**Mode:** AFK (Parallelizable with Task 2)  
**Owner:** Codex (`workbuddy/deepseek-v4.1-flash`)

**Files:**
- Create: `packages/icons/package.json`, `packages/icons/tsconfig.json`, `packages/icons/src/types.ts`, `packages/icons/src/sanitize.ts`, `packages/icons/src/builtin.ts`, `packages/icons/src/custom-loader.ts`, `packages/icons/src/registry.ts`, `packages/icons/src/index.ts`
- Test: `packages/icons/test/sanitize.test.ts`, `packages/icons/test/registry.test.ts`

**Interfaces:**
- Produces (`@agentcv/icons`):
  - `IconEntry` (`slug`, `name`, `aliases: string[]`, `category: 'tech-brand' | 'contact-ui' | 'custom'`, `source: 'builtin' | 'custom'`, `format: 'svg' | 'image'`, `content: string`, `brandHex?: string`)
  - `sanitizeSvg(rawSvg: string): { ok: true; svg: string } | { ok: false; reason: string }`
  - `createIconRegistry(customEntries?: IconEntry[]): IconRegistry` with `get(slug)`, `search(query, opts?: { category?; limit? })`, `list(category?)`, `register(entry)`, `renderInlineHtml(slug, opts?: { colorMode?: 'brand' | 'monochrome' })`
  - `loadCustomIconsFromDir(dirPath: string): Promise<IconEntry[]>` (Node-only entry `@agentcv/icons/node`, reads `.svg`/`.png`/`.webp` + optional `manifest.json`)

- [ ] **Step 1: Write failing tests covering built-in search, Chinese alias matching, custom dir loading, and Review Focus #2 (SVG XSS sanitization)**

```ts
// packages/icons/test/sanitize.test.ts
it('strips or rejects <script>, <foreignObject>, onload handlers, and javascript: hrefs in SVG', () => {
  // Review Focus #2: malicious SVG returns ok:false or produces clean SVG with zero script/event/foreignObject
});

// packages/icons/test/registry.test.ts
it('searches built-in simple-icons & lucide icons with Chinese/English aliases and falls back gracefully on unknown slug', () => {
  // search('字节') -> includes bytedance; search('github') -> github; renderInlineHtml('unknown-xyz') -> fallback badge containing 'unknown-xyz'
});

it('loads custom .svg/.png and manifest.json aliases from local directory and overrides/extends built-in registry', async () => {
  // loads csdn.svg + manifest alias 'CSDN' -> search('CSDN') returns custom entry
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `pnpm --filter @agentcv/icons test`
  - Expected: FAIL.

- [ ] **Step 3: Implement `sanitize.ts`, `builtin.ts` (curated `simple-icons` + `lucide` subset with Chinese/English alias table), `custom-loader.ts`, `registry.ts`**
  - Keep browser bundle lightweight by importing only the curated subset of `simple-icons` / `lucide` SVG path data (60+ high-frequency tech brands + 40+ contact/resume UI icons) with full Chinese/English aliases.
  - Export Node directory loader under subpath `@agentcv/icons/node` so `apps/web` stays 100% browser-clean.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `pnpm --filter @agentcv/icons test && pnpm --filter @agentcv/icons typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add packages/icons && git commit -m "feat(icons): add dual-layer SVG registry, alias search, and XSS sanitizer"`

---

### Task 4: Complete 6 Scoped CSS Templates & Shared A4 HTML Renderer (`@agentcv/templates`)

**Depends on:** `[Task 2, Task 3]`  
**Mode:** AFK  
**Owner:** Codex (`workbuddy/deepseek-v4.1-flash`)

**Files:**
- Create/Modify: `packages/templates/src/types.ts`, `packages/templates/src/renderer.ts`, `packages/templates/src/index.ts`
- Create: `packages/templates/src/themes/` (`base.css`, `agent-engineer.css`, `classic-cn.css`, `banner-modern.css`, `sidebar-two-col.css`, `academic-cn.css`, `dark-geek.css`)
- Create: `packages/templates/src/starters/` (`agent-engineer.md`, `classic-cn.md`, `banner-modern.md`, `sidebar-two-col.md`, `academic-cn.md`, `dark-geek.md`)
- Test: `packages/templates/test/renderer.test.ts`

**Interfaces:**
- Consumes: `ResumeDocument` (`@agentcv/core`), `IconRegistry` (`@agentcv/icons`)
- Produces (`@agentcv/templates`):
  - `TEMPLATE_CATALOG: TemplateMeta[]` (6 templates: `id`, `name`, `description`, `tags`, `defaultThemeColor`, `starterMarkdown`, `css`)
  - `getTemplate(id: string): TemplateMeta`
  - `renderResumeHtml(doc: ResumeDocument, opts: { icons: IconRegistry; standalone?: boolean; resolveAssetUrl?: (src: string) => string }): { html: string; css: string; fullDocumentHtml?: string }`

- [ ] **Step 1: Write failing tests verifying all 6 templates parse cleanly, switch losslessly, render multi-column/icons/colors/overlays, and include `@page` print CSS**

```ts
// packages/templates/test/renderer.test.ts
it('all 6 starter templates parse with zero diagnostics and render with data-section-id attributes', () => {
  // loops TEMPLATE_CATALOG (length === 6), parses each starterMarkdown, checks diagnostics.length === 0
});

it('renders ::: start flex rows, inline SVG icons, hex !c/!bg spans, avatar/schoolBadge mm overlays, and sidebar-two-col scoped CSS', () => {
  // checks rendered HTML contains data-section-id, inline <svg>, exact mm positioning for avatar, and @page { size: A4; margin: 0; }
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `pnpm --filter @agentcv/templates test`
  - Expected: FAIL.

- [ ] **Step 3: Implement shared `renderer.ts`, `base.css` (A4 `210mm` width, CSS custom properties `--acv-theme/--acv-text/--acv-font/--acv-font-size/--acv-line-height/--acv-margin-x/--acv-margin-y/--acv-section-gap`, `@media print`), all 6 themed CSS skins (`sidebar-two-col` as per-section left-heading / right-body grid), and 6 rich Chinese/tech starter `.md` resumes**
  - Wrap every rendered `##` section in `<section class="acv-section" data-section-id="...">` so both Web hover controls (`↑ ↓ 🗑️`) and `sidebar-two-col` CSS grid target the exact same DOM structure.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `pnpm --filter @agentcv/templates test && pnpm --filter @agentcv/templates typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add packages/templates && git commit -m "feat(templates): add 6 scoped CSS resume themes, starters, and shared A4 renderer"`

---

### Task 5: Vector PDF / PNG Export & Real A4 Height Measurement (`@agentcv/exporter`)

**Depends on:** `[Task 2, Task 3, Task 4]`  
**Mode:** AFK  
**Owner:** Codex (`workbuddy/deepseek-v4.1-flash`)

**Files:**
- Create: `packages/exporter/package.json`, `packages/exporter/tsconfig.json`, `packages/exporter/src/browser.ts`, `packages/exporter/src/measure.ts`, `packages/exporter/src/pdf.ts`, `packages/exporter/src/index.ts`
- Test: `packages/exporter/test/exporter.test.ts`

**Interfaces:**
- Consumes: `parseResumeMarkdown`, `solveAutoFit` (`@agentcv/core`), `IconRegistry` (`@agentcv/icons`), `renderResumeHtml` (`@agentcv/templates`)
- Produces (`@agentcv/exporter`):
  - `measureResumePages(doc: ResumeDocument, opts: { icons: IconRegistry; baseDir?: string }): Promise<{ contentHeightMm: number; pageCount: number; overflowMm: number }>`
  - `fitResumeOnePage(rawMarkdown: string, opts: { icons: IconRegistry; baseDir?: string; targetPages?: number }): Promise<AutoFitResult & { updatedMarkdown: string }>`
  - `exportResumePdf(doc: ResumeDocument, opts: { icons: IconRegistry; outputPath?: string; baseDir?: string }): Promise<{ buffer: Buffer; pageCount: number; byteLength: number }>`
  - `exportResumePng(doc: ResumeDocument, opts: { icons: IconRegistry; outputPath?: string; baseDir?: string; deviceScaleFactor?: number }): Promise<{ buffer: Buffer; width: number; height: number }>`

- [ ] **Step 1: Write failing integration tests verifying vector selectable-text PDF, PNG output, and Review Focus #4 (real Chromium overflow fit & floor stop)**

```ts
// packages/exporter/test/exporter.test.ts
it('exports a real A4 PDF containing selectable text (not a raster screenshot)', async () => {
  // exports agent-engineer starter -> checks %PDF header, buffer size > 5KB, and verifies text extraction contains '浙江大学' or starter ASCII token
});

it('measures real A4 overflow and converges a slightly overflowing resume to 1 page, while returning fitted:false for 2.5 pages', async () => {
  // Review Focus #4: tests both 1.15-page convergence (fitted:true) and 2.5-page overflow (fitted:false, overflowMm > 0)
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `pnpm --filter @agentcv/exporter test`
  - Expected: FAIL.

- [ ] **Step 3: Implement `browser.ts` (reusable Playwright Chromium launcher with system Chrome/Chromium fallback), `measure.ts`, and `pdf.ts`**
  - Inline local `./assets/...` relative paths as `data:` URIs or local file resolution scoped strictly inside `baseDir` (prevent path traversal) so headless Chromium never fails on relative images.
  - Use `page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })` for true vector PDF.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `pnpm --filter @agentcv/exporter test && pnpm --filter @agentcv/exporter typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add packages/exporter && git commit -m "feat(exporter): add Playwright vector PDF/PNG export and A4 page measurement"`

---

### Task 6: Full CLI, WorkspaceService, MCP Server & `SKILL.md` (`@agentcv/cli`, `@agentcv/mcp`, `skills/agentcv`)

**Depends on:** `[Task 4, Task 5]`  
**Mode:** AFK  
**Owner:** Codex (`workbuddy/deepseek-v4.1-flash`)

**Files:**
- Create/Modify: `packages/cli/src/workspace.ts`, `packages/cli/src/server.ts`, `packages/cli/src/commands/*.ts`, `packages/cli/src/bin.ts`, `packages/cli/src/index.ts`
- Create: `packages/mcp/package.json`, `packages/mcp/tsconfig.json`, `packages/mcp/src/tools.ts`, `packages/mcp/src/server.ts`, `packages/mcp/src/index.ts`
- Create: `skills/agentcv/SKILL.md`
- Test: `packages/cli/test/workspace.test.ts`, `packages/cli/test/cli.test.ts`, `packages/mcp/test/mcp.test.ts`

**Interfaces:**
- Consumes: `@agentcv/core`, `@agentcv/icons` (+ `@agentcv/icons/node`), `@agentcv/templates`, `@agentcv/exporter`
- Produces (`@agentcv/cli`):
  - `WorkspaceService` (`read`, `writeAtomic` with `.agentcv/.lock` + `expectedRevision` 409 check + `.agentcv/history/` 50-snapshot rotation + `.agentcv/journal.jsonl` append, `listHistory`, `restoreSnapshot`, `saveAsset`, `addCustomIcon`)
  - CLI subcommands: `init`, `dev`, `inspect [--json]`, `icons search|add`, `style set`, `fit`, `export`, `mcp [file]`
  - Local HTTP API (`GET/PUT /api/doc`, `GET /api/history`, `POST /api/history/restore`, `GET /api/icons`, `POST /api/icons`, `POST /api/assets`, `POST /api/fit`, `POST /api/export/pdf`, `POST /api/export/png`) + `WS /ws` broadcasting `{ type: 'doc_updated', revision, source, summary, sectionId }`
- Produces (`@agentcv/mcp`):
  - All 10 MCP tools (`read_resume`, `patch_section`, `add_section`, `delete_section`, `reorder_sections`, `update_style`, `search_icons`, `fit_one_page`, `export_resume`, `list_templates`) + `resume://current` resource, with uniform optional `path?` resolution (`tool.path > cliArg > AGENTCV_FILE > ./resume.md`).

- [ ] **Step 1: Write failing tests covering Review Focus #3 (409 Conflict + watcher self-write loop prevention), history rollback, CLI `--json`, and all 10 MCP tools**

```ts
// packages/cli/test/workspace.test.ts
it('returns RevisionConflictError (409) when expectedRevision is stale and never overwrites newer disk content', async () => {
  // Review Focus #3
});

it('retains at most 50 snapshots in .agentcv/history and restores previous revision cleanly', async () => {});

// packages/mcp/test/mcp.test.ts
it('executes read_resume -> search_icons -> patch_section -> reorder_sections -> fit_one_page -> export_resume end-to-end and logs journal.jsonl', async () => {
  // invokes MCP tool handlers directly against temp workspace, asserts untouched section bytes unchanged + journal entry written
});
```

- [ ] **Step 2: Run tests to verify failure**
  - Run: `pnpm --filter @agentcv/cli test && pnpm --filter @agentcv/mcp test`
  - Expected: FAIL.

- [ ] **Step 3: Implement `WorkspaceService`, full `server.ts` (including `chokidar` self-write hash filter & `.agentcv/journal.jsonl` reader), CLI subcommands, MCP Server (`@modelcontextprotocol/sdk`), and `skills/agentcv/SKILL.md`**
  - Validate asset/icon uploads: max 5MB, allowed MIME/ext (`svg`, `png`, `jpg`, `jpeg`, `webp`), SVGs always run through `sanitizeSvg()`.

- [ ] **Step 4: Run tests and typecheck**
  - Run: `pnpm --filter @agentcv/cli test && pnpm --filter @agentcv/mcp test && pnpm -r typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add packages/cli packages/mcp skills/agentcv && git commit -m "feat(cli,mcp): add WorkspaceService, full CLI, 10 MCP tools, and agentcv skill"`

---

### Task 7: `apps/web` Dual-Mode Editor — Tiptap Visual Block Mode ↔ CodeMirror 6 MD Mode

**Depends on:** `[Task 4, Task 6]`  
**Mode:** HITL (Antigravity live preview iterate-while-seeing + human UX check)  
**Owner:** Antigravity

**Files:**
- Create: `apps/web/src/editors/tiptap-adapter.ts`, `apps/web/src/editors/extensions/MultiColumnNode.ts`, `apps/web/src/editors/extensions/IconTokenNode.ts`, `apps/web/src/editors/extensions/ColorMarks.ts`, `apps/web/src/editors/extensions/HtmlCommentNode.ts`, `apps/web/src/editors/VisualEditor.tsx`, `apps/web/src/editors/MarkdownEditor.tsx`, `apps/web/src/components/PreviewPane.tsx`
- Modify: `apps/web/src/App.tsx`
- Test: `apps/web/test/tiptap-adapter.test.ts`

**Interfaces:**
- Consumes: `@agentcv/core`, `@agentcv/icons`, `@agentcv/templates`
- Produces:
  - `astToTiptapDoc(doc: ResumeDocument): JSONContent` & `tiptapDocToMarkdownBody(json: JSONContent): string`
  - `<VisualEditor />`, `<MarkdownEditor />`, `<PreviewPane />` (with hover section controls `↑ ↓ 🗑️`)

- [ ] **Step 1: Write failing Vitest round-trip tests for `tiptap-adapter.ts` (Review Focus #5)**

```ts
// apps/web/test/tiptap-adapter.test.ts
it('round-trips all 6 starter templates + HTML comments + unknown icon:missing through Tiptap JSON idempotently', () => {
  // MD -> parse -> astToTiptapDoc -> tiptapDocToMarkdownBody -> pass 1 -> pass 2 === pass 1 (byte-for-byte)
  // preserves ::: start columns, icon:bytedance, icon:missing, !c, !bg, backtick pills, <!-- comment -->
});
```

- [ ] **Step 2: Run test to verify failure**
  - Run: `pnpm --filter @agentcv/web test`
  - Expected: FAIL.

- [ ] **Step 3: Implement `tiptap-adapter.ts`, custom Tiptap nodes/marks, `<VisualEditor />` (with `/icon` & `/cols` slash command + text selection bubble menu + block drag handle), `<MarkdownEditor />` (CodeMirror 6 custom syntax highlight + `icon:` autocomplete + formatting toolbar), and `<PreviewPane />` (shared renderer + hover `↑ ↓ 🗑️` pill)**
  - Keyboard shortcut `⌘+M` switches Visual ↔ MD with **zero animation** (per `/emil-design-eng`).

- [ ] **Step 4: Live-preview visual polish & unit test pass**
  - Start local dev server (`pnpm dev`), open built-in browser, visually inspect Visual cards, inline icon chips, MD syntax highlighting, and instant toggle sync; fix any spacing/overflow issues on the spot.
  - Run: `pnpm --filter @agentcv/web test && pnpm --filter @agentcv/web typecheck`
  - Expected: PASS.

- [ ] **Step 5: Commit**
  - Run: `git add apps/web && git commit -m "feat(web): add lossless Tiptap visual mode, CodeMirror 6 MD mode, and interactive preview"`

---

### Task 8: `apps/web` Apple/iPhone-Style Craft, Toolbar, Overlays, Static Mode & Mobile Sheet

**Depends on:** `[Task 7]`  
**Mode:** HITL (Antigravity live preview block-by-block visual polish + human UI approval)  
**Owner:** Antigravity

**Files:**
- Create: `apps/web/src/repositories/types.ts`, `apps/web/src/repositories/local.ts`, `apps/web/src/repositories/static.ts`
- Create: `apps/web/src/components/TopBar.tsx`, `apps/web/src/components/FloatingToolbar.tsx`, `apps/web/src/components/StylePopover.tsx`, `apps/web/src/components/IconPickerModal.tsx`, `apps/web/src/components/TemplateDrawer.tsx`, `apps/web/src/components/OverlayLayer.tsx`, `apps/web/src/components/PhotoModal.tsx`, `apps/web/src/components/AgentToast.tsx`, `apps/web/src/components/MobileSheet.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/styles/apple.css`, `apps/web/index.html`

**Interfaces:**
- Consumes: `LocalRepository` (`/api/*` + `WS /ws`), `StaticRepository` (IndexedDB + File System Access API / download fallback + `@media print`)
- Produces: Complete responsive Apple/iPhone-style web application supporting both Local Co-Edit Mode and Pure Static Zero-Backend Mode

- [ ] **Step 1: Implement `DocumentRepository` abstraction (`local.ts` with 409 conflict banner + history restore, `static.ts` with IndexedDB multi-resume store + `.md` import/export + `@media print`)**

- [ ] **Step 2: Craft Desktop & Mobile Apple-style UI block by block (checking live browser screenshot after each block!)**
  1. `TopBar` + `FloatingToolbar` (frosted glass `backdrop-filter: blur(20px) saturate(180%)`, Segmented Control `[Visual | MD]`, Light/Dark mode, zoom slider, `智能一页`, export dropdown `PDF / PNG / MD`).
  2. `StylePopover` (Base UI origin-aware popovers for theme/text color, font family, margins, line-height, font size, justify, custom CSS).
  3. `IconPickerModal` (Built-in + Custom tabs, Chinese/English live search, brand/monochrome toggle, SVG/PNG upload).
  4. `TemplateDrawer` (6 live-previewable templates, instant lossless switching).
  5. `OverlayLayer` + `PhotoModal` (draggable/resizable `证件照` with rect/rounded/circle cropper & `校徽` strip/circle overlay persisted in Frontmatter `mm` coords) + continuous A4 sheet with subtle dashed `297mm` page-break guide lines & live page/overflow pill.
  6. `AgentToast` (translucent top notification on external Agent update with `查看 Diff` & `一键撤销` backed by snapshot restore).
  7. `MobileSheet` & mobile-native baseline (`viewport-fit=cover`, `100dvh`, `env(safe-area-inset-*)`, `-webkit-tap-highlight-color: transparent`, `16px` minimum inputs, `@media (hover: hover) and (pointer: fine)`, Motion spring Bottom Sheet with `damping: 1.0`, momentum flick projection, interruptible drag).

- [ ] **Step 3: Build both local and static production bundles and verify zero warnings/errors**
  - Run: `pnpm --filter @agentcv/web build && pnpm --filter @agentcv/web typecheck`
  - Expected: PASS (clean production build).

- [ ] **Step 4: Commit**
  - Run: `git add apps/web && git commit -m "feat(web): complete Apple-style UI, icon/photo overlays, static mode, and mobile sheets"`

---

### Task 9: Real-Environment Playwright E2E Suite & Release Gate

**Depends on:** `[Task 8]`  
**Mode:** HITL (Final acceptance & `docs/TRUTH.md` sync)  
**Owner:** Antigravity

**Files:**
- Create: `playwright.config.ts`, `e2e/local-coedit.spec.ts`, `e2e/static-mode.spec.ts`, `e2e/export-pdf.spec.ts`
- Modify: `docs/TRUTH.md`, `README.md`

- [ ] **Step 1: Write real-browser Playwright E2E tests covering all mandatory gates**
  - `e2e/local-coedit.spec.ts`: Cold-starts real `agentcv dev` on a fresh temp `resume.md` → verifies Visual↔MD toggle & persistence across reload → uploads a real local test PNG avatar + real local test SVG custom icon (`csdn.svg`) and verifies `complete && naturalWidth > 0` after reload → simulates MCP `patch_section` write → verifies browser live-updates with Agent toast and Undo restores previous snapshot → asserts `0` unexpected `4xx/5xx` & `0` console/page errors.
  - `e2e/static-mode.spec.ts`: Serves built `apps/web/dist` statically (no backend) → switches templates, edits in Visual & MD modes, reloads to verify IndexedDB persistence, checks mobile viewport (`390x844`) layout & Bottom Sheet → asserts `0` unexpected `4xx/5xx` & `0` console/page errors.
  - `e2e/export-pdf.spec.ts`: Calls `POST /api/export/pdf` and CLI `agentcv export --format pdf` → verifies valid PDF output with selectable text (no bitmap screenshot fallback) and valid PNG export.

- [ ] **Step 2: Run full test pyramid (unit + build + Playwright E2E)**
  - Run: `pnpm -r typecheck && pnpm -r test && pnpm -r build && pnpm exec playwright test`
  - Expected: ALL PASS (`0` failed specs, `0` console errors, `0` unexpected 4xx/5xx).

- [ ] **Step 3: Sync `docs/TRUTH.md`, write concise `README.md` (with MIT badge, Quick Start, CLI/MCP setup, Static deploy), and commit**
  - Run: `git add -A && git commit -m "test,docs: add real-browser E2E suite, README, and sync TRUTH.md"`
