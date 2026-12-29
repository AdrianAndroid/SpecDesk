# requirements-discussion Specification

## Purpose
支持从讨论到审阅定稿的需求流程，并保留可追溯的问答、引用、修订和阶段证据。页面布局以 `visual-requirements-workbench` 为准。

## Requirements

### Requirement: 以聊天推进需求
Web SHALL 在同一讨论页面展示聊天和结论，将建议、已确认事项、待定事项和本轮变化区分展示；布局由可视化需求工作台规范定义。

#### Scenario: 恢复讨论
- **WHEN** 用户重新打开已有讨论
- **THEN** 系统恢复已完成的对话和草稿修订，且仓库未被改写

### Requirement: 受控定稿
系统 SHALL 绑定已审阅草稿、验证用户的明确授权，并通过 OpenSpec 生成新变更，不得由 Pi 直接写入或触发开发。

#### Scenario: 定稿后不自动开工
- **WHEN** 用户明确确认当前审阅版本
- **THEN** 系统写入经校验的 OpenSpec 草稿并报告路径，不执行开发

### Requirement: 可追溯回顾和总结
系统 SHALL 允许基于明确绑定的文档进行问答与总结，并以实际证据呈现阶段，不回写旧快照。

#### Scenario: 缺少历史记录
- **WHEN** 归档没有给出某个阶段的证据
- **THEN** 界面显示未记录，不将计划或 AI 推测作为事实
