## Why

「架构与 ADR」目前按文件路径展示，较新的架构变化可能被旧快照挡在后面。

## What Changes

- 架构快照、里程碑和 ADR 分别按记录日期倒序展示；没有有效日期的文档放在末尾。
- 保持 CLI 与 Web 顺序一致，不改写已有文档。

## Capabilities

### Modified Capabilities

- `governance-console`: 为架构和决策记录定义明确的排序规则。

## Impact

共享仓库读取逻辑和排序测试；查询数据结构不变。
