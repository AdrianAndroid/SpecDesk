---
title: 简化提示词入口，按当前任务查看与编辑
createdAt: '2026-12-30T11:18:11Z'
---

## Why

架构页把复制和编辑拆成两个入口。用户在「代码规范」里想修改新建 Skill 的提示词，却会看到包含启动和架构任务的八项菜单。用户已经选定了任务，页面应直接给出相应内容。

## What Changes

**评审草案，待确认后开发。**

- 架构页只保留「AI 提示词」和「刷新」。打开后自动定位到当前场景。
- 总览和代码规范移除「提示词设置」及跨任务选择器。每个任务就地查看、复制和编辑。
- 默认提示词适用于不同 Agent。保留各场景已有定制、差异预览和确认机制。

## Impact

涉及 governance-console 和 project-skills 的 Web 交互。沿用 generalize-agent-prompts 的模板存储和 guide-first-architecture 的状态判断。本提案只调整入口与操作顺序。详见[交互设计](design.md)。