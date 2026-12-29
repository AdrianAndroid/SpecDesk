# project-governance-init Specification

## Purpose
通过随附的 OpenSpec CLI 和受控初始化，让 Git 仓库接入 SpecDesk，补齐缺失的治理目录与协作规则，同时保留已有配置和文件。

## Requirements

### Requirement: 随附 OpenSpec 工具
SpecDesk SHALL 使用固定兼容版本的随附 CLI，不依赖全局 OpenSpec。

#### Scenario: 未安装全局 OpenSpec
- **WHEN** 用户安装 SpecDesk 并初始化一个项目
- **THEN** 使用随附工具生成项目文件，不改全局 PATH、不安装项目以外的 AI 指令。

### Requirement: 预览并接入目标项目
SpecDesk SHALL 受控补齐项目结构并保留现有文件，确认前不写入目标仓库。

#### Scenario: 新项目
- **WHEN** 用户确认空 Git 项目的接入预览
- **THEN** 准备 OpenSpec、`openspec/specdesk/` 下治理目录、路径配置及未跳过的规则；选装指令仅生成所选工具文件，重复接入不重复写入。

#### Scenario: 已有项目与过期确认
- **WHEN** 项目已有治理资料、AI 规则，或确认前文件被修改
- **THEN** 复用已有路径，不重写现有内容；仅可追加完整独立规则区块，冲突可跳过，过期确认拒绝写入。

#### Scenario: 归档需求
- **WHEN** 项目归档已完成的 OpenSpec 变更
- **THEN** 不移动、删除或改写 `openspec/specdesk/` 中的架构、规范或 ADR。
