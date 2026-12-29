---
title: 修复工作区面包屑返回
---

## Why

工作区面包屑只展示路径，用户从需求或文档详情无法用它返回上级。

## What Changes

- 上级面包屑可点击和键盘操作；当前项仅显示位置。
- 共用同一导航逻辑，覆盖所有工作区模块。

## Capabilities

### Modified Capabilities

- `governance-console`: 增加可返回上级的工作区面包屑。
