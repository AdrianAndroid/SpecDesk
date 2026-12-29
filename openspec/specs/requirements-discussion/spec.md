# requirements-discussion Specification

## Purpose
支持从讨论到审阅定稿的需求流程，并保留可追溯的问答、引用、修订和阶段证据。页面布局以 `visual-requirements-workbench` 为准。

## Requirements

### Requirement: 受控定稿
系统 SHALL 绑定已审阅草稿、验证用户的明确授权，并通过 OpenSpec 生成新变更，不得由 Pi 直接写入或触发开发。

#### Scenario: 定稿后不自动开工
- **WHEN** 用户明确确认当前审阅版本
- **THEN** 系统写入经校验的 OpenSpec 草稿并报告路径，不执行开发
