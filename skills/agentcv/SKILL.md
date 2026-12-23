---
name: agentcv
description: Edit, style, iconize, fit, and export an AgentCV resume.md with minimal, byte-preserving diffs through the AgentCV MCP tools or CLI. For writing, rewriting, JD tailoring, multi-lens resume critique, or interview defense preparation, route to the companion `agentcv-coach` skill first.
---

# AgentCV Resume Collaboration Skill

Use this skill with Claude Code, Codex, OpenClaw, or any MCP-capable coding agent. The single source of truth is the user's `resume.md`; never maintain a parallel JSON copy or overwrite the file directly.

> **Content Coaching Handoff:** This skill owns **file collaboration, layout, icons, one-page fitting, and PDF/PNG export**. When the companion `agentcv-coach` skill (`skills/agentcv-coach/SKILL.md`) is installed and the user asks to write/rewrite resume content, tailor to a target role or JD, run HR/Hiring Manager/Headhunter review, or build an interview defense sheet, **invoke `agentcv-coach` first** to complete its content gates, then return here for `patch_section`, `fit_one_page`, and `export_resume`.

## Standard SOP

1. **Read first.** Call `read_resume` (or `agentcv inspect resume.md --json`) and keep the returned `revision`.
2. **Never fabricate.** Do not invent employers, dates, degrees, projects, metrics, or outcomes. If a quantified result or missing fact is required, ask the user a focused question instead of guessing.
3. **Standalone content fallback (only when `agentcv-coach` is not installed).** Keep bullets truthful, concise, and structured around real situation/constraint, action, and verifiable result without inflating numbers. If `agentcv-coach` is available, delegate content rewriting to it instead of editing ad-hoc here.
4. **Search icons before inserting any `icon:<slug>`.** Call `search_icons` (or `agentcv icons search <query> --json`) and use only a returned slug. For local company/university marks, ask for the SVG/PNG and add it with `agentcv icons add` (or the icon upload API), then search again.
5. **Make minimal edits with `patch_section`.** Pass the current `expectedRevision`, the exact `sectionId`, and only the new section body Markdown. Do not rewrite untouched sections. Use `add_section`, `delete_section`, `reorder_sections`, and `update_style` only when the user explicitly asks for those changes.
6. **Handle 409 conflicts safely.** If a write returns `statusCode: 409` / `RevisionConflictError`, do not force overwrite. Call `read_resume` again, inspect the current content and latest summary, reconcile the user's intent with the new revision, and retry with the new `expectedRevision`.
7. **Fit explicitly.** Call `fit_one_page` when the user wants one (or N) page. Preview first with `apply: false` if you need to compare, then call again with `apply: true` (or `agentcv fit resume.md --target-pages 1`). If `fitted` is `false`, report `overflowMm` and `suggestedTrimLines` and ask before trimming real content.
8. **Export and verify.** Call `export_resume` with `format: "pdf"` or `"png"` (or `agentcv export resume.md --format pdf`). Report the output path and page count/size, and verify the exported file exists before finishing.

## Tool Selection

- `read_resume` — read current Markdown, revision, frontmatter, sections, and diagnostics.
- `list_templates` — inspect the **10 job-template blueprints** (`templates`, for creating new resumes) and the **6 visual CSS skins** (`skins`, for lossless restyling). Frontmatter `template` and `update_style.template` use a skin ID, not a job-template ID.
- `list_resumes` — list top-level resume `.md` files in a workspace directory with title, skin, content, and active state.
- `create_resume_from_template` — create a new resume file from any of the 10 job templates without overwriting existing files.
- `duplicate_resume` — copy an existing resume in its directory for JD-specific tailoring; content is preserved byte-for-byte.
- `search_icons` — find a verified `icon:<slug>`; never guess a slug.
- `patch_section` — preferred edit path for an existing section (byte-preserving elsewhere).
- `add_section` / `delete_section` / `reorder_sections` — structural edits only when requested.
- `update_style` — change template, theme/text color, font, spacing, justification, or overlays.
- `fit_one_page` — measure and write back explicit Frontmatter style values.
- `export_resume` — produce vector PDF or high-resolution PNG.

## Editing Rules

- Preserve the YAML Frontmatter comments and unrelated fields; use `update_style` instead of hand-editing Frontmatter.
- Preserve all untouched section bytes. Never regenerate the whole `resume.md` for a single-bullet tweak.
- Keep extended Markdown syntax intact: `icon:<slug>`, `::: start` / `:::` / `::: end`, `!c[...]`, `!bg[...]`, tables, and backtick skill pills.
- Use `-` bullets for achievements and keep each bullet to one strong result or responsibility.
- Before deleting or trimming content to fit a page, show the tradeoff and get user confirmation.

## Quick CLI

```bash
agentcv init resume.md --template backend-java-go
agentcv dev resume.md --port 4390
agentcv inspect resume.md --json
agentcv icons search "字节" --json
agentcv icons add ./assets/bytedance.svg --slug bytedance --name 字节跳动 --aliases 字节,ByteDance --dir .
agentcv style set resume.md --template classic-cn --theme-color "#1e3a5f"
agentcv fit resume.md --target-pages 1 --dry-run --json
agentcv fit resume.md --target-pages 1
agentcv export resume.md --format pdf --out ./resume.pdf --json
```

## MCP Configuration

Install/use both packages so `agentcv` and the MCP server are available, then register the server with an optional default resume path:

```json
{
  "mcpServers": {
    "agentcv": {
      "command": "agentcv",
      "args": ["mcp", "/absolute/path/to/resume.md"]
    }
  }
}
```

Equivalent direct binary configuration:

```json
{
  "mcpServers": {
    "agentcv": {
      "command": "agentcv-mcp",
      "args": ["/absolute/path/to/resume.md"]
    }
  }
}
```

Path resolution for every file tool is: tool argument `path` > `agentcv mcp [file]` default > `AGENTCV_FILE` > `./resume.md`. Set `AGENTCV_FILE` when one MCP server instance is shared across projects. The current raw Markdown is also exposed as the MCP resource `resume://current`.

For Claude Code / Codex / OpenClaw, load this skill and call the MCP tools instead of running ad-hoc shell text replacement on `resume.md`.
