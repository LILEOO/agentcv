<!-- living-truth:begin -->
## Living Truth & 工程护栏
- 开工（含 brainstorming、设计、改功能、修 bug）前先读 `docs/TRUTH.md`（若已拆为导航首页，按目录只加读本次波及的 `docs/truth/*.md`）。
- 代码与 `docs/TRUTH.md` 冲突时以 `docs/TRUTH.md` 为准；没写到的问用户；禁止按旧代码补已废弃功能。
- 用户纠正方向、否决方案或拍板规则时，当场按 living-truth Skill 处理：产品/架构边界真相更新 `docs/TRUTH.md` 并单独提交；重复出现的工程/代码错（≥2 次）走五级防错硬化。
- 收尾提交或放弃分支前，按 living-truth Skill 检查是否需要随代码同步更新或保留 `docs(truth):` 提交；大里程碑后可显式触发文档与架构体检/GC。
- 涉及状态流转、数据结构或跨模块接口变更进入 `writing-plans` 前，先对照 `docs/TRUTH.md` Owner 边界表核对/明确核心数据形状、唯一写入 Owner 与非法状态约束（纯样式/文案/小修跳过）。
- 代码审查缺陷必须附真实复现命令或测试失败输出，未验证推测单列且不阻塞主线。
- 提问分流：产品边界、架构越界、废弃项、第 4 栏待清理与不可逆操作停下来出决策卡片；纯内部可逆实现细节直接按最优实践执行并汇报结果。
- `docs/superpowers/` 下的文件是历史施工记录，不代表现状；严禁另建 `docs/ARCHITECTURE.md` 或提交 `archify` HTML/SVG 当真相源。
<!-- living-truth:end -->
