---
title: SpecDesk 仓库治理工作台
branch: feat/specdesk-console
adrs: [0001-local-loopback]
architecture: [openspec/specdesk/architecture/workbench.md]
versions:
  governance-console:
    version: 0.1.0
    bump: minor
---

# Why

仓库已有规范、ADR、OpenSpec 和 Git 历史，但缺少同一入口。SpecDesk 提供本地只读投影和经人工确认的操作，不引入业务数据库。

## What Changes

- 新增共享 core、可脚本化 CLI 和仅回环访问的 Web 界面。
- 从仓库读取 OpenSpec、ADR、规范、架构文档和 Git；支持 Markdown、Mermaid 和版本时间线。
- 预览并确认骨架创建、ADR 状态、OpenSpec 归档、Git 提交和推送；AI 仅提供本地协议和审批入口。
- 预留 npm 分发，不发布、不部署云服务。

## Capabilities

### New Capabilities
- `governance-console`: 仓库规范投影与受控操作。

### Modified Capabilities
无。
