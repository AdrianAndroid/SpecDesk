## Why

SpecDesk CLI 重复包装了 Git、OpenSpec 和工作台查询，使用时难以找到主要入口。

## What Changes

- **BREAKING**：顶层只保留 `init`、`ui`、`openspec`。删除旧入口，不留别名。
- `init` 沿用共享初始化与安全确认，用于首次接入和补齐目录。
- `openspec` 原样运行随附的 CLI，不重新定义子命令和参数。
- 同步 CLI / Web 帮助、README 和新生成的协作规则，保留现有 Web 功能。

## Capabilities

### Modified Capabilities

- `governance-console`：精简公开 CLI，保留 Web 治理。
- `project-governance-init`：初始化命令改为 `specdesk init`，保留交互确认和脚本契约。
