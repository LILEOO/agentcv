import type { ResumeTemplateMeta } from './types.js';

export const AGENT_DEV_RESUME_MARKDOWN = `---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#c8433d"
  textColor: "#1f2328"
  fontSize: 13.5
  lineHeight: 1.42
  marginX: 12
  marginY: 11
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 张启航

### !bg[Agent 开发工程师 · 2026 届本科](#e7f3f8)

icon:phone 138-6620-7531 | icon:mail zhangqihang@zju.edu.cn | icon:map-pin 杭州 / 上海 | icon:github [github.com/qihang-agent](https://github.com/qihang-agent)

## !c[个人](#c8433d)优势

- 浙江大学计算机本科（前 **5%**）；2 段 AI Agent 实习 + 2 个开源项目，熟悉任务编排、MCP、RAG 与评测全链路。
- 擅长用轨迹回放与失败归因定位 Agent 问题，主导方案使复杂任务成功率由 **72%** 提升至 **89%**。

## !c[实习](#c8433d)经历

::: start
icon:bytedance **字节跳动**
:::
**Flow 团队 - AI 应用架构组**
:::
**Agent 开发实习生**
:::
**2026.03 - 2026.09**
::: end

- 负责豆包深思考任务编排，基于 \`LangGraph\` 设计 ReAct、反思与重试决策图，复杂任务成功率由 **72%** 提升至 **89%**，调用轮次下降 **31%**。
- 基于 \`MCP\` 统一 **40+** 内部工具注册、鉴权与超时规范，新工具接入由 3 天缩短至 **2 小时**，参数错误率下降 **64%**。
- 设计工作记忆 + 长期向量记忆分层机制，结合查询改写与上下文压缩，Token 消耗下降 **35%**，P95 时延降低 **28%**。

::: start
icon:alibabacloud **阿里云**
:::
**通义实验室 - Agent 平台组**
:::
**Agent 开发实习生**
:::
**2025.07 - 2025.12**
::: end

- 参与企业级 RAG 问答 Agent 检索编排与引用校验，使用 \`Python\` \`FastAPI\` 接入混合检索与重排序，Top-5 召回率由 **81%** 提升至 **93%**。
- 搭建离线评测流水线，覆盖 **1,200** 条样本与 8 类失败模式；引入 LLM-as-Judge 校准，评测一致性 **0.87**，定位时间缩短 **60%**。
- 优化工具调用并发与流式输出，单实例吞吐提升 **2.3 倍**，峰值任务失败率控制在 **0.8%** 以内。

## !c[项目](#c8433d)经历

::: start
icon:github **AgentLite**
:::
**轻量多 Agent 编排框架 · 作者**
:::
**GitHub 2.1k Star**
:::
**2024.10 - 至今**
::: end

- 基于 \`TypeScript\` \`Node.js\` 实现 DAG 编排、工具重试、人工介入与事件流，兼容 \`MCP\` 与 OpenAI 兼容模型，npm 周下载 **4,500+**。
- 提供可插拔评测适配器与轨迹回放，帮助 30+ 社区项目复现失败用例；累计合并 **46** 个 PR，核心模块覆盖率 **88%**。

::: start
icon:terminal **MCP-Hub**
:::
**MCP 工具网关与调试台 · 核心维护者**
:::
**GitHub 680 Star**
:::
**2025.03 - 至今**
::: end

- 使用 \`Go\` \`Docker\` 实现工具发现、租户隔离、限流与审计，单节点 **1,200 QPS**，P99 网关开销低于 **12ms**。
- 提供浏览器调试面板与调用回放，将 MCP Server 联调时间由半天缩短至 **20 分钟**，被 6 个内部团队采用。

## !c[教育](#c8433d)背景

::: start
icon:graduation-cap **浙江大学** \`985\` \`C9\`
:::
**计算机科学与技术（本科）**
:::
**GPA 3.89 / 4.0（专业前 5%）**
:::
**2022.09 - 2026.06**
::: end

- **主修课程**：数据结构、操作系统、计算机网络、机器学习、数据库系统（均 **90+**）。
- 校计算机协会技术部部长，组织 3 届 Hackathon；华为软件精英挑战赛全国八强。

## 技术栈

- **语言与框架**：\`Python\` \`TypeScript\` \`Go\` \`LangGraph\` \`FastAPI\` \`Node.js\`
- **Agent 方向**：\`MCP\` \`RAG\` \`ReAct\` \`Reflection\` \`Multi-Agent\` \`LLM-as-Judge\`
- **工程与数据**：\`PostgreSQL\` \`Redis\` \`Docker\` \`Kubernetes\` \`Git\`

## 荣誉与开源

- 国家奖学金（2024）、浙江大学一等奖学金（2023 - 2025）、全国大学生数学建模竞赛国家一等奖（2024）
- 中国大学生计算机设计大赛国家二等奖（2023）| icon:github 开源主页 **3.1k Star** | icon:zhihu 技术专栏 **18 万字**
`;

export const MULTIMODAL_LLM_RESUME_MARKDOWN = `---
schemaVersion: 1
template: agent-engineer
style:
  themeColor: "#2563eb"
  textColor: "#1f2328"
  fontSize: 12.5
  lineHeight: 1.48
  marginX: 13
  marginY: 11
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 苏清越

### !bg[多模态大模型算法工程师 · 2027 届硕士](#eaf2ff)

icon:phone 139-0000-0000 | icon:mail suqingyue@example.com | icon:map-pin 北京 | icon:github [github.com/qingyue-vlm](https://github.com/qingyue-vlm)

## !c[研究](#2563eb)方向

- 专注视觉-语言预训练、细粒度对齐与多模态推理，2 段 AI Lab 实习，一作发表 CVPR / NeurIPS 论文 2 篇，开源 VLM 项目 **1.8k Star**。
- 熟悉从数据配比、预训练、SFT、DPO / RLHF 到 vLLM 推理加速的完整链路，擅长用消融实验量化每项改动的真实增益。

## 实习经历

::: start
icon:baidu **百度**
:::
**多模态大模型实验室**
:::
**算法实习生**
:::
**2026.03 - 2026.09**
::: end

- 参与中文 VLM 预训练数据管线，构建 **1,800 万** 图文对清洗与去重流程，过滤低质与重复样本 **27%**，在 8 项图文理解基准上平均提升 **3.6** 分。
- 设计动态分辨率视觉编码器与两阶段投影层，使用 \`PyTorch\` \`DeepSpeed\` 完成 7B 模型训练，显存占用下降 **22%**，单卡吞吐提升 **18%**。
- 实现指令微调与 \`LoRA\` 融合方案，构建 12 万条中文多模态指令集，OCR-VQA 准确率由 **78.4%** 提升至 **85.1%**。

::: start
icon:huawei **华为**
:::
**诺亚方舟实验室**
:::
**多模态算法实习生**
:::
**2025.07 - 2025.12**
::: end

- 研究多模态大模型幻觉抑制与偏好对齐，基于 \`RLHF\` 与 DPO 构建视觉事实一致性奖励模型，幻觉率下降 **29%**，MMHal-Bench 得分提升 **11.8%**。
- 搭建多模态评测框架，覆盖 OCR、图表、数学推理与视频理解 4 类任务、共 **2.4 万** 条样本，通过数据增强与提示校准将评测方差降低 **40%**。
- 使用 \`vLLM\` 与张量并行优化 13B 模型推理服务，首 Token 时延降低 **35%**，单卡吞吐提升 **1.9 倍**。

## 论文与开源

- **ViCA: Visual-Centric Alignment for Compact VLMs** — CVPR 2026 一作，提出视觉中心对齐与难负样本采样方法，4 个多模态基准平均提升 **2.8** 分。
- **ChartThinker: Structured Reasoning for Chart QA** — NeurIPS 2025 共同一作，设计结构感知视觉 Token 压缩，推理成本下降 **45%**，ChartQA 准确率达到 **86.2%**。
- **OpenVLM-Lite** — 轻量视觉语言模型训练与评测套件，icon:github GitHub **1.8k Star**；支持 6 种主流 VLM 架构与单卡 LoRA 微调，已被 20+ 高校实验室采用。

## 项目经历

::: start
**多模态文档问答 Agent**
:::
**项目负责人**
:::
**2025.03 - 2025.08**
::: end

- 结合版面检测、OCR 与 VLM 构建 3 万页中文合同与财报问答系统，表格抽取 F1 达到 **91.3%**，人工复核工作量减少 **55%**。
- 设计置信度路由与引用回溯机制，将低置信问题自动转交人工，线上错误回答率控制在 **2.1%** 以下。

## 教育背景

::: start
icon:graduation-cap **复旦大学**
:::
**计算机科学与技术（硕士）**
:::
**GPA 3.90 / 4.0 · 研究方向：多模态大模型**
:::
**2024.09 - 2027.06**
::: end

::: start
icon:graduation-cap **南京大学** \`985\` \`C9\`
:::
**人工智能（本科）**
:::
**GPA 3.85 / 4.0（前 6%）**
:::
**2020.09 - 2024.06**
::: end

- **荣誉**：国家奖学金（2022）、复旦大学研究生一等奖学金（2025）、中国大学生计算机设计大赛国家一等奖（2022）。

## 专业技能

- **深度学习**：\`PyTorch\` \`Transformers\` \`DeepSpeed\` \`vLLM\` \`LoRA\` \`RLHF\` \`DPO\`
- **多模态**：\`CLIP\` \`SigLIP\` \`LLaVA\` \`Qwen-VL\` \`OCR\` \`Diffusion\`
- **工程工具**：\`Python\` \`CUDA\` \`Linux\` \`Docker\` \`Hugging Face\` \`LaTeX\` \`Git\`
`;

export const AI_FULLSTACK_RESUME_MARKDOWN = `---
schemaVersion: 1
template: banner-modern
style:
  themeColor: "#2563eb"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 12.5
  lineHeight: 1.45
  marginX: 13
  marginY: 11
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 林知夏

### AI 应用全栈工程师 · 2026 届本科

icon:phone 137-0000-0000 | icon:mail linzhixia@example.com | icon:map-pin 上海 | icon:github [github.com/linzhixia](https://github.com/linzhixia)

## !c[个人](#2563eb)概述

- 3 年 AI 原生应用开发经验，主导 2 款 0 到 1 上线的 AI 产品，覆盖前端交互、流式接口、RAG 检索与效果评估。
- 使用 \`React\`、\`TypeScript\`、\`Next.js\`、\`Python\`、\`FastAPI\`，兼顾模型延迟、Token 成本与体验。

## 实习经历

::: start
icon:bytedance **字节跳动**
:::
**飞书 AI 应用团队**
:::
**AI 全栈开发实习生**
:::
**2026.03 - 2026.09**
::: end

- 使用 \`Next.js\` \`TypeScript\` 开发 AI 知识助手，设计流式渲染与乐观更新，首屏交互 **1.1s**，崩溃率 **0.15%**。
- 基于 \`FastAPI\` \`SSE\` 构建流式编排接口，支持断线续传、状态回传与限流，单实例 **800** 并发，P95 首字 **680ms**。
- 接入混合检索与重排序，设计 RAG 引用面板与反馈闭环，引用可追溯率 **96%**，用户采纳率提升 **27%**。

::: start
icon:xiaomi **小米**
:::
**智能研发平台组**
:::
**前端开发实习生**
:::
**2025.07 - 2025.12**
::: end

- 负责低代码 AI 搭建器画布与物料，使用 \`React\` \`Vite\` \`Zustand\` 实现拖拽、重做与预览，搭建耗时降低 **45%**。
- 开发多模型配置与 Prompt 调试面板，支持版本对比、Token 统计与批量评测，实验配置时间从 1 小时降至 **10 分钟**。

## 代表项目

::: start
icon:nextdotjs **InsightDocs**
:::
**团队文档 AI 问答平台 · 全栈负责人**
:::
**已上线 · 1.2 万月活**
:::
**2024.09 - 至今**
::: end

- 使用 \`Next.js\` \`Tailwind CSS\` \`FastAPI\` \`PostgreSQL\` 构建多租户文档库，支持 PDF / 网页导入、增量索引与权限过滤，索引速度 **120 页/分钟**。
- 实现 \`SSE\` 流式回答、引用高亮与增量 Markdown 渲染，首字等待从 3.2s 降至 **0.9s**，次日留存提升 **18%**。

::: start
icon:react **PromptLab**
:::
**AI 应用评测与运营台 · 作者**
:::
**已上线 · 开源 940 Star**
:::
**2024.03 - 至今**
::: end

- 基于 \`React\` \`TypeScript\` \`Node.js\` 实现数据集管理、A / B 实验与可视化评测，支持 5 种模型供应商与自定义指标，累计处理 **30 万** 条推理记录。
- 引入任务队列与结果缓存，评测成本下降 **38%**，单次 1,000 条评测耗时由 25 分钟缩短至 **8 分钟**。

## 教育背景

::: start
icon:graduation-cap **同济大学** \`985\` \`双一流\`
:::
**软件工程（本科）**
:::
**GPA 3.82 / 4.0（前 7%）**
:::
**2022.09 - 2026.06**
::: end

- **荣誉**：国家奖学金（2024）、上海市优秀毕业生（2026）、中国大学生计算机设计大赛国家一等奖（2024）、ACM 金奖。

## 技术栈

- **前端**：\`React\` \`TypeScript\` \`Next.js\` \`Vite\` \`Tailwind CSS\` \`Zustand\` \`TanStack Query\`
- **后端与 AI**：\`Python\` \`FastAPI\` \`Node.js\` \`SSE\` \`WebSocket\` \`LangChain\` \`RAG\` \`MCP\`
- **数据与交付**：\`PostgreSQL\` \`Redis\` \`Docker\` \`GitHub Actions\` \`Playwright\` \`OpenTelemetry\`

## 开源与影响

- 开源项目累计 **1.4k Star**，AI 全栈文章 24 篇（单篇最高 **8.6 万** 阅读）；icon:github 维护 3 个 AI 应用模板 | icon:juejin 专栏作者
`;

export const BACKEND_JAVA_GO_RESUME_MARKDOWN = `---
schemaVersion: 1
template: classic-cn
style:
  themeColor: "#1e3a5f"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 12.5
  lineHeight: 1.55
  marginX: 13
  marginY: 12
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 周予安

**后端开发工程师（Java / Go）** | 3 年高并发系统研发经验

icon:phone 138-0000-0000 | icon:mail zhouyuan@example.com | icon:map-pin 杭州 | icon:github [github.com/zhouyuan-dev](https://github.com/zhouyuan-dev)

## !c[个人](#1e3a5f)概述

- 3 年后端研发经验，聚焦高并发交易、分布式存储与稳定性治理；主导核心链路重构，将 P99 时延压缩 **65%**，支撑峰值 **12 万 QPS**。
- 熟悉 \`Java\` \`Go\` 双栈与云原生部署，具备从容量评估、压测、灰度发布到故障复盘的完整实战经验。

## 实习经历

::: start
icon:alibabacloud **阿里云**
:::
**交易与履约平台部**
:::
**后端开发实习生**
:::
**2026.03 - 2026.09**
::: end

- 主导订单履约核心链路重构，使用 \`Go\` \`gRPC\` 拆分库存锁定与履约编排服务，核心接口 P99 时延由 **420ms** 降至 **95ms**，峰值吞吐提升至 **12 万 QPS**。
- 设计基于 \`Redis\` Lua 的幂等与库存预扣方案，配合 \`PostgreSQL\` 分库分表与异步对账，超卖率降至 **0.001%**，大促期间零 P0 故障。
- 建设 \`Kubernetes\` 弹性扩缩容与全链路压测体系，资源利用率提升 **34%**，年度服务器成本下降 **23%**。

::: start
icon:bytedance **字节跳动**
:::
**电商中台**
:::
**后端开发实习生**
:::
**2025.07 - 2025.12**
::: end

- 参与商品与库存服务开发，使用 \`Java\` \`Spring Boot\` \`Kafka\` 实现库存变更事件流，支撑日均 **3 亿** 次请求，消息积压恢复时间缩短至 **3 分钟**。
- 优化热点商品缓存击穿与雪崩防护，引入本地缓存、分布式锁与单飞机制，缓存命中率由 **91%** 提升至 **98.6%**，数据库负载下降 **37%**。
- 补充自动化回归与混沌演练用例 **120+**，发布回滚率下降 **52%**，核心接口可用性提升至 **99.99%**。

## 核心项目

::: start
**分布式订单履约引擎**
:::
**核心开发**
:::
**2025.09 - 2026.04**
::: end

- 基于状态机与事件驱动架构设计订单流转，使用 \`Go\` \`gRPC\` \`Kafka\` 实现跨服务最终一致性，异常订单自动补偿成功率达到 **99.7%**。
- 引入 \`Redis\` 分布式锁与分段批量写入，将日终对账耗时从 45 分钟缩短至 **12 分钟**；全链路压测峰值达到 **18 万 QPS**。
- 建设 \`Prometheus\` 指标看板与链路追踪，故障平均定位时间由 25 分钟降至 **6 分钟**，年度 P1 故障数量下降 **60%**。

## 教育背景

::: start
icon:graduation-cap **华中科技大学** \`985\` \`双一流\`
:::
**软件工程（硕士）**
:::
**GPA 3.80 / 4.0**
:::
**2023.09 - 2026.06**
::: end

::: start
**武汉大学** \`985\` \`双一流\`
:::
**软件工程（本科）**
:::
**GPA 3.78 / 4.0（前 8%）**
:::
**2019.09 - 2023.06**
::: end

## 专业技能

- **语言与框架**：\`Java\` \`Go\` \`Spring Boot\` \`Netty\` \`gRPC\` \`MyBatis\`
- **数据与中间件**：\`PostgreSQL\` \`MySQL\` \`Redis\` \`Kafka\` \`Elasticsearch\` \`MongoDB\`
- **云原生与工程**：\`Docker\` \`Kubernetes\` \`Linux\` \`Prometheus\` \`Git\` \`Jenkins\`

## 荣誉奖项

- 国家奖学金（2023）、华中科技大学优秀研究生（2025）
- 全国大学生服务外包创新创业大赛一等奖（2022）、ACM-ICPC 区域赛银牌（2021）
- 阿里云代码大赛优胜奖（2025）、校内开源社区核心贡献者
`;

export const FRONTEND_MOBILE_RESUME_MARKDOWN = `---
schemaVersion: 1
template: banner-modern
style:
  themeColor: "#0f766e"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 12.5
  lineHeight: 1.45
  marginX: 13
  marginY: 11
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 顾星河

### 前端 / 移动端开发工程师 · 2026 届本科

icon:phone 136-0000-0000 | icon:mail guxinghe@example.com | icon:map-pin 深圳 | icon:github [github.com/guxinghe](https://github.com/guxinghe)

## !c[个人](#0f766e)概述

- 3 年前端与跨端开发经验，主导 2 个百万级 DAU 产品性能优化，LCP 从 **3.8s** 降至 **1.6s**，INP 降低 **42%**。
- 熟悉组件库、设计系统与工程化建设，能够在 \`React\` / \`Vue\` 双栈和移动端 WebView 场景中独立完成架构设计与交付。

## 实习经历

::: start
icon:bytedance **字节跳动**
:::
**抖音前端架构组**
:::
**前端开发实习生**
:::
**2026.03 - 2026.09**
::: end

- 负责创作者中心性能治理，基于 \`React\` \`TypeScript\` \`Vite\` 拆分路由与首屏依赖，LCP 从 3.8s 降至 **1.6s**，CLS 稳定在 **0.03** 以下。
- 建设组件按需加载与图片自适应方案，首屏 JS 体积减少 **46%**，弱网环境可交互时间提升 **38%**。
- 搭建 \`Core Web Vitals\` 埋点看板，覆盖 12 个业务页面，性能回归平均发现时间从 2 天缩短至 **30 分钟**。

::: start
icon:xiaomi **小米**
:::
**互联网移动端团队**
:::
**前端开发实习生**
:::
**2025.07 - 2025.12**
::: end

- 参与跨端活动页框架开发，使用 \`Vue\` \`TypeScript\` \`Vite\` 封装配置化组件与埋点 SDK，活动页交付周期从 5 天缩短至 **1.5 天**。
- 实现 WebView 预加载、离线包与降级策略，页面秒开率由 **72%** 提升至 **91%**，移动端崩溃率下降 **58%**。

## 设计系统与项目

::: start
icon:react **Nova Design System**
:::
**跨端组件库 · 核心维护者**
:::
**9 条业务线 · 120+ 页面**
:::
**2024.06 - 至今**
::: end

- 使用 \`React\` \`TypeScript\` \`Tailwind CSS\` 搭建 48 个基础组件与主题 Token，支持暗色模式与无障碍规范，服务 **9** 条业务线、**120+** 页面。
- 建设 Storybook 文档与视觉回归测试，组件复用率提升 **65%**，重复开发工时每月节省 **160 小时**。

::: start
icon:vuedotjs **FlowBoard**
:::
**协作白板 Web 应用 · 独立开发**
:::
**已上线 · 3.2 万月活**
:::
**2025.01 - 2025.06**
::: end

- 基于 \`Canvas\` \`React\` \`WebSocket\` 实现多人光标、节点拖拽与增量同步，支持 50 人同时协作，操作同步延迟低于 **80ms**。
- 通过虚拟化渲染与离屏缓存将千节点画布帧率稳定在 **58 FPS**，内存占用下降 **34%**。

## 教育背景

::: start
icon:graduation-cap **中山大学** \`985\` \`双一流\`
:::
**软件工程（本科）**
:::
**GPA 3.85 / 4.0（前 5%）**
:::
**2022.09 - 2026.06**
::: end

- **荣誉**：国家奖学金（2024）、中国大学生前端开发大赛一等奖（2024）、校级优秀毕业生（2026）。

## 技术栈

- **Web**：\`TypeScript\` \`React\` \`Vue\` \`Vite\` \`Next.js\` \`Tailwind CSS\` \`Zustand\`
- **移动与跨端**：\`React Native\` \`WebView\` \`PWA\` \`离线包\` \`小程序\` \`Flutter\`
- **工程化**：\`Webpack\` \`Rollup\` \`Vitest\` \`Playwright\` \`Lighthouse\` \`GitHub Actions\`

## 荣誉与社区

- icon:juejin 掘金前端专栏作者，累计阅读 **45 万** | icon:github 开源项目 **1.2k Star**
`;

export const SENIOR_ARCHITECT_RESUME_MARKDOWN = `---
schemaVersion: 1
template: sidebar-two-col
style:
  themeColor: "#0f766e"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 13
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 12
  justify: true
  targetPages: 1
---

# 陈景行

**资深技术专家 / 平台架构师** · 8 年研发与架构经验

icon:phone 137-0000-0000 | icon:mail chenjx@example.com | icon:map-pin 上海 | icon:github [github.com/chenjingxing](https://github.com/chenjingxing)

## !c[个人](#0f766e)概述

- 8 年云原生与平台架构经验，曾任 15 人研发团队技术负责人，主导多地域高可用、统一控制面与成本治理体系建设。
- 核心系统可用性达到 **99.995%**，年度基础设施成本下降 **31%**，关键项目按期交付率提升至 **96%**。

## 工作经历

::: start
icon:alibabacloud **阿里云**
:::
**云原生平台部**
:::
**技术专家 / 架构师**
:::
**2022.04 - 至今**
::: end

- 主导多租户控制面架构升级，使用 \`Go\` \`Kubernetes\` \`gRPC\` 设计多地域多活与单元化调度方案，跨地域容灾切换时间由 30 分钟缩短至 **90 秒**。
- 建立统一可观测性与容量治理平台，覆盖 **1,200+** 微服务与 **18 万** 容器实例，P1 故障平均恢复时间下降 **62%**。
- 推动计算资源弹性与混部调度，集群平均利用率从 38% 提升至 **67%**，年度云资源成本节省 **2,400 万元**。
- 带领 15 人团队制定技术演进路线与评审机制，培养 4 名核心骨干，需求平均交付周期缩短 **45%**。

::: start
icon:huawei **华为**
:::
**云计算产品线**
:::
**高级后端工程师**
:::
**2018.07 - 2022.03**
::: end

- 负责云管理控制台与计费平台，使用 \`Java\` \`PostgreSQL\` \`Redis\` 完成微服务化改造，支撑 **500+** 企业客户稳定运行。
- 设计灰度发布、配置中心与熔断降级体系，线上配置类事故下降 **78%**，版本发布频率提升 **3 倍**。
- 主导计费链路性能优化，峰值对账耗时从 6 小时降至 **1.5 小时**，数据准确率达到 **99.999%**。

## 架构项目

::: start
**多地域高可用交易平台**
:::
**首席架构师**
:::
**2023.05 - 2024.10**
::: end

- 设计同城双活 + 异地多活架构，基于 \`Kubernetes\` \`Redis\` \`PostgreSQL\` 实现流量单元路由与数据双向同步，RTO 控制在 **60 秒**、RPO 接近 **0**。
- 引入混沌工程与全链路压测，发现并修复 **37** 个隐藏单点，大促峰值支撑 **25 万 QPS**，连续两年零重大故障。

::: start
**统一研发效能平台**
:::
**平台负责人**
:::
**2022.08 - 2023.04**
::: end

- 整合 CI/CD、制品库与环境编排，基于 \`Docker\` \`Kubernetes\` \`GitLab\` 构建自助发布流水线，发布耗时下降 **70%**。
- 建立 DORA 指标与质量门禁，变更失败率由 18% 降至 **6.2%**，覆盖 **320** 个研发团队。
- 建立研发度量与资源成本看板，识别 46 个低效资源池，年度额外节省 **900 万元**。

## 技术与管理

- **架构能力**：分布式一致性、多地域容灾、云原生调度、高并发性能调优、成本治理
- **技术栈**：\`Go\` \`Java\` \`Kubernetes\` \`Docker\` \`gRPC\` \`PostgreSQL\` \`Redis\` \`Linux\`
- **团队管理**：OKR 拆解、技术评审、人才梯队建设、跨部门协同与架构治理

## 教育背景

::: start
icon:graduation-cap **武汉大学** \`985\` \`双一流\`
:::
**计算机科学与技术（本科）**
:::
**GPA 3.80 / 4.0**
:::
**2014.09 - 2018.06**
::: end

## 荣誉与分享

- 阿里云年度技术突破奖（2024）、华为云计算金牌团队奖（2021）
- icon:github 架构博客与开源工具累计 **2.6k Star** | icon:zhihu 技术专栏阅读 **180 万**
`;

export const AI_PRODUCT_MANAGER_RESUME_MARKDOWN = `---
schemaVersion: 1
template: sidebar-two-col
style:
  themeColor: "#6d28d9"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 13
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 12
  justify: true
  targetPages: 1
---

# 许知微

**高级产品经理 / AI 产品** · 7 年 B 端与 C 端产品经验

icon:phone 139-0000-0000 | icon:mail xuzhiwei@example.com | icon:map-pin 上海 | icon:globe [xuzhiwei.pm](https://xuzhiwei.pm)

## !c[个人](#6d28d9)概述

- 7 年产品经验，主导 3 款 AI 与 B 端产品从 0 到 1，覆盖需求洞察、工作流设计、商业化定价与增长实验。
- 核心产品上线 6 个月付费转化率提升 **38%**，年度续费率达到 **86%**，NPS 从 31 提升至 **58**。

## 工作经历

::: start
icon:alibabacloud **阿里云**
:::
**智能应用产品部**
:::
**高级产品经理**
:::
**2023.02 - 至今**
::: end

- 从 0 到 1 打造企业级 AI 知识工作流产品，定义文档解析、智能检索、审批自动化与权限边界，上线 6 个月签约 **120** 家企业客户，ARR 突破 **1,800 万元**。
- 设计按席位 + 调用量的混合计费模型与试用转化漏斗，试用转付费率由 12% 提升至 **27%**，客单价提升 **35%**。
- 建立 AI 效果评估与用户反馈闭环，围绕采纳率、任务完成率与 NPS 持续迭代，核心场景周活留存提升 **24%**，NPS 达到 **56**。
- 建立模型效果、内容安全与调用成本周度评审机制，推动 3 个低效场景下线，推理成本下降 **28%**。

::: start
icon:xiaomi **小米**
:::
**互联网商业产品部**
:::
**产品经理**
:::
**2019.07 - 2023.01**
::: end

- 负责会员权益与增长平台，设计分层权益、续费提醒与跨端触达策略，付费会员突破 **260 万**，次月留存提升 **14%**，年 GMV 增长 **2.3 亿元**。
- 主导 A / B 实验平台与增长看板建设，统一 20+ 核心指标口径，实验周期缩短 **40%**，带动核心转化率提升 **18%**。
- 搭建会员分层运营与召回模型，联合算法团队落地 6 套触达策略，召回率提升 **21%**，退款率下降 **8%**。

## 代表项目

::: start
icon:sparkles **AI 合同审阅工作台**
:::
**0 到 1 产品负责人**
:::
**2024.03 - 2025.06**
::: end

- 深入访谈 **60+** 法务与采购用户，拆解合同抽取、风险识别、条款比对与人工复核流程，将单份合同审阅时长从 45 分钟压缩至 **9 分钟**。
- 与算法团队共建风险标签体系与置信度分级，关键条款召回率达到 **94%**，误报率下降 **31%**，产品续费率提升至 **88%**。
- 主导需求评审、灰度上线与销售培训，90 天内完成 20 家标杆客户交付，首年续约意向达到 **92%**。

::: start
icon:rocket **消费者 AI 导购助手**
:::
**增长负责人**
:::
**2023.06 - 2024.02**
::: end

- 设计多轮需求澄清、商品对比与优惠计算流程，结合个性化推荐与站内触达，导购会话转化率提升 **22%**，带动 GMV 增长 **1.1 亿元**。
- 搭建商家侧效果看板与自动化投放工具，将活动配置时间从 2 天缩短至 **2 小时**，商家续投率提升 **19%**。

## 产品方法

- **用户与增长**：用户访谈、JTBD、指标体系、A / B 实验、增长漏斗、留存召回
- **AI 产品**：Prompt 评估、RAG 工作流、人机协同、效果归因、成本与延迟权衡
- **工具与协作**：\`SQL\` \`Figma\` \`神策\` \`Jira\` \`Axure\` \`Notion\`

## 教育背景

::: start
icon:graduation-cap **上海交通大学** \`985\` \`双一流\`
:::
**工商管理（本科）**
:::
**GPA 3.70 / 4.0**
:::
**2015.09 - 2019.06**
::: end

## 荣誉与分享

- 阿里云年度优秀产品经理（2024）、小米年度增长突破奖（2022）
- icon:zhihu 产品专栏作者，累计阅读 **120 万** | icon:juejin AI 产品拆解文章 30+ 篇
`;

export const CS_GRAD_INTERVIEW_RESUME_MARKDOWN = `---
schemaVersion: 1
template: academic-cn
style:
  themeColor: "#8b1e24"
  textColor: "#1f2328"
  fontFamily: "'Songti SC', 'Noto Serif SC', 'STSong', serif"
  fontSize: 12
  lineHeight: 1.55
  marginX: 13
  marginY: 12
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 林清和

**报考方向：计算机科学与技术 · 人工智能（学硕）** | !c[初试总分 412 · 专业第 3](#8b1e24)

icon:phone 136-0000-0000 | icon:mail linqinghe@example.com | icon:map-pin 杭州 | icon:github [github.com/linqinghe](https://github.com/linqinghe)

## !c[教育](#8b1e24)背景

::: start
icon:graduation-cap **浙江大学** \`985\` \`双一流\`
:::
**计算机科学与技术（本科）**
:::
**GPA 3.86 / 4.0（前 6%）**
:::
**2022.09 - 2026.06**
::: end

- **主修课程**：数据结构与算法、操作系统、计算机网络、计算机组成原理、机器学习（均 **92+**）；CET-6 **618**，完成 40+ 篇顶会论文精读与复现。

## !c[考研](#8b1e24)初试成绩

| 科目 | 政治 | 英语（一） | 数学（一） | 408 | 总分 | 排名 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 初试成绩 | 78 | 84 | 132 | 118 | 412 | 专业第 3 |
| 满分 | 100 | 100 | 150 | 150 | 500 | 前 5% |

备考期间形成系统化知识图谱，408 主观题得分率 **82%**；复试重点准备多智能体系统与可信检索增强生成方向。

## 科研经历

::: start
icon:graduation-cap **浙江大学智能计算实验室**
:::
**本科生科研助理**
:::
**2024.09 - 2026.03**
::: end

- 参与国家自然科学基金青年项目"可信检索增强生成"，负责多跳问题分解与证据一致性校验，3 个学术问答数据集事实准确率提升 **12.4%**，引用错误率下降 **31%**。
- 设计基于 \`LangGraph\` 的多智能体辩论流程，使用 \`Python\` \`PyTorch\` 完成 4 组消融实验；置信度路由使低置信问题拒答准确率达到 **88%**，推理成本下降 **23%**。
- 搭建可复现实验脚本与数据清洗流水线，整理 **2.6 万** 条带引用标注的中文问答样本，被实验室 3 个后续课题复用。

::: start
**清华大学计算机系 · 暑期科研**
:::
**线上科研实习生**
:::
**2025.06 - 2025.08**
::: end

- 复现稀疏注意力与 KV Cache 压缩方案，长文本问答吞吐提升 **1.7 倍**，显存占用降低 **28%**，完成技术报告 1 份。

## 论文与专利

- **Citation-Aware RAG for Academic QA** — 第一作者，会议论文（在投，2026），提出引用感知检索与证据重排序，相对基线提升 **12.4%**。
- **基于多智能体辩论的代码审查方法** — 发明专利（实质审查），第二发明人，负责架构与实验验证，缺陷召回率提升 **19.6%**。
- **AgentEval** — 开源评测工具，核心维护者（icon:github **320 Star**），支持 6 类 Agent 失败模式归因，被 12 个高校课题组使用。

## 竞赛荣誉

- **全国大学生数学建模竞赛** !bg[国家一等奖](#f7e7e8)（2024）、中国大学生计算机设计大赛国家二等奖（2023）、蓝桥杯省一等奖（2024）。
- 国家奖学金（2024）、浙江大学一等奖学金（2023、2025）、校优秀学生干部。

## 研究计划

- **研一 · 打基础**：学习高级机器学习、分布式系统，复现 3 - 5 篇 RAG / 多智能体论文，完成问题定义与基线系统。
- **研二 · 做突破**：围绕"可验证的多模态 RAG"完成数据构建、方法设计与大规模实验，力争投稿 CCF-A 论文 1 篇并开源评测基准。
- **研三 · 成体系**：扩展真实场景验证与工程落地，完成学位论文与开源系统，形成可复现、可审计的学术问答技术体系。

## 实践技能

- **编程语言**：\`Python\` \`C++\` \`Java\` \`SQL\` \`Bash\`
- **科研工具**：\`PyTorch\` \`Transformers\` \`LangChain\` \`Git\` \`LaTeX\` \`Linux\`
- **技术社区**：icon:github github.com/linqinghe | icon:csdn blog.csdn.net/linqinghe
`;

export const BANK_MT_FINANCE_RESUME_MARKDOWN = `---
schemaVersion: 1
template: classic-cn
style:
  themeColor: "#1e3a5f"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 12.5
  lineHeight: 1.55
  marginX: 13
  marginY: 12
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 沈嘉宁

**银行管培生 / 金融风控** · 金融学硕士（2026 届）

icon:phone 135-0000-0000 | icon:mail shenjianing@example.com | icon:map-pin 上海 | icon:graduation-cap 复旦大学

## !c[个人](#1e3a5f)概述

- 复旦大学金融学硕士，具备商业银行风险管理部与头部券商研究所两段实习经历，熟悉对公信贷、零售风控与资产配置研究。
- 熟练使用 \`Python\` \`SQL\` 构建信用风险评分卡与压力测试模型，CFA 一级通过、CPA《会计》《经济法》已通过。

## 实习经历

::: start
icon:building **招商银行**
:::
**上海分行 · 风险管理部**
:::
**风险管理实习生**
:::
**2026.03 - 2026.09**
::: end

- 参与小微企业信用评分卡迭代，使用 \`Python\` \`SQL\` 清洗 **18 万** 条工商、税务与流水数据，构建 42 个特征变量，模型 KS 由 0.41 提升至 **0.49**。
- 设计贷后预警规则与分层处置策略，覆盖 **6,500** 户存量客户，高风险客户识别提前期增加 **23 天**，人工尽调工作量下降 **30%**。
- 使用 Excel 与 VBA 搭建月度资产质量监测看板，将 12 项指标汇总时间从 2 天缩短至 **2 小时**，数据差错率下降 **75%**。

::: start
icon:briefcase **中信证券**
:::
**研究部 · 金融工程组**
:::
**行业研究实习生**
:::
**2025.07 - 2025.12**
::: end

- 协助撰写银行与保险行业深度报告 **8** 篇，搭建盈利预测与敏感性分析模型，覆盖 14 家上市金融机构。
- 使用 \`SQL\` \`Python\` 与 Wind 回测低波动与股息率策略，组合年化收益较基准提升 **4.2 个百分点**，最大回撤下降 **3.1 个百分点**。
- 整理 2019 - 2025 年商业银行不良率与拨备覆盖率面板数据，完成专题图表 **30+** 张，被团队季度策略报告采用。

## 项目与研究

::: start
**个人信贷违约预测模型**
:::
**硕士毕业论文 · 项目负责人**
:::
**2025.09 - 2026.05**
::: end

- 使用 \`Python\` \`Scikit-learn\` \`XGBoost\` 处理 **25 万** 条脱敏信贷样本，通过 WOE 分箱、IV 筛选与类别平衡将 AUC 提升至 **0.81**。
- 引入 SHAP 可解释性分析，识别收入稳定性、负债收入比与历史逾期为核心风险因子，形成可落地的审批建议清单。

::: start
**商业银行利率风险压力测试**
:::
**课程项目 · 组长**
:::
**2025.03 - 2025.06**
::: end

- 基于利率期限结构构建缺口分析与情景模拟模型，覆盖基准、上行 100bp、下行 50bp 三种情景，测算净利息收入波动区间。
- 输出 20 页压力测试报告与流动性风险应对方案，课程项目获评 **A（前 5%）**。

## 教育背景

::: start
icon:graduation-cap **复旦大学** \`985\` \`双一流\`
:::
**金融学（硕士）**
:::
**GPA 3.82 / 4.0（前 10%）**
:::
**2024.09 - 2026.06**
::: end

::: start
**上海财经大学** \`211\` \`双一流\`
:::
**金融学（本科）**
:::
**GPA 3.75 / 4.0**
:::
**2020.09 - 2024.06**
::: end

## 专业能力

- **金融与风控**：信用评分卡、PD / LGD / EAD、压力测试、资产质量分析、财务建模、行业研究
- **工具与技术**：\`Python\` \`SQL\` \`Excel\` \`VBA\` \`Scikit-learn\` \`XGBoost\` \`Wind\` \`Bloomberg\`
- **证书与语言**：CFA 一级通过（2025）、CPA《会计》《经济法》通过、证券从业资格、基金从业资格；CET-6 **610**

## 荣誉与校园经历

- 国家奖学金（2023）、复旦大学研究生一等奖学金（2025）
- 全国大学生金融科技创新大赛二等奖（2024）、中国工商银行杯金融建模大赛华东赛区一等奖（2023）
- 校辩论队队长，组织 12 场校级赛事；金融分析协会核心成员，主讲估值建模分享 6 场。
`;

export const SYSTEMS_DARK_GEEK_RESUME_MARKDOWN = `---
schemaVersion: 1
template: dark-geek
style:
  themeColor: "#38bdf8"
  textColor: "#e6edf3"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', system-ui, sans-serif"
  fontSize: 12.5
  lineHeight: 1.48
  marginX: 13
  marginY: 11
  sectionGap: 8
  justify: true
  targetPages: 1
---

# 陆沉舟

### 开源维护者 · 系统底层与安全工程师

icon:terminal 8 年系统研发 | icon:github [github.com/luchenzhou](https://github.com/luchenzhou) | icon:mail luchenzhou@example.com | icon:map-pin 北京

## !c[个人](#38bdf8)简介

- 专注操作系统、网络数据面、容器运行时与云原生安全，维护 \`Rust\` / \`C++\` / \`Linux\` / \`eBPF\` 开源基础设施。
- 累计提交 **1,300+** commits，开源项目 GitHub 合计 **6.8k Star**；向 Linux、containerd 报告 **3** 个 CVE，熟悉从性能剖析到漏洞修复全流程。

## 工作经历

::: start
icon:bytedance **字节跳动**
:::
**基础架构部**
:::
**高级系统工程师**
:::
**2022.03 - 至今**
::: end

- 维护千万级 QPS 边缘网关，基于 \`Rust\` \`eBPF\` \`XDP\` 重写转发与限流，P99 延迟下降 **34%**，单核吞吐提升 **2.1 倍**。
- 设计零拷贝转发与无锁连接池，网关内存占用较旧实现下降 **41%**，在 2025 年大促峰值 **80 万 QPS** 下保持零丢包。
- 建设容器运行时安全策略引擎，使用 \`C++\` \`eBPF\` 拦截异常系统调用，覆盖 **200+** 内部服务，高危逃逸尝试拦截率 **99.6%**。
- 推动内存安全规范与模糊测试落地，核心组件高危缺陷数量下降 **68%**，新增 CVE 响应时间缩短至 **6 小时**。

::: start
icon:alibabacloud **阿里云**
:::
**容器安全团队**
:::
**安全工程师**
:::
**2018.07 - 2022.02**
::: end

- 负责镜像漏洞扫描与运行时防护，使用 \`Go\` \`Kubernetes\` 开发策略引擎，支持 120+ 检测规则，规则命中准确率提升至 **96%**。
- 优化容器镜像层解析与增量扫描，平均扫描耗时从 18 秒降至 **3.2 秒**，覆盖日均 **4 万** 次构建。
- 参与容器逃逸漏洞应急响应，完成 **2** 个 CVE 的分析、复现与修复方案验证，推动上游发布安全补丁。

## 开源项目

::: start
icon:rust **tiny-proxy**
:::
**Rust 高性能反向代理 · 作者**
:::
**GitHub 3.4k Star**
:::
**2023 - 至今**
::: end

- 支持 \`HTTP/2\` \`gRPC\` \`mTLS\` 与零停机热更新，单核 HTTP 吞吐达到 **18 万 RPS**，P99 延迟 **0.42ms**。
- 使用 \`io_uring\` 与无锁队列优化事件循环，相比基线实现 CPU 占用下降 **37%**，被 40+ 团队用于边缘接入与本地开发。

::: start
icon:github **sec-audit**
:::
**Go 配置安全审计工具 · 维护者**
:::
**GitHub 2.1k Star**
:::
**2021 - 至今**
::: end

- 为 \`Kubernetes\` \`Docker\` \`Linux\` 提供 120+ 基线检查规则，输出 SARIF 报告并集成 CI 流水线，日均扫描 **8,000+** 仓库。
- 设计并发规则引擎与差分基线模式，将大型集群审计时间从 12 分钟缩短至 **75 秒**，修复社区反馈 **54** 项。

::: start
icon:linux **mini-kernel-lab**
:::
**C++ / Rust 教学操作系统实验 · 作者**
:::
**GitHub 1.3k Star**
:::
**2020 - 至今**
::: end

- 实现虚拟内存、进程调度、页缓存与用户态文件系统，提供 24 个可验证实验与自动化评测脚本，被 12 所高校课程采用。

## 技术栈

- **语言**：\`Rust\` \`C++\` \`C\` \`Go\` \`Python\` \`Bash\`
- **系统与网络**：\`Linux\` \`eBPF\` \`XDP\` \`io_uring\` \`TCP/IP\` \`gRPC\` 性能剖析
- **云原生与安全**：\`Kubernetes\` \`Docker\` \`containerd\` 零信任、漏洞分析、模糊测试

## 教育背景

::: start
icon:graduation-cap **哈尔滨工业大学** \`985\` \`双一流\`
:::
**信息安全（本科）**
:::
**GPA 3.80 / 4.0**
:::
**2014.09 - 2018.06**
::: end

## 演讲与荣誉

- Linux 基金会 eBPF 峰会演讲（2024）、阿里云年度安全贡献奖（2021）
- **3** 个 CVE 官方致谢 | icon:github 开源主页 **6.8k Star** | icon:zhihu 系统底层专栏阅读 **260 万**
`;

export const RESUME_TEMPLATES: ResumeTemplateMeta[] = [
  {
    id: 'agent-dev',
    name: 'Agent 开发工程师',
    roleTitle: 'Agent 开发工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    description:
      '面向 Agent 平台、工具调用与评测方向的高密度技术简历，突出 LangGraph、MCP、RAG 与复杂任务编排实战。',
    tags: ['ai', 'agent', 'mcp', 'rag', 'langgraph', 'campus'],
    skinId: 'agent-engineer',
    themeColor: '#c8433d',
    markdown: AGENT_DEV_RESUME_MARKDOWN,
  },
  {
    id: 'multimodal-llm',
    name: '多模态大模型算法工程师',
    roleTitle: '多模态大模型算法工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    description:
      '面向多模态大模型、视觉语言理解与生成方向的算法简历，突出顶会论文、开源 VLM 项目与训练推理指标。',
    tags: ['ai', 'multimodal', 'vlm', 'llm', 'research', 'pytorch'],
    skinId: 'agent-engineer',
    themeColor: '#2563eb',
    markdown: MULTIMODAL_LLM_RESUME_MARKDOWN,
  },
  {
    id: 'ai-fullstack',
    name: 'AI 应用全栈工程师',
    roleTitle: 'AI 应用全栈工程师',
    category: 'ai-agent',
    categoryLabel: 'AI / Agent',
    description:
      '面向 AI 原生 Web 应用的全栈简历，覆盖 React、Next.js、FastAPI、流式 SSE 与 RAG 产品交付。',
    tags: ['ai', 'fullstack', 'react', 'nextjs', 'fastapi', 'sse'],
    skinId: 'banner-modern',
    themeColor: '#2563eb',
    markdown: AI_FULLSTACK_RESUME_MARKDOWN,
  },
  {
    id: 'backend-java-go',
    name: '后端开发工程师（Java / Go）',
    roleTitle: '后端开发工程师（Java / Go）',
    category: 'tech',
    categoryLabel: '互联网技术',
    description:
      '面向高并发后端与分布式系统岗位，突出 Java / Go、Redis、PostgreSQL、Kubernetes 与 QPS / P99 指标。',
    tags: ['backend', 'java', 'go', 'distributed', 'high-concurrency', 'campus'],
    skinId: 'classic-cn',
    themeColor: '#1e3a5f',
    markdown: BACKEND_JAVA_GO_RESUME_MARKDOWN,
  },
  {
    id: 'frontend-mobile',
    name: '前端 / 移动端开发工程师',
    roleTitle: '前端 / 移动端开发工程师',
    category: 'tech',
    categoryLabel: '互联网技术',
    description:
      '面向现代 Web 与跨端工程岗位，突出 React / Vue、Vite、Core Web Vitals 优化与设计系统建设。',
    tags: ['frontend', 'mobile', 'react', 'vue', 'vite', 'performance'],
    skinId: 'banner-modern',
    themeColor: '#0f766e',
    markdown: FRONTEND_MOBILE_RESUME_MARKDOWN,
  },
  {
    id: 'senior-architect',
    name: '资深技术专家 / 架构师',
    roleTitle: '资深技术专家 / 架构师',
    category: 'tech',
    categoryLabel: '互联网技术',
    description:
      '面向 6 年以上社招与技术管理岗位，突出平台架构、多地域高可用、团队领导与成本治理成果。',
    tags: ['architect', 'senior', 'platform', 'high-availability', 'management'],
    skinId: 'sidebar-two-col',
    themeColor: '#0f766e',
    markdown: SENIOR_ARCHITECT_RESUME_MARKDOWN,
  },
  {
    id: 'ai-product-manager',
    name: '高级产品经理 / AI 产品',
    roleTitle: '高级产品经理 / AI 产品',
    category: 'product',
    categoryLabel: '产品与运营',
    description:
      '面向 AI 产品与商业化岗位，突出 0 到 1 工作流设计、增长留存、GMV、NPS 与付费转化指标。',
    tags: ['product', 'ai', 'growth', 'monetization', 'b2b', 'b2c'],
    skinId: 'sidebar-two-col',
    themeColor: '#6d28d9',
    markdown: AI_PRODUCT_MANAGER_RESUME_MARKDOWN,
  },
  {
    id: 'cs-grad-interview',
    name: '计算机学硕考研复试简历',
    roleTitle: '计算机学硕考研复试简历',
    category: 'academic',
    categoryLabel: '考研与学术',
    description:
      '面向计算机学硕考研复试，包含初试成绩表、科研经历、论文专利、竞赛荣誉与研究生阶段研究计划。',
    tags: ['academic', 'postgraduate', 'research', 'interview', 'rag'],
    skinId: 'academic-cn',
    themeColor: '#8b1e24',
    markdown: CS_GRAD_INTERVIEW_RESUME_MARKDOWN,
  },
  {
    id: 'bank-mt-finance',
    name: '银行管培生 / 金融风控',
    roleTitle: '银行管培生 / 金融风控',
    category: 'finance',
    categoryLabel: '金融与商科',
    description:
      '面向银行管培生与金融风控岗位，突出商业银行与券商实习、信用风险建模、Python / SQL 与 CFA / CPA 背景。',
    tags: ['finance', 'risk', 'bank', 'credit-modeling', 'cfa', 'cpa'],
    skinId: 'classic-cn',
    themeColor: '#1e3a5f',
    markdown: BANK_MT_FINANCE_RESUME_MARKDOWN,
  },
  {
    id: 'systems-dark-geek',
    name: '开源极客 / 系统底层工程师',
    roleTitle: '开源极客 / 系统底层工程师',
    category: 'geek',
    categoryLabel: '极客与开源',
    description:
      '面向系统底层与安全岗位，突出 Rust / C++、Linux、eBPF、Kubernetes、开源维护与 CVE / 性能基准成果。',
    tags: ['geek', 'systems', 'rust', 'c++', 'ebpf', 'security', 'open-source'],
    skinId: 'dark-geek',
    themeColor: '#38bdf8',
    markdown: SYSTEMS_DARK_GEEK_RESUME_MARKDOWN,
  },
];
