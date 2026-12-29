## REMOVED Requirements

### Requirement: 本机模型配置
**Reason**: Web 不再调用模型。
**Migration**: 在外部 Agent 中配置模型，旧凭证不自动删除。

### Requirement: 对话目标绑定
**Reason**: Web 会话及模型连接已退役。
**Migration**: 在外部 Agent 中管理会话和授权。
