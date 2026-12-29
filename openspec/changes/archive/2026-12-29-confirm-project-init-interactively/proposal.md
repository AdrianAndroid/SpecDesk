---
createdAt: '2026-12-29T12:58:56.283Z'
title: 项目初始化交互确认
---

## Why

手工接入项目需要重复执行命令和复制预览令牌，普通预览提示也容易让人误以为已初始化。

## What Changes

在交互终端运行 `specdesk project init` 时先预览，再在同一条命令内确认；保留脚本的预览和令牌流程。

## Capabilities

### Modified Capabilities

- `project-governance-init`：增加 CLI 交互确认，不改变初始化写入范围。
