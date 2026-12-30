# SpecDesk

**SpecDesk 是一个在本机浏览器里使用的 Git 仓库工作台。** 它把 OpenSpec 需求、项目开发规则、架构文档和 Git 改动放在一起，方便开发者和 不同的 Agent围绕同一份仓库文件协作。

接手一个改到一半的需求时，打开「需求演进」，就能从提案读到设计和验收条件，对照任务进度检查工作区改动。下图是 SpecDesk 用自己的仓库回看「代码规范页管理项目 Skill」这次变更。

![需求详情页，中央展示提案、设计、规范与任务入口，右侧展示进度、阶段证据和关联文档](docs/images/change.png)

[快速开始](#快速开始) · [走完一次需求变更](#走完一次需求变更) · [项目规则与架构](#项目规则与架构) · [命令行与脚本](#命令行与脚本) · [常见问题](#常见问题)

## 解决什么问题

| 开发时遇到的问题 | 在 SpecDesk 里怎么做 |
| --- | --- |
| 讨论散落在聊天里，评审时不知道为什么改、怎样算完成 | 用一个 OpenSpec 变更目录保存提案、设计、规范增量和任务。按变更回看，归档后仍能追溯 |
| 各工具使用的本机规则不同，同名 Skill 内容也不同 | 把规则副本、启用状态和适用场景提交到项目，通过项目启动提示词或可选的 `AGENTS.md` 引导读取 |
| 旧架构图和当前设计放在一起，容易看错版本 | 指定当前架构总览，折叠历史版本，直接查看 Markdown 和 Mermaid 图 |
| 在编辑器、终端和文档之间切换，容易漏看改动 | 在工作台里跟随文件更新、打开仓库终端、查看 Git diff，归档前检查任务和规范 |

**数据保留在仓库里。** SpecDesk 直接读取工作区文件和 Git 历史，无需导入数据库。Web 与 `specdesk op` 共用同一套操作逻辑，写入前可以检查受影响的文件或命令。关闭工作台后，仍可用编辑器、Git 和 OpenSpec 继续工作。

## 快速开始

准备 Node.js 22.12 或更高版本、npm 和 Git。项目依赖已包含固定版本的 OpenSpec CLI。浏览和管理仓库无需模型密钥。

### 1. 从源码运行

在 SpecDesk 源码根目录执行以下命令，即可用本仓库体验上图的界面。

```sh
npm ci
npm run build
./bin/specdesk ui
```

浏览器打开后，进入「需求演进」查看已归档的变更，或进入「架构 → 架构总览」查看系统设计。按 `Ctrl+C` 停止服务。

### 2. 打开自己的项目

如果只想试用一次，在 SpecDesk 源码目录运行 `./bin/specdesk --repo /path/to/project ui`，将路径换成目标 Git 仓库。**打开工作台无需先初始化。**

如果经常切换项目，可在源码目录执行一次 `npm link`，然后在目标仓库使用全局命令。下文示例都在目标仓库根目录运行。

```sh
# 在 SpecDesk 源码目录
npm link
specdesk --help

# 换成自己的 Git 仓库路径
cd /path/to/project
specdesk ui
```

### 3. 首次接入

在「总览 → 初始化 SpecDesk」查看待写入文件，确认后再写入。也可以从终端执行以下命令，任选一种方式即可。

```sh
specdesk init --dry-run
specdesk init
git status --short
```

交互初始化时，依次选择是否添加根目录 `AGENTS.md`、共享 Skill（`.agents/skills/`）和专用指令（`.claude/`）。每项按回车跳过。查看最终预览后，输入 `y` 或 `yes` 确认写入，直接回车取消。默认初始化仅在 `openspec/` 内写入文件。可用 `--rules` 在根目录创建或追加 `AGENTS.md`，或用 `--tools agents` 为支持共享目录的工具生成指令。其他工具可以直接使用项目提示词。重复运行可补齐缺失目录，已删除的文档请从 Git 恢复。

## 适配不同的 Agent

在「总览」点击「AI 提示词」复制项目启动提示词，交给你使用的 Agent。能访问仓库的工具可以直接核对文件；只支持对话时，按需提供材料，确认后将返回的内容或补丁应用到项目。

每个页面的「AI 提示词」按钮按当前场景自动定位：总览给出项目启动提示词，架构页按仓库状态给出首次分析、整理、修复或维护提示词，代码规范的「新建提示词」和「修复提示词」直接给出对应 Skill 提示词。弹窗内可查看、编辑、预览差异、恢复默认。项目路径、扫描选择和诊断在使用时附加。工具专用的调用方式可写入自定义正文。

CLI 用 `specdesk op prompt.get --args '{"scenario":"startup"}'` 查看正文、复制内容及版本。通过 `prompt.configure` 传入相同的 `scenario`、`baseVersion`、`mode`（`save` 或 `reset`），保存时提供 `prompt`，预览后用 `--confirm` 确认。

## 走完一次需求变更

以「导出报表」为例。下面的流程使用默认的 `openspec/` 目录。保持工作台运行，在另一个终端或工作台底部的终端执行命令。

### 1. 创建并检查文件

```sh
args='{"id":"add-report-export","title":"导出报表"}'
specdesk op change.new --args "$args"
```

第一次调用只预览。检查返回的 `data.scope` 和 `data.files`，把本次返回的 `data.token` 填入下一条命令，在同一个终端确认。

```sh
specdesk op change.new --args "$args" --confirm '替换为本次预览的令牌'
```

创建后，在「需求演进」点击「刷新」，打开「导出报表」。也可以用原生 `specdesk openspec new change add-report-export` 创建变更，两种方式只选一种。

### 2. 写清验收条件，再开始实现

在编辑器中打开 `openspec/changes/add-report-export/`。前三个文件由 `change.new` 创建，第四个文件需要按能力补充。

| 文件 | 这次变更要写什么 |
| --- | --- |
| `proposal.md` | 谁需要导出、为什么需要、涉及哪些能力 |
| `design.md` | 如何复用筛选条件，如何处理大报表和导出失败 |
| `tasks.md` | 将实现和测试拆成可勾选的任务，完成后把 `- [ ]` 改为 `- [x]` |
| `specs/report-export/spec.md` | 明确可验证的行为，例如导出结果必须符合当前筛选条件 |

例如，新增能力的规范增量可以这样写。

```markdown
## ADDED Requirements

### Requirement: 按筛选条件导出报表
系统 SHALL 仅导出符合当前筛选条件的记录。

#### Scenario: 按月份导出
- **WHEN** 用户将月份筛选为三月并点击导出
- **THEN** 导出文件只包含三月的记录
```

在工作台顶部切换「提案」「设计」「规范」「任务」。编辑器或 Agent 保存后，页面约每两秒检查当前打开的文件，无需先提交 Git。右侧的「工作区 diff」可以查看仓库改动，范围可能包含其他需求。

### 3. 校验、归档和提交

```sh
specdesk openspec validate add-report-export --strict
specdesk op change.archive --args '{"id":"add-report-export"}'
```

第一条命令检查 OpenSpec 格式和规则，功能行为仍需运行项目自己的测试。第二条命令预览归档，也可以在需求详情右侧选择「OpenSpec 校验」和「预览归档」。

确认所有任务已完成、严格校验通过后，在 Web 确认归档，或给第二条命令追加 `--confirm '本次归档预览的令牌'`。归档会更新正式规范，并把变更移到 `openspec/changes/archive/`。用 `git status` 和 `git diff` 检查结果，自行暂存并提交。

> SpecDesk 的归档预览显示范围、校验结果和命令，不模拟完整合并 diff。自定义 OpenSpec 根目录暂不支持此流程。`specdesk openspec archive` 直接执行原生流程，不经过 SpecDesk 的任务检查和预览确认。

## 项目规则与架构

### 让团队共用项目 Skill

Skill 是给编程助手阅读的一组项目指令，入口文件是 `SKILL.md`。在「代码规范」里可以预览、编辑 Markdown，或启用和禁用规则。

![代码规范页中预览已启用的需求维护 Skill，查看适用场景和操作规则](docs/images/skills.png)

1. 点击「扫描并添加」，勾选本机已有的 Skill。扫描仅用于读取和生成提示词。
2. 核对来源、目标和冲突，把提示词交给 Agent 在项目中创建副本。也可使用「新建提示词」或「修复提示词」。
3. 回到页面点「刷新」，检查项目副本后按需启用。新增 Skill 默认未启用。
4. 将项目副本和设置一起提交。使用项目启动提示词或协作规则引导 Agent 先检查配置，只按仓库相对路径读取已启用且适用于当前任务的规则。

### 查阅架构和文档

![SpecDesk 架构总览，Mermaid 图展示 CLI、Web、共享核心和 Git 仓库之间的关系](docs/images/architecture.png)

在 `openspec/specdesk/config.yaml` 中设置 `architectureOverview`（例如 `openspec/specdesk/architecture/overview.md`）可将已有的当前架构总览置顶。其余当前文档按需打开。架构目录下的 `history/`、带有效版本号、标记为 `archived` / `milestone` 或以日期开头的文档归入默认折叠的历史区。不会自动移动文件。已有 ADR 保留，仍可通过原链接打开。

新项目初始化会登记默认总览路径，正文由 Agent 根据源码生成。打开「架构」，点击「AI 提示词」复制推荐的提示词交给 Agent，确认写入后点击刷新。空项目使用首次分析，已有文档但缺少入口时使用整理，入口失效时使用修复，入口有效后使用日常维护。弹窗内可单独定制或恢复当前场景的正文，复制时自动附带项目路径。首次确认保存自定义内容后，才在 `<openspecDir>/specdesk/settings/prompts.yaml` 写入项目设置。这个文件可随 Git 共享，不要保存凭证。提示词不会自动发送给 AI，也不会执行命令。

在 Web 的「文档 → 管理扫描目录」中添加、移除目录或修改上限，预览并确认后才会写入项目配置。默认扫描 `openspecDir`，排除变更（含归档）、架构、ADR、项目 Skill 和设置目录，最多收录 1,000 篇。根目录 `README.md` 和 `AGENTS.md` 不占额度。旧 `docsDir` 不再自动加入索引，已有文件和读取权限不变，需要时手动添加原目录。

### 文件放在哪里

新接入项目默认采用以下布局。项目配置仅从 `openspec/specdesk/config.yaml` 读取，配置内路径相对于仓库根目录。旧项目请将根目录的 `specdesk.config.yml` 移至该位置。旧治理目录会继续沿用，原有的 `docs/` 不会被自动迁移。

```text
openspec/
├── changes/                       进行中的变更和 archive/ 归档
├── specs/                         按能力组织的正式规范
└── specdesk/
    ├── config.yaml                路径、文档扫描和插件配置
    ├── architecture/              当前架构和历史版本
    ├── adr/                       架构决策记录
    ├── skills/<skill-id>/SKILL.md 项目指令
    └── settings/                  skills.yaml 和可选的 prompts.yaml
```

可对照[本仓库配置](openspec/specdesk/config.yaml)、[配置示例](specdesk.config.example.yml)和[当前架构总览](openspec/specdesk/architecture/workbench.md)了解路径设置和实现。

工作台按能力跟踪版本，独立于 npm 包版本。在变更的 `proposal.md` 前置元数据声明 `versions: { capability-name: { version: 1.2.0, bump: minor } }`。只有已归档版本和 spec 文件显式声明的版本进入正式版本。未归档仅显示 pending。项目版本取各能力正式版本的最大值，不生成版本号。关联字段可在前置元数据声明，例如 `branch`、`commit`、`adrs`、`architecture`。

## 命令行与脚本

| 命令 | 内容 |
|---|---|
| `specdesk init` | 首次接入或补齐缺失的治理目录 |
| `specdesk ui` | 打开网页工作台 |
| `specdesk op <操作名>` | 调用与 Web 共用的核心操作，始终输出 v1 JSON |
| `specdesk openspec <命令>` | 原样运行随附的 OpenSpec CLI |

不带命令运行 `specdesk` 会显示帮助。用 `specdesk --repo <目录> <命令>` 指定目标目录。`init` 和 `ui` 支持 `--json`。`op` 始终输出 v1 JSON。OpenSpec 的选项按原生语法放在 `openspec` 后，不由 SpecDesk 处理。

`specdesk op --list` 列出当前 Web 对应的操作名。`op` 无需启动 Web。只读操作直接执行。写操作不带 `--confirm` 时只预览并返回 `data.token`，使用相同参数加 `--confirm <token>` 才写入。`--args` 接收 JSON 对象，省略时为 `{}`。操作名不合法、参数错误、只读操作携带 `--confirm` 或预览过期时，输出统一 JSON 错误并以非零状态退出。

```sh
specdesk op --list
specdesk op overview
specdesk op skill.list
specdesk op doc.show --args '{"path":"README.md"}'
specdesk openspec list --specs
```

遇到 `STALE_PREVIEW` 时，去掉 `--confirm` 重新预览，核对变化后使用新令牌。旧的领域子命令已移除，已有脚本和协作指令需要迁移到 `specdesk op` 或对应的原生命令。

非交互环境中，`init` 默认只预览。脚本可先执行 `specdesk init --json`，审核预览后将 `data.token` 赋给 `token`，再运行 `specdesk init --yes --confirm "$token"`。两次调用要保留相同的初始化选项。

脚本可用 `specdesk ui --skill-plan` 从标准输入读取 `{ "op": "skill.create", "args": { "id": "my-skill", "description": "适用场景" } }` 做只读预览。不启动 Web，不写文件。写入由工作台预览并确认。

## 本地运行与权限

`ui` 只绑定随机 `127.0.0.1` 端口，默认打开浏览器，一次性链接不能重复兑换。当前浏览器同一端口可刷新。`--no-open` 只输出启动地址。默认空闲不自动退出（等同于 `--idle 0`），按 Ctrl+C 停止。可用 `specdesk ui --idle 1800` 设置空闲 30 分钟后退出。启动时显示空闲策略，停止时报告空闲超时或收到的信号。

左右侧栏顶部各有图标开关。收起后原位只留展开图标。拖动分隔条或聚焦后按方向键可调宽。终端停靠在内容区及右栏下方，首次展开才连接，支持上下拖动、键盘调整、最大化和恢复。浏览器记住侧栏宽度和终端高度，窄屏下左右栏改用抽屉。

在 macOS 或 Linux 上，从任一工作台页面点击底部「展开终端」。xterm.js 直接连接在仓库根目录启动的本机交互式 Shell。可手动运行本机 PATH 中的命令。终端以当前系统用户权限运行，只在信任的仓库中使用。

每个 SpecDesk 服务为当前仓库维持一个 Shell。收起、切页、归档需求或刷新不结束会话。刷新后重新展开即可接回。「结束会话」须单独确认。Shell 退出或服务停止（含空闲退出）后不可恢复。最近输出只保存在服务内存中，不写入仓库。

工作台不会自动部署、上传仓库或推送提交。复制提示词后由你决定交给哪个工具。Agent、终端命令和手动确认的 Git 推送可能向外发送数据，请先检查内容。Markdown 预览不执行原始 HTML，不加载外部图片，本地位图仅从允许的文档目录读取。

## 常见问题

- **找不到 `specdesk` 命令？** 在源码目录运行 `npm link`，用 `command -v specdesk` 检查路径。也可以直接用 `./bin/specdesk --repo /path/to/project ui`。
- **启动链接再次打开失败？** 一次性链接只能兑换一次。刷新原来的浏览器页面，或重启服务获得新链接。
- **文件变更没有出现？** 需求详情只跟踪当前文档。新增文件、切换分支或修改配置后点击「刷新」。文件被移动、删除或服务断线时检查页面同步提示。
- **Git diff 看不到新文件？** 未跟踪文件的内容不在 diff 中。使用 `git status` 检查，并通过 Git 管理暂存区。工作台暂不支持全仓全文搜索，打开文件使用系统关联应用。
- **多文件写入中断？** 按错误中列出的已写入路径检查工作区。写入逐文件执行，不保证整体回滚。
- **Mermaid 图无法显示？** CLI 只检查图表声明，完整渲染由浏览器处理。仓库资源接口不提供 SVG。

## 本地开发

在 SpecDesk 源码目录执行验证。将下方的 `change_id` 变量设为正在开发的 OpenSpec 变更 ID。修改 Web 后运行 `npm run build` 并重启服务。只修改 CLI 或服务端时重启即可。无需重复链接，不再使用全局命令时运行 `npm unlink -g specdesk`。

```sh
npm test
npm run build
OPENSPEC_TELEMETRY=0 ./bin/specdesk openspec validate "$change_id" --strict
```

## 许可证

[MIT](LICENSE)
