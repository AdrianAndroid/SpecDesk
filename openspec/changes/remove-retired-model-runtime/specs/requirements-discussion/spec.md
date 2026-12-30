## MODIFIED Requirements

### Requirement: 受控定稿
系统 SHALL 绑定已审阅草稿、验证用户的明确授权，并通过 OpenSpec 生成新变更。发布包 SHALL 移除内置模型设置和对话派发实现，保留本地草稿编辑与定稿。

#### Scenario: 定稿后不自动开工
- **WHEN** 用户明确确认当前审阅版本
- **THEN** 系统写入经校验的 OpenSpec 草稿并报告路径，不执行开发

#### Scenario: 编辑历史草稿
- **WHEN** 用户通过 CLI 预览并确认旧草稿修改
- **THEN** 系统保留历史记录，拒绝过期预览，无需访问模型配置或凭证
