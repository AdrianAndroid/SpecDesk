## Design

Lint 校验是早期独立代码规范能力的一部分；在独立 `standards/` 退役后，它只剩配置命令的预览和执行入口。移除整个链路：

- Web：移除「代码规范」页的 Lint 折叠区和 `runLint` 回调，页面只负责项目 Skill。
- Core：从写操作、Web 操作清单和读操作中移除 `standards.validate`；`skill.list` 不再附带 `lint` 字段。
- Repository：移除 `lint` 默认配置、`standardFiles` 中 Lint 列表以及仅为 Lint 配置文件设置的读取白名单。
- 配置示例和 README 移除 `lint` 说明。已有 `lint` 字段仍可留在旧配置中，但不参与校验、展示或执行，不自动修改用户文件。

项目需要代码检查时继续使用项目已有脚本或外部工具；SpecDesk 不再代理执行。
