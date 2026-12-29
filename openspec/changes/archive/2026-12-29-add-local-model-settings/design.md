# Design

```text
顶栏 [设置] → 模型供应商列表 [编辑] [设为默认]
聊天 [去设置] ↗  [+ 添加] 名称 / Base URL / 模型 ID / API Key
                             [测试连接] [保存]
```

现有回环鉴权下 GET/POST `/api/models`、POST `/api/models/test`。JSON 返回默认 ID、配置与 `hasKey`，永不返回密钥。文件 `~/.config/specdesk/models.json`，macOS 钥匙串按配置 ID 与凭证版本存密钥；地址不变且未输入新 Key 时保留原 Key，提供显式移除。更换地址时不自动复用原 Key。HTTPS 或 HTTP 回环，无认证 URL，无重定向。用 Pi 的 OpenAI Completions 传输，测试按钮只发送固定提示；聊天延用 Pi 适配器的结构化输出，无工具。旧终端模式保留。

会话使用稳定配置 ID，不跟随默认项；授权绑定目标地址、模型 ID 和配置版本，切换或更新目标需重新授权。未绑定的旧会话保持终端模式；空白未发送会话可接受新的默认配置。会话可显式选择供应商，不向仓库写入配置。

验证：持久化、脱敏、连接探测仅固定载荷、无重定向、会话保持与重新授权；ego-lite 界面验证后停止测试服务。
