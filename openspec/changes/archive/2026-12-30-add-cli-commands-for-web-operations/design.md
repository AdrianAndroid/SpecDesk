## Design

### 单一操作入口

CLI 不再为每个页面或功能设计独立子命令。新增一个命令：

```text
specdesk [--repo <目录>] op <操作名> [--args '<JSON>'] [--confirm <token>]
specdesk op --list
```

`op` 与 Web 的 `POST /api/op` 调用同一个 `execute(root, op, args, phase, token)`：

```text
Web 页面 → /api/op ─┐
                    ├→ Core execute → 校验 / 预览 / 写入仓库
CLI op ─────────────┘
```

CLI 只负责解析命令行参数、校验操作名和输出 v1 JSON，不复制业务逻辑。命令执行不启动 HTTP 服务，也不要求 Web 正在运行。

### 操作范围

当前允许通过 `op` 调用的操作来自 Web 页面实际使用的 Core 操作：

```text
overview, version, open
project.init, project.init.status, skeleton.create
change.list, change.evidence, change.new, change.archive, change.validate
doc.index, doc.show, doc.check, doc.scan.configure
architecture.workspace, architecture.prompt, architecture.prompt.configure
skill.list, skill.file, skill.scan, skill.addPrompt, skill.edit, skill.configure
plugin.list, ai.sessions.list, ai.summarize-diff, ai.apply
git.status, git.diff, git.commit, git.push
standards.validate
```

Web 已移除的 ADR 管理、旧讨论操作和仅内部使用的 Skill 创建入口不列入 `op --list`，也不能通过 `op` 调用。操作清单集中在 Core 模块导出，Web 帮助和 CLI 共用说明；测试核对清单覆盖当前 Web 直接调用的全部操作。

### 参数、预览与确认

- `--args` 接受一个 JSON 对象，省略时为 `{}`；非法 JSON、非对象参数返回 `INVALID_INPUT`。
- `--list` 输出 v1 JSON，其中 `data.operations` 为可用操作名数组。
- 只读操作立即执行。
- 写入操作不带 `--confirm` 时调用预览阶段，返回原有预览数据与 `token`，不写仓库。
- 带 `--confirm <token>` 时调用 `apply` 阶段，仍由 Core 校验预览是否过期、操作是否一致及参数重算结果。
- 对只读操作传 `--confirm` 返回 `INVALID_INPUT`。
- 不提供交互式 `y/N` 提问；`init` 保留自己的交互确认流程。
- `op` 无论是否传 `--json` 都输出 v1 JSON；失败也保持统一错误结构并以非零状态退出。
- 日志和错误信息不输出无关内容，便于 AI 与脚本解析。

### 安全边界

`op` 只接受当前 Web 操作白名单，Web 已经施加的仓库路径、会话外操作和写入校验继续由 Core 执行。`--confirm` 只接受此前预览返回的 token，不提供跳过预览或强制写入选项。

### 帮助与关联文档

需要同步更新：

- `bin/specdesk` 中根命令帮助与 `op --help`。
- `web/src/cli-help.mjs` 与 `web/src/CliHelp.jsx` 的命令列表、标题和常用写法。
- `README.md` 的命令表、示例及旧命令说明。
- CLI 帮助测试，覆盖四个命令、`op --list`、读写与 JSON 错误。
