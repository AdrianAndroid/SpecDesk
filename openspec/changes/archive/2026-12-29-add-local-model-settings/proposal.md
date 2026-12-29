# Why

让用户在 Web 中配置 OpenAI 兼容模型，不再依赖每次手动设置环境变量。

## What Changes

- 顶栏设置和聊天快捷入口，管理多个本机模型配置、默认项与测试连接。
- 非敏感配置在用户目录持久化，密钥只存 macOS 钥匙串；保留终端配置。
- 会话锁定已选模型；目标改变时重新授权。测试仅发送固定样例。

## Capabilities

### New Capabilities
- `model-settings`: OpenAI 兼容模型设置与本机持久化。

### Modified Capabilities
无。
