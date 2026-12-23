# AgentCV V2.1 Implementation Plan

> **For agentic workers:** Core/Templates/MCP/CLI package work executes via local `codex` (`workbuddy/deepseek-v4.1-flash`); `apps/web` UI and Playwright E2E execute inline with live browser verification. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-resume unified inline icon sizing (`style.iconScale`, default `1.25`) across Frontmatter/HTML/PDF/MCP, and replace the "我的简历" and "模板中心" modals with standalone full-viewport pages using Hash routing (`#/editor`, `#/resumes`, `#/templates`).

**Architecture:** `packages/core` owns `ResumeStyle.iconScale` schema & clamping (`0.85 ~ 1.80`, default `1.25`); `packages/templates` maps it to `--acv-icon-size` on `.acv-page` so Web preview and Playwright PDF stay identical; `packages/mcp` exposes `iconScale` in `update_style`; `apps/web` switches between standalone full-screen pages (`MyResumesPage`, `TemplateGalleryPage`, and the split `Editor`) via lightweight Hash routing without modal overlays.

**Tech Stack:** TypeScript, pnpm Monorepo, Vitest, React 19, Tailwind CSS v4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-v2-1-pages-and-icon-scale-design.md`

## Global Constraints
- Pure MIT license; zero new third-party router dependency needed (native `window.location.hash` routing works identically in local CLI server and static hosting).
- `style.iconScale` default `1.25`, valid range `0.85` to `1.80`, step `0.05`.
- Keep `StylePopover`, `PhotoModal`, `HistoryDrawer`, and `IconPickerModal` as in-editor overlays so users see live A4 changes while tuning.
- Default landing route when opening `http://127.0.0.1:4390/` is `#/editor`; direct `#/resumes` and `#/templates` URLs open their respective standalone pages.

## Review Focus
1. **Legacy `.md` files missing `style.iconScale`**: must parse cleanly with default `1.25` without mutating untouched YAML comments.
2. **Invalid or extreme `iconScale` values (NaN, negative, `0`, `99`)**: parser and renderer must clamp safely to `[0.85, 1.80]` (fallback `1.25`).
3. **Dirty draft on route switch**: clicking `← 我的简历` or `模板中心` while debounce save is pending must flush save immediately so edits are never lost.
4. **Browser Back / Forward & direct hash load**: navigating `#/editor -> #/resumes -> #/templates` and pressing Back must sync UI view without stale state or console errors.
5. **Custom PNG/SVG icons & missing-icon fallback**: `--acv-icon-size` must scale `.acv-icon`, `.acv-icon svg`, `.acv-icon-img`, and `.acv-icon-missing` uniformly in both Web preview and PDF export.

---

### Task 1: Core, Templates & MCP `style.iconScale` Support (AFK · Codex)

**Files:**
- Modify: `packages/core/src/types.ts`
- Modify: `packages/core/src/parser.ts`
- Modify: `packages/core/tests/parser.test.ts` (or existing core test suite)
- Modify: `packages/templates/src/theme-css.ts`
- Modify: `packages/templates/src/renderer.ts`
- Modify: `packages/templates/tests/` (renderer tests)
- Modify: `packages/mcp/src/tools.ts`
- Modify: `packages/mcp/tests/` (MCP tool tests)

**Interfaces:**
- Produces:
  - `ResumeStyle.iconScale: number` (default `1.25`, clamped to `[0.85, 1.8]`)
  - `DEFAULT_STYLE.iconScale = 1.25`
  - CSS variable `--acv-icon-size:<iconScale>em` on `.acv-page`
  - MCP `update_style` schema field `style.iconScale: z.number().min(0.85).max(1.8)`

- [ ] **Step 1: Add failing tests for `iconScale` parsing/clamping in `packages/core`, CSS variable rendering in `packages/templates`, and `update_style` patch in `packages/mcp`**
  - Verify legacy markdown without `iconScale` resolves `doc.frontmatter.style.iconScale === 1.25`.
  - Verify out-of-range values (`0.1`, `9`, `'bad'`) clamp/fallback safely into `[0.85, 1.8]`.
  - Verify `renderResumeHtml` emits `--acv-icon-size:1.5em` when `iconScale: 1.5`, and `.acv-icon` / `.acv-icon-img` use `var(--acv-icon-size, 1.25em)`.
  - Verify MCP `update_style` accepts `{ style: { iconScale: 1.4 } }` and writes it to Frontmatter.
- [ ] **Step 2: Run tests to verify RED**
  - Run: `pnpm --filter @agentcv/core test && pnpm --filter @agentcv/templates test && pnpm --filter @agentcv/mcp test`
- [ ] **Step 3: Implement `iconScale` across `core`, `templates`, and `mcp`**
  - Update `ResumeStyle` & `DEFAULT_STYLE` in `packages/core/src/types.ts`.
  - Normalize/clamp `iconScale` (`[0.85, 1.8]`, default `1.25`) in `packages/core/src/parser.ts`.
  - Emit `--acv-icon-size` in `buildStyleVars()` (`packages/templates/src/renderer.ts`) and update `.acv-icon`, `.acv-icon svg`, `.acv-icon-img`, `.acv-icon-missing` in `packages/templates/src/theme-css.ts`.
  - Add `iconScale` to `stylePatchSchema` in `packages/mcp/src/tools.ts`.
- [ ] **Step 4: Run package builds and tests to verify GREEN**
  - Run: `pnpm -r typecheck && pnpm --filter @agentcv/core --filter @agentcv/templates --filter @agentcv/cli --filter @agentcv/mcp build && pnpm --filter @agentcv/core --filter @agentcv/templates --filter @agentcv/cli --filter @agentcv/mcp test`
- [ ] **Step 5: Commit**
  - Commit message: `feat: add unified style.iconScale across core, templates, and mcp`

---

### Task 2: Standalone Pages (`#/resumes`, `#/templates`, `#/editor`) & Icon Scale UI (HITL · Antigravity)

**Depends on:** [Task 1]

**Files:**
- Create: `apps/web/src/routing.ts`
- Create: `apps/web/src/components/WorkspaceNav.tsx`
- Create: `apps/web/src/components/MyResumesPage.tsx`
- Create: `apps/web/src/components/TemplateGalleryPage.tsx`
- Remove: `apps/web/src/components/MyResumesModal.tsx`
- Remove: `apps/web/src/components/TemplateGalleryModal.tsx`
- Modify: `apps/web/src/components/TopBar.tsx`
- Modify: `apps/web/src/components/StylePopover.tsx`
- Modify: `apps/web/src/editors/VisualEditor.tsx`
- Modify: `apps/web/src/styles/apple.css`
- Modify: `apps/web/src/App.tsx`

**Interfaces:**
- Consumes: `ResumeStyle.iconScale`, `DEFAULT_STYLE.iconScale`
- Produces:
  - `AppRoute = 'editor' | 'resumes' | 'templates'`
  - `parseHashRoute(hash: string): AppRoute`, `routeToHash(route: AppRoute): string`
  - Stable `data-testid` anchors: `my-resumes-page`, `template-gallery-page`, `workspace-nav`, `btn-my-resumes`, `btn-templates`, `btn-back-to-editor`, `icon-scale-slider`

- [ ] **Step 1: Add Hash routing helper (`apps/web/src/routing.ts`) and unit test for route parsing**
- [ ] **Step 2: Create `WorkspaceNav.tsx`, `MyResumesPage.tsx`, and `TemplateGalleryPage.tsx`**
  - Full-viewport pages with crisp Apple/iPhone spacing, sticky header/filter bars, larger A4 thumbnails (`ResumeThumb`), full non-truncated template titles, zero modal backdrop.
- [ ] **Step 3: Update `TopBar.tsx`, `StylePopover.tsx`, `VisualEditor.tsx`, `apple.css`, and `App.tsx`**
  - `TopBar`: `← 我的简历` navigates to `#/resumes`; `模板中心` navigates to `#/templates`.
  - `StylePopover`: add「图标大小」slider (`0.85 ~ 1.80`, step `0.05`, label `${iconScale.toFixed(2)}×`, reset button when not `1.25`).
  - `VisualEditor`: apply `--acv-icon-size` CSS variable so inline editor icon chips visually reflect `iconScale`.
  - `App.tsx`: manage `activeRoute` synced with `hashchange`, flush pending saves before leaving `#/editor`, render full-page views cleanly, remove old modal files.
- [ ] **Step 4: Build web app & inspect live with dev/local server**
  - Run: `pnpm --filter @agentcv/web typecheck && pnpm --filter @agentcv/web build && pnpm --filter @agentcv/web test`

---

### Task 3: Real-Browser E2E Regression, Visual Polish & Verification (HITL · Antigravity)

**Depends on:** [Task 2]

**Files:**
- Modify: `e2e/local-coedit.spec.ts`
- Modify: `e2e/static-mode.spec.ts`

- [ ] **Step 1: Update E2E specs for standalone pages (`#/resumes`, `#/templates`, browser back/forward) and `iconScale` slider persistence**
- [ ] **Step 2: Run full verification suite**
  - Run: `pnpm -r typecheck && pnpm -r build && pnpm -r test && pnpm test:e2e`
- [ ] **Step 3: Restart local server on port `4390` and visually inspect all 3 standalone pages + larger icons in real browser**
- [ ] **Step 4: Commit all verified changes**
