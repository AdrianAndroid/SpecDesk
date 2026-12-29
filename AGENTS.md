# SpecDesk 工作约定

- 先写 OpenSpec 提案、设计、契约和任务，再实现。不要把业务数据从 Git 复制到数据库。
- CLI 与 HTTP 必须调用同一个 core。新增写操作同时提供 CLI 预览与 Web 确认，并测试过期预览。
- 本地 UI 不接云服务，不向外发送仓库信息。展示仓库内容时不启用原始 HTML。
- 验证：`npm test`、`npm run build`、`OPENSPEC_TELEMETRY=0 openspec validate <change-id> --strict`。
