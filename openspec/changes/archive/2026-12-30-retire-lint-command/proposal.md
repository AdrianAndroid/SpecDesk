## Why

当前「代码规范」页保留的 Lint 校验只是把 `specdesk.config.yml` 中填写的命令交给本机执行，与项目 Skill 管理没有直接关系。项目已有 `npm test`、`npm run build`、ESLint 或 CI 等标准执行方式，重复提供命令转发入口增加配置和维护成本，还引入执行任意本地命令的安全提示。

## What Changes

- 退役 Lint 校验功能，删除 Web「代码规范」页的 Lint 面板和操作入口。
- 删除 `specdesk.config.yml` 中的 `lint` 配置约定与示例。
- 删除 Core 的 `standards.validate` 操作及 CLI `op` 中的对应操作。
- 删除仅为 Lint 服务的目标文件白名单和相关返回字段。
- 已有仓库中遗留的 `lint` 配置不自动删除，也不阻止其他操作；不再读取或执行。
- 保留项目原有测试、构建、OpenSpec 校验等方式，不影响项目 Skill 管理。
