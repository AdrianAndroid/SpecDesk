## MODIFIED Requirements

### Requirement: 文档索引支持仓库内扫描目录
Web SHALL 从项目级扫描配置生成文档索引，默认使用配置的 OpenSpec 根目录，并保留存在的根目录 `README.md` 和 `AGENTS.md`。

#### Scenario: 使用默认目录
- **WHEN** 项目未配置额外目录
- **THEN** 递归收录正式规范和普通 Markdown，但跳过 OpenSpec 变更目录（包括归档）、项目配置的架构与 ADR 目录，以及项目 Skill 和设置目录；这些排除规则不可通过界面关闭
- **AND** 旧 `standardsDir` 不再构成排除规则，旧规范按普通文档收录规则处理

#### Scenario: 使用额外目录
- **WHEN** 用户确认添加仓库内的有效目录
- **THEN** 按与默认目录相同的排除规则生成索引，保存项目设置并刷新列表，按仓库相对路径去重；移除目录仅影响索引，不删除文件

#### Scenario: 拒绝不安全或过期的变更
- **WHEN** 路径不在仓库内、使用符号链接或确认预览已过期
- **THEN** 拒绝保存，不改变已有设置

#### Scenario: 兼容旧文档目录
- **WHEN** 旧 `docsDir` 中仍有未被扫描范围覆盖的合规 Markdown
- **THEN** 提示可以手动添加原目录，不改配置、不移动文件，保留旧文档原有读取权限
