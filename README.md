# SpecDesk

SpecDesk 是本地仓库治理工作台。Git 文件是唯一事实源；CLI 和 Web 调用同一个 core。不会开户、部署、上传仓库内容或自动 push。

## 构建与启动

需要 Node.js 22.12+、npm 和 Git。SpecDesk 安装时会一并拉取固定版本的 OpenSpec CLI，无需全局安装 `openspec`。

```sh
npm ci
npm test
npm run build
./bin/specdesk overview --json
./bin/specdesk --repo /path/to/repo ui
```

`ui` 只绑定随机 `127.0.0.1` 端口，默认打开浏览器，一次性链接不能重复兑换；当前浏览器同一端口可刷新。`--no-open` 只输出启动地址。默认空闲不自动退出（等同于 `--idle 0`），按 Ctrl+C 停止。可用 `specdesk ui --idle 1800` 设置空闲 30 分钟后退出。启动时显示空闲策略，停止时报告空闲超时或收到的信号。

## 命令

| 命令 | 内容 |
|---|---|
| `specdesk` / `overview` / `version` | 总览、正式及待发布版本 |
| `change list/show/new/validate/archive` | OpenSpec 投影、骨架、严格校验和归档 |
| `standards list/validate` | 规范、lint 配置和校验结果 |
| `adr list/show/new/status` | ADR 列表、详情、骨架、状态流转 |
| `architecture list` / `doc list/show/toc/check` | 架构和文档 |
| `doc scan show/add/remove/limit` | 查看索引范围，或预览变更扫描目录和全局上限 |
| `git status/diff/commit/push` | Git 状态、diff、提交暂存区、推送已跟踪分支 |
| `plugin list` / `ai refine/review/draft-adr/summarize-diff/sessions list/apply` | 适配器和离线 AI 草稿 |
| `skeleton <kind>` / `open <path>` | 缺失目录骨架、系统默认应用或 Finder |

结构化输出加 `--json`，命令参数详见 `--help`。使用 `--dry-run` 只预览，不写入。多数写操作默认只预览，核对后用 `--yes` 执行；`project init` 在交互终端可直接确认。脚本执行 `project init` 或修改文档扫描配置时，必须使用 `--yes --confirm <token>`（token 来自 JSON 预览）。Git commit 仅提交暂存区；push 不使用 force，且必须已配置 upstream。审计写入 Git 元数据下的 `specdesk-audit.jsonl`。只对信任的仓库运行 lint、OpenSpec 和 Git 写操作；它们可能执行本地工具或仓库 Git hooks。

## 接入项目

在目标 Git 仓库的终端执行：

```sh
specdesk project init
```

命令会先展示待写入的文件，再询问 `确认初始化？[y/N]`。输入 `y` 或 `yes` 才会写入，直接回车则取消。没有待写入的文件时不会询问。可用 `specdesk project status` 查看接入状态，或用 `specdesk project init --dry-run` 只看预览。

在脚本或管道中默认只预览，不弹出确认。脚本可以从 JSON 预览获取令牌，再显式执行：

```sh
specdesk project init --json
specdesk project init --yes --confirm "$token"
```

上例的 `token` 变量取自预览 JSON 的 `data.token`。

也可在 Web「总览 → 初始化 SpecDesk」预览并确认。新接入默认用 `openspec/specdesk/{standards,architecture,adr}`，不碰项目原有 `docs/`。已有配置或旧治理目录继续沿用。没有真实架构记录时不生成快照。`AGENTS.md` 仅追加治理规则区块，可用 `--skip-rules` 跳过；选用 Claude Code 或 Codex 时，通过 `--tools claude,codex` 选装，预览和确认时使用相同选项。

外部 AI 从目标仓库的 `AGENTS.md` 获取规则，可用 `specdesk change validate <变更 ID>` 运行严格校验。不安装 AI 专用指令也可以正常工作。

## 文档扫描

在 Web 的「文档 → 管理扫描目录」中添加、移除目录或修改上限，预览并确认后才会写入项目配置。默认扫描 `openspecDir`，排除变更（含归档）、架构、ADR 和代码规范，最多收录 1,000 篇；根目录 `README.md` 和 `AGENTS.md` 不占额度。旧 `docsDir` 不再自动加入索引，已有文件和读取权限不变，需要时手动添加原目录。

CLI 可用 `specdesk doc scan show` 查看范围与截断状态。以添加 `docs/` 为例：

```bash
specdesk doc scan add docs --json
specdesk doc scan add docs --yes --confirm <预览返回的token>
```

## 仓库约定

本仓库的治理文档位于 `openspec/specdesk/{adr,standards,architecture}`，路径见 `specdesk.config.yml`；未配置的旧项目仍可读取原有 `docs/{adr,standards,architecture}`。正式规范与变更仍在 `openspec/{specs,changes}`。其他仓库可参考 [配置示例](specdesk.config.example.yml) 自定义路径、lint 和插件声明。lint 的 `command` 建议写 argv 数组，预览不会执行。Markdown 原始 HTML 和外部图片不会加载；本地位图限定到已配置文档目录。

版本不是 npm 包版本。在 change 的 `proposal.md` 前置元数据声明 `versions: { capability-name: { version: 1.2.0, bump: minor } }`；只有已归档版本和 spec 文件显式声明的版本进入正式版本。未归档仅显示 pending。项目版本取各能力正式版本的最大值，不生成版本号。关联字段可在前置元数据声明，例如 `branch`、`commit`、`adrs`、`architecture`。

## 需求文档实时预览

启动 Web 后进入「需求演进」，选择一条变更，用顶部导航切换提案、设计、规范与任务。用 MyFlicker、其他 Agent 或编辑器保存当前文件后，页面约每两秒检查一次，不需要提交 Git 或手动刷新。只检查正在查看的文件；文件移动、移除或服务断线时明确显示未同步。

Web 不再提供聊天和模型供应商设置，不需要安装 Pi 或配置密钥。旧草稿、讨论记录和本地凭证不自动清理。既有 `specdesk discussion edit <id> <patch.json>` 和 `specdesk discussion publish <draft.json>` 仍支持 CLI 预览与确认。`specdesk change evidence <id>` 可查询阶段证据；`specdesk change new` 可在 CLI 新建骨架。

`plugin list`、`ai refine` 和 `ai apply` 仍为独立的离线治理工具。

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
