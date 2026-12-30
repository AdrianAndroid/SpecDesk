## ADDED Requirements

### Requirement: Git 操作不写专属日志
系统 SHALL 在 CLI 和 Web 的提交与推送过程中避免创建或修改 SpecDesk 审计日志。

#### Scenario: 确认执行
- **WHEN** 用户确认有效的提交或推送预览
- **THEN** 返回 Git 执行结果或错误，不创建日志，已有日志保持原样

#### Scenario: 暂存内容发生变化
- **WHEN** 用户确认过期的提交预览
- **THEN** 拒绝提交并返回 STALE_PREVIEW，不写日志
