---
title: 按创建时间排序需求
---

## Why

需求列表按 ID 排序，刚创建的需求不容易找到。同日创建的旧记录通常只保存日期，无法准确分出先后。

## What Changes

- 未归档需求按创建时间倒序；已归档需求按归档日期倒序并保留在后面。
- 新建需求确认时记录完整创建时间，不用文档修改时间排序。

## Capabilities

### Modified Capabilities

- `governance-console`: 需求列表按生命周期时间排序。
