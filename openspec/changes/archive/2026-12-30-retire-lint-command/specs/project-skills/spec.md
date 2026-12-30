## MODIFIED Requirements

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
