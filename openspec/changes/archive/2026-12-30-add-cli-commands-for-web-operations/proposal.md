## Why

Web 已通过共享 Core 提供查询、预览、写入和 Git 等治理操作，但精简后的 CLI 只保留 `init`、`ui`、`openspec`。不开 Web 时无法通过命令行完成同样的操作，也不利于 AI 和脚本直接使用。

为避免逐个维护大量领域子命令，提供一个通用的 `specdesk op` 入口调用当前 Web 使用的 Core 操作，默认输出与 Web API 一致的 JSON。

## What Changes

- 新增 `specdesk op <操作名> [--args <JSON>] [--confirm <token>]`，以及 `specdesk op --list`。
- 只读操作直接执行并输出 v1 JSON；写入操作不带 `--confirm` 时只预览并返回 token，带此前预览的 token 才执行写入。
- 命令不提供终端确认问答，不依赖浏览器或运行中的 `specdesk ui`。
- `op` 只暴露当前 Web 页面实际使用的操作。Web 已移除的旧能力（如 ADR 管理）不因本需求重新暴露。
- 保留 `init`、`ui`、`openspec`，并同步更新 CLI 帮助、Web 命令帮助、README 和相关测试。
- 建立当前 Web 操作清单和一致性测试，新增 Web 操作时若未提供对应 CLI 调用会被发现。

## Capabilities

### Modified Capabilities

- `governance-console`：增加 Web 同源的通用 CLI 操作入口，并更新受控执行、命令帮助和 CLI 入口契约。
