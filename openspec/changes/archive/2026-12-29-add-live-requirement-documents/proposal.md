---
title: 需求文档实时预览
---

# Why

需求在外部 Agent 或编辑器中讨论和修改；SpecDesk 应把页面空间留给仓库文档，而不是内置聊天。

## What Changes

- 需求详情用宽版正文和顶部文件切换，保留阶段证据和治理操作。
- 已打开的需求文件在外部保存后自动重读；移除或无法读取时提示状态。
- 退役 Web 聊天及模型设置，不删除已有本地讨论、草稿、凭证或旧归档。保留 CLI 草稿操作及其他治理模块。

## Capabilities

### New Capabilities
- `live-requirement-documents`: 仓库需求文档实时预览。

### Modified Capabilities
- `requirements-discussion`: 讨论改为外部协作，保留历史和 CLI 定稿。
- `model-settings`: 退役 Web 模型配置。
- `visual-requirements-workbench`: 以需求文件详情替代 Web 草稿编辑和引擎入口。
