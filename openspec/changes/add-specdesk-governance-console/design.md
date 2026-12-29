# Design

## Architecture

Node.js 22+ ESM，CLI 和 HTTP 共用同一个 core 调度器；用 React、Vite、Tailwind 构建静态前端，随 npm 包发布，不需要 Bun 或第二个开发服务器。当前本机无 Rust 工具链；Node 方案能用同一种运行时验证 CLI、API 和 npm 打包。调用系统 Git 和现有 OpenSpec，不复制归档逻辑。刷新直接读仓库，不使用业务数据库。

## 界面

```text
┌ SpecDesk · Repository governance ─── 仓库 / 分支 ────── 主题 ┐
│ 总览      │ 指标 / 变更列表 / 文档正文         │ 当前上下文      │
│ 需求演进  │ 版本时间线 / diff / Mermaid       │ 校验 / 版本     │
│ 代码规范  │                                  │ 目录 / Agent   │
│ 架构 / ADR│ 操作影响 → 预览 → 确认             │ 复制 / 打开     │
│ 文档 / Git / 插件                            │ 刷新 / CLI     │
└──────────────────────────────────────────────────────────────┘
```

视觉：紧凑工作台、三栏可折叠；蓝紫强调、浅色和石墨深色；检查窄屏、键盘焦点、空状态、连接关闭与渲染降级。此项目是本地 CLI 附带页面，不使用 PDE 云部署或公司 SSO。

## 数据与传输契约 v1

成功 `{schemaVersion:1,data:…}`；错误 `{schemaVersion:1,error:{code,message,details?}}`。HTTP 通过 `POST /api/op` 发送 `{op,args}`，CLI 映射同样的操作。文档含 `path,title,content,frontmatter,toc,links,assets`；change 含 `id,title,state,createdAt,archivedAt,progress,files,metadata`；ADR 含 `id,title,status,date,path,metadata`。状态或日期无可信来源时为空。能力 SemVer 读已归档 change 的 `versions` 前置元数据及当前 spec 显式 `version`，选每个能力最高版本；进行中单独列为 pending；项目总览展示能力版本最大值，不生成或写回版本。`schemas/v1.json` 描述封装和主要 DTO。

回环服务使用操作系统随机端口；一次性凭证从 URL fragment 兑换 HttpOnly、SameSite=Strict 会话 cookie，API 请求带同源 Host/Origin 校验；空闲关闭。仓库文件限制到配置内的文档和受控目录，拒绝越界及符号链接；原始 HTML 禁用，Mermaid 严格模式，图片 MIME 白名单。

## CLI 清单

`specdesk`（总览）、`ui`、`overview`、`change list/show/new/archive`、`version`、`standards list/validate`、`adr list/show/new/status`、`doc show/toc/check`、`git status/diff/commit/push`、`plugin list`、`ai refine/review/draft-adr/summarize-diff/sessions list/apply`、`open <path>`。结构化命令支持 `--json` 和 `--repo`。写操作支持 `--dry-run`（默认预览）及 `--yes`（显式同意）；Web 确认绑定预览摘要，apply 时复核最新状态。Git 提交只提交已暂存文件，推送只推送已配置 upstream 的当前分支；审计记录保留在 Git 元数据目录。lint 从仓库配置读取 argv，但执行需明确确认，绝不用 shell 展开。

AI 没有供应商；只组装本地上下文，结果可通过供应商无关的补丁文件导入、校验并经人工批准。首版不主动启动仓库内配置的插件或模型。插件声明保留 CLI/HTTP/MCP 协议边界，任务不是业务事实源。
