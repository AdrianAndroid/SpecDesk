# model-settings Specification

## Purpose
在本机管理 OpenAI 兼容模型配置，隔离凭证，并防止会话在未重新授权时向变化后的模型目标发送内容。

## Requirements

### Requirement: 本机模型配置
系统 SHALL 提供 OpenAI Chat Completions 兼容配置的新增、编辑、默认项和测试；元数据本机持久化，密钥不进入文件或浏览器。

#### Scenario: 重启后读取
- **WHEN** 保存一项并重启 SpecDesk
- **THEN** 可读取配置与密钥状态但不返回密钥

### Requirement: 对话目标绑定
会话 SHALL 绑定原配置，目标变化时不得在旧授权下发送；测试不得发送仓库内容。

#### Scenario: 改默认
- **WHEN** 改变默认项
- **THEN** 旧会话保留原配置，新会话使用新默认项
