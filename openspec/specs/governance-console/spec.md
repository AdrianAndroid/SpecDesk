# governance-console Specification

## Purpose
提供本地仓库治理工作台，让用户通过 CLI 或 Web 查看同一份需求、规范、架构和 Git 状态，并在预览和人工确认后执行受控操作。仓库文件与 Git 是唯一事实源。

## Requirements

### Requirement: 仓库文件是事实源
系统 SHALL 从仓库文件和 Git 获取数据，并在 CLI 与 Web 中使用同一份结构化结果。

#### Scenario: 刷新投影
- **WHEN** 用户更新仓库 Markdown 后刷新总览
- **THEN** 系统返回最新文件内容且不需要独立数据库

#### Scenario: 读取正式版本
- **WHEN** 一项更高版本仍属于进行中的变更
- **THEN** 系统在 pending 中展示它而不改变已发布版本

### Requirement: 受控操作
系统 SHALL 校验操作、提供预览并要求人工确认后执行；归档 SHALL 由 OpenSpec 完成。

#### Scenario: 仅预览新建
- **WHEN** 用户发起新建 ADR 但尚未确认
- **THEN** 系统展示拟写路径和补丁而不改动仓库

### Requirement: 本地安全预览
系统 SHALL 只在回环地址提供带凭证的 Web API，并拦截仓库外文件读取。

#### Scenario: Mermaid 渲染异常
- **WHEN** 图表无法渲染
- **THEN** 页面展示错误和图表源文而非中断文档
