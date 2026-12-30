---
date: 2026-12-30
status: milestone
---

# 工作台架构

SpecDesk 由 CLI、HTTP 和共享 core 组成。Git 仓库是唯一事实源。

**当前正式基线：** [SpecDesk 0.1.0 架构归档](../0.1.0-baseline.md)。

```mermaid
flowchart LR
  CLI[CLI] --> Core[SpecDesk Core]
  Web[本地 Web] --> Core
  Core --> Git[(Git 仓库)]
```

## 交互入口

| 接入 | 用途 |
| --- | --- |
| CLI | 终端操作及脚本化输出 |
| Web | 文档与受控确认 |

- [x] 共用 core
- [x] 绑定回环端口

阅读 [本地服务 ADR](../../adr/0001-local-loopback.md) 或 [开发规范](../../standards/project.md)。
