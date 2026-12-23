# AgentCV Coach Skill & 双岗位实战校准 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在仓库新增面向国内中文技术招聘的多视角简历写作与红队评审 Skill（`skills/agentcv-coach/`），并与用户本人的 `AI Agent 应用开发工程师`、`FDE 前线部署工程师` 双定向简历实战跑通，最终将脱敏后的真实红线与正反案例反向校准回公开 Skill。

**Architecture:** `skills/agentcv-coach/` 作为内容策略与评审大脑，采用渐进式披露结构（精悍主控 `SKILL.md` + `references/` 按需加载模板、写作红线、三视角标尺、两套岗位画像与脱敏对照库），通过 4 种显式入口模式与 5 道硬门禁驱动写作；所有简历结构校验、排版、智能一页与 PDF 导出继续委托给现有 `skills/agentcv/` 与 `agentcv` 工具链，个人辅助文件隔离于 `<workspace>/.coach/` 以避免污染 `list_resumes`。

**Tech Stack:** Markdown Agent Skills (`SKILL.md` + `references/*.md`), AgentCV CLI / MCP / `WorkspaceService` (`node packages/cli/dist/bin.js`), Playwright PDF/PNG exporter, Git.

**Spec:** `docs/superpowers/specs/2026-12-24-agentcv-coach-skill-design.md`

## Global Constraints

- 严格遵守 `docs/TRUTH.md`：不改动 `apps/web`、不新增网页内置 AI 聊天框、不改动 `packages/core` / `packages/templates` / `packages/mcp` / `packages/cli` 源码与 Schema。
- 协议与原创红线：遵循 PolyForm Noncommercial License 1.0.0；所有 Skill 文档、Rubric、模板与案例 100% 原创编写，严禁复制 `codecv`、`magic-resume`、`oh-my-cv`、`open-resume`、`cosen1024/resume-builder-skill` 内容。
- 市场与职级范围：v1 专注**国内中文技术招聘**，内置 **`ai-agent-dev`** 与 **`fde`** 两套深度岗位画像，并在画像与三视角评审标尺中强制拆分为 **「实习/校招」** 与 **「社招（2+ 年）」** 两档通过阈值；不支持英文/海外 ATS。
- 隐私与目录隔离红线：个人辅助文件统一落盘 `<workspace>/.coach/`（本仓为 `resumes/.coach/fact-bank.md` 与 `resumes/.coach/<slug>-defense.md`），绝不放工作区顶层、绝不入库；回填公开 `skills/agentcv-coach/references/` 的案例必须完全脱敏（零真实姓名、手机号、邮箱、真实客户名与可识别内部系统名）。
- 零编造红线：所有量化数字、职责边界与项目成果必须来自用户确认的事实库，缺数据时改用诚实工程结果或显式标出缺口，严禁擅自编造百分比或夸大职责。

## Review Focus

- **顶层简历列表污染**：若将 `fact-bank.md` 或 `*-defense.md` 放在 `resumes/` 顶层，会被 `packages/cli/src/resumes-manager.ts` 的 `listWorkspaceResumes` 误识别为简历卡片；需通过 Task 4/Task 6 验证 `.coach/` 子目录不会被 `listWorkspaceResumes` 扫出。
- **外部用户 Git 仓库隐私泄露**：外部用户的简历目录可能不在 `.gitignore` 中，写入 `.coach/` 时若未提醒忽略会泄露 PII；需在 Task 3 中把 `.gitignore` 检测与提醒焊死进 `SKILL.md` 并验收，且在 Task 6 中跑全仓 PII 零泄露扫描。
- **无 MCP 环境下越界手改 Frontmatter 或跳过解析校验**：CLI 离线兜底路径容易破坏 Frontmatter YAML 或写错 `icon:<slug>`；需在 Task 3 写死 `MCP → dev HTTP API → 离线改正文 + inspect/fit/export` 降级链，并在 Task 5 对两份产出简历强制跑 `inspect --json`、`fit`、`export` 验证零诊断错误。
- **社招标准误杀校招/实习简历（或反之放水社招）**：实习生常缺业务大盘营收指标，未分档的 Blocker 会误拦或诱发编造；需在 Task 1/Task 2 拆分双档位判定矩阵，并在 Task 5 独立评审子代理实测中确认不会误判。
- **双 Skill 触发冲突导致绕过 5 道门禁**：用户要求“针对 JD 润色简历”时若误触发旧版 `skills/agentcv/SKILL.md` 会直接跳过挖矿与红队评审；需在 Task 3 收窄 `skills/agentcv/SKILL.md` 的 YAML `description` 并加显式路由说明，通过静态检查验证边界无冲突。

---

## File Structure

- Create: `skills/agentcv-coach/SKILL.md` — 主控工作流（4 种入口模式、5 道硬门禁、`.coach/` 隔离、Gate 4 合规写盘降级链、Gate 5 独立只读子代理评审协议）
- Create: `skills/agentcv-coach/references/fact-bank-template.md` — 个人原始事实库标准结构与字段约定
- Create: `skills/agentcv-coach/references/writing-rules.md` — 国内中文压缩 STAR/XYZ 句式、5 大硬扣分红线（Kill Criteria）、反 AI 味禁用词与替换范式
- Create: `skills/agentcv-coach/references/three-lens-review.md` — 独立三视角红队评审标尺（HR 15s / 技术面试官拷打 / 猎头定位）及「实习/校招」与「社招（2+ 年）」双档位 Blocker/Warning/Pass 判定表 + 防拷打清单输出模板
- Create: `skills/agentcv-coach/references/role-profiles/ai-agent-dev.md` — 国内 AI Agent 应用开发工程师岗位画像（核心信号、双档标准、雷区、篇幅权重、高频深挖题）
- Create: `skills/agentcv-coach/references/role-profiles/fde.md` — 国内 FDE 前线部署工程师岗位画像（核心信号、双档标准、雷区、篇幅权重、高频深挖题）
- Create: `skills/agentcv-coach/references/examples/before-after.md` — 脱敏 Bad vs Good 对照案例库（Task 2 建初版，Task 6 用 Phase 2 实战脱敏结果强化）
- Modify: `skills/agentcv/SKILL.md` — 收窄 YAML `description` 聚焦排版/图标/智能一页/PDF 导出，顶部新增指向 `agentcv-coach` 的内容写作路由交接说明
- Local Only (gitignored in `resumes/`): `resumes/.coach/fact-bank.md`, `resumes/黎鸿宾-AI_Agent应用开发工程师.{md,pdf}`, `resumes/黎鸿宾-FDE前线部署工程师.{md,pdf}`, `resumes/.coach/ai-agent-dev-defense.md`, `resumes/.coach/fde-defense.md`
- Modify (Task 6): `docs/TRUTH.md`, `README.md`, `CONTRIBUTING.md` — 同步双 Skill 分工边界与文档索引

---

### Task 1: 创建核心方法论与三视角评审参考库 (`AFK`, `Depends on: []`)

**Files:**
- Create: `skills/agentcv-coach/references/fact-bank-template.md`
- Create: `skills/agentcv-coach/references/writing-rules.md`
- Create: `skills/agentcv-coach/references/three-lens-review.md`

**Interfaces:**
- Consumes: `docs/superpowers/specs/2026-12-24-agentcv-coach-skill-design.md`
- Produces:
  - `fact-bank-template.md`：供 Gate 1/3 引用的事实库标准章节与状态标签（`[已证实]`、`[缺S/T]`、`[缺取舍]`、`[缺R]`、`[高风险口径]`）
  - `writing-rules.md`：供 Gate 4 引用的压缩 STAR 骨架与 5 条带编号的 Kill Criteria（`KC-1` 至 `KC-5`）
  - `three-lens-review.md`：供 Gate 5 独立评审子代理直接加载的自包含评审协议（含 `实习/校招` 与 `社招（2+ 年）` 双档位阈值、`Blocker`/`Warning`/`Pass` 输出结构，以及 `*-defense.md` 模板）

- [ ] **Step 1: 编写 `skills/agentcv-coach/references/fact-bank-template.md`**

按以下固定结构编写模板，确保可增量维护且不丢失原始事实：
- 顶部元数据区（候选人档位：`实习/校招` 或 `社招`、目标岗位列表、教育与荣誉原始事实）
- 每段实习/项目卡片固定 5 槽：`基本信息与真实边界（独立主导 vs 参与）`、`原始事实清单（保留真实约束/故障/数据口径）`、`信息缺口标记（[缺S/T] / [缺取舍] / [缺R]）`、`面试风险点（[高风险口径]）`、`已确认的追问补充记录`
- 技能真实熟练度分级表（`生产深用（可被连问 3 层）` / `项目实操` / `仅了解（慎写进简历）`）

- [ ] **Step 2: 编写 `skills/agentcv-coach/references/writing-rules.md`**

围绕国内中文技术招聘编写可执行的写作硬规矩，必须包含：
- **单条 Bullet 结构规范**：`**4–8 字能力短标题**：半句痛点/约束（S/T）+ 核心动作与关键取舍（A + Trade-off）+ 可验证结果/落点（R）`，强制 `1 Bullet = 1 核心亮点`，单条控制在 1.5–3 行，前 15 字亮重点。
- **5 条硬扣分红线（`KC-1`–`KC-5`）**：
  - `KC-1` Git Commit / 周报流水账（单点小 Bug 修复、测试级小金额、无业务意义的打包体积或细碎库版本号）
  - `KC-2` 空泛 AI 套词清单（禁用“深度参与、全面赋能、大幅提升、显著优化、助力业务、有效解决”等无事实支撑修饰语，并给出具体替换原则）
  - `KC-3` 悬空或自曝其短的数字（缺基线、缺样本规模、或未解释瓶颈的慢延迟/小压测指标）
  - `KC-4` 人岗跑题与杂活喧宾夺主（非目标岗位能力占据第一段经历主要篇幅）
  - `KC-5` 技能栏报菜名与经历脱节（技能栏高危词在经历正文零支撑）
- **实习/校招 vs 社招诚实 R 口径对照表**：明确当校招/实习生缺乏业务营收/DAU 大盘指标时，允许使用的 4 类硬核工程 R（稳定性/零事故周期、受限环境交付验收、性能/召回瓶颈排查与可解释对照、代码/测试/护栏覆盖），同时严禁编造百分比。

- [ ] **Step 3: 编写 `skills/agentcv-coach/references/three-lens-review.md`**

编写供 Gate 5 独立评审子代理自包含加载的红队评审协议，必须包含：
- **输入边界声明**：评审方只看「目标岗位画像 + 职级档位 + 目标 JD（如有）+ 成稿简历」，不依赖写作过程聊天记录。
- **三视角检查清单**：
  1. `Lens 1 — HR 15 秒初筛`（人岗首屏辨识度、教育/毕业年份/时间线连贯性、关键词位置、篇幅是否明显跑题）
  2. `Lens 2 — 技术面试官（Hiring Manager）拷打`（真实 Owner 边界、方案 Trade-off 深度、数据口径能否经受连续 3 层追问、显式列出 `Good Hooks` 与 `Trap Bullets`）
  3. `Lens 3 — 猎头 / 定位顾问`（同届/同级别差异化卖点是否在第一屏立住、整页篇幅权重分配是否匹配目标岗位）
- **双档位判定矩阵（`实习/校招` vs `社招（2+ 年）`）**：明确列出哪些缺陷在两档均为 `Blocker`（如跑题、流水账塞 4 件事、明显漏洞数字、编造嫌疑），哪些在 `社招` 是 `Blocker` 但在 `实习/校招` 仅标 `Warning`（如缺少业务大盘营收指标但具备扎实工程闭环、小规模但口径诚实的对比实验）。
- **固定输出格式 + `*-defense.md` 模板**：明确 Blocker 列表（引用原句 + 命中条款 + 改写方向）、Warning 列表、总体结论（`PASS` / `REJECT_TO_GATE_4`），以及 6–10 题《面试防拷打清单》结构（高频深挖问题 / 面试官真实想考什么 / 基于事实库的回答骨架 / 严禁踩雷的红线）。

- [ ] **Step 4: 静态验收三个参考文件**

Run:
```bash
node -e '
const fs = require("fs");
const checks = [
  ["skills/agentcv-coach/references/fact-bank-template.md", ["[已证实]", "[缺S/T]", "[缺取舍]", "[缺R]", "[高风险口径]"]],
  ["skills/agentcv-coach/references/writing-rules.md", ["KC-1", "KC-2", "KC-3", "KC-4", "KC-5", "实习/校招", "社招"]],
  ["skills/agentcv-coach/references/three-lens-review.md", ["Lens 1", "Lens 2", "Lens 3", "实习/校招", "社招", "Blocker", "Good Hooks", "Trap Bullets", "REJECT_TO_GATE_4"]],
];
for (const [p, tokens] of checks) {
  const s = fs.readFileSync(p, "utf8");
  for (const t of tokens) if (!s.includes(t)) throw new Error(`${p} missing ${t}`);
}
console.log("Task 1 reference checks PASS");
'
```
Expected: `Task 1 reference checks PASS`

- [ ] **Step 5: Commit**

```bash
git add skills/agentcv-coach/references/fact-bank-template.md skills/agentcv-coach/references/writing-rules.md skills/agentcv-coach/references/three-lens-review.md
git commit -m "feat(skill): add agentcv-coach fact-bank, writing rules, and three-lens rubric"
```

---

### Task 2: 创建 `ai-agent-dev` 与 `fde` 深度岗位画像及脱敏对照库 (`AFK`, `Depends on: [Task 1]`)

**Files:**
- Create: `skills/agentcv-coach/references/role-profiles/ai-agent-dev.md`
- Create: `skills/agentcv-coach/references/role-profiles/fde.md`
- Create: `skills/agentcv-coach/references/examples/before-after.md`

**Interfaces:**
- Consumes: `writing-rules.md` (`KC-1`–`KC-5`), `three-lens-review.md` (`实习/校招` / `社招` 双档位口径)
- Produces:
  - `role-profiles/ai-agent-dev.md` 与 `role-profiles/fde.md`：供 Gate 2（定位裁剪）和 Gate 5（红队评审）按岗位按需加载的标准化画像
  - `examples/before-after.md`：供 Gate 4 参考的脱敏前后对照样本库（Task 6 将继续回填实战新样本）

- [ ] **Step 1: 编写 `skills/agentcv-coach/references/role-profiles/ai-agent-dev.md`**

按统一画像结构编写国内 AI Agent 应用开发工程师画像：
- **岗位核心定义与招人痛点**（区分真工程落地与“调 API 套壳 Demo”）
- **高价值信号清单**（控制流与状态机/Checkpoint/中断恢复、Tool Calling 与 MCP 协议、确定性安全护栏与权限隔离、RAG 多路召回/RRF/溯源过滤、Eval 评测集与 Bad Case 闭环、流式异步并发与可观测稳定性）
- **篇幅权重与删减优先级**（什么推 C 位、什么压成一句话、什么直接砍——如无关的支付联调、前端打包体积、驻场台账）
- **双档位分界**（`实习/校招` 看真实上线 Agent 模块 + 机制理解 + 工程扎实度；`社招` 额外看复杂业务规模、线上稳定性 SLA、成本/延迟权衡与评测体系落地）
- **高频雷区与 8 个经典面试拷打追问**

- [ ] **Step 2: 编写 `skills/agentcv-coach/references/role-profiles/fde.md`**

按与 `ai-agent-dev.md` 同构的结构编写国内 FDE（前线部署工程师 / AI 解决方案与交付工程师）画像：
- **岗位核心定义与招人痛点**（同时过滤“只会刷题不懂客户的温室研发”与“只会讲 PPT 写不动代码的纯售前/咨询”）
- **高价值信号清单**（模糊需求下的快速定界与明确“不做什么”、直面客户/外部团队的 0→1 独立交付、攻克异构硬件/内网/私有化/权限隔离等脏环境约束、把 OCR/LLM/Agent 包装成防出错的生产系统、高能动性扛生产割接与线上救火）
- **篇幅权重与删减优先级**（突出客户场景、约束破局、交付闭环与安全隔离；压掉无业务上下文的纯微观代码重构或实验室细节）
- **双档位分界**（`实习/校招` 看独立驻场/横向课题 0→1 交付、真实环境踩坑破局与高 Owner 感；`社招` 额外看多客户复盘沉淀、复杂企业治理/RBAC、交付周期缩短与商业复购/扩面）
- **高频雷区与 8 个经典面试拷打追问**

- [ ] **Step 3: 编写 `skills/agentcv-coach/references/examples/before-after.md` 初版**

编写至少 4 组完全原创、**100% 脱敏虚构**的国内中文技术简历前后对照样本，覆盖：
1. `AI Agent 岗`：把“一条塞 4 件杂活 + 测试金额 + 单点小 Bug 的 Git 日志写法”拆解并改写为聚焦 MCP 安全护栏与架构取舍的压缩 STAR
2. `AI Agent 岗`：把“纯功能说明书（只有 A 无 S/R）”改写为有痛点、有状态恢复取舍、有诚实工程结果的写法
3. `AI Agent / RAG 岗`：把“自曝其短的慢延迟小样本压测数字”改写为交代瓶颈根因与口径清晰的优化描述
4. `FDE 岗`：把“平铺直叙的驻场打杂流水账”改写为“需求定界 + 异构环境硬约束破局 + 交付验收”的 FDE 王牌表达
- 每组均标出命中的 `KC-*` 编号、面试官第一反应、改写后版本与尚待追问确认的 `[占位符]` 示范。

- [ ] **Step 4: 静态验收岗位画像与脱敏对照库**

Run:
```bash
node -e '
const fs = require("fs");
for (const p of [
  "skills/agentcv-coach/references/role-profiles/ai-agent-dev.md",
  "skills/agentcv-coach/references/role-profiles/fde.md",
  "skills/agentcv-coach/references/examples/before-after.md",
]) {
  const s = fs.readFileSync(p, "utf8");
  if (s.length < 800) throw new Error(`${p} looks too thin (${s.length} chars)`);
  if (/黎鸿宾|18225114913|273223592@qq\.com|昆山嘉安|龙门榜|longmen\.csdn\.net|重庆邮电/.test(s)) {
    throw new Error(`PII leaked in ${p}`);
  }
}
console.log("Task 2 role profiles & anonymized examples PASS");
'
```
Expected: `Task 2 role profiles & anonymized examples PASS`

- [ ] **Step 5: Commit**

```bash
git add skills/agentcv-coach/references/role-profiles/ skills/agentcv-coach/references/examples/before-after.md
git commit -m "feat(skill): add ai-agent-dev and fde role profiles with anonymized diffs"
```

---

### Task 3: 创建主控 `skills/agentcv-coach/SKILL.md` 并完成双 Skill 触发消歧 (`AFK`, `Depends on: [Task 1, Task 2]`)

**Files:**
- Create: `skills/agentcv-coach/SKILL.md`
- Modify: `skills/agentcv/SKILL.md:1-30`

**Interfaces:**
- Consumes: Task 1 与 Task 2 创建的全部 6 个 `references/` 文件、`skills/agentcv/SKILL.md` 的 MCP/CLI 工具清单
- Produces:
  - `skills/agentcv-coach/SKILL.md`：对外发布的完整入口 Skill（供任何兼容 `SKILL.md` 的 Agent 加载）
  - 更新后的 `skills/agentcv/SKILL.md`：明确排版/文件协作归属 + 与 `agentcv-coach` 的触发交接边界

- [ ] **Step 1: 编写 `skills/agentcv-coach/SKILL.md`**

保持主文件精悍可读（聚焦状态机门禁与路由，不重复抄写 `references/` 正文），必须明确包含：
- **YAML Frontmatter**：`name: agentcv-coach`，`description` 精准覆盖国内中文技术简历的内容挖掘、岗位定位、针对 JD 定制、压缩 STAR 重写、三视角毒舌评审与面试防拷打清单。
- **入口模式路由表**：`Full Tailor`（G1→G5）、`Incremental Tailor`（复用 `.coach/fact-bank.md`，G2→G5）、`Review-Only`（仅 G5）、`Defense-Only`（仅产出 `.coach/<slug>-defense.md`），并显式声明“进入模式后严禁跳步”。
- **工作区与 `.coach/` 隔离规范**：`<workspace>` 为用户简历所在目录；所有 coach 辅助文件统一落 `<workspace>/.coach/`，绝不放顶层；首次创建 `.coach/` 前检测当前目录是否处于 Git 仓库且未忽略 `.coach/`，若未忽略必须主动提醒用户加入 `.gitignore`。
- **5 道硬门禁执行规程**：
  - `Gate 1`：按 `references/fact-bank-template.md` 盘点并增量写入 `.coach/fact-bank.md`
  - `Gate 2`：绑定唯一目标岗位 + 职级档位（`实习/校招` / `社招`），按需加载 `references/role-profiles/<role>.md`（其他岗位现场拆 JD），输出定位与三栏裁剪表（可与 Gate 3 合并单轮呈现）
  - `Gate 3`：仅针对 C 位缺口提 ≤ 8 个短问题；用户未回复或未确认缺失前严禁进入 Gate 4；答复先回写 `.coach/fact-bank.md`
  - `Gate 4`：按 `references/writing-rules.md` 与 `references/examples/before-after.md` 落笔，严守 3 级合规写盘降级链：`agentcv MCP → 本地 agentcv dev HTTP API → 纯离线无并发单文件改正文（禁手改 Frontmatter 样式块）+ 必跑 agentcv inspect --json / icons search / fit / export`
  - `Gate 5`：按 `references/three-lens-review.md` 派发**独立只读评审子代理**（无子代理环境则按隔离协议逐条举证）；命中任意 `Blocker` 必打回 Gate 4（最多 2 轮闭环，仍因客观事实短板无法通过则如实摊牌绝不造假）；全过关后生成 `.coach/<slug>-defense.md`
- **绝对禁止清单**：禁跳门禁、禁编造数字/职责、禁一份简历混投多岗位、禁将个人辅助文件放顶层污染 `list_resumes`、禁自写自夸。

- [ ] **Step 2: 更新 `skills/agentcv/SKILL.md` 完成双 Skill 触发消歧**

仅修改 `skills/agentcv/SKILL.md` 的 YAML Frontmatter `description` 及开头协作分工段：
- 将 `description` 收窄为“结构化编辑、样式排版、矢量图标检索、四阶智能一页与 PDF/PNG 导出（`Edit, style, iconize, fit, and export an AgentCV resume.md...`）”，移除与内容策划重叠的 `tailor, polish` 抢触发词；
- 在 `# AgentCV Resume Collaboration Skill` 开头新增显式路由说明：当环境中已安装 `agentcv-coach` 且用户诉求涉及“写/重写简历、针对岗位或 JD 定制、挑刺评审、准备面试防拷打”时，优先交由 `agentcv-coach` 走完内容门禁，再回到 `agentcv` 执行落盘、智能一页与 PDF 导出；SOP Step 3 标明“仅在未安装 `agentcv-coach` 单独使用本 Skill 时作为基础兜底”。

- [ ] **Step 3: 运行双 Skill 静态与链接完整性检查**

Run:
```bash
node -e '
const fs = require("fs");
const path = require("path");
const coach = fs.readFileSync("skills/agentcv-coach/SKILL.md", "utf8");
const base = fs.readFileSync("skills/agentcv/SKILL.md", "utf8");

// 1. Check all referenced files under references/ exist
const refs = [...coach.matchAll(/references\/[a-zA-Z0-9_\/-]+\.md/g)].map(m => m[0]);
if (refs.length < 6) throw new Error(`Expected >=6 reference links, got ${refs.length}`);
for (const r of new Set(refs)) {
  const full = path.join("skills/agentcv-coach", r);
  if (!fs.existsSync(full)) throw new Error(`Broken ref link: ${full}`);
}

// 2. Check key gates, modes, .coach isolation, .gitignore reminder, write fallback chain
for (const token of ["Full Tailor", "Incremental Tailor", "Review-Only", "Defense-Only", ".coach/", ".gitignore", "Gate 1", "Gate 2", "Gate 3", "Gate 4", "Gate 5", "agentcv inspect"]) {
  if (!coach.includes(token)) throw new Error(`agentcv-coach/SKILL.md missing: ${token}`);
}

// 3. Check trigger disambiguation in skills/agentcv/SKILL.md
const descLine = base.split("\n").find(l => l.startsWith("description:"));
if (!descLine || /\b(tailor|polish)\b/i.test(descLine)) {
  throw new Error(`skills/agentcv/SKILL.md description still overlaps content coaching: ${descLine}`);
}
if (!base.includes("agentcv-coach")) {
  throw new Error("skills/agentcv/SKILL.md missing handoff note to agentcv-coach");
}
console.log("Task 3 Skill structure & trigger disambiguation PASS");
'
```
Expected: `Task 3 Skill structure & trigger disambiguation PASS`

- [ ] **Step 4: Commit**

```bash
git add skills/agentcv-coach/SKILL.md skills/agentcv/SKILL.md
git commit -m "feat(skill): add agentcv-coach master skill and disambiguate agentcv trigger"
```

---

### Task 4: Phase 2 实战启动——Gate 1 建事实库 + Gate 2/3 双岗位定位删减与追问 (`HITL`, `Depends on: [Task 3]`)

**Files:**
- Read: `resumes/黎鸿宾-Agent开发工程师.md`
- Create (local, gitignored): `resumes/.coach/fact-bank.md`

**Interfaces:**
- Consumes: `skills/agentcv-coach/SKILL.md` 及全部 `references/`（特别是 `fact-bank-template.md`、`role-profiles/ai-agent-dev.md`、`role-profiles/fde.md`）
- Produces:
  - `resumes/.coach/fact-bank.md`（结构化原始事实库初版，标出 `[已证实]` 与所有 `[缺S/T]` / `[缺取舍]` / `[缺R]` / `[高风险口径]`）
  - 面向用户的《双岗位（AI Agent 应用开发 & FDE，实习/校招档）定位与删减提案 + ≤ 8 题聚焦追问清单》

- [ ] **Step 1: 按 Gate 1 协议将现有简历拆解写入 `resumes/.coach/fact-bank.md`**

读取 `resumes/黎鸿宾-Agent开发工程师.md`，严格遵循 `fact-bank-template.md` 拆解教育背景、CSDN（龙门榜 + 苏州物业 FDE 驻场）、设计院 RAG 实习、DeepResearch 横向课题、荣誉竞赛与技能真实边界；逐条标注缺口与高风险口径（例如：CSDN MCP 运营 Agent 缺实际运行频率/使用结果；设计院 `P50 6.88s → 4.08s` 缺瓶颈原因与 40 篇文档测试上下文；DeepResearch 缺验收结果与评测表现；苏州物业驻场缺交付周期、客户反馈与 OCR+LLM 实际效果）。

- [ ] **Step 2: 验证 `.coach/fact-bank.md` 未污染 `listWorkspaceResumes` 且未进入 Git 跟踪**

Run:
```bash
node -e '
const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");
if (!fs.existsSync("resumes/.coach/fact-bank.md")) throw new Error("Missing fact-bank.md");
const topLevelMd = fs.readdirSync("resumes").filter(f => f.endsWith(".md"));
if (topLevelMd.some(f => f.includes("fact-bank") || f.includes("defense"))) {
  throw new Error("Coach file leaked to resumes/ top level!");
}
const untracked = execSync("git status --short resumes/").toString().trim();
if (untracked) throw new Error(`resumes/ should be gitignored, got: ${untracked}`);
console.log("Task 4 .coach isolation & gitignore check PASS");
'
```
Expected: `Task 4 .coach isolation & gitignore check PASS`

- [ ] **Step 3: 输出 Gate 2 + Gate 3 合并提案并暂停等待用户回答（HITL 门禁）**

向用户一次性呈现：
1. **双岗位定位与三栏裁剪表**（`AI Agent 应用开发工程师 · 实习/校招` 与 `FDE 前线部署工程师 · 实习/校招` 各自的 C 位展开 / 降级带过 / 坚决砍掉项）
2. **≤ 8 个短、具体、可一两句话答出的聚焦追问**（专补 C 位经历缺失的 S/权衡/R 与高风险数据口径，绝不泛问）

**停止推进 Task 5，直到用户确认裁剪清单并补充真实事实。**

---

### Task 5: Phase 2 双定向简历落笔、排版导出与独立三视角红队评审闭环 (`HITL`, `Depends on: [Task 4]`)

**Files:**
- Modify (local, gitignored): `resumes/.coach/fact-bank.md`
- Create (local, gitignored): `resumes/黎鸿宾-AI_Agent应用开发工程师.md`
- Create (local, gitignored): `resumes/黎鸿宾-FDE前线部署工程师.md`
- Create (local, gitignored): `resumes/黎鸿宾-AI_Agent应用开发工程师.pdf` & `.png`（导出校验用）
- Create (local, gitignored): `resumes/黎鸿宾-FDE前线部署工程师.pdf` & `.png`（导出校验用）
- Create (local, gitignored): `resumes/.coach/ai-agent-dev-defense.md`
- Create (local, gitignored): `resumes/.coach/fde-defense.md`

**Interfaces:**
- Consumes: 用户在 Task 4 补充的真实事实、`skills/agentcv-coach/SKILL.md`（Gate 4 & Gate 5）、`node packages/cli/dist/bin.js`
- Produces: 两份通过独立三视角红队评审的一页真矢量 PDF 简历 + 两份配套面试防拷打清单

- [ ] **Step 1: 将用户回答回写 `resumes/.coach/fact-bank.md`**

更新所有对应条目的 `[已证实]` 记录与用户明确说明的缺失边界，确保后续两份简历完全基于最新事实库、零编造。

- [ ] **Step 2: 按 Gate 4 落笔两份定向简历并通过 AgentCV 工具链校验、智能一页与导出**

1. 基于 `resumes/黎鸿宾-Agent开发工程师.md` 的 Frontmatter 样式框架，按 Gate 4 合规降级链分别生成 `resumes/黎鸿宾-AI_Agent应用开发工程师.md` 与 `resumes/黎鸿宾-FDE前线部署工程师.md`（严禁手改 Frontmatter 破坏 Schema；所有 `icon:<slug>` 先跑 `icons search` 核验）。
2. 运行 CLI 全套校验、收敛与导出：

Run:
```bash
for f in "resumes/黎鸿宾-AI_Agent应用开发工程师.md" "resumes/黎鸿宾-FDE前线部署工程师.md"; do
  base="${f%.md}"
  node packages/cli/dist/bin.js inspect "$f" --json
  node packages/cli/dist/bin.js fit "$f" --target-pages 1
  node packages/cli/dist/bin.js export "$f" --format pdf --out "${base}.pdf" --json
  node packages/cli/dist/bin.js export "$f" --format png --out "${base}.png" --json
done
```
Expected: 两份简历 `inspect` 均无解析错误、`fit` 均 `fitted: true` 且为 1 页、`.pdf` 与 `.png` 均生成成功。随后用 `read_file` 查看两张 `.png` 确认视觉排版无截断、溢出或留白失衡（检查后删除临时 `.png` 或保留按用户习惯）。

- [ ] **Step 3: 按 Gate 5 派发独立只读评审子代理执行三视角红队评审**

分别为两份成稿派发**独立的只读评审子代理**（`research` 类型，仅喂给它对应 `role-profiles/*.md` + `three-lens-review.md` + `writing-rules.md` + 成稿 `.md`，不传写作上下文，指定 `实习/校招` 档位）：
- 若评审返回任一 `Blocker`，按其原句举证退回 Step 2 针对性修改并重跑 `fit` + `export` + 复审（最多 2 轮闭环）。
- 确认评审没有用社招大盘营收标准误杀校招简历，且全部 `Blocker` 清零。

- [ ] **Step 4: 生成两份《面试防拷打清单》并请用户验收（HITL 门禁）**

基于定稿简历与 `resumes/.coach/fact-bank.md`，生成：
- `resumes/.coach/ai-agent-dev-defense.md`（6–10 个高频深挖题 + 拆解骨架 + 边界提醒）
- `resumes/.coach/fde-defense.md`（6–10 个高频深挖题 + 拆解骨架 + 边界提醒）

向用户汇报两份简历的定位变化、三视角红队评审结果、PDF 路径与防拷打清单，**请用户确认满意后再执行 Task 6 脱敏回填**。

---

### Task 6: 实战反向校准脱敏回填 + 真相文档同步 + 全仓终验 (`AFK`, `Depends on: [Task 5]`)

**Files:**
- Modify: `skills/agentcv-coach/references/examples/before-after.md`
- Modify: `skills/agentcv-coach/references/writing-rules.md`（若实战暴露新扣分模式则补充）
- Modify: `docs/TRUTH.md`
- Modify: `README.md`
- Modify: `CONTRIBUTING.md`

**Interfaces:**
- Consumes: Task 5 实战复盘记录（新增扣分点、有效改写模式、红队评审真实反馈）
- Produces: 经过真实简历校准且 100% 脱敏的 `skills/agentcv-coach/` v1 + 与代码/Skill 现状同步的 `docs/TRUTH.md`、`README.md`、`CONTRIBUTING.md`

- [ ] **Step 1: 将实战校准成果彻底脱敏后回填 `skills/agentcv-coach/references/`**

梳理 Phase 2 中由独立评审子代理或用户指出的真实问题，将最具普遍意义的 2–3 组改写范式与新增红线补充进 `examples/before-after.md` 与 `writing-rules.md`，**严格替换所有人名、公司名、学校名、客户名、域名、联系方式与独特业务名称**。

- [ ] **Step 2: 同步更新 `docs/TRUTH.md`、`README.md`、`CONTRIBUTING.md`**

- `docs/TRUTH.md`：在“定位与主流程”或“Owner 边界表”补充双 Skill 分工（`skills/agentcv` 负责排版/MCP/导出协议，`skills/agentcv-coach` 负责国内中文简历内容挖矿、岗位定位、压缩 STAR 与三视角红队评审，个人辅助文件隔离于 `<workspace>/.coach/`）。
- `README.md` 与 `CONTRIBUTING.md`：在 Agent Skill 章节和目录表中补充 `skills/agentcv-coach` 入口说明。

- [ ] **Step 3: 运行全仓脱敏零泄露、工作区隔离与测试回归终验**

Run:
```bash
# 1. 全仓公开文件 PII 零泄露扫描（排除 resumes/ 与历史 specs/plans）
if git grep -nE "黎鸿宾|18225114913|273223592@qq\.com|昆山嘉安|龙门榜|longmen\.csdn\.net|重庆市信息通信咨询设计院|重庆邮电" -- ':!docs/superpowers/' ':!resumes/'; then
  echo "ERROR: PII detected in tracked public files!" && exit 1
fi

# 2. 验证 listWorkspaceResumes 不会扫出 resumes/.coach/ 下的任何文件
node --input-type=module -e '
import path from "node:path";
import { listWorkspaceResumes } from "./packages/cli/dist/resumes-manager.js";
const items = listWorkspaceResumes(path.resolve("resumes"));
const leaked = items.filter(i => /fact-bank|defense|\.coach/i.test(i.fileName || i.path || ""));
if (leaked.length > 0) throw new Error("listWorkspaceResumes leaked coach files: " + JSON.stringify(leaked));
console.log("listWorkspaceResumes isolation PASS, resumes count:", items.length);
'

# 3. 验证仓库原有单测全绿
pnpm test
```
Expected:
- PII 扫描无命中（exit 0）
- `listWorkspaceResumes isolation PASS`
- `pnpm test` 全部通过，0 失败

- [ ] **Step 4: Commit**

```bash
git add skills/agentcv-coach/ docs/TRUTH.md README.md CONTRIBUTING.md
git commit -m "feat(skill): calibrate agentcv-coach with anonymized cases and sync truth docs"
```
