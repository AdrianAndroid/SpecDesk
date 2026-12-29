---
title: 对话式需求工作台
versions:
  requirements-discussion:
    version: 0.1.0
    bump: minor
---

# Why

首版可查看归档但不能在 Web 里讨论需求并持续看到结论。新增以聊天为主的治理工作台，保留原有阅读布局和仓库事实源。

## What Changes

- 中栏流式讨论，右栏显示逐轮草稿、已确认、待确认和历史。
- 按需接入 Pi；允许从零讨论，或以归档、架构、规范文档为上下文问答及沉淀总结。
- 以自然语言审阅和定稿；生成 OpenSpec 完整草稿，记录独立开工指令但不自动执行。
- 以正式规范、阶段文档和提交为证据回溯历史。

## Capabilities

### New Capabilities
- `requirements-discussion`: 对话、修订、可追溯定稿与历史问答。

### Modified Capabilities
无。
