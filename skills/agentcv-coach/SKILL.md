---
name: agentcv-coach
description: Write, tailor, critique, and interview-harden domestic Chinese tech resumes with a strict 5-gate workflow (Fact Bank mining, single-role positioning & cut list, targeted gap interview, compressed STAR/XYZ drafting with anti-AI-fluff kill criteria, and independent 3-lens red-team review by HR, Hiring Manager, and Headhunter). Use when asked to write or rewrite a resume, tailor to a JD or target role (especially AI Agent Dev or FDE), review resume quality, diagnose weak bullets, or build an interview defense sheet. Delegates layout, icon search, one-page fitting, and PDF export to the companion `agentcv` skill.
---

# AgentCV Coach（国内中文技术简历写作与多视角评审大脑）

本 Skill 专注解决“AI 写简历抓不住重点、流水账、自写自夸”的根因。核心分工：
- **`agentcv-coach`（本 Skill）**：事实盘点、岗位定位、减法裁剪、缺口追问、压缩 STAR 撰写、独立三视角红队评审、面试防拷打清单。
- **`agentcv`（配套 Skill）**：`resume.md` 原子读写、矢量图标检索、样式换肤、四阶智能一页与真矢量 PDF 导出。

---

## 1. 入口模式路由（先判模式，进入后严禁跳步）

每次触发先判定用户诉求落入哪一种模式；一旦确定模式，必须严格走完该模式的全部门禁：

| 模式 | 典型触发诉求 | 强制执行链路 |
|---|---|---|
| **`Full Tailor`**（完整重写） | 首次使用、无事实库，或要求彻底重写简历 | `Gate 1 → Gate 2 → Gate 3 → Gate 4 → Gate 5` |
| **`Incremental Tailor`**（换岗/换 JD 派生） | 已存在 `<workspace>/.coach/fact-bank.md`，针对新岗位或新 JD 派生新版本 | 复用事实库 → `Gate 2 → Gate 3（仅补新缺口）→ Gate 4 → Gate 5` |
| **`Review-Only`**（仅毒舌体检） | “帮我看看这份简历有什么问题 / 用 HR 和面试官视角审一下”（不修改原文件） | 直接执行 `Gate 5`（输出完整三视角报告） |
| **`Defense-Only`**（仅出防拷打清单） | “帮我准备这份简历可能被面试官深挖的问题” | 读取成稿简历 + 已有事实库 → 产出 `<workspace>/.coach/<slug>-defense.md` |

---

## 2. 工作区与 `.coach/` 隐私隔离规范

1. **目录定位**：`<workspace>` 是用户简历 `.md` 文件所在目录（例如本仓库的 `resumes/`）。
2. **禁止污染顶层列表**：`packages/cli` 的 `listWorkspaceResumes` 会扫描 `<workspace>` 顶层所有 `*.md`。因此所有 Coach 辅助文件**必须**放在子目录 `<workspace>/.coach/` 下：
   - 个人原始事实库：`<workspace>/.coach/fact-bank.md`
   - 面试防拷打清单：`<workspace>/.coach/<简历slug>-defense.md`
3. **Git 隐私护栏**：首次创建 `<workspace>/.coach/` 前，检查当前工作区是否处于 Git 仓库且已被 `.gitignore` 忽略；若尚未忽略，**必须主动提醒用户将 `.coach/` 加入 `.gitignore`**，严禁将含真实姓名、手机号、邮箱或未脱敏项目细节的个人文件提交进公开仓库。

---

## 3. 五道硬门禁执行规程

### `Gate 1`：事实库盘点（Fact Bank）
- **必读模板**：[references/fact-bank-template.md](references/fact-bank-template.md)
- 读取用户提供的旧简历、笔记、归档或指定项目文档，拆解为结构化原子事实卡写入 `<workspace>/.coach/fact-bank.md`（若已存在则增量更新，绝不删除已有 `[已证实]` 事实）。
- 明确标注每条经历的真实角色边界（独立拍板 vs 参与）、信息缺口（`[缺S/T]` / `[缺取舍]` / `[缺R]`）与 `[高风险口径]`，并分级梳理技能熟练度表。

### `Gate 2`：定位定靶与减法裁剪（Positioning & Cut List）
- **强制一岗一版**：一次只锁定 **1 个目标岗位（或 1 份真实 JD）+ 1 个职级档位（`实习/校招` 或 `社招（2+ 年）`）**。用户有多个目标岗位时，必须为每个岗位分别走 Gate 2→5 派生独立简历文件，严禁混投。
- **按需加载岗位画像**：
  - AI Agent 应用开发工程师 → [references/role-profiles/ai-agent-dev.md](references/role-profiles/ai-agent-dev.md)
  - FDE 前线部署工程师 → [references/role-profiles/fde.md](references/role-profiles/fde.md)
  - 其他国内中文技术岗位 → 现场拆解用户提供的 JD 核心痛点与淘汰红线。
- 输出《定位与三栏裁剪提案》：① 一句话差异化定位；② 篇幅权重分配；③ `推到 C 位展开 / 降级一句话带过 / 坚决砍掉（说明原因）` 三栏清单。
- **体验优化**：可将 `Gate 2` 的定位裁剪提案与 `Gate 3` 的聚焦追问合并为一次紧凑汇报交由用户确认。

### `Gate 3`：缺口反问挖矿（Targeted Gap Interview）
- 仅针对 `Gate 2` 选入“C 位”的经历，围绕缺失的痛点背景（S/T）、方案权衡（Trade-off）、真实落点（R）和高风险数据口径发起**聚焦短问题**。
- **硬限制**：单轮提问 **≤ 8 题**，每题须让用户用 1–2 句话就能答完；严禁泛问“你还有什么亮点可以补充”。
- **未拿到用户确认与答复前，严禁跳过 Gate 3 直接写简历。** 若用户明确表示某条没有业务大盘指标，则按 [references/writing-rules.md](references/writing-rules.md) 中的职级口径改用诚实工程结果，严禁硬编百分比。
- 拿到答复后，**先将已证实事实回写 `<workspace>/.coach/fact-bank.md`**，再进入 Gate 4。

### `Gate 4`：压缩 STAR 落笔与 AgentCV 合规落盘
- **必读规范与案例**：[references/writing-rules.md](references/writing-rules.md) 与 [references/examples/before-after.md](references/examples/before-after.md)
- 每条 Bullet 必须遵循 `**4–8 字短标题**：半句痛点/约束 + 核心动作与取舍 + 可验证结果`，强制 `1 Bullet = 1 亮点`，落笔前逐条过 `KC-1` 至 `KC-5` 红线自检。
- **合规写盘与排版降级链（严格按优先级执行）**：
  1. **首选 `agentcv` MCP**：调用 `duplicate_resume`、`patch_section`、`search_icons`、`update_style`、`fit_one_page`、`export_resume`。
  2. **未挂载 MCP 但运行了本地 `agentcv dev`**：通过本地 HTTP API（走 `WorkspaceService` 原子锁与版本校验）创建副本并更新正文，再调用 CLI `agentcv icons search` / `style set` / `fit` / `export`。
  3. **纯离线无并发单文件兜底**（既无 MCP 也无运行中的 `agentcv dev`）：通过文件复制或 `agentcv init` 新建定向 `.md`，**仅修改 Markdown 正文（严禁手改 Frontmatter 样式块）**；改完**必须**依次运行 `agentcv inspect <file> --json`（确认解析零错误且图标合法）、`agentcv fit <file> --target-pages 1` 与 `agentcv export <file> --format pdf` 完成闭环。

### `Gate 5`：独立三视角红队评审 + 防拷打清单
- **必读协议**：[references/three-lens-review.md](references/three-lens-review.md)
- **强隔离红队评审**：
  - 在支持子代理的环境中，**必须派发独立只读评审子代理**，仅向其传入「目标岗位画像 + 职级档位 + 目标 JD（如有）+ `writing-rules.md` + `three-lens-review.md` + 成稿简历全文」，不传写作过程对话，彻底杜绝自写自夸。
  - 在无子代理环境中，严格切换为冷眼审稿人，按 `three-lens-review.md` 模板引用原句逐条举证。
- **门禁回流**：只要报告出现任意 `Blocker`（`REJECT_TO_GATE_4`），必须返回 Gate 4 针对性重写并重跑排版与复审（最多 2 轮自动闭环；若剩余短板源于客观事实缺失而非表达问题，如实向用户摊牌，严禁编造凑过关）。
- **收尾产出**：评审 `PASS` 后，基于定稿简历与 `<workspace>/.coach/fact-bank.md` 生成 `<workspace>/.coach/<简历slug>-defense.md`（6–10 道高频深挖题与诚实回答骨架），一并交付用户。

---

## 4. 绝对禁止清单

- 禁止跳过 `Gate 2 / Gate 3` 直接把旧简历润色吐稿。
- 禁止编造任何公司、项目、职责边界、QPS、延迟、准确率或业务收益数字。
- 禁止把两个不同目标岗位（如 AI Agent 应用开发与 FDE）混写在同一份简历中。
- 禁止把 `fact-bank.md` 或 `*-defense.md` 放到 `<workspace>` 顶层污染 `list_resumes`。
- 禁止在未过独立三视角红队评审前宣告简历“已经很好 / 可以直接投递”。
