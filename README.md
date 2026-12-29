# SpecDesk

SpecDesk 是本地仓库治理工作台。Git 文件是唯一事实源；CLI 和 Web 调用同一个 core。不会开户、部署、上传仓库内容或自动 push。

## 构建与启动

需要 Node.js 22+、npm 和 Git；新建默认 OpenSpec 变更、校验、归档另需 `openspec`（已验证 1.17）。

```sh
npm ci
npm test
npm run build
./bin/specdesk overview --json
./bin/specdesk --repo /path/to/repo ui
```

`ui` 只绑定随机 `127.0.0.1` 端口，默认打开浏览器，一次性链接不能重复兑换；当前浏览器同一端口可刷新。`--no-open` 只输出启动地址，`--idle 0` 可关闭默认 30 分钟空闲退出。Ctrl+C 停止。

## 命令

| 命令 | 内容 |
|---|---|
| `specdesk` / `overview` / `version` | 总览、正式及待发布版本 |
| `change list/show/new/validate/archive` | OpenSpec 投影、骨架、严格校验和归档 |
| `standards list/validate` | 规范、lint 配置和校验结果 |
| `adr list/show/new/status` | ADR 列表、详情、骨架、状态流转 |
| `architecture list` / `doc list/show/toc/check` | 架构和文档 |
| `git status/diff/commit/push` | Git 状态、diff、提交暂存区、推送已跟踪分支 |
| `plugin list` / `ai refine/review/draft-adr/summarize-diff/sessions list/apply` | 适配器和离线 AI 草稿 |
| `skeleton <kind>` / `open <path>` | 缺失目录骨架、系统默认应用或 Finder |

结构化输出加 `--json`，命令参数详见 `--help`。写操作默认只预览，也可以显式用 `--dry-run`。核对后以 `--yes` 确认；要和此前预览严格绑定，使用 `--yes --confirm <token>`（token 来自 JSON 预览）。Git commit 仅提交暂存区；push 不使用 force，且必须已配置 upstream。审计写入 Git 元数据下的 `specdesk-audit.jsonl`。只对信任的仓库运行 lint、OpenSpec 和 Git 写操作；它们可能执行本地工具或仓库 Git hooks。

## 仓库约定

默认读取 `openspec/{specs,changes}`、`docs/{adr,standards,architecture}`、`AGENTS.md`、`README.md`。复制 [配置示例](specdesk.config.example.yml) 为 `specdesk.config.yml` 可覆盖路径、lint 和插件声明。lint 的 `command` 建议写 argv 数组，预览不会执行。Markdown 原始 HTML 和外部图片不会加载；本地位图限定到已配置文档目录。

版本不是 npm 包版本。在 change 的 `proposal.md` 前置元数据声明 `versions: { capability-name: { version: 1.2.0, bump: minor } }`；只有已归档版本和 spec 文件显式声明的版本进入正式版本。未归档仅显示 pending。项目版本取各能力正式版本的最大值，不生成版本号。关联字段可在前置元数据声明，例如 `branch`、`commit`、`adrs`、`architecture`。

## 插件与 AI

`plugin list` 展示静态能力契约。原有 `ai refine` 和 `ai apply` 仍是离线 CLI；Web「讨论新需求」使用独立的可选 Pi 适配器。

### 启用 Pi 治理助理

需要 Node.js 22.19+。Pi 不随主包分发，安装到独立目录：

```sh
npm install --prefix "$HOME/.local/share/specdesk/pi" @earendil-works/pi-coding-agent@1.12.0
export SPECDESK_PI_HOME="$HOME/.local/share/specdesk/pi"
./bin/specdesk ui
```

点击右上角「设置」，或在讨论页点「去设置」。添加 OpenAI 兼容供应商，填写显示名称、Base URL（例如 `https://api.example.com/v1`，不要添加 `/chat/completions`）、模型 ID 和 API Key。需要支持流式 Chat Completions。非 HTTPS 只允许回环地址；无认证的服务可留空 Key。「测试连接」只发送固定测试消息，不发送对话或仓库内容。

配置保存在 `~/.config/specdesk/models.json`，本机各仓库共用；API Key 仅存 macOS 钥匙串。可添加多个配置，设默认项或在聊天中手动选择会话模型。已创建的会话不跟随默认项；更换会话模型，或修改它的地址、模型 ID 或凭证后，须重新允许发送。原有终端方式仍可通过 `SPECDESK_PI_PROVIDER`、`SPECDESK_PI_MODEL`、`SPECDESK_PI_API_KEY` 配置；不要把凭证写入仓库。

1. 点击「讨论新需求」，或从归档点「回顾与讨论」，从架构/规范 Markdown 点「讨论这份文档」。
2. 查看模型与右栏引用范围，在聊天里说「允许发送」。后续对话及这些 Markdown 摘录可发送给所选模型，Pi 不获取其他仓库文件、shell、Git 或写入工具。
3. 中栏发送自然语言，右栏每轮展示修订。「看看完整草稿」展开全文；「审阅草稿」生成 diff；「就按这版定稿」确认当前审阅版本。写普通总结时可说「把总结写成一份文档」。开发不会自动执行；「现在开始开发」仅记录单独的开工指令。

讨论记录仅存于目标仓库的 Git 元数据目录 `specdesk-discussions/`，不提交、不跨机器同步。暂不支持会话内追加引用、原位改写归档/规范、从 Web 自动派发开发。`specdesk change evidence <id>` 查询阶段证据；`specdesk discussion publish <draft.json> --dry-run` 预览定稿，JSON 含 `kind`、`id`、`draft`、可选 `confirmed` 和 `sources`。手动骨架 `specdesk change new` 只保留 CLI。

## 打包（不发布）

运行 `npm pack`，或用 `npm install -g /path/to/specdesk-0.1.0.tgz` 安装本地包。Vite 产物随包一起分发，运行端不需 Bun、Vite 或开发服务器。将来发布前需用 `npm view specdesk --registry=https://registry.npmjs.org` 重新确认名称和发布权限；当前不执行 npm 发布。

## 已知限制

- 自定义目录可读取和新建骨架；归档只对默认 `openspec` 目录开放，并要求全部任务完成及严格校验通过。当前归档预览显示变更范围、校验结果与命令，不模拟完整合并 diff。
- CLI 的 Mermaid 检查只识别图表声明；完整渲染与错误降级由浏览器负责。外部图片和 SVG 不由仓库资源接口提供。
- git diff 不包含未跟踪文件的内容；目前没有 repo 全文搜索，也不管理暂存区。打开文件走系统关联应用。
- 多文件写回为逐文件更新；若中途失败，明确返回已写入路径，不承诺跨文件原子性。
