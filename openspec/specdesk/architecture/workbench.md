# SpecDesk 当前架构总览

SpecDesk 是本地 Git 仓库的治理工作台。仓库文件与 Git 历史是事实源，不另建数据库。**正式架构基线：** [SpecDesk 0.1.0 架构归档](0.1.0-baseline.md)。本页描述当前实现，不代表新版本已经发布。

## 系统边界与主链路

```mermaid
flowchart LR
  Init["specdesk init"] --> Core["共享 SpecDesk Core"]
  Op["specdesk op"] --> Core
  UI["specdesk ui"] --> HTTP["回环 HTTP 服务"]
  Web["浏览器工作台"] --> HTTP --> Core
  Core --> Repo["Git 仓库：需求、规范、架构和项目设置"]
  CLI["specdesk openspec"] --> Native["随附 OpenSpec CLI"]
  Native --> Repo
```

`init`、`op` 和 Web 的治理操作共用 Core。`op` 直接调用当前 Web 对应的 Core 操作，默认输出 JSON；写操作先预览，再凭 `--confirm <token>` 执行，不依赖 Web 服务。`specdesk openspec` 则将原生参数交给随附 CLI，按 OpenSpec 自己的交互和确认规则运行。

## 交互入口

| 入口 | 用途与边界 |
| --- | --- |
| `specdesk init` | 首次接入或补齐治理结构，预览后确认，不覆盖现有文档。 |
| `specdesk ui` | 启动仅监听回环地址的 Web 服务；默认不因空闲退出。 |
| `specdesk op` | 调用当前 Web 同源的 Core 操作，始终输出 v1 JSON；写操作先预览并返回 token，再凭 `--confirm` 执行，不需要启动 Web。 |
| `specdesk openspec` | 透传原生 OpenSpec 命令、参数、输出和退出状态。 |
| Web 工作台 | 从仓库读取文档和状态；受控写入通过本地 HTTP 进行预览和确认。 |

## 架构文档与项目设置

- `openspec/specdesk/config.yaml` 的 `architectureOverview` 指定当前总览。其余当前文档按需查阅，历史快照和里程碑独立展示，默认折叠；不因展示分类移动文件。已有 ADR 仍可通过原有链接读取。
- 共享 core 根据当前文档和显式入口选择首次分析、整理、修复或日常维护提示词。项目启动、Skill 新建、修复和添加也使用这套模板机制。CLI 与 Web 共用模板，使用时附加项目路径、诊断或所选来源。用户预览并确认后，自定义内容才保存到 `<openspecDir>/specdesk/settings/prompts.yaml`。配置发生外部变更时拒绝过期确认；恢复默认只清除当前场景的提示词设置，保留其他键。查看和复制不会调用模型或执行命令。

阅读 [本地服务 ADR](../adr/0001-local-loopback.md) 或 [开发规范](../skills/specdesk-dev-standard/SKILL.md)。
