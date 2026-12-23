# Contributing to AgentCV

Thank you for your interest in contributing to **AgentCV**! We welcome bug reports, feature suggestions, new original job templates, built-in CC0 icons, documentation improvements, and pull requests.

## Development Setup

Requirements: **Node.js >= 20**, **pnpm >= 9**.

```bash
git clone https://github.com/LILEOO/agentcv.git
cd agentcv
pnpm install
pnpm build
```

## Common Commands

```bash
# Typecheck all packages
pnpm -r typecheck

# Build all packages & web bundle
pnpm -r build

# Run all unit & integration tests (Vitest)
pnpm -r test

# Run real-browser end-to-end tests (Playwright)
pnpm test:e2e

# Launch the local live workbench on a sample resume
node packages/cli/dist/bin.js dev resumes/agent-dev.md --port 4390
```

## Repository Architecture

- `packages/core` — Zero-Node-dependency isomorphic AST parser, CST YAML frontmatter updater (comment-preserving), span-tracked section patcher, and 4-stage one-page solver.
- `packages/icons` — Dual-layer vector icon registry (built-in CC0/ISC icons + local `.agentcv/icons/` custom loader + SVG XSS sanitizer).
- `packages/templates` — 6 decoupled Scoped CSS visual skins, 10 original full-page Chinese job templates, and shared A4 HTML/CSS renderer.
- `packages/exporter` — Playwright Chromium vector PDF & high-DPI PNG exporter + real A4 height measurement.
- `packages/cli` — `WorkspaceService` (atomic lock, 409 conflict detection, snapshots, `journal.jsonl`), multi-resume manager, local HTTP/WS dev server, and CLI binary.
- `packages/mcp` — 13-tool Model Context Protocol (MCP) server for AI Agents.
- `apps/web` — React 19 + Vite 6 + Tailwind CSS v4 + Tiptap + CodeMirror 6 dual-mode workbench.
- `skills/agentcv/SKILL.md` — Agent collaboration SOP skill.

## License & Compliance Rules

AgentCV is published under the **PolyForm Noncommercial License 1.0.0** (free for personal/non-commercial use; commercial use requires written authorization from the author via `kurtallison8956@gmail.com`):
- All third-party direct dependencies must remain cleanly licensed under permissive open-source licenses (MIT, Apache-2.0, ISC, BSD, CC0).
- Do **not** submit copyrighted resume copy from proprietary platforms or third-party trademarked logos without an open-source license (built-in brand icons are sourced exclusively from `simple-icons` under CC0-1.0; personal logos/university emblems belong in gitignored `.agentcv/icons/`).
- By submitting a pull request, you agree that your contribution may be distributed under AgentCV's `PolyForm-Noncommercial-1.0.0` license as well as commercial licenses granted by the project author.
- Every behavioral fix or new feature should include Vitest unit tests (and Playwright E2E coverage for UI flows).

## Pull Request Checklist

1. Run `pnpm -r typecheck && pnpm -r build && pnpm -r test`.
2. If you changed `apps/web`, `packages/cli`, or `packages/templates`, also run `pnpm test:e2e`.
3. Keep PRs focused, clean, and well-described.
