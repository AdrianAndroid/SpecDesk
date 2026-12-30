# project-skills Specification

## Purpose
管理仓库内的项目 Skill，支持扫描本机目录、生成添加提示词、预览和编辑项目副本，并按任务设置启用范围。团队成员通过 Git 共享项目约定。

## Requirements

### Requirement: 代码规范页管理项目 Skill
Web SHALL 支持只读扫描本机目录并勾选候选，生成可复制提示词交由 AI 添加项目 Skill，并支持预览及编辑项目 Skill，提供新建和修复提示词；不支持 ZIP 导入。扫描弹窗 SHALL NOT 直接复制包或修改启用配置。项目副本 SHALL 位于 `<openspecDir>/specdesk/skills/<skill-id>/`，以包根 `SKILL.md` 为入口。Web 的编辑与启停写操作 SHALL 通过共享 Core 预览并确认，取消不写入，过期预览拒绝写入。

#### Scenario: 扫描并勾选生成添加提示词
- **WHEN** 用户扫描本机目录并勾选一个或多个候选项
- **THEN** 扫描只读并找到包根后不再深入该包；底部生成仅包含所选包的提示词，列出来源、目标路径、冲突和已知问题
- **AND** 提示词要求 AI 保留原包内容与相对结构，跳过 `.DS_Store` 等系统隐藏项、本机工具配置和缓存并报告跳过项，不修改 `skills.yaml`，不提交推送，完成后由用户刷新查看

#### Scenario: 生成提示词不写入仓库
- **WHEN** 用户扫描目录、勾选候选或生成提示词
- **THEN** 不复制包、不创建目标目录、不写启用配置；未勾选时不可复制提示词

#### Scenario: AI 添加后刷新查看
- **WHEN** 用户把提示词交给 AI，AI 复制有效包后用户在页面点击刷新
- **THEN** 新增 Skill 显示为未启用，可预览和编辑，不自动启用，不修改或移动原包

#### Scenario: 提示词要求确认冲突与异常
- **WHEN** 扫描候选项的目标 ID 已存在、所选包之间重名、缺少 `SKILL.md` 或文件头异常
- **THEN** 提示词要求 AI 不覆盖、不自行改名、不凭空补写并先向用户确认；异常内容添加后显示「待修正」，修复并通过校验后才可启用；不安全内容不复制

#### Scenario: 编辑项目副本
- **WHEN** 用户确认保存包内 Markdown 的差异
- **THEN** 编辑仅写当前包内的 Markdown，不改原包，不执行包内脚本，附件保持只读

### Requirement: 紧凑的项目 Skill 列表与原页弹窗
Web SHALL 使用紧凑单行列表展示 Skill 名称、状态和操作，只提供一个刷新入口。弹窗 SHALL 按用途区分尺寸，底部操作右对齐并使用具体动作文案，Web 的所有写入仍须预览并明确确认。

#### Scenario: 在原页预览与编辑
- **WHEN** 用户从列表打开预览，或从预览进入 Markdown 编辑及差异确认
- **THEN** 默认打开 `SKILL.md`，仅多文件包显示文件选择；阅读、编辑和差异预览使用同一个弹窗，不跳页或叠窗，关闭后保留列表滚动位置

#### Scenario: 扫描合集并勾选生成提示词
- **WHEN** 用户扫描单包或合集目录，在候选中勾选一项或多项
- **THEN** 扫描只读并显示包的相对路径、建议 ID 和冲突提示；底部提示词只包含所选包及其来源、目标路径、冲突和约束，提供「复制提示词」，不直接写入项目或启用配置

#### Scenario: 复制新建或修复提示词
- **WHEN** 用户打开新建提示词，或从异常行、正文预览打开修复提示词
- **THEN** 展示包含项目路径及已知问题（如有）的可复制提示词，不直接写文件；提示 AI 先展示拟改内容并取得确认，不擅自启用、提交或推送

#### Scenario: 启停使用小确认框
- **WHEN** 用户发起启用或禁用
- **THEN** 启用先选适用范围并预览；禁用直接显示带可展开差异的确认框，无需另点预览；仅点击「确认启用」或「确认禁用」才写入

### Requirement: 项目配置决定 Skill 启用与适用范围
系统 SHALL 以 `<openspecDir>/specdesk/settings/skills.yaml` 为启用状态和适用范围的唯一来源。`AGENTS.md` SHALL 仅指向配置，不维护逐个 Skill 的启用名单。按项目路径读取不依赖客户端原生 Skill 发现。

#### Scenario: 启用与禁用
- **WHEN** 用户启用有效 Skill 并填写适用场景，或明确选择全仓库适用；或禁用已有 Skill
- **THEN** 预览并确认后只更新 `skills.yaml`，不改写 `AGENTS.md` 或删除包文件；按场景阅读为默认选项

#### Scenario: 按项目指引选读
- **WHEN** 能读取项目 `AGENTS.md` 和仓库文件的 AI 开始开发任务
- **THEN** 指引要求 AI 只按仓库相对路径读取适用且已启用的 Skill，并按需选读细则；不按名称查找全局同名版本，不把 Web 启用状态视为已加载证明

#### Scenario: 找不到已启用的入口
- **WHEN** 配置启用的 Skill 缺少 `SKILL.md`
- **THEN** Web 显示「引用异常」，不将它显示为正常启用

### Requirement: 使用项目 Skill 指导 SpecDesk 治理与经验沉淀
SpecDesk 自己的仓库 SHALL 预置并在项目配置中按场景启用需求维护、规范维护、架构维护三份操作型 Skill；初始化其他仓库 SHALL NOT 自动安装这些指南。操作指南与 SpecDesk 本身的开发规则分开维护。

#### Scenario: 按任务选读操作指南
- **WHEN** AI 按 `AGENTS.md` 和 `skills.yaml` 处理对应的治理任务
- **THEN** 需求指南区分讨论、定稿与开工并指导 OpenSpec 维护；规范指南指导优先补充已有规则、必要时新建；架构指南指导核对源码并在重大更新前按约定留档

#### Scenario: AI 直接更新项目规范并新建专项 Skill
- **WHEN** 用户要求沉淀经验，AI 按规范维护指南展示拟改文件和内容、经确认后在仓库内更新已有规则并新建专项 Skill，用户随后刷新 Web
- **THEN** Web 显示更新后的正文和新 Skill，不需要重新导入；原 Skill 的启用状态保持不变，新 Skill 默认未启用，内容写入不改 `skills.yaml`

### Requirement: 退役独立代码规范目录
系统 SHALL 不再把 `standardsDir` 或 `standards/` 当作独立治理目录，不为它初始化目录、专门扫描或排除普通文档；代码规范页 SHALL 只管理项目 Skill，不再提供 Lint 命令校验入口。

#### Scenario: 首次初始化与已有仓库
- **WHEN** 用户初始化项目或刷新已有项目
- **THEN** 不要求或创建旧规范目录，不自动移动、删除其他仓库的旧规范文件；符合普通文档收录规则的文件仍可在文档页查看

#### Scenario: 迁移 SpecDesk 自己的规则
- **WHEN** SpecDesk 仓库应用这次迁移
- **THEN** 将 `openspec/specdesk/standards/project.md` 迁入 `openspec/specdesk/skills/specdesk-dev-standard/SKILL.md`，更新当前架构总览的链接，不留旧副本或跳转页，不改写历史快照

#### Scenario: 退役 Lint 配置
- **WHEN** 用户查看 Web 代码规范页、运行 CLI 操作清单，或旧仓库仍保留 `lint` 配置
- **THEN** 页面不显示 Lint 面板，操作清单不包含 `standards.validate`，旧 `lint` 配置被忽略且不阻止其他操作；不自动修改用户配置

### Requirement: 就地操作 Skill 提示词
代码规范页 SHALL 在新建、修复、扫描添加各自的操作位置提供当前任务的提示词，支持复制、编辑及恢复默认。

#### Scenario: 修复指定副本
- **WHEN** 用户点击某个 Skill 的修复提示词
- **THEN** 直接显示该副本的路径和诊断，不要求重新选择任务或副本

#### Scenario: 扫描结果中编辑
- **WHEN** 用户勾选候选并进入编辑
- **THEN** 保留扫描弹窗及勾选状态，确认后只保存模板正文，取消不写入，更换候选后仅允许复制最新结果
