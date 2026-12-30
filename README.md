# SpecDesk

SpecDesk 是本地仓库治理工作台。Git 文件是唯一事实源；CLI 与 Web 操作调用同一个 core。SpecDesk 不会自动开户、部署、上传仓库内容或 push。

## 构建与启动

需要 Node.js 22.12+、npm 和 Git。SpecDesk 安装时会一并拉取固定版本的 OpenSpec CLI，无需全局安装 `openspec`。

```sh
npm ci
npm test
npm run build
./bin/specdesk --help
./bin/specdesk --repo /path/to/repo ui
```

`ui` 只绑定随机 `127.0.0.1` 端口，默认打开浏览器，一次性链接不能重复兑换；当前浏览器同一端口可刷新。`--no-open` 只输出启动地址。默认空闲不自动退出（等同于 `--idle 0`），按 Ctrl+C 停止。可用 `specdesk ui --idle 1800` 设置空闲 30 分钟后退出。启动时显示空闲策略，停止时报告空闲超时或收到的信号。

## 命令

| 命令 | 内容 |
|---|---|
| `specdesk init` | 首次接入或补齐缺失的治理目录 |
| `specdesk ui` | 打开网页工作台 |
| `specdesk op <操作名>` | 调用 Web 同源的 Core 操作，始终输出 v1 JSON |
| `specdesk openspec <命令>` | 原样运行随附的 OpenSpec CLI |

不带命令运行 `specdesk` 会显示帮助。用 `specdesk --repo <目录> <命令>` 指定目标目录。`init` 和 `ui` 支持 `--json`；`op` 始终输出 v1 JSON；OpenSpec 的选项按原生语法放在 `openspec` 后，不由 SpecDesk 处理。

`specdesk op --list` 列出当前 Web 对应的操作名。`op` 不需要启动 Web：只读操作直接执行；写操作不带 `--confirm` 时只预览并返回 `data.token`，使用相同参数加 `--confirm <token>` 才写入。`--args` 接收 JSON 对象，省略时为 `{}`。操作名不合法、参数错误、只读操作携带 `--confirm` 或预览过期时，输出统一 JSON 错误并以非零状态退出。

```sh
specdesk init --help
specdesk ui --help
specdesk op --help
specdesk openspec --help
specdesk op --list
specdesk op skill.list
specdesk op doc.show --args '{"path":"README.md"}'
specdesk op skill.configure --args '{"id":"frontend-design","enabled":true,"scope":"all"}'
specdesk op skill.configure --args '{"id":"frontend-design","enabled":true,"scope":"all"}' --confirm <token>
specdesk openspec list --specs
specdesk openspec new change add-login
specdesk openspec validate add-login --strict
```

旧领域子命令已移除，不保留别名；不开界面时用 `specdesk op` 调用与 Web 相同的操作。Git 操作也可直接用 `git`。`specdesk openspec archive` 按 OpenSpec 原生流程运行；如需 SpecDesk 的预览确认和「全部任务完成」校验，可使用 Web 归档或 `specdesk op change.archive`。已接入项目的协作文件不会自动改写，旧脚本和指令如有引用需自行迁移。

## 接入项目

在目标 Git 仓库的终端执行：

```sh
specdesk init
```

命令会先展示待写入的文件，再询问 `确认初始化？[y/N]`。输入 `y` 或 `yes` 才会写入，直接回车则取消。没有待写入的文件时不会询问。可以重复运行来补齐缺失目录，不会恢复已删除的文档；需要找回原文请从 Git 恢复。可在 Web 总览查看接入状态，或用 `specdesk init --dry-run` 只看预览。

在脚本或管道中默认只预览，不弹出确认。脚本可以从 JSON 预览获取令牌，再显式执行：

```sh
specdesk init --json
specdesk init --yes --confirm "$token"
```

上例的 `token` 变量取自预览 JSON 的 `data.token`。

也可在 Web「总览 → 初始化 SpecDesk」预览并确认。新接入默认用 `openspec/specdesk/{architecture,adr}`，不碰项目原有 `docs/`。已有配置或旧治理目录继续沿用。没有真实架构记录时不生成快照。`AGENTS.md` 仅追加治理规则区块，可用 `--skip-rules` 跳过；选用 Claude Code 或 Codex 时，通过 `--tools claude,codex` 选装，预览和确认时使用相同选项。

外部 AI 从目标仓库的 `AGENTS.md` 获取规则，可用 `specdesk openspec validate <变更 ID> --strict` 运行严格校验。不安装 AI 专用指令也可以正常工作。

## 项目 Skill

打开「代码规范」可扫描本机 Skill 目录，扫描结果只读并支持勾选；底部会生成包含来源、目标、冲突和约束的提示词，复制给 AI 添加项目副本，完成后点击「刷新」查看。提示词要求跳过 `.DS_Store`、`.myflicker` 等系统或本机隐藏项，不改原包，新增 Skill 默认未启用。「新建提示词」和「修复提示词」也可复制给 AI 操作；还可在页面预览、编辑包内 Markdown 或启停。AI 或编辑器修改后，点击「刷新」即可读到变更。

项目 Skill 放在 `<openspecDir>/specdesk/skills/<skill-id>/`；启用状态和适用范围只存于 `<openspecDir>/specdesk/settings/skills.yaml`。已有仓库若没有这条指引，请在 `AGENTS.md` 中补充：处理对应任务前先检查配置，仅按项目相对路径读取已启用且适用的 `SKILL.md`。SpecDesk 自带的三份操作指南只预置于本仓库。

脚本可用 `specdesk ui --skill-plan` 从标准输入读取 `{ "op": "skill.create", "args": { "id": "my-skill", "description": "适用场景" } }` 做只读预览；不启动 Web，不写文件。写入由工作台预览并确认。

## 文档扫描

在 Web 的「文档 → 管理扫描目录」中添加、移除目录或修改上限，预览并确认后才会写入项目配置。默认扫描 `openspecDir`，排除变更（含归档）、架构、ADR、项目 Skill 和设置目录，最多收录 1,000 篇；根目录 `README.md` 和 `AGENTS.md` 不占额度。旧 `docsDir` 不再自动加入索引，已有文件和读取权限不变，需要时手动添加原目录。

扫描范围与截断状态也在 Web 的「文档」页查看。

## 仓库约定

本仓库的治理文档位于 `openspec/specdesk/{adr,architecture,skills}`，路径见 `specdesk.config.yml`；未配置的旧项目仍可读取原有 `docs/{adr,architecture}`。正式规范与变更仍在 `openspec/{specs,changes}`。其他仓库可参考 [配置示例](specdesk.config.example.yml) 自定义路径、lint 和插件声明。lint 的 `command` 建议写 argv 数组，预览不会执行。Markdown 原始 HTML 和外部图片不会加载；本地位图限定到已配置文档目录。

版本不是 npm 包版本。在 change 的 `proposal.md` 前置元数据声明 `versions: { capability-name: { version: 1.2.0, bump: minor } }`；只有已归档版本和 spec 文件显式声明的版本进入正式版本。未归档仅显示 pending。项目版本取各能力正式版本的最大值，不生成版本号。关联字段可在前置元数据声明，例如 `branch`、`commit`、`adrs`、`architecture`。

## 架构工作台

在 `specdesk.config.yml` 中设置 `architectureOverview`（例如 `openspec/specdesk/architecture/overview.md`）可将已有的当前架构总览置顶。其余当前文档按需打开。架构目录下的 `history/`、带有效版本号、标记为 `archived` / `milestone` 或以日期开头的文档归入默认折叠的历史区；不会自动移动文件。已有 ADR 保留，仍可通过原链接打开。

「架构 → AI 提示词」可查看、复制、编辑或恢复默认提示词。首次确认保存自定义内容后，才在 `<openspecDir>/specdesk/settings/prompts.yaml` 写入项目设置。这个文件可随 Git 共享，不要保存凭证。提示词不会自动发送给 AI，也不会执行命令。

## 需求文档实时预览

启动 Web 后进入「需求演进」，选择一条变更，用顶部导航切换提案、设计、规范与任务。用 MyFlicker、其他 Agent 或编辑器保存当前文件后，页面约每两秒检查一次，不需要提交 Git 或手动刷新。只检查正在查看的文件；文件移动、移除或服务断线时明确显示未同步。

Web 不再提供聊天和模型供应商设置，不需要安装 Pi 或配置密钥。旧草稿、讨论记录和本地凭证不自动清理。新建需求可用 `specdesk openspec new change <变更 ID>`、`specdesk op change.new --args '{"id":"<变更 ID>","title":"<标题>"}'`，或在工作台的「需求演进」中操作。

## 侧栏与工作台终端

左右侧栏顶部各有图标开关。收起后原位只留展开图标；拖动分隔条或聚焦后按方向键可调宽。终端停靠在内容区及右栏下方，首次展开才连接，支持上下拖动、键盘调整、最大化和恢复。浏览器记住侧栏宽度和终端高度，窄屏下左右栏改用抽屉。

在 macOS 或 Linux 上，从任一工作台页面点击底部「展开终端」。xterm.js 直接连接在仓库根目录启动的本机交互式 Shell，不需要 tmux。可手动运行 PATH 中已有的 `flick`、`claude`、`codex` 等命令。终端以当前系统用户权限运行，只在信任的仓库中使用。

每个 SpecDesk 服务为当前仓库维持一个 Shell。收起、切页、归档需求或刷新不结束会话；刷新后重新展开即可接回。「结束会话」须单独确认；Shell 退出或服务停止（含空闲退出）后不可恢复。最近输出只保存在服务内存中，不写入仓库。

## 本地开发：用全局命令打开其他仓库

在 **SpecDesk 源码目录**执行一次 `npm link`，把全局 `specdesk` 命令链接到当前源码。需要 Node.js 22.12+、npm 和 Git；不需要打包或反复安装。

```bash
npm ci             # 首次准备依赖；已安装可跳过
npm run build      # 首次使用 Web 前生成页面产物
npm link           # 同一个源码目录和 npm 环境只需链接一次
command -v specdesk
specdesk --help
```

链接后，用全局命令打开**另一个 Git 仓库**：

```bash
cd /path/to/another-project
specdesk ui
```

也可以在任意目录运行 `specdesk --repo /path/to/another-project ui`。打开工作台不需要先初始化项目；可在底部终端运行 `pwd`，确认当前目录是目标仓库的根目录。

- **改 SpecDesk 的 Web 界面**：回到源码目录运行 `npm run build`，再重启 `specdesk ui`。
- **只改 SpecDesk 的 CLI 或服务端**：重启 `specdesk ui` 即可，不用重新链接或安装。
- **只改目标仓库的文档、配置或 Git 状态**：不需要构建或重新链接，按需刷新页面。

测试结束按 `Ctrl+C` 停止服务。不再需要全局链接时，可运行 `npm unlink -g specdesk`。

## 已知限制

- 自定义目录可读取和新建骨架；归档只对默认 `openspec` 目录开放，并要求全部任务完成及严格校验通过。当前归档预览显示变更范围、校验结果与命令，不模拟完整合并 diff。
- CLI 的 Mermaid 检查只识别图表声明；完整渲染与错误降级由浏览器负责。外部图片和 SVG 不由仓库资源接口提供。
- git diff 不包含未跟踪文件的内容；目前没有 repo 全文搜索，也不管理暂存区。打开文件走系统关联应用。
- 多文件写回为逐文件更新；若中途失败，明确返回已写入路径，不承诺跨文件原子性。
