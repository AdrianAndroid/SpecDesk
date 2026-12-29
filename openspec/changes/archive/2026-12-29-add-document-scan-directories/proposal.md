---
createdAt: '2026-12-29T09:29:05.713Z'
title: 文档扫描目录设置
---

## Why

「文档」页现在固定合并根目录入口、`docsDir` 和 OpenSpec 正式规范。迁移后，治理文档会与专属页面重复出现，项目也无法自行补充扫描目录。

## What Changes

- 「文档」页展示当前扫描范围，默认以配置的 OpenSpec 根目录（通常是 `openspec/`）为起点，允许按项目添加仓库内的其他目录。
- 默认目录与额外目录只收录正式规范和普通 Markdown，排除需求变更（含归档）、架构、ADR 和代码规范；首版不提供关闭排除规则的开关。
- 默认最多收录 1,000 篇扫描得到的 Markdown，可在「管理扫描目录」中修改项目级上限。
- 仅改变文档索引，不移动文件、不改变专属页面，也不自动提交 Git。

## Capabilities

### Modified Capabilities

- `governance-console`：加入可配置的文档索引及扫描边界。

## Impact

文档页、CLI 和共享 Core；新增扫描设置，不改现有治理目录配置项的职责。
