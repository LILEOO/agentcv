import { AGENT_DEV_RESUME_MARKDOWN } from './resume-templates.js';

export const AGENT_ENGINEER_STARTER = AGENT_DEV_RESUME_MARKDOWN;

export const CLASSIC_CN_STARTER = `---
schemaVersion: 1
template: classic-cn
style:
  themeColor: "#1e3a5f"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 13.5
  lineHeight: 1.6
  marginX: 16
  marginY: 14
  sectionGap: 12
  justify: true
  targetPages: 1
---

# 周予安

**高级后端开发工程师** | 8 年互联网研发经验

icon:phone 138-0000-0000 | icon:mail zhouyuan@example.com | icon:github github.com/zhouyuan

## !c[个人](#1e3a5f)简介

- **职业概况**：8 年后端与云原生研发经验，主导高并发交易系统、可观测性与稳定性建设，具备 12 人团队管理经验。
- **求职意向**：高级后端工程师 / 技术负责人（杭州、上海）。

## 工作经历

::: start
icon:alibabacloud **阿里云**
:::
**交易与履约平台部**
:::
**高级后端工程师**
:::
**2022.04 - 至今**
::: end

- 主导订单履约链路重构，核心接口 P99 时延从 **420ms** 降至 **95ms**，大促期间零 P0 故障。
- 设计 \`熔断降级\` \`灰度发布\` \`全链路压测\` 体系，年度可用性提升至 **99.995%**。
- 带领 8 人小组完成服务拆分与容量治理，服务器成本下降 **23%**。

::: start
icon:bytedance **字节跳动**
:::
**电商中台**
:::
**后端开发工程师**
:::
**2018.07 - 2022.03**
::: end

- 负责商品与库存服务，支撑日均 **3 亿** 次请求；引入 \`Redis\` \`Kafka\` 与分库分表方案。
- 建设 CI/CD 与自动化回归流程，发布效率提升 **40%**。

## 教育背景

::: start
**华中科技大学** \`985\` \`双一流\`
:::
**软件工程（硕士）**
:::
**2016.09 - 2018.06**
::: end

## 核心能力

- **语言与框架**：\`Java\` \`Go\` \`Spring Boot\` \`gRPC\` \`Netty\`
- **数据与中间件**：\`MySQL\` \`Redis\` \`Kafka\` \`Elasticsearch\` \`Kubernetes\`
- **工程能力**：高并发架构、性能调优、稳定性治理、技术团队管理

## 荣誉奖项

- 阿里云年度技术突破奖（2024）
- 字节跳动优秀新人奖（2019）
- 全国大学生服务外包创新创业大赛一等奖（2017）`;

export const BANNER_MODERN_STARTER = `---
schemaVersion: 1
template: banner-modern
style:
  themeColor: "#2563eb"
  textColor: "#1f2328"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', -apple-system, BlinkMacSystemFont, system-ui, sans-serif"
  fontSize: 13.5
  lineHeight: 1.58
  marginX: 14
  marginY: 12
  sectionGap: 11
  justify: true
  targetPages: 1
---

# 苏念

### 高级产品经理 · 增长与商业化

icon:phone 139-0000-0000 | icon:mail sunian@example.com | icon:map-pin 上海

## !c[个人](#2563eb)亮点

- 7 年 B 端与 C 端产品经验，主导从 0 到 1 的增长产品，累计服务 **1200 万** 用户。
- 擅长数据驱动决策、跨团队协作与商业化验证，曾将核心转化率提升 **38%**。

## 工作经历

::: start
icon:alibabacloud **阿里云**
:::
**增长产品部**
:::
**高级产品经理**
:::
**2023.02 - 至今**
::: end

- 负责云产品官网与线索转化链路，重构 \`试用申请\` \`方案推荐\` 流程，线索转化率提升 **31%**。
- 搭建 AB 实验与指标体系，季度营收贡献增长 **18%**。

::: start
icon:xiaomi **小米**
:::
**互联网商业部**
:::
**产品经理**
:::
**2019.07 - 2023.01**
::: end

- 从 0 到 1 搭建会员权益平台，上线 6 个月付费会员突破 **200 万**。
- 协同设计、研发与运营团队，交付 \`增长中台\` \`活动配置\` 等核心能力。

## 项目案例

::: start
**会员增长平台**
:::
**产品负责人**
:::
**2021.03 - 2022.12**
::: end

- 设计分层权益与续费提醒策略，次月留存提升 **14%**，续费率提升 **9%**。
- 通过 \`埋点体系\` \`漏斗分析\` \`自动化触达\` 持续迭代增长模型。

## 教育背景

::: start
**上海交通大学** \`985\`
:::
**工商管理（本科）**
:::
**2015.09 - 2019.06**
::: end

## 技能标签

- **产品方法**：\`用户研究\` \`增长实验\` \`商业化\` \`数据分析\`
- **工具栈**：\`SQL\` \`Figma\` \`神策\` \`Axure\``;

export const SIDEBAR_TWO_COL_STARTER = `---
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

**技术负责人 / 高级全栈工程师** · 10 年研发经验

icon:phone 137-0000-0000 | icon:mail chenjx@example.com | icon:github github.com/chenjingxing

## !c[个人](#0f766e)概述

- 负责 20 人研发团队的技术规划与交付，覆盖 \`SaaS\` \`低代码\` \`数据平台\` 三条产品线。
- 主导微服务改造与云原生迁移，核心系统可用性达到 **99.99%**，年度研发成本下降 **25%**。

## 工作经历

::: start
icon:alibabacloud **阿里云**
:::
**低代码平台部**
:::
**技术负责人**
:::
**2021.06 - 至今**
::: end

- 制定前端与后端技术演进路线，推动 \`TypeScript\` \`React\` \`Node.js\` 统一技术栈。
- 建立研发效能度量与代码评审机制，需求平均交付周期从 14 天缩短至 **7 天**。
- 带领团队完成多租户隔离与权限体系重构，支撑 **500+** 企业客户稳定运行。

::: start
icon:huawei **华为**
:::
**云计算产品线**
:::
**高级全栈工程师**
:::
**2016.07 - 2021.05**
::: end

- 负责云管理控制台与计费服务，使用 \`Docker\` \`Kubernetes\` 完成容器化改造。
- 设计统一配置中心与灰度发布能力，线上配置事故下降 **70%**。

## 管理经验

- **团队建设**：搭建前端、后端、测试与 SRE 协作机制，培养 4 名核心骨干。
- **目标管理**：推行季度 OKR 与技术债看板，关键项目按期交付率提升至 **95%**。
- **跨部门协同**：与产品、销售、安全团队建立需求评审与风险预警流程。

## 技术栈

- **前端**：\`TypeScript\` \`React\` \`Next.js\` \`Tailwind CSS\`
- **后端**：\`Node.js\` \`Go\` \`PostgreSQL\` \`Redis\`
- **基础设施**：\`Docker\` \`Kubernetes\` \`Linux\` \`GitHub Actions\`

## 教育背景

::: start
**武汉大学** \`985\` \`双一流\`
:::
**计算机科学与技术（本科）**
:::
**2012.09 - 2016.06**
::: end`;

export const ACADEMIC_CN_STARTER = `---
schemaVersion: 1
template: academic-cn
style:
  themeColor: "#8b1e24"
  textColor: "#1f2328"
  fontFamily: "'Songti SC', 'Noto Serif SC', 'STSong', serif"
  fontSize: 12.5
  lineHeight: 1.65
  marginX: 16
  marginY: 14
  sectionGap: 12
  justify: true
  targetPages: 1
---

# 林清和

**报考方向：计算机科学与技术 · 人工智能** | !c[初试总分：386](#8b1e24)

icon:phone 136-0000-0000 | icon:mail linqinghe@example.com | icon:graduation-cap 浙江大学

## 教育背景

::: start
**浙江大学** \`985\` \`双一流\`
:::
**计算机科学与技术（本科）**
:::
**GPA 3.82 / 4.0（前 8%）**
:::
**2022.09 - 2026.06**
::: end

- **主修课程**：数据结构与算法、机器学习、操作系统、计算机网络、概率论与数理统计（均 90+）。
- **英语能力**：CET-6 **612**，可熟练阅读英文论文与技术文档。

## 初试成绩

| 科目 | 成绩 | 满分 | 备注 |
| :--- | ---: | ---: | :---: |
| 思想政治理论 | 76 | 100 | 正常发挥 |
| 英语（一） | 82 | 100 | 阅读 36/40 |
| 数学（一） | 128 | 150 | 稳定 |
| 计算机学科专业基础 | 100 | 150 | 数据结构优势 |
| **总分** | **386** | **500** | **专业前 5%** |

## 科研经历

::: start
icon:graduation-cap **浙江大学智能计算实验室**
:::
**本科生科研助理**
:::
**2024.09 - 2026.03**
::: end

- 研究方向：多智能体协作与检索增强生成（RAG），在导师指导下完成文献综述与实验复现。
- 设计基于 \`LangChain\` 的文档检索与引用校验流程，问答事实准确率提升 **12.4%**。
- 使用 \`Python\` \`PyTorch\` 完成模型训练与消融实验，整理可复现实验脚本与数据集。

## 论文与成果

| 论文 / 成果 | 类型 | 状态 | 个人贡献 |
| :--- | :---: | :---: | :--- |
| *Citation-Aware RAG for Academic QA* | 会议论文 | 在投 | 第一作者，负责方法设计与实验 |
| 基于多智能体辩论的代码审查方法 | 发明专利 | 实质审查 | 第二发明人，负责系统实现 |
| AgentEval 开源评测工具 | 开源项目 | 已发布 | 核心维护者，GitHub 180 Star |

## 竞赛与荣誉

- **全国大学生数学建模竞赛** !bg[国家一等奖](#f7e7e8)（2024）
- **中国大学生计算机设计大赛** 国家二等奖（2023）
- 浙江大学一等奖学金、优秀学生干部（2023 - 2025）

## 实践技能

- **编程语言**：\`Python\` \`C++\` \`Java\` \`SQL\`
- **科研工具**：\`PyTorch\` \`Transformers\` \`LangChain\` \`Git\` \`LaTeX\`
- **技术社区**：icon:github github.com/linqinghe | icon:csdn blog.csdn.net/linqinghe`;

export const DARK_GEEK_STARTER = `---
schemaVersion: 1
template: dark-geek
style:
  themeColor: "#38bdf8"
  textColor: "#e6edf3"
  fontFamily: "'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', system-ui, sans-serif"
  fontSize: 13
  lineHeight: 1.55
  marginX: 14
  marginY: 12
  sectionGap: 10
  justify: true
  targetPages: 1
---

# 沈墨

### 开源作者 · 底层与安全工程师

icon:terminal 10 年系统研发 | icon:github [github.com/shenmo](https://github.com/shenmo) | icon:mail shenmo@example.com

## !c[个人](#38bdf8)简介

- 专注操作系统、网络协议与云原生安全，长期维护 Rust / Go 开源基础设施项目。
- 熟悉性能剖析、漏洞分析与高可用架构，习惯用数据与可复现实验定位问题。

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

- 维护千万级 QPS 边缘网关，基于 \`Rust\` \`eBPF\` 优化转发路径，P99 延迟下降 **34%**。
- 建设 \`零信任\` 接入与证书轮换体系，实现核心服务全年零重大安全事件。
- 主导内存安全规范与静态扫描落地，高危缺陷数量下降 **68%**。

::: start
icon:alibabacloud **阿里云**
:::
**容器安全团队**
:::
**安全工程师**
:::
**2018.07 - 2022.02**
::: end

- 负责容器镜像漏洞扫描与运行时防护，覆盖 **200+** 内部服务。
- 使用 \`Go\` \`Docker\` \`Kubernetes\` 开发策略引擎，规则命中准确率提升至 **96%**。

## 开源项目

::: start
icon:linux **tiny-proxy**
:::
**Rust · 高性能反向代理**
:::
**作者 · 2.4k Star**
:::
**2023 - 至今**
::: end

- 支持 \`HTTP/2\` \`gRPC\` \`mTLS\` 与热更新，单核吞吐达到 **18 万 RPS**。
- 设计无锁连接池与零拷贝转发，内存占用较同类实现下降 **41%**。

::: start
icon:github **sec-audit**
:::
**Go · 配置安全审计**
:::
**维护者**
:::
**2021 - 至今**
::: end

- 提供 \`Kubernetes\` \`Docker\` \`Linux\` 基线检查，内置 120+ 审计规则。
- 集成 CI 流水线与 SARIF 报告，被多家社区项目采用。

## 技术栈

- **语言**：\`Rust\` \`Go\` \`C\` \`Python\` \`Bash\`
- **系统与云原生**：\`Linux\` \`eBPF\` \`Docker\` \`Kubernetes\` \`gRPC\`
- **安全方向**：漏洞分析、内存安全、零信任、供应链安全

## 教育背景

::: start
**哈尔滨工业大学** \`985\` \`双一流\`
:::
**信息安全（本科）**
:::
**2014.09 - 2018.06**
::: end`;
