# AgentCV Distribution (`npx agentcv` + Electron Desktop) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn AgentCV from a clone-and-build developer repo into a frictionless product with three zero-clone entry points: a self-contained `npx agentcv` single npm package (plus `agentcv setup-mcp`), a macOS `.dmg` & Windows `.exe` Electron desktop app with built-in zero-Chrome vector PDF export, and a GitHub Pages static demo with automated dual-platform GitHub Actions releases.

**Architecture:** Preserve the existing `@agentcv/*` monorepo packages and `resume.md` Markdown-First single-source-of-truth contract untouched at the domain layer. Decouple `@agentcv/exporter` (`playwright-core`) via lazy dynamic imports so `packages/agentcv` bundles into a single self-contained CLI/MCP npm package while `apps/desktop` (`electron-vite` + `electron-builder`) runs `startDevServer` directly in Electron's main process and injects a zero-Chrome `ElectronExporterAdapter` (hidden `BrowserWindow` + `printToPDF` + CDP 2x PNG + `solveAutoFit` measurement + offline `--export-worker`).

**Tech Stack:** TypeScript 5.8, pnpm 9+ workspaces, React 19, Vite 6, `esbuild`, Electron, `electron-vite`, `electron-builder`, `electron-updater`, Vitest, Playwright (Web + `_electron.launch()`), GitHub Actions.

**Spec:** [docs/superpowers/specs/2026-12-25-desktop-and-cli-distribution-design.md](../specs/2026-12-25-desktop-and-cli-distribution-design.md)

## Global Constraints

- License remains **PolyForm Noncommercial License 1.0.0** (`LICENSE` bundled into both `packages/agentcv` and `apps/desktop`); all newly added direct dependencies must be **MIT / Apache-2.0 / ISC / BSD / CC0** (`electron`, `electron-vite`, `electron-builder`, `electron-updater`, `esbuild` all verified MIT).
- **Zero native C++ addons** (`node-gyp`) in `packages/agentcv` and `apps/desktop` to guarantee clean pnpm + GitHub Actions builds on macOS (`arm64` + `x64`) and Windows (`x64`).
- Node.js `>= 20`, pnpm `>= 9`; existing 152+ Vitest tests, Playwright Web E2E, `resume.md` format, `.agentcv/` layout, and all 13 MCP tool contracts stay 100% backward-compatible.
- Strict compliance with `docs/TRUTH.md`: no account/cloud DB, no built-in AI chatbox, no `html2canvas` raster PDF, no system tray daemon or auto-start on boot.
- Unsigned distribution ready by default (`CSC_IDENTITY_AUTO_DISCOVERY=false` when signing secrets are absent); optional Apple/Windows signing secrets auto-activate when configured.
- Windows path compatibility: never split or join paths with hardcoded `/`; support `msedge.exe` fallback in `packages/exporter/src/browser.ts`.

## Review Focus

1. **Corrupted or populated user MCP host configs** (existing unrelated MCP servers, missing parent dirs, invalid JSON, or Codex TOML with other `[mcp_servers.*]` tables): `setup-mcp` must preserve unrelated entries verbatim, create missing dirs, and fail cleanly without overwriting malformed files (pinned in **Task 2**).
2. **Stale or non-loopback `~/.agentcv/runtime.json`** (dead PID, non-`127.0.0.1` `baseUrl`, or invalid `internalToken`): MCP runtime discovery must reject non-loopback URLs and dead PIDs without leaking tokens and fall back cleanly to offline export (pinned in **Task 5**).
3. **Off-screen window bounds or deleted workspace in `desktop-state.json`** (unplugged external monitor coordinates, missing `workspaceDir`, or corrupt JSON): `StateStore` must clamp/reset window geometry onto an active display and fall back `workspaceDir` to `~/Documents/AgentCV` without crashing (pinned in **Task 3**).
4. **Concurrent or large-image Electron exports** (base64 avatar `> 2 MB` exceeding `data:` URL caps, plus simultaneous PDF/fit triggers): `ElectronExporterAdapter` must serve HTML via a one-time-token ephemeral loopback HTTP server, serialize jobs through a mutex, and destroy every hidden `BrowserWindow` in `finally` (pinned in **Task 3**).
5. **Bare `npx agentcv` in an unrelated directory & CJK/space paths** (`~`, `/tmp`, or `张三 简历.md`): bare invocation must route to `~/Documents/AgentCV/resume.md` without creating `.agentcv/` in the unrelated cwd, and handle CJK/space/Windows backslash paths cleanly (pinned in **Task 1** & **Task 2**).

## Execution DAG & Gate Classification

| Task | Scope | Depends On | Mode | Verification Gate |
|---|---|---|---|---|
| **Task 1** | **Tracer Bullet**: Lazy exporter decoupling + smart default workspace/auto-open + `packages/agentcv` single npm bundle | — | **HITL** | Out-of-repo `npm pack` install → live `agentcv --no-open` + Playwright real browser & PDF check |
| **Task 2** | Shared workspace pointer + `agentcv setup-mcp` + dynamic 5-tier MCP resolver + Windows Edge/path fixes | `[Task 1]` | **AFK** | Vitest unit/integration suite across JSON/TOML hosts, `_npx` fallback, dynamic MCP path resolution |
| **Task 3** | **Desktop Core**: `apps/desktop` Electron shell + `StateStore` + built-in Chromium `ElectronExporterAdapter` + `--export-worker` | `[Task 1]` | **HITL** | Real `_electron.launch()` E2E with `AGENTCV_CHROME_PATH=/nonexistent`: PDF/PNG/fit + 0 console/network errors |
| **Task 4** | GitHub Pages zero-install static demo (`VITE_BASE_PATH` + `.github/workflows/pages.yml`) | `[Task 1]` | **AFK** | Sub-path build (`/agentcv/`) served locally + Playwright 0-404 asset & IndexedDB check |
| **Task 5** | Desktop native product polish (macOS/Win titlebar, workspace switcher, `.md` open-with, Save As, MCP live bridge, updater, AI Agent modal) | `[Task 2, Task 3]` | **HITL** | Visual screenshot polish (**边看边改**) + full `_electron.launch()` E2E (MCP live/offline + workspace switch) |
| **Task 6** | Local macOS `.dmg` pack verification + `.github/workflows/release.yml` + `README.md` + `docs/TRUTH.md` sync | `[Task 3, Task 4, Task 5]` | **HITL** | Real `pack:mac` `.dmg`/`.app` integrity & launch smoke + full monorepo regression suite |

*(Tasks 2, 3, and 4 touch disjoint file sets and can run in parallel after Task 1 passes.)*

---

## File Structure Map

- **Modified existing files**
  - `packages/cli/src/exporter-adapter.ts` — lazy dynamic `await import('@agentcv/exporter')` so callers without `playwright-core` load cleanly.
  - `packages/cli/src/commands/dev.ts`, `packages/cli/src/commands/types.ts`, `packages/cli/src/commands/run.ts`, `packages/cli/src/index.ts` — default workspace resolution, `--no-open` browser auto-open, bundled `web-dist` discovery, `setup-mcp` command registration, exports for desktop/MCP helpers.
  - `packages/exporter/src/browser.ts` — add Windows `msedge.exe` system executable candidates.
  - `packages/mcp/src/tools.ts`, `packages/mcp/src/server.ts` — lazy `@agentcv/exporter` fallback, 5-tier dynamic `createPathResolver`, desktop loopback delegation + `--export-worker` offline adapter.
  - `apps/web/vite.config.ts` — configurable `base: process.env.VITE_BASE_PATH || '/'`.
  - `apps/web/src/repositories/local.ts` — Windows backslash-safe filename extraction (`split(/[/\\]/)`).
  - `apps/web/src/App.tsx`, `apps/web/src/components/TopBar.tsx`, `apps/web/src/components/WorkspaceNav.tsx`, `apps/web/src/styles/apple.css` — optional desktop chrome insets (`darwin` 78px left / `win32` 138px right), drag regions, workspace switcher pill, native Save As hook, "接入 AI Agent" trigger.
  - `README.md`, `docs/TRUTH.md` — 3-ramp quickstart & updated topology/Owner table/decision log.
- **New files**
  - `packages/cli/src/default-workspace.ts`, `packages/cli/src/open-browser.ts` — smart workspace path resolver & cross-platform browser opener.
  - `packages/cli/src/workspace-pointer.ts`, `packages/cli/src/setup-mcp.ts`, `packages/cli/src/commands/setup-mcp.ts` — `~/.agentcv/active-workspace.json`, `~/.agentcv/install-state.json`, `~/.agentcv/run-mcp.mjs`, multi-host config merger (`claude`, `cursor`, `codex`, `agy`).
  - `packages/agentcv/` — single publishable npm package (`package.json`, `scripts/build.mjs`, `test/pack-smoke.test.ts`).
  - `apps/web/src/desktop-bridge.ts`, `apps/web/src/components/AgentConnectModal.tsx`, `apps/web/src/components/DesktopUpdateBanner.tsx` — typed `window.agentcvDesktop` bridge & desktop-only UI modals/banners.
  - `apps/desktop/` — Electron shell (`package.json`, `electron.vite.config.ts`, `electron-builder.yml`, `build/icon.svg`, `build/entitlements.mac.plist`, `scripts/build-icons.mjs`, `scripts/stage-resources.mjs`, `src/main/*`, `src/preload/index.ts`, `test/*`, `e2e/desktop.spec.ts`).
  - `.github/workflows/pages.yml`, `.github/workflows/release.yml` — automated GitHub Pages and dual-platform release pipelines.

---

### Task 1: Tracer Bullet — Lazy Exporter Decoupling & Self-Contained `npx agentcv` Package `[HITL]`

**Depends on:** None (first vertical slice — calibrates the entire distribution backbone before building Desktop).

**Files:**
- Modify: `packages/cli/src/exporter-adapter.ts`
- Create: `packages/cli/src/default-workspace.ts`
- Create: `packages/cli/src/open-browser.ts`
- Modify: `packages/cli/src/commands/dev.ts`
- Modify: `packages/cli/src/commands/types.ts`
- Modify: `packages/cli/src/commands/run.ts`
- Modify: `packages/cli/src/index.ts`
- Create: `packages/agentcv/package.json`
- Create: `packages/agentcv/scripts/build.mjs`
- Create: `packages/agentcv/README.md`
- Test: `packages/cli/test/default-workspace.test.ts`
- Test: `packages/agentcv/test/pack-smoke.test.ts`

**Interfaces:**
- Consumes: `startDevServer` (`packages/cli/src/server.ts`), `AGENT_ENGINEER_STARTER` (`@agentcv/templates`), `apps/web/dist`.
- Produces:
  - `resolveDefaultResumePath(cwd: string, options?: { explicitPath?: string; homeDir?: string; platform?: NodeJS.Platform }): { filePath: string; workspaceDir: string; isGlobalDefault: boolean }` in `packages/cli/src/default-workspace.ts`.
  - `getGlobalDefaultWorkspaceDir(homeDir?: string): string` (returns `path.join(homeDir ?? os.homedir(), 'Documents', 'AgentCV')`).
  - `resolveExporterAdapter(overrides?: ExporterAdapterOverrides, directFitHandler?: ExporterAdapter['fitResumeOnePage']): ExporterAdapter` (same signature, now lazily imports `@agentcv/exporter` inside method bodies instead of top-level static import).
  - `openUrlInBrowser(url: string, platform?: NodeJS.Platform): Promise<boolean>` in `packages/cli/src/open-browser.ts`.
  - Publishable tarball from `packages/agentcv` exposing `bin.agentcv` (`./dist/cli.mjs`) and `bin.agentcv-mcp` (`./dist/mcp.mjs`) with bundled `web-dist/`, `skills/`, and `LICENSE`.

- [ ] **Step 1: Write failing tests for smart default workspace resolution and lazy exporter adapter**

Create `packages/cli/test/default-workspace.test.ts` testing:
1. Explicit path (`./张三 简历.md`) resolves against `cwd` and sets `isGlobalDefault: false`.
2. Bare invocation in a directory containing `resume.md` or `.agentcv/` resolves to `<cwd>/resume.md`.
3. Bare invocation in a directory containing `resumes/a.md` resolves to the most recently modified `.md` under `resumes/`.
4. Bare invocation in an unrelated empty directory (Review Focus #5) resolves to `<homeDir>/Documents/AgentCV/resume.md` with `isGlobalDefault: true`, leaving `cwd` untouched (no `.agentcv/` created in `cwd`).
5. `resolveExporterAdapter({ exportResumePdf: customFn })` invokes `customFn` without loading `@agentcv/exporter`.

- [ ] **Step 2: Run unit test to verify it fails**

Run: `pnpm --filter @agentcv/cli test -- default-workspace`
Expected: FAIL because `default-workspace.ts` does not exist.

- [ ] **Step 3: Implement lazy exporter adapter, `default-workspace.ts`, `open-browser.ts`, and update `dev.ts`**

- In `packages/cli/src/exporter-adapter.ts`: replace value imports from `@agentcv/exporter` with `import type` and load `@agentcv/exporter` inside `defaultExporterAdapter`'s async methods via a cached `loadDefaultExporter()` helper (`await import('@agentcv/exporter')`), throwing an actionable error if `@agentcv/exporter` / `playwright-core` is absent.
- In `packages/cli/src/default-workspace.ts`: implement `getGlobalDefaultWorkspaceDir` and `resolveDefaultResumePath` implementing the exact 4-tier priority from Spec §6.1.A.
- In `packages/cli/src/open-browser.ts`: implement `openUrlInBrowser` using `child_process.spawn` (`detached: true`, `stdio: 'ignore'`, `.unref()`): `open` on `darwin`, `cmd /c start "" <url>` on `win32`, `xdg-open` on `linux`, failing open (`return false`) on error.
- In `packages/cli/src/commands/types.ts`: add optional `openBrowser?: (url: string) => Promise<boolean> | void` to `CliDependencies`.
- In `packages/cli/src/commands/dev.ts`:
  - Allow `--no-open` flag in `assertAllowedFlags`.
  - Resolve `filePath` via `resolveDefaultResumePath(context.cwd, { explicitPath: parsed.positionals[0] })`.
  - Expand `staticWebDir` auto-discovery order to check `[resolve(moduleDir, '../web-dist'), resolve(moduleDir, '../../web-dist'), resolve(context.cwd, 'apps/web/dist'), resolve(dirname(filePath), 'apps/web/dist')]`.
  - After `startDevServer` resolves, call `openBrowser(server.url)` unless `--no-open` or `--json` is set.
- Export `getGlobalDefaultWorkspaceDir` and `resolveDefaultResumePath` from `packages/cli/src/index.ts`.

- [ ] **Step 4: Run CLI tests to verify green (including existing `cli.test.ts` and `server.test.ts`)**

Run: `pnpm --filter @agentcv/cli test`
Expected: PASS (all existing + new tests green).

- [ ] **Step 5: Scaffold `packages/agentcv` single-package bundler and write out-of-repo smoke test**

- Add `esbuild` as a devDependency at root (`pnpm add -Dw esbuild`).
- Create `packages/agentcv/package.json` with `"name": "agentcv"`, `"version": "0.1.0"`, `"license": "PolyForm-Noncommercial-1.0.0"`, `"type": "module"`, `"bin": { "agentcv": "./dist/cli.mjs", "agentcv-mcp": "./dist/mcp.mjs" }`, `"files": ["dist", "web-dist", "skills", "LICENSE", "README.md"]`, and `"dependencies": { "playwright-core": "^1.51.1" }`.
- Create `packages/agentcv/scripts/build.mjs`:
  1. Verifies `apps/web/dist/index.html` exists (fails fast if web wasn't built).
  2. Runs `esbuild.build` twice (`format: 'esm'`, `platform: 'node'`, `target: 'node20'`, `bundle: true`, `external: ['playwright-core']`, banner with `createRequire(import.meta.url)` shim for CJS internals) to emit `dist/cli.mjs` (from `packages/cli/src/bin.ts`, injecting `#!/usr/bin/env node`) and `dist/mcp.mjs` (from `packages/mcp/src/bin.ts`, injecting `#!/usr/bin/env node`), setting `0o755`.
  3. Copies `apps/web/dist` → `packages/agentcv/web-dist`, `skills/agentcv` + `skills/agentcv-coach` → `packages/agentcv/skills/`, and root `LICENSE` → `packages/agentcv/LICENSE`.
- Add `"build": "node scripts/build.mjs"` and `"test": "vitest run"` to `packages/agentcv/package.json`.
- Create `packages/agentcv/test/pack-smoke.test.ts`: runs `npm pack` into an isolated temp directory outside the repo, extracts the tarball, verifies `LICENSE`, `web-dist/index.html`, `skills/agentcv/SKILL.md`, `dist/cli.mjs`, `dist/mcp.mjs` exist, spawns `node <extracted>/dist/cli.mjs --no-open --port 0 --json` with a clean `HOME` and unrelated `cwd`, verifies `cwd` stays clean (no `.agentcv/`), fetches `GET /` and `GET /api/doc` (`200`), and cleanly shuts down.

- [ ] **Step 6: Run build + out-of-repo real-browser Tracer Bullet verification**

Run:
```bash
pnpm build && pnpm --filter agentcv test
```
And run a real Playwright check against the packed `dist/cli.mjs --no-open --port 0` started in `/tmp` (confirming `0` 4xx/5xx, `0` Console errors, rendered preview visible, and `POST /api/export/pdf` returns `%PDF-`).
Expected: All assertions PASS.

- [ ] **Step 7: Commit Task 1**

```bash
git add packages/cli packages/agentcv package.json pnpm-lock.yaml
git commit -m "feat(cli): decouple exporter and add self-contained agentcv npm distribution package"
```

---

### Task 2: Shared Workspace Pointer, `agentcv setup-mcp`, Dynamic MCP Resolver & Windows Fixes `[AFK]`

**Depends on:** `[Task 1]` (parallelizable with Task 3 and Task 4).

**Files:**
- Create: `packages/cli/src/workspace-pointer.ts`
- Create: `packages/cli/src/setup-mcp.ts`
- Create: `packages/cli/src/commands/setup-mcp.ts`
- Modify: `packages/cli/src/commands/run.ts`
- Modify: `packages/cli/src/index.ts`
- Modify: `packages/mcp/src/tools.ts`
- Modify: `packages/mcp/src/server.ts`
- Modify: `packages/exporter/src/browser.ts`
- Modify: `apps/web/src/repositories/local.ts`
- Test: `packages/cli/test/setup-mcp.test.ts`
- Test: `packages/cli/test/workspace-pointer.test.ts`
- Test: `packages/mcp/test/dynamic-resolver.test.ts`

**Interfaces:**
- Consumes: `getGlobalDefaultWorkspaceDir` (Task 1), `ExporterAdapter` (`packages/cli/src/exporter-adapter.ts`).
- Produces:
  - `readActiveWorkspacePointer(homeDir?: string): ActiveWorkspacePointer | null` and `writeActiveWorkspacePointer(input: { workspaceDir: string; activeFilePath: string; updatedBy: 'desktop' | 'cli'; homeDir?: string }): ActiveWorkspacePointer` in `packages/cli/src/workspace-pointer.ts`.
  - `resolveExternalNodeRuntime(options?: ResolveRuntimeOptions): { command: string; env?: Record<string, string>; kind: 'node' | 'electron' }` in `packages/cli/src/setup-mcp.ts`.
  - `setupMcpHost(options: SetupMcpOptions): Promise<SetupMcpResult>` and `syncInstalledMcpHosts(options: SyncMcpOptions): Promise<SyncMcpResult>` and `detectInstalledMcpHosts(homeDir?: string): DetectedMcpHost[]` in `packages/cli/src/setup-mcp.ts`.
  - Supported hosts: `'claude' | 'cursor' | 'codex' | 'agy'`.
  - `createPathResolver(defaultFilePath?: string, cwd?: string, options?: { homeDir?: string; readRuntime?: () => { pid: number; activeFilePath: string; workspaceDir: string } | null }): (toolPath?: string) => string` in `packages/mcp/src/tools.ts`.

- [ ] **Step 1: Write failing tests for workspace pointer, `setup-mcp`, and Review Focus #1 (malformed/populated host configs)**

- Create `packages/cli/test/workspace-pointer.test.ts` verifying atomic write/read of `~/.agentcv/active-workspace.json`, rejection of `activeFilePath` outside `workspaceDir` or non-`.md`, and `null` fallback on missing/corrupt JSON.
- Create `packages/cli/test/setup-mcp.test.ts` covering:
  1. JSON host merge (`claude`, `cursor`, `agy`): preserves unrelated `mcpServers` verbatim, creates missing parent directories, writes only `agentcv` entry.
  2. Codex TOML merge (`~/.codex/config.toml`): preserves existing `[mcp_servers.other]` tables and top-level keys, inserts/updates `[mcp_servers.agentcv]` cleanly.
  3. **Review Focus #1**: refuses to overwrite malformed JSON in `~/.cursor/mcp.json`, returning an actionable error while keeping original file bytes intact.
  4. `resolveExternalNodeRuntime`: chooses plain `node` when available; falls back to macOS `AgentCV Helper` or Windows `AgentCV.exe` with `ELECTRON_RUN_AS_NODE=1` when `node` is absent.
  5. Ephemeral `_npx` detection writes `npx -y --package=agentcv agentcv-mcp` fallback into `~/.agentcv/run-mcp.mjs` and sets `npxWarning: true`.
  6. `syncInstalledMcpHosts` updates stale Electron executable paths in `~/.agentcv/install-state.json` and host configs when app path moves.
  7. Skill copying installs both `skills/agentcv` and `skills/agentcv-coach` when `--install-skills` is enabled, and `--dry-run` writes zero files.

- [ ] **Step 2: Write failing tests for 5-tier dynamic MCP path resolver & lazy exporter in `packages/mcp`**

Create `packages/mcp/test/dynamic-resolver.test.ts` verifying:
1. Tool call explicit `path` beats pinned `defaultFilePath`, `AGENTCV_FILE`, live `runtime.json`, and `active-workspace.json`.
2. Explicit pinned `defaultFilePath` / `AGENTCV_FILE` is NOT hijacked when `runtime.json` or `active-workspace.json` points elsewhere.
3. With no explicit pin, a single long-lived `createPathResolver()` dynamically reflects changes to `runtime.json` (when PID is alive) on subsequent calls without restarting MCP.
4. When `runtime.json` is absent or its PID is dead, falls back to `active-workspace.json`, then `~/Documents/AgentCV/resume.md`, then `<cwd>/resume.md`.
5. `packages/mcp/src/tools.ts` has zero top-level runtime import of `@agentcv/exporter` (read/patch tools work without `playwright-core`).

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm --filter @agentcv/cli test -- setup-mcp workspace-pointer && pnpm --filter @agentcv/mcp test -- dynamic-resolver`
Expected: FAIL.

- [ ] **Step 4: Implement `workspace-pointer.ts`, `setup-mcp.ts`, `commands/setup-mcp.ts`, dynamic MCP resolver, and Windows fixes**

- Implement `packages/cli/src/workspace-pointer.ts` (atomic write via temp file + `renameSync`, strict validation that `dirname(activeFilePath) === workspaceDir` and `.md` extension).
- Implement `packages/cli/src/setup-mcp.ts`:
  - `resolveExternalNodeRuntime` following Spec §6.1.B (plain `node` first; fallback macOS `Frameworks/AgentCV Helper.app/Contents/MacOS/AgentCV Helper` / Windows executable + `ELECTRON_RUN_AS_NODE: '1'`).
  - Transactional non-destructive JSON merge (respecting `CLAUDE_CONFIG_DIR` for `claude`, `AGY_CONFIG_DIR` for `agy`, `~/.cursor/mcp.json` for `cursor`) and section-safe TOML merge for `~/.codex/config.toml` (`[mcp_servers.agentcv]`).
  - Generates `~/.agentcv/run-mcp.mjs` resolving targets in order: recorded desktop `mcp.mjs` → stable non-`_npx` CLI `mcp.mjs` → `npx -y --package=agentcv agentcv-mcp`.
  - Records managed hosts in `~/.agentcv/install-state.json` and implements `syncInstalledMcpHosts()` + `detectInstalledMcpHosts()`.
  - Copies bundled `skills/agentcv` and `skills/agentcv-coach` to host skill directory when requested.
- Wire `setup-mcp` command into `packages/cli/src/commands/setup-mcp.ts` and `packages/cli/src/commands/run.ts` (`--host`, `--workspace`, `--install-skills`, `--no-skills`, `--dry-run`, `--json`), and export helpers from `packages/cli/src/index.ts`.
- Update `packages/mcp/src/tools.ts` and `packages/mcp/src/server.ts`:
  - Replace top-level value imports from `@agentcv/exporter` with `import type` and delegate default exporter fallback to `resolveExporterAdapter(overrides)` from `@agentcv/cli`.
  - Upgrade `createPathResolver` to evaluate the 5-tier dynamic priority on every invocation (including `resume://current` resource).
- Windows fixes:
  - In `packages/exporter/src/browser.ts`: add `Microsoft\Edge\Application\msedge.exe` under `PROGRAMFILES`, `PROGRAMFILES(X86)`, `LOCALAPPDATA` in `getSystemExecutableCandidates()` for `win32`.
  - In `apps/web/src/repositories/local.ts:41`: change `data.path.split('/').pop()` to `data.path.split(/[/\\]/).pop()`.

- [ ] **Step 5: Run tests across `cli`, `mcp`, `exporter`, and `web`**

Run: `pnpm --filter @agentcv/cli test && pnpm --filter @agentcv/mcp test && pnpm --filter @agentcv/exporter test && pnpm --filter @agentcv/web test`
Expected: PASS.

- [ ] **Step 6: Commit Task 2**

```bash
git add packages/cli packages/mcp packages/exporter apps/web/src/repositories/local.ts
git commit -m "feat(mcp): add setup-mcp, dynamic workspace resolver, and Windows path/Edge compatibility"
```

---

### Task 3: Desktop Core Shell (`apps/desktop`) & Zero-Chrome Built-In Chromium Exporter `[HITL]`

**Depends on:** `[Task 1]` (parallelizable with Task 2 and Task 4).

**Files:**
- Create: `apps/desktop/package.json`
- Create: `apps/desktop/tsconfig.json`
- Create: `apps/desktop/electron.vite.config.ts`
- Create: `apps/desktop/electron-builder.yml`
- Create: `apps/desktop/build/icon.svg`
- Create: `apps/desktop/build/entitlements.mac.plist`
- Create: `apps/desktop/scripts/build-icons.mjs`
- Create: `apps/desktop/scripts/stage-resources.mjs`
- Create: `apps/desktop/src/main/state-store.ts`
- Create: `apps/desktop/src/main/runtime-registry.ts`
- Create: `apps/desktop/src/main/electron-exporter.ts`
- Create: `apps/desktop/src/main/export-worker.ts`
- Create: `apps/desktop/src/main/server-host.ts`
- Create: `apps/desktop/src/main/index.ts`
- Create: `apps/desktop/src/preload/index.ts`
- Test: `apps/desktop/test/state-store.test.ts`
- Test: `apps/desktop/test/runtime-registry.test.ts`
- Test: `apps/desktop/e2e/desktop-core.spec.ts`

**Interfaces:**
- Consumes: `startDevServer`, `ExporterAdapter`, `getGlobalDefaultWorkspaceDir` (`@agentcv/cli`), `parseResumeMarkdown`, `solveAutoFit`, `updateFrontmatter` (`@agentcv/core`), `renderResumeHtml` (`@agentcv/templates`), `createBaseDirAssetResolver` (`@agentcv/exporter/assets` or inline clean copy — note: expose `createBaseDirAssetResolver` / `renderStandaloneResume` without importing `playwright-core` by exporting a pure-node subpath `@agentcv/exporter/render` with zero `playwright-core` dependency!).
  - *Implementation detail*: Add a `"./render"` export in `packages/exporter/package.json` pointing to `assets.ts` + `renderStandaloneResume` (moved into `packages/exporter/src/render.ts` with zero `playwright-core` import) so both Playwright exporter and Electron exporter share the exact same standalone HTML & asset resolver with zero duplication!
- Produces:
  - `StateStore` (`load()`, `save()`, `setWorkspace(dir, activeFileName)`, `clampWindowBounds(bounds, displays)`) in `apps/desktop/src/main/state-store.ts`.
  - `RuntimeRegistry` (`write(info)`, `updateWorkspace(dir, filePath)`, `clear()`) writing `~/.agentcv/runtime.json` with `0o600` in `apps/desktop/src/main/runtime-registry.ts`.
  - `createElectronExporter(): ExporterAdapter` in `apps/desktop/src/main/electron-exporter.ts`.
  - `runExportWorkerFromStdio(): Promise<number>` invoked when `process.argv.includes('--export-worker')` (skips single-instance lock, calls `app.dock?.hide()` on macOS).
  - `DesktopServerHost` (`start(workspaceDir, activeFileName?)`, `switchWorkspace(dir, fileName?)`, `getStatus()`, `close()`) in `apps/desktop/src/main/server-host.ts`.

- [ ] **Step 1: Add pure-Node `@agentcv/exporter/render` subpath and verify existing exporter tests pass**

- Extract `renderStandaloneResume`, `countPdfPages`, `readPngDimensions`, and `createBaseDirAssetResolver` into `packages/exporter/src/render.ts` (zero `playwright-core` import) and expose `"./render"` in `packages/exporter/package.json`; keep `packages/exporter/src/index.ts` re-exporting them identically.
- Run: `pnpm --filter @agentcv/exporter build && pnpm --filter @agentcv/exporter test`
- Expected: PASS.

- [ ] **Step 2: Scaffold `apps/desktop` dependencies, `electron.vite.config.ts`, `electron-builder.yml`, and resource staging scripts**

- Create `apps/desktop/package.json` (`"name": "@agentcv/desktop"`, `"private": true`, `"license": "PolyForm-Noncommercial-1.0.0"`, `"main": "./out/main/index.mjs"`), adding `electron`, `electron-vite`, `electron-builder`, `electron-updater` (all MIT).
- Create `apps/desktop/electron.vite.config.ts` bundling `src/main/index.ts` and `src/preload/index.ts` (bundling `@agentcv/*` workspace packages and pure-JS deps, marking only `electron` and `electron-updater` external).
- Create `apps/desktop/build/icon.svg` (crisp Apple-minimalist AgentCV vector brand mark) + `apps/desktop/scripts/build-icons.mjs` generating `icon.png` (1024×1024), `icon.icns`, and `icon.ico` + `apps/desktop/build/entitlements.mac.plist`.
- Create `apps/desktop/scripts/stage-resources.mjs` copying `apps/web/dist` → `apps/desktop/.stage/web-dist`, `skills/*` → `apps/desktop/.stage/skills`, root `LICENSE` → `apps/desktop/.stage/LICENSE`, and bundling `packages/mcp/src/bin.ts` via `esbuild` (zero external `playwright-core` — stub/externalize cleanly with lazy dynamic import) → `apps/desktop/.stage/mcp-server/mcp.mjs`.
- Create `apps/desktop/electron-builder.yml` configured for:
  - `appId: dev.agentcv.desktop`, `productName: AgentCV`, `asar: true`, `extraResources` from `.stage/*`.
  - `mac`: `dmg` + `zip`, `arch: [arm64, x64]`, `entitlements`, `CFBundleDocumentTypes` for `.md`.
  - `win`: `nsis` (per-user, custom directory, desktop & Start Menu shortcuts) + `portable`, `arch: [x64]`, `fileAssociations` for `.md`.
  - `publish`: GitHub provider (`owner: LILEOO`, `repo: agentcv`).

- [ ] **Step 3: Write failing unit tests for `StateStore` (Review Focus #3) and `RuntimeRegistry`**

- Create `apps/desktop/test/state-store.test.ts` testing:
  1. Corrupt JSON or missing file returns safe defaults (`~/Documents/AgentCV`, empty `recentWorkspaces`).
  2. Deleted/non-existent `workspaceDir` falls back to `~/Documents/AgentCV` and records `workspaceFallback: true`.
  3. **Review Focus #3**: `windowBounds: { x: 4000, y: 2000, width: 1200, height: 800 }` when only display is `0..1440 × 0..900` is clamped/centered onto the primary display.
  4. `recentWorkspaces` deduplicates and caps at 8 entries.
- Create `apps/desktop/test/runtime-registry.test.ts` testing `0o600` file permissions (on POSIX), valid `127.0.0.1` URL, `32`-byte hex `internalToken`, workspace updates, and clean removal on `clear()`.

- [ ] **Step 4: Run Desktop unit tests to verify they fail**

Run: `pnpm --filter @agentcv/desktop test`
Expected: FAIL.

- [ ] **Step 5: Implement `state-store.ts`, `runtime-registry.ts`, `electron-exporter.ts`, `export-worker.ts`, `server-host.ts`, `preload/index.ts`, and `main/index.ts`**

- Implement `state-store.ts` & `runtime-registry.ts` to pass Step 3 tests.
- Implement `apps/desktop/src/main/electron-exporter.ts`:
  - Serializes all export/fit operations via an in-process Promise mutex queue (Review Focus #4).
  - Spins up an ephemeral loopback HTTP server on `127.0.0.1:0` serving the rendered HTML at `/render/<oneTimeToken>` (single-use, closed in `finally`) so large `> 2 MB` base64 photos never hit `data:` URL truncation.
  - Opens a hidden `BrowserWindow({ show: false, width: 794, height: 1123, webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } })`, waits for `did-finish-load` + `document.fonts.ready` + `images.decode()`, always destroys the window in `finally`.
  - `exportResumePdf`: `webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } })` + `countPdfPages`.
  - `exportResumePng`: measures `.acv-page` height, attaches `webContents.debugger` (`1.3`), calls `Emulation.setDeviceMetricsOverride({ width: 794, height: Math.ceil(heightPx), deviceScaleFactor, mobile: false })` + `Page.captureScreenshot({ format: 'png', captureBeyondViewport: true })`, detaches debugger in `finally`.
  - `fitResumeOnePage`: measures candidate styles in `webContents.executeJavaScript()` matching `packages/exporter/src/measure.ts` and runs `@agentcv/core`'s `solveAutoFit()` + `updateFrontmatter()`.
- Implement `apps/desktop/src/main/export-worker.ts`: reads a single JSON command (`fit` / `pdf` / `png`) from stdin, executes `createElectronExporter()`, writes JSON result (base64 buffer or outputPath + metrics) to stdout, and exits.
- Implement `apps/desktop/src/main/server-host.ts`: starts `startDevServer({ filePath, staticWebDir, exporter: createElectronExporter(), port: 0, host: '127.0.0.1' })`, updates `RuntimeRegistry`, and supports clean `switchWorkspace()` (close previous handle → start new handle → update `RuntimeRegistry` + `StateStore`).
- Implement `apps/desktop/src/main/index.ts` and `apps/desktop/src/preload/index.ts`:
  - Early branch: if `process.argv.includes('--export-worker')`, skip single-instance lock, call `app.dock?.hide()` on macOS, wait for `app.whenReady()`, run `runExportWorkerFromStdio()`, and `app.exit(code)`.
  - Single-instance lock (`app.requestSingleInstanceLock()`); background color matching `nativeTheme.shouldUseDarkColors` (`#111113` / `#f5f5f7`), `show: false` until `ready-to-show`.
  - Strict security: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`; `setWindowOpenHandler` and `will-navigate` allowlist external `http:`/`https:`/`mailto:` via `shell.openExternal` and block navigation outside the loopback origin.
  - Clean shutdown closes `DesktopServerHost` and calls `RuntimeRegistry.clear()`.

- [ ] **Step 6: Write and run real Electron E2E test (`_electron.launch()`) with zero external Chrome**

Create `apps/desktop/e2e/desktop-core.spec.ts`:
1. Launches built Electron app with isolated `HOME`, isolated `userData`, and `AGENTCV_CHROME_PATH=/definitely-missing-chrome`.
2. Asserts main window loads `apps/web`, `0` Console errors, `0` unexpected 4xx/5xx requests, all visible `<img>` satisfy `complete && naturalWidth > 0`.
3. Triggers **concurrent** `POST /api/export/pdf` (with an injected `> 2 MB` base64 photo — Review Focus #4) and `POST /api/fit`, asserting both succeed without leaking hidden windows, PDF starts with `%PDF-` and has `pageCount >= 1`, and `POST /api/export/png` returns a valid PNG with `width >= 1500` (2x A4).
4. Spawns `ELECTRON_RUN_AS_NODE=1` on Electron's binary running `.stage/mcp-server/mcp.mjs` and completes a real MCP `initialize` + `tools/list` handshake returning all 13 tools.

Run: `pnpm --filter @agentcv/desktop build && pnpm --filter @agentcv/desktop test && pnpm --filter @agentcv/desktop test:e2e`
Expected: PASS.

- [ ] **Step 7: Commit Task 3**

```bash
git add packages/exporter apps/desktop pnpm-lock.yaml
git commit -m "feat(desktop): add Electron shell and built-in zero-Chrome Chromium exporter"
```

---

### Task 4: Zero-Install GitHub Pages Static Demo (`VITE_BASE_PATH` + CI Workflow) `[AFK]`

**Depends on:** `[Task 1]` (parallelizable with Task 2 and Task 3).

**Files:**
- Modify: `apps/web/vite.config.ts`
- Create: `.github/workflows/pages.yml`
- Test: `e2e/pages-subpath.spec.ts`

**Interfaces:**
- Consumes: `apps/web` existing `StaticRepository` (IndexedDB mode) and Hash routing (`#/editor`, `#/resumes`, `#/templates`).
- Produces: Sub-path safe static build (`VITE_BASE_PATH=/agentcv/ pnpm --filter @agentcv/web build`) and automated GitHub Pages deployment workflow.

- [ ] **Step 1: Audit `apps/web` for root-absolute static asset paths & configure `VITE_BASE_PATH`**

- Search `apps/web/src` and `apps/web/index.html` for any hardcoded root-absolute static paths (`src="/..."`, `href="/..."`, excluding `/api/`). Fix any found to use `import.meta.env.BASE_URL` or relative paths.
- Update `apps/web/vite.config.ts` to set `base: process.env.VITE_BASE_PATH || '/'`.

- [ ] **Step 2: Write sub-path Playwright E2E test and verify**

Create `e2e/pages-subpath.spec.ts`:
- Builds `apps/web` with `VITE_BASE_PATH=/agentcv/`, serves `apps/web/dist` mounted under `/agentcv/` on a local static HTTP server (with no `/api/` backend).
- Opens `http://127.0.0.1:<port>/agentcv/#/editor`, navigates to `#/resumes` and `#/templates`, asserts `0` unexpected 4xx/5xx on static assets (Note: the initial `/api/doc` probe that selects `StaticRepository` is expected to fail in pure static mode — verify zero 404s on JS/CSS/font/image assets!), `0` uncaught console errors, and IndexedDB resume create + reload persistence works.

Run: `VITE_BASE_PATH=/agentcv/ pnpm --filter @agentcv/web build && pnpm exec playwright test e2e/pages-subpath.spec.ts`
Expected: PASS.

- [ ] **Step 3: Create `.github/workflows/pages.yml`**

Configure standard official GitHub Pages deploy (`actions/configure-pages@v5`, `actions/upload-pages-artifact@v3`, `actions/deploy-pages@v4`) triggered on push to `main` (and `workflow_dispatch`), building with `VITE_BASE_PATH=/${{ github.event.repository.name }}/`.

- [ ] **Step 4: Commit Task 4**

```bash
git add apps/web/vite.config.ts e2e/pages-subpath.spec.ts .github/workflows/pages.yml
git commit -m "feat(web): support configurable base path and add GitHub Pages static demo workflow"
```

---

### Task 5: Desktop Native Product Polish, Live/Offline MCP Bridge & Updater `[HITL]`

**Depends on:** `[Task 2, Task 3]`.

**Files:**
- Modify: `packages/cli/src/server.ts` (add optional internal authenticated loopback endpoints `/api/internal/health`, `/api/internal/fit`, `/api/internal/export` gated by `internalToken` when supplied via `DevServerOptions`)
- Create: `packages/mcp/src/desktop-exporter-bridge.ts`
- Modify: `packages/mcp/src/server.ts`
- Modify: `packages/mcp/src/bin.ts`
- Create: `apps/desktop/src/main/ipc.ts`
- Create: `apps/desktop/src/main/menu.ts`
- Create: `apps/desktop/src/main/updater.ts`
- Modify: `apps/desktop/src/main/server-host.ts`
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/desktop/src/preload/index.ts`
- Create: `apps/web/src/desktop-bridge.ts`
- Create: `apps/web/src/components/AgentConnectModal.tsx`
- Create: `apps/web/src/components/DesktopUpdateBanner.tsx`
- Modify: `apps/web/src/components/TopBar.tsx`
- Modify: `apps/web/src/components/WorkspaceNav.tsx`
- Modify: `apps/web/src/styles/apple.css`
- Modify: `apps/web/src/App.tsx`
- Test: `packages/mcp/test/desktop-exporter-bridge.test.ts`
- Test: `apps/desktop/test/updater.test.ts`
- Test: `apps/desktop/e2e/desktop-product.spec.ts`

**Interfaces:**
- Consumes: `setupMcpHost`, `syncInstalledMcpHosts`, `detectInstalledMcpHosts`, `writeActiveWorkspacePointer` (Task 2); `DesktopServerHost`, `StateStore`, `RuntimeRegistry`, `runExportWorkerFromStdio` (Task 3).
- Produces:
  - `window.agentcvDesktop` preload API (`apps/web/src/desktop-bridge.ts`):
    ```ts
    export interface AgentCvDesktopBridge {
      readonly isDesktop: true;
      readonly platform: 'darwin' | 'win32' | 'linux';
      readonly appVersion: string;
      getWorkspaceInfo(): Promise<{ workspaceDir: string; activeFileName: string; recentWorkspaces: string[] }>;
      pickWorkspaceFolder(): Promise<{ switched: boolean; workspaceDir?: string }>;
      switchWorkspace(dir: string): Promise<{ switched: boolean; workspaceDir?: string }>;
      openMarkdownFileDialog(): Promise<{ opened: boolean }>;
      openExternalMarkdownPath(filePath: string): Promise<{ opened: boolean }>;
      getPathForFile(file: File): string; // backed by Electron webUtils.getPathForFile (File.path removed in Electron 32+)
      revealInFolder(targetPath?: string): Promise<void>;
      saveExportedFile(input: { defaultFileName: string; format: 'pdf' | 'png' | 'md'; dataBase64: string }): Promise<{ saved: boolean; filePath?: string }>;
      syncTitleBarTheme(theme: 'light' | 'dark'): Promise<void>;
      getMcpStatus(): Promise<{ hosts: DetectedMcpHost[]; workspaceDir: string; snippetJson: string }>;
      setupMcp(input: { host: 'claude' | 'cursor' | 'codex' | 'agy'; installSkills: boolean }): Promise<SetupMcpResult>;
      checkForUpdates(): Promise<UpdateCheckState>;
      installOrOpenUpdate(): Promise<void>;
      onMenuCommand(listener: (cmd: DesktopMenuCommand) => void): () => void;
      onUpdateState(listener: (state: UpdateCheckState) => void): () => void;
    }
    ```
  - `createDesktopAwareExporter(options?: { homeDir?: string; electronExecPath?: string }): Partial<ExporterAdapter>` in `packages/mcp/src/desktop-exporter-bridge.ts`.

- [ ] **Step 1: Write failing tests for MCP desktop bridge (Review Focus #2) and unsigned/signed updater logic**

- Create `packages/mcp/test/desktop-exporter-bridge.test.ts` covering:
  1. Valid live `runtime.json` (`127.0.0.1` + live PID + matching `X-AgentCV-Internal-Token`) delegates `fitResumeOnePage` and `exportResumePdf` to loopback internal API.
  2. **Review Focus #2**: Rejects `baseUrl: "http://evil.example:4390"` (never sends request or token); rejects dead PID; rejects 401 token mismatch and falls back cleanly.
  3. When Desktop is not running and `electronExecPath` is present, spawns `<electronExecPath> --export-worker` with stdin JSON and parses PDF/fit result cleanly.
- Create `apps/desktop/test/updater.test.ts` covering:
  1. Unsigned macOS (`platform === 'darwin' && !isSigned`) and Windows Portable return `mode: 'download-link'` with GitHub Releases URL instead of calling `autoUpdater.downloadUpdate()`.
  2. Windows NSIS and signed macOS return `mode: 'auto-install'` when newer semver release exists.

- [ ] **Step 2: Run unit tests to verify they fail**

Run: `pnpm --filter @agentcv/mcp test -- desktop-exporter-bridge && pnpm --filter @agentcv/desktop test -- updater`
Expected: FAIL.

- [ ] **Step 3: Implement MCP live/offline desktop bridge & internal authenticated server routes**

- In `packages/cli/src/server.ts`: add optional `internalToken?: string` to `DevServerRuntimeOptions`; when set, register `GET /api/internal/health`, `POST /api/internal/fit`, `POST /api/internal/export` strictly requiring `req.headers['x-agentcv-internal-token'] === internalToken` (timing-safe compare), returning `403` otherwise.
- Implement `packages/mcp/src/desktop-exporter-bridge.ts` and wire it as default fallback in `packages/mcp/src/bin.ts` (passing `AGENTCV_ELECTRON_EXEC_PATH` if invoked via Desktop's `run-mcp.mjs`).
- In `apps/desktop/src/main/server-host.ts`: pass `RuntimeRegistry`'s `internalToken` into `startDevServer`, and call `writeActiveWorkspacePointer` on startup, `switchWorkspace`, and `onActiveFileChange` so `~/.agentcv/active-workspace.json` stays permanently synced even after Desktop quits.
- In `apps/desktop/src/main/index.ts`: on startup (non-blocking), run `syncInstalledMcpHosts()` to self-heal moved/upgraded Desktop paths.

- [ ] **Step 4: Implement Desktop native chrome, IPC, menu, file associations, and updater**

- `apps/desktop/src/main/index.ts`:
  - macOS: `titleBarStyle: 'hiddenInset'`, `trafficLightPosition: { x: 14, y: 18 }`; handle `open-file` event (before and after `ready`) to open `.md` files.
  - Windows: `titleBarStyle: 'hidden'`, `titleBarOverlay: { color, symbolColor, height: 52 }` synced dynamically via `syncTitleBarTheme`; handle `.md` path from `process.argv` and `second-instance`.
  - Opening an external `.md` outside current workspace (via `open-file`, Windows CLI arg/`second-instance`, file dialog, or window drag-and-drop via preload `webUtils.getPathForFile` → `openExternalMarkdownPath`) prompts native dialog: 「切换到该文件所在文件夹」/「复制到当前工作区」/「取消」.
- `apps/desktop/src/main/ipc.ts`: implement all `AgentCvDesktopBridge` channels with strict sender origin validation (must be current loopback server origin).
- `apps/desktop/src/main/menu.ts`: native macOS/Windows application menu (File: New/Switch Workspace/Open `.md`/Import/Export PDF & PNG/Reveal in Folder; Edit: standard copy/paste/undo/redo; View: Visual/MD toggle, Collapse Editor, Theme, Zoom; AI Agent: Connect AI Agent; Help: Check for Updates, GitHub Repo).
- `apps/desktop/src/main/updater.ts`: implements `electron-updater` + unsigned-macOS/Portable download-link strategy from Step 1.
- Expose full `AgentCvDesktopBridge` in `apps/desktop/src/preload/index.ts`.

- [ ] **Step 5: Implement `apps/web` desktop chrome polish &「接入 AI Agent」modal (边看边改 live preview)**

- Create `apps/web/src/desktop-bridge.ts` (`getDesktopBridge(): AgentCvDesktopBridge | null`).
- Update `apps/web/src/styles/apple.css`, `TopBar.tsx`, and `WorkspaceNav.tsx`:
  - When `desktop?.platform === 'darwin'`, add `pl-[78px]` safe area on `<header className="acv-chrome">` + `-webkit-app-region: drag` on header and `no-drag` on interactive controls.
  - When `desktop?.platform === 'win32'`, add `pr-[138px]` safe area on `<header className="acv-chrome">`.
  - Add compact workspace folder switcher pill (desktop-only) and「接入 AI Agent」icon/button (desktop-only).
  - Sync `desktop.syncTitleBarTheme(colorTheme)` on theme change.
  - In `App.tsx`: when running in Desktop, route PDF/PNG/MD export through `desktop.saveExportedFile(...)` and show a toast with a「在文件夹中显示」button calling `desktop.revealInFolder(filePath)`.
- Create `apps/web/src/components/AgentConnectModal.tsx`: clean Apple-style modal listing Claude Code / Cursor / Codex / Antigravity with detected badges, one-click「一键配置 MCP + Skill」buttons, copyable JSON fallback, and current workspace path (zero AI chatbox!).
- Create `apps/web/src/components/DesktopUpdateBanner.tsx`: subtle dismissible update pill when a new GitHub Release is available.
- **Visual polish (边看边改)**: start `apps/web` dev server + Electron dev window, inspect live screenshots of macOS `TopBar` (`#/editor`), `WorkspaceNav` (`#/resumes`, `#/templates`), dark/light mode, and `AgentConnectModal` — verify zero traffic-light overlap, zero button clipping, zero horizontal overflow.

- [ ] **Step 6: Run unit tests + full Desktop product E2E (`apps/desktop/e2e/desktop-product.spec.ts`)**

Create `apps/desktop/e2e/desktop-product.spec.ts` verifying:
1. Window launches with macOS safe inset, opens `AgentConnectModal`, clicks setup against a sandboxed `HOME`, confirms host config + `~/.agentcv/run-mcp.mjs` + `skills/agentcv/SKILL.md` written cleanly.
2. Switches workspace folder via IPC, verifies UI reloads the new folder's resumes, updates `~/.agentcv/active-workspace.json`, and persists across restart.
3. External disk write to active `.md` pushes live update over WebSocket and triggers `AgentToast`.
4. Live MCP `export_resume` delegates through running Desktop's internal token route, and after Desktop exits, offline MCP `export_resume` succeeds via `--export-worker` with `AGENTCV_CHROME_PATH=/nonexistent`.

Run:
```bash
pnpm --filter @agentcv/mcp test && pnpm --filter @agentcv/desktop test && pnpm --filter @agentcv/desktop build && pnpm --filter @agentcv/desktop test:e2e
```
Expected: PASS (0 Console errors, 0 unexpected 4xx/5xx, all assertions green).

- [ ] **Step 7: Commit Task 5**

```bash
git add packages/cli/src/server.ts packages/mcp apps/desktop apps/web
git commit -m "feat(desktop): add native chrome, workspace switching, MCP bridge, and updater"
```

---

### Task 6: Real macOS Packaging, Dual-Platform Release CI, README & `docs/TRUTH.md` Sync `[HITL]`

**Depends on:** `[Task 3, Task 4, Task 5]`.

**Files:**
- Create: `.github/workflows/release.yml`
- Modify: `package.json` (add root convenience scripts `pack:mac`, `pack:win`, `pack:cli`, `dev:desktop`)
- Modify: `README.md`
- Modify: `docs/TRUTH.md`

**Interfaces:**
- Consumes: built `packages/agentcv` (Task 1), built `apps/desktop` (Tasks 3 & 5), GitHub Pages workflow (Task 4).
- Produces: Verified local `.dmg`, automated tag-triggered GitHub Releases (`macOS arm64+x64 .dmg/.zip`, `Windows x64 NSIS/Portable .exe`, `SHA256SUMS.txt`, optional `npm publish agentcv`), refreshed product-grade `README.md`, and synced `docs/TRUTH.md`.

- [ ] **Step 1: Verify real local macOS `.dmg` & `.app` packaging**

- Run: `pnpm build && pnpm --filter @agentcv/desktop pack:mac` (with `CSC_IDENTITY_AUTO_DISCOVERY=false`).
- Verify `apps/desktop/release/` contains `.dmg` and `.zip`.
- Verify inside the unpacked `.app/Contents/Resources/`: `web-dist/index.html`, `mcp-server/mcp.mjs`, `skills/agentcv/SKILL.md`, `LICENSE` exist, zero broken symlinks (`find <app> -type l ! -exec test -e {} \; -print` outputs empty), and launching the packaged `.app` binary directly via `_electron.launch({ executablePath })` passes health + PDF export check.

- [ ] **Step 2: Author `.github/workflows/release.yml`**

Triggered on `push.tags: ['v*.*.*']` and `workflow_dispatch`:
1. `verify` (`ubuntu-latest`): `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`, unit tests across all packages including `agentcv` pack-smoke.
2. `build-mac` (`macos-15`): builds `arm64` + `x64` `.dmg`/`.zip`/`latest-mac.yml`; uses `CSC_IDENTITY_AUTO_DISCOVERY=false` when `secrets.CSC_LINK` is empty, automatically enables signing & notarization when `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` are set.
3. `build-win` (`windows-latest`): builds `x64` NSIS installer + Portable `.exe` + `latest.yml`; auto-signs only when `secrets.WIN_CSC_LINK` is set.
4. `publish-release` (`ubuntu-latest`, `needs: [verify, build-mac, build-win]`): computes `SHA256SUMS.txt`, publishes GitHub Release attaching all artifacts + structured release notes including clear unsigned macOS (`xattr -cr /Applications/AgentCV.app` / right-click Open) and Windows SmartScreen first-run instructions.
5. `publish-npm` (`ubuntu-latest`, `needs: [verify]`, `if: env.HAS_NPM_TOKEN == 'true'`): publishes `packages/agentcv` as `agentcv` with `--access public`.

- [ ] **Step 3: Refresh `README.md` and sync `docs/TRUTH.md`**

- Update `README.md` top「快速开始」with three zero-clone entry points:
  1. **下载桌面版（macOS `.dmg` / Windows `.exe`）** → GitHub Releases link + concise 2-line unsigned first-launch guide.
  2. **一行命令立即体验（`npx agentcv` & `agentcv setup-mcp`）**.
  3. **0 秒在线试玩（GitHub Pages）**.
  - Move `git clone` / `pnpm build` instructions down to「从源码构建与开发」.
- Sync `docs/TRUTH.md`:
  - Update Section 1 Mermaid topology diagram and Owner boundary table with `apps/desktop`, `packages/agentcv`, `~/.agentcv/active-workspace.json`, `~/.agentcv/runtime.json`, and `setup-mcp`.
  - Add Section 5 decision record documenting the 2026-12-25 dual-distribution choice (`npx agentcv` + Electron `electron-vite`/`electron-builder` vs Tauri v2/Electrobun/Pake).

- [ ] **Step 4: Run full monorepo verification suite**

Run:
```bash
pnpm typecheck && pnpm build && pnpm test && pnpm test:e2e && pnpm --filter @agentcv/desktop test:e2e
```
Expected: All typechecks, unit/integration tests, Web E2E, CLI pack-smoke, and Desktop Electron E2E PASS with `0` failures.

- [ ] **Step 5: Commit Task 6**

```bash
git add .github/workflows/release.yml package.json README.md docs/TRUTH.md
git commit -m "feat(release): add dual-platform release workflow, update README and TRUTH.md"
```
