# SpecDesk 工作约定

- 处理需求、规范、架构或开发任务前，先查看 `openspec/specdesk/settings/skills.yaml`（若存在），只按仓库路径阅读已启用且适用的 `openspec/specdesk/skills/<skill-id>/SKILL.md`，不按名称加载全局同名版本。
- 先写 OpenSpec 提案、设计、契约和任务，再实现。不要把业务数据从 Git 复制到数据库。
- CLI 与 HTTP 必须调用同一个 core。新增写操作同时提供 CLI 预览与 Web 确认，并测试过期预览。
- 本地 UI 不部署到云端；默认不向外发送仓库信息。只有用户明确授权可选模型后，治理助理才发送列明的文档摘录和对话。展示仓库内容时不启用原始 HTML。
- 开发和测试结束后，关闭本轮启动的服务，保留用户自己运行的实例。
- 验证：`npm test`、`npm run build`、`OPENSPEC_TELEMETRY=0 openspec validate <change-id> --strict`。
