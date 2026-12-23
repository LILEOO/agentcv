---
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

- 维护千万级 QPS 边缘网关，基于 `Rust` `eBPF` 优化转发路径，P99 延迟下降 **34%**。
- 建设 `零信任` 接入与证书轮换体系，实现核心服务全年零重大安全事件。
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
- 使用 `Go` `Docker` `Kubernetes` 开发策略引擎，规则命中准确率提升至 **96%**。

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

- 支持 `HTTP/2` `gRPC` `mTLS` 与热更新，单核吞吐达到 **18 万 RPS**。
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

- 提供 `Kubernetes` `Docker` `Linux` 基线检查，内置 120+ 审计规则。
- 集成 CI 流水线与 SARIF 报告，被多家社区项目采用。

## 技术栈

- **语言**：`Rust` `Go` `C` `Python` `Bash`
- **系统与云原生**：`Linux` `eBPF` `Docker` `Kubernetes` `gRPC`
- **安全方向**：漏洞分析、内存安全、零信任、供应链安全

## 教育背景

::: start
**哈尔滨工业大学** `985` `双一流`
:::
**信息安全（本科）**
:::
**2014.09 - 2018.06**
::: end
