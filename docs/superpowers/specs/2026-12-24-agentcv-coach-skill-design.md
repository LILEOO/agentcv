# AgentCV Coach Skill & 双岗位实战校准设计文档

> 日期：2026-12-24  
> 关联真相源：`docs/TRUTH.md`  
> 状态：Approved（用户已确认，进入实施计划阶段）

## 1. 背景与意图（Intent & Why）

AgentCV 已经解决了简历的**结构化存储、可视化/源码双模编辑、139+ 矢量图标、四阶智能一页与真矢量 PDF 导出**问题，但现有 `skills/agentcv/SKILL.md` 只覆盖**排版与文件协作协议**，对“怎么把经历写好”只有一句泛泛的 `Polish with STAR / XYZ`。

在实际用 AI 生成真实简历（如 `resumes/黎鸿宾-Agent开发工程师.md`）时，暴露出四个结构性缺陷：

1. **信息无损压缩而非定位裁剪**：AI 为了不漏掉用户提供的事实，把所有经历摊平塞进一页，导致高含金量亮点与低段位流水账（测试金额、库版本号、单点小 Bug、无关杂活）混排，重点被严重稀释。
2. **只知表达层（STAR），缺招聘侧多视角筛选标准**：HR（6–15 秒硬门槛与人岗匹配）、技术面试官（真实边界、技术权衡、可追问性与数据口径）、猎头/求职顾问（同届差异化定位与篇幅权重）三者关注点不同且存在张力；单靠“润色 STAR”无法建立好坏标尺。
3. **缺少强制反问挖矿**：用户原始材料往往只有动作（A），缺少痛点背景（S/T）、方案权衡（Trade-off）与可验证结果（R）。AI 不追问就落笔，要么写成功能说明书，要么靠空泛套词填空。
4. **单视角自写自夸**：写作与评审在同一个上下文由同一视角完成，AI 永远觉得“没编造、有数字、刚好一页”就是好简历，不会主动暴露面试拷打漏洞。

本次目标（方案 A）：**先构建一套可复用的多角色写作与评审 Skill（`skills/agentcv-coach/`），再立刻以用户本人的两个目标岗位——`AI Agent 应用开发工程师` 与 `FDE（前线部署工程师）`——跑通端到端实战，既产出两份可直接投递的高水准定向简历，又用实战暴露出的真实问题和脱敏前后对照反向校准 Skill。**

## 2. 边界：Goals / Non-Goals / Anti-Goals

### Goals
- 在 `skills/agentcv-coach/` 下交付一套**门禁驱动、多视角评审**的国内中文技术招聘简历内容写作 Skill，与专注排版/MCP/导出的 `skills/agentcv/` 职责解耦、上下游协同。
- 内置两套高深度国内中文岗位画像与评审标尺：**`ai-agent-dev`（AI Agent 应用开发工程师）** 与 **`fde`（前线部署工程师 / AI 解决方案与交付工程师）**，并在每套画像与评审标尺中明确拆分为 **「实习/校招」与「社招（2+ 年）」两档通过阈值**，同时保留通用岗位槽位（可结合用户贴入的任意国内中文 JD 运行）。
- 建立**「1 份个人原始事实库（`<workspace>/.coach/fact-bank.md`）→ N 份岗位定向简历」**的数据与工作流模式，彻底杜绝“一份简历混投多岗位”，且不污染 AgentCV 顶层简历列表。
- 支持 **4 种显式入口模式**（Full Tailor / Incremental Tailor / Review-Only / Defense-Only），满足从零重写、换 JD 派生、纯体检、纯备面等高频场景，同时在每种模式内部强制守住门禁。
- 完成 Phase 2 实战校准：在本地 `resumes/`（gitignored）产出用户本人的 `.coach/fact-bank.md`、两份定向简历（`.md` + 真矢量 `.pdf`）与两份配套《面试防拷打清单》（`.coach/<slug>-defense.md`），并将脱敏后的真实 Bad vs Good 案例与新增红线回填进公开 Skill。

### Non-Goals
- **不改动 `apps/web` UI，不新增网页内置 AI 聊天框**（严格遵守 `docs/TRUTH.md` 第 3 栏）。
- **不改动 `packages/core` / `packages/templates` / `packages/mcp` / `packages/cli` 的文档语法、列表扫描逻辑或存储 Schema**；所有对简历 `.md` 的读写、排版、智能一页与 PDF 导出继续委托给现有 `agentcv` MCP / 本地 HTTP API / CLI。
- **v1 不支持英文简历与欧美/海外外企 ATS 规范**（如无照片、无政治面貌、英文动词句式与纯文本排版红线），作为后续独立市场扩展包预留。
- 本期不追求覆盖全行业（金融管培、运营、产品、学术考研等）深度画像；通用岗位仅提供基础框架，优先把 `ai-agent-dev` 与 `fde` 打穿。
- 不做自动投递、职位爬虫或外部招聘平台集成。

### Anti-Goals（即使“能跑通”也视为失败）
- **二手鸡汤 Skill**：只堆砌抽象写作口号（“多用动词、量化成果、遵循 STAR”），没有具体扣分红线、岗位反模式和真实前后对照。
- **跳过门禁直接吐稿**：AI 拿到旧简历后不建事实库、不做删减确认、不追问缺失的 S/权衡/R，直接一口气重写整页。
- **编造或注水**：为了凑量化结果擅自编造百分比、用户量、QPS 或夸大个人角色（把“参与”偷换成“独立主导”）。
- **隐私泄露进 Git**：将用户的真实姓名、手机号、邮箱、未脱敏的客户/项目私密细节提交进公开仓库的 `skills/` 或 `docs/`。

## 3. 架构约束与合规红线

1. **Owner 边界与触发消歧（`docs/TRUTH.md`）**：
   - `skills/agentcv-coach/` 负责：**事实盘点、岗位定位、减法裁剪、缺口追问、压缩 STAR 撰写、三视角红队评审、防拷打清单**。
   - `skills/agentcv/` 负责：**`read_resume` / `duplicate_resume` / `patch_section` / `search_icons` / `fit_one_page` / `export_resume` 排版与文件原子协作**。
   - **触发消歧（实施约定 / My Call）**：收窄 `skills/agentcv/SKILL.md` 的 YAML `description` 聚焦于结构化编辑、排版、图标、智能一页与 PDF 导出，并在其顶部加显式路由说明——当环境中存在 `agentcv-coach` 且用户请求涉及“写/重写/针对 JD 定制/内容评审”时，先走 `agentcv-coach` 门禁，再回流 `agentcv` 排版导出；仅在用户单独安装 `agentcv` 未安装 `agentcv-coach` 时，保留精简版真实性与 STAR 兜底原则。
   - `agentcv-coach` 严禁绕过 Frontmatter 样式约定手工拼装脆弱样式块。
2. **版权与协议合规**：
   - 本仓库遵循 **PolyForm Noncommercial License 1.0.0**；`skills/agentcv-coach/` 所有文档、Rubric、模板与脱敏案例必须为原创编写，严禁复制 `codecv`、`magic-resume`、`oh-my-cv`、`open-resume`、`cosen1024/resume-builder-skill` 或其他非宽松协议项目的正文与提示词。
3. **目录隔离与隐私红线（实施约定 / My Call）**：
   - 由于 `packages/cli/src/resumes-manager.ts`（`listWorkspaceResumes`）会将工作区顶层全部 `*.md` 识别为简历文件，Coach 辅助文件统一存放于工作区子目录 **`<workspace>/.coach/`**（本仓库即 `resumes/.coach/fact-bank.md` 与 `resumes/.coach/<简历slug>-defense.md`）：既保证 `packages/cli` 零改动且绝不污染 `list_resumes` 与 Web「我的简历」列表，也对任意外部用户的自定义工作区路径天然可移植。
   - 本地 `resumes/` 已位于 `.gitignore`，个人隐私文件绝不入库；Skill 在为外部用户首次创建 `.coach/` 时，若检测到当前处于 Git 仓库且未忽略 `.coach/`，必须主动提醒用户将其加入 `.gitignore`。
   - 回填进 `skills/agentcv-coach/references/examples/before-after.md` 的校准案例必须**完全脱敏**：替换人名、公司/客户名、域名、联系方式，并泛化可识别的具体内部系统名称，仅保留通用的“坏写法病灶 → 好写法结构”规律。
4. **市场与职级分档边界（用户拍板 + 实施约定）**：
   - **市场范围（用户拍板）**：v1 专注**国内中文技术招聘**（接受国内合规的证件照、高密度中文一页排版与矢量图标点缀，聚焦国内 HR 与技术面试官的真实筛选痛点）。
   - **职级双档位（实施约定 / My Call）**：`role-profiles/*.md` 与 `three-lens-review.md` 内置 **「实习/校招」** 与 **「社招（2+ 年）」** 两档标准（如版块顺序、合理 R 证据口径、实验/压测数据的容忍边界与 Blocker 阈值），防止拿社招大盘营收指标误杀校招简历，或拿校招标准放水社招简历。

## 4. 方案对比与选定理由（Approaches）

| 方案 | 核心做法 | 主要权衡 | 结果 |
|---|---|---|---|
| **方案 A（选定）** | 先搭 `skills/agentcv-coach/` v1，再立刻用用户的 `FDE` + `AI Agent 应用开发` 双简历实战跑通并反向校准 Skill | 需要用户配合 1–2 轮聚焦追问（约 10–15 分钟）；一份投入同时拿到可投递双简历与经过真战校验的开源 Skill | **采用** |
| **方案 B** | 先做纯调研与大而全的通用开源 Skill，暂不动用户个人简历 | 前期结构看似工整，但缺真实简历与追问校准，极易退化为空洞理论，且用户拿到新简历更晚 | 否决 |
| **方案 C** | 不建 Skill，直接一次性人工陪跑改完用户两份简历 | 见效最快、零沉淀成本；方法论滞留在单次对话，无法复用为 AgentCV 的核心写作能力 | 否决 |

## 5. 系统设计：`skills/agentcv-coach/` 架构与五道硬门禁

### 5.1 目录结构与按需加载设计

遵循渐进式披露原则：主文件 `SKILL.md` 保持精悍（控制主流程门禁与路由），高密度评审标尺、岗位画像和案例放 `references/`，按目标岗位按需读取，避免污染 Agent 上下文：

```text
skills/
├── agentcv/
│   └── SKILL.md                          # 现有排版/MCP/导出协议（补充指向 agentcv-coach 的内容协作入口）
└── agentcv-coach/
    ├── SKILL.md                          # 主控工作流：5 道硬门禁 + 协同调度规则
    └── references/
        ├── fact-bank-template.md         # 个人原始事实库标准结构模板
        ├── writing-rules.md              # 压缩 STAR/XYZ 写法、反 AI 味禁用词与硬扣分红线（Kill Criteria）
        ├── three-lens-review.md          # 独立三视角红队评审表（HR 15s / 技术面试官 / 猎头定位）与通过阈值
        ├── role-profiles/
        │   ├── ai-agent-dev.md           # AI Agent 应用开发工程师画像（看重信号、雷区、高危追问点、篇幅权重）
        │   └── fde.md                    # FDE 前线部署工程师画像（看重信号、雷区、高危追问点、篇幅权重）
        └── examples/
            └── before-after.md           # 脱敏正反案例对照（Bad vs Good Diff + 病灶拆解，Phase 2 实战后回填强化）
```

### 5.2 入口模式路由与五道硬门禁工作流

#### 入口模式路由（实施约定 / My Call）
为避免把日常体检、换 JD 派生或备面强行拖入重流程，`skills/agentcv-coach/SKILL.md` 先判定用户意图进入以下 4 种模式之一；**一旦进入对应模式，其包含的门禁严禁跳过**：

| 模式 | 触发场景 | 强制执行链路 |
|---|---|---|
| `Full Tailor`（完整重写） | 首次使用、无事实库，或要求全面重写简历 | `G1 → G2 → G3 → G4 → G5` |
| `Incremental Tailor`（换岗/换 JD 派生） | 已有 `<workspace>/.coach/fact-bank.md`，针对新岗位/新 JD 派生新版本 | 复用 Fact Bank → `G2 → G3（仅补新缺口）→ G4 → G5` |
| `Review-Only`（仅三视角体检） | “帮我看看这份简历有什么问题 / 毒舌评审一下”（不改原文件） | 直接执行 `G5`（独立三视角评审，输出 Blocker/Warning/Pass 清单） |
| `Defense-Only`（仅生成防拷打清单） | “帮我准备这份简历可能被面试官问的问题” | 读取现成简历 + 已有 Fact Bank（如有）→ 生成 `<workspace>/.coach/<slug>-defense.md` |

```mermaid
flowchart TD
  G1["Gate 1: 事实库盘点<br/>导入已有材料 -> .coach/fact-bank.md<br/>标注: 已证实 / 缺口 / 高风险口径"]
  G2["Gate 2: 定位定靶与减法清单<br/>绑定 1 个目标岗位/JD + 职级档位<br/>输出核心卖点主轴 + C 位 / 压缩 / 狠砍清单"]
  G3["Gate 3: 缺口反问挖矿<br/>仅针对 C 位经历缺失的 S/取舍/R 提问<br/>每次 <= 8 题，不补齐或用户确认缺失前禁止落笔"]
  G4["Gate 4: 压缩 STAR 落笔与 AgentCV 落盘<br/>1 Bullet = 1 亮点，过 Kill Criteria 自检<br/>按 MCP -> dev HTTP API -> 离线校验链写入并导出"]
  G5["Gate 5: 独立三视角红队评审 + 防拷打清单<br/>HR 15s + 技术面试官拷打 + 猎头定位<br/>有 Blocker 必打回 Gate 4 重写，通过后产出防拷打清单"]

  G1 --> G2
  G2 -->|"用户确认定位与删减清单"| G3
  G3 -->|"用户补充真实事实/确认边界"| G4
  G4 --> G5
  G5 -->|"命中 Blocker / 红线"| G4
  G5 -->|"三视角全过关"| Done["交付定向 .md / .pdf + .coach/<slug>-defense.md"]
```

#### Gate 1：事实库盘点（Fact Bank）
- **输入**：用户现有的简历 `.md`、个人笔记/归档、或用户指定的本地项目文档/代码摘要。
- **输出**：`<workspace>/.coach/fact-bank.md`（若已存在则增量更新，绝不覆盖丢失已有事实）。
- **每段经历/项目拆解字段**：
  - `时间 / 角色 / 真实边界`（明确哪些是独立拍板，哪些是参与/协作）
  - `原始事实清单`（具体做了什么，保留真实约束、故障、数据与口径）
  - `信息缺口标记`（缺业务背景 S/T、缺方案权衡 Trade-off、缺真实落点 R）
  - `面试风险点`（容易被面试官反杀的数据或名词，例如小样本压测、慢延迟、未深入原理的框架词）

#### Gate 2：岗位定位与减法裁剪（Positioning & Cut List）
- 强制规则：**一次只面向 1 个明确目标岗位（或 1 份真实 JD）+ 明确职级档位（`实习/校招` 或 `社招`）定稿**；多目标岗位必须派生独立 `.md` 简历文件。
- 加载对应 `role-profiles/<role>.md`（若为其他国内技术岗位，则现场拆解用户提供的 JD 痛点）。
- 输出《定位与删减提案》：
  1. **一句话差异化定位**（相对同届/同级别竞争者，第一屏必须立住什么人设）。
  2. **篇幅权重分配**（例如：头部实习占 45%、核心技术项占 30%、次要项压到 2–3 行）。
  3. **三栏裁剪表**：`推到 C 位展开` / `降级一句话带过` / `坚决砍掉（并说明原因）`。
- **交互优化**：为避免来回太碎，允许将 Gate 2 的《定位与删减提案》与 Gate 3 的《聚焦追问清单》合并在一次对话里交由用户确认与回答。

#### Gate 3：缺口反问挖矿（Targeted Gap Interview）
- 仅针对 Gate 2 选入“C 位”的经历，围绕三类缺失发起**封闭/半封闭式短问题**（单轮不超过 8 题，用户一两句话即可答完）：
  - **补 S/T**：做这件事前业务/用户最痛的是什么？不做会怎样？
  - **补 Trade-off**：当时为什么选方案 A 没选 B？遇到最棘手的约束/坑是什么？
  - **补 R（诚实结果）**：上线后谁在用、跑了多久、解决或拦截了什么真实问题？若确实没有业务大盘指标（实习/校招常见），则明确确认可用的**工程结果**（稳定性、交付周期、边界覆盖、客户验收、性能瓶颈根因），严禁硬凑百分比。
- 拿到回答后先写回 `<workspace>/.coach/fact-bank.md` 作为持久真相，再进入 Gate 4。

#### Gate 4：压缩 STAR/XYZ 落笔与反 AI 味门禁
- **单条 Bullet 硬结构**：
  - `**短标题（4–8 字，直接点出能力标签）**：半句背景/约束（S/T）+ 核心动作与关键取舍（A + Trade-off）+ 可验证结果/落点（R）。`
  - **1 Bullet = 1 核心亮点**（禁止把重构、推送、OAuth、支付四件无关事塞进同一条）。
  - 单条长度建议 1.5–3 行，确保视觉扫读节奏。
- **硬扣分红线（Kill Criteria，命中即禁止通过）**：
  1. **Git Commit / 周报感**：出现单点小 Bug 修复（如某库 Schema 报错）、测试级小金额（如 `¥0.01`、`¥1.00`）、无业务意义的打包体积或细碎库版本号（除非直接服务于关键受限环境破局）。
  2. **空泛 AI 套词**：无证据支撑的“深度参与、全面赋能、大幅提升、显著优化、助力业务”。
  3. **悬空/自曝其短的数字**：无基线、无测试规模或会引出负面质疑的原始指标（如未解释瓶颈就写“延迟降至 4 秒”）。
  4. **人岗跑题**：非目标岗位核心能力占据第一段经历主要篇幅。
  5. **技能栏与经历脱节**：技能栏列出高危关键词，但项目/实习经历中零支撑（触发“删除或补证据”预警）。
- **合规写盘与排版降级链（实施约定 / My Call）**：
  - 由于 `packages/cli` 仅内置 `init / dev / inspect / icons / style / fit / export / mcp` 子命令、未提供 CLI 版 `duplicate_resume` / `patch_section`，且 `docs/TRUTH.md` 规定运行中工作区须经 `WorkspaceService` 锁与版本校验写入，Gate 4 严格按以下优先级落盘：
    1. **首选 `agentcv` MCP 工具**：调用 `duplicate_resume`、`patch_section`、`search_icons`、`update_style`、`fit_one_page`、`export_resume`。
    2. **未挂载 MCP 但存在本地工作台时**：通过本地 `agentcv dev` HTTP API（走 `WorkspaceService` 锁、版本校验与快照）创建副本与更新正文，随后调用 CLI `agentcv icons search` / `style set` / `fit` / `export`。
    3. **纯离线无并发单文件兜底**（既未挂载 MCP 也未启动 `agentcv dev`）：通过文件复制或 `agentcv init` 新建目标 `.md`，仅修改 Markdown 正文（严禁手改 Frontmatter 样式块），随后**必须**依次调用 `agentcv inspect --json`（校验解析零报错）、`agentcv icons search`、`agentcv fit` 与 `agentcv export` 完成闭环。

#### Gate 5：独立三视角红队评审 + 防拷打清单
- **隔离机制**：在支持子代理的环境（如 Antigravity / Claude Code / Codex）中，**优先派发一个只读评审子代理**，只喂给它「目标岗位画像 + 职级档位 + 目标 JD（如有）+ 成稿简历 + `three-lens-review.md`」，不共享写作过程上下文，彻底避免“自写自夸”；在无子代理环境中，则严格按 `three-lens-review.md` 逐项打分并引用原句举证。
- **三个独立评审视角**：
  1. **HR 15 秒初筛视角**：首屏 15 秒能否一眼认出目标岗位？学历/毕业年份/时间线/关键词密度/是否有明显跑题杂活？
  2. **技术面试官（Hiring Manager）拷打视角**：能否看出真实 Owner 边界而非套壳调 API？是否有清晰的方案权衡？每条数字与技术名词是否经得起连续 3 层深挖？标注“好钩子（Good Hooks）”与“自杀坑（Trap Bullets）”。
  3. **猎头 / 定位顾问视角**：对比同届/同级别候选人，核心差异化卖点是否在第一屏立住？整页篇幅分配是否匹配目标岗位？
- **门禁判定**：输出 `Blocker（必须重写）` / `Warning（建议微调）` / `Pass`（按 `实习/校招` 与 `社招` 各自阈值判定）；只要存在任一 `Blocker`，必须返回 Gate 4 针对性修改并复审（最多 2 轮自动闭环，仍存结构性事实短板则如实向用户摊牌，绝不靠编造凑过关）。
- **副产物：面试防拷打清单（`<workspace>/.coach/<简历slug>-defense.md`）**：基于成稿与 `fact-bank.md`，列出 6–10 个面试官最可能顺着简历深挖的问题、每题的核心拆解角度与诚实边界提醒。

### 5.3 两套首批内置岗位画像核心要点

1. **`role-profiles/ai-agent-dev.md`（AI Agent 应用开发工程师）**
   - **核心看重信号**：Agent 控制流与状态机（Planning/Workflow/中断恢复/Checkpoint）、Tool Calling & MCP 协议落地、确定性安全护栏（权限隔离/防越权/防幻觉边界）、RAG 多路召回与溯源过滤、Eval 评测集与 Bad Case 闭环、异步流式与生产级稳定性/可观测。
   - **高频雷区**：套壳调 API 无底层机制、指标无基线口径、普通全栈/运维杂活喧宾夺主、技能栏报菜名。
2. **`role-profiles/fde.md`（FDE 前线部署工程师）**
   - **核心看重信号**：在模糊需求下快速界定范围（含明确“不做什么”边界）、直面客户/外部团队的端到端 0→1 交付、攻克脏环境与异构/私有化硬约束（边缘硬件、内网、数据孤岛、权限合规）、将大模型/OCR/Agent 包装为稳定可控的真实生产系统、高能动性扛线上割接与故障闭环。
   - **高频雷区**：写得像纯售前/PPT 咨询缺乏硬核代码深度，或写得像纯后台 CRUD/实验室压测看不到客户痛点与交付闭环。

## 6. 两阶段实施与实战校准计划

- **Phase 1：构建 `skills/agentcv-coach/` v1**
  - 编写 `SKILL.md` 及全套 `references/`（含两套岗位画像、三视角评审表、反 AI 味红线、Fact Bank 模板、初始脱敏案例）。
  - 在 `skills/agentcv/SKILL.md` 顶部补充协同指引（内容挖掘/定位/评审走 `agentcv-coach`，排版/图标/一页/PDF 走 `agentcv`）。
  - 在 `docs/TRUTH.md` 同步登记 Skill 分工边界（仅在用户批准实施并收尾时同步，遵循 `living-truth` 规则）。
- **Phase 2：双岗位实战跑通与反向校准**
  - 读取 `resumes/黎鸿宾-Agent开发工程师.md`（及用户补充的真实项目细节），建立本地 `resumes/.coach/fact-bank.md`。
  - 按 Gate 2 + Gate 3（采用 `实习/校招` 档位）向用户发起定位删减确认与聚焦追问（1 轮紧凑问答）。
  - 分别跑通 Gate 4 + Gate 5（独立红队评审），交付：
    - `resumes/黎鸿宾-AI_Agent应用开发工程师.md`（+ PDF + `resumes/.coach/ai-agent-dev-defense.md`）
    - `resumes/黎鸿宾-FDE前线部署工程师.md`（+ PDF + `resumes/.coach/fde-defense.md`）
  - 复盘实战中新增的扣分点与有效改写范式，**彻底脱敏后**更新 `skills/agentcv-coach/references/examples/before-after.md` 与红线清单。

## 7. 明确留给实施者决定的细节

以下实现细节不影响核心架构，由实施阶段自行敲定：
- `references/` 各子文件内部的具体 Markdown 排版与表格列样式。
- `three-lens-review.md` 的打分维度细粒度（例如 1–5 分制或 Pass/Warn/Blocker 三级制，需保持判定口径一致）。
- Phase 2 中两份定向简历选用的 AgentCV 视觉皮肤（默认延续 `agent-engineer` 或按用户偏好微调）与图标搭配。
