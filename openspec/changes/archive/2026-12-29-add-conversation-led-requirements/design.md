# Design

```text
+--------------+-----------------------------+-----------------------+
| 仓库导航      | 中栏：聊天、引用、流式回复    | 右栏：草稿与阶段        |
| 需求演进      | [ 直接说想法…… ] [发送]      | 本轮变化 / 已确认 / 待定|
| 讨论记录      | 说“审阅草稿”“定稿”即可        | 完整需求 / diff / 结果  |
+--------------+-----------------------------+-----------------------+
```

`GET /api/discussions` 列出会话及 Pi 状态，`POST /api/discussions` 创建，`GET /api/discussions/:id` 续读。`POST /api/discussions/:id/turn` 输入 `{text, revision, review, approvedModel}`；返回 NDJSON `delta`、`done` 或 `error`。可取消流。所有请求沿用回环服务权限。会话 JSON 存储于 Git 元数据内（不进入 Git 历史），仓库文档仍是正式事实源。

可选 `@earendil-works/pi-coding-agent@1.12.0` 服务端加载，显式模型和凭证；默认不启用，不自动安装。首次发送需通过对话明确允许，界面提前显示模型和绑定的文档。固定上下文范围，只传允许的 Markdown；禁用工具和资源发现。Pi 生成纯文本和结构化草稿建议，绝不调用写操作。只有宿主识别用户的明确动作才能准备审阅、确认已展示的版本、记录开工。未解决项阻止定稿。关键决定、理由、未选方案及验收写正式记录，逐轮修订不进 Git。

Core 新增 `discussion.publish`（CLI `specdesk discussion publish <draft.json> --dry-run|--yes --confirm <token>`），用 OpenSpec 在临时目录校验生成品，然后写回新变更或普通总结。首版不会写已有规范/归档，也不会自动执行开发。Git / 已归档项目的阶段摘要来自明确链接、任务和验收证据，缺失显示未记录。架构/规范讨论可总结为新普通文档。
