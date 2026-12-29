## Why

接入 Git 项目时应一次准备需求、治理文档及外部 AI 规则，不手工创建目录或另装全局 OpenSpec。

## What Changes

- SpecDesk 随安装提供固定版本 OpenSpec CLI。
- CLI 与 Web 提供项目接入检查、预览与确认，只补缺失内容。
- 新项目使用 `openspec/specdesk/`，老路径不迁移；工具专用指令可选。

## Capabilities

### New Capabilities

- `project-governance-init`: 本地项目治理初始化与外部 AI 规则接入。

### Modified Capabilities

## Impact

涉及 npm 依赖、共享 Core、CLI、Web 和验收测试，不改变已有文档内容，不自动提交或推送。
