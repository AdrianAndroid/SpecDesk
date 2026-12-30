## ADDED Requirements

### Requirement: Minimal SpecDesk CLI
SpecDesk SHALL 仅公开 `init`、`ui` 和 `openspec`，并在终端和 Web 命令帮助中准确说明用法。

#### Scenario: Help and removed commands
- **WHEN** 用户无参运行、查看帮助，或尝试旧 CLI 命令
- **THEN** 帮助只列三个入口，旧命令不再执行，Web 治理功能不因此移除

#### Scenario: Initialize or repair structure
- **WHEN** 用户执行 `specdesk init`
- **THEN** 沿用首次接入和补齐结构的原预览确认流程，不迁移或覆盖现有文档

#### Scenario: Native OpenSpec passthrough
- **WHEN** 用户调用 `specdesk openspec` 并传入原生命令或选项
- **THEN** 保持原生语法、交互、帮助和退出状态，外层 `--repo` 只指定运行目录

## MODIFIED Requirements

### Requirement: 仓库文件是事实源
系统 SHALL 从仓库文件和 Git 获取治理数据，Web 与 SpecDesk 的受控 CLI 初始化 SHALL 使用共享 Core。

#### Scenario: 刷新投影
- **WHEN** 用户更新仓库 Markdown 后刷新总览
- **THEN** 系统返回最新文件内容且不需要独立数据库

#### Scenario: 读取正式版本
- **WHEN** 一项更高版本仍属于进行中的变更
- **THEN** 系统在 pending 中展示它而不改变已发布版本

### Requirement: 受控操作
SpecDesk 的 Web 写操作和 CLI 初始化 SHALL 校验操作、提供预览并要求人工确认后执行；Web 归档 SHALL 由 OpenSpec 完成。CLI 的原生 OpenSpec 入口遵循 OpenSpec 自身的确认规则。

#### Scenario: 仅预览新建
- **WHEN** 用户发起新建 ADR 但尚未确认
- **THEN** 系统展示拟写路径和补丁而不改动仓库

### Requirement: 架构与 ADR 按记录日期排序
Web SHALL 按各自记录日期倒序展示架构文档和 ADR，不使用文件修改时间。

#### Scenario: 查看最新架构变化
- **WHEN** 读取架构文档列表
- **THEN** 有效的文档元数据日期优先，否则使用有效的文件名日期前缀；无日期文档排最后；同日的未发版里程碑排在正式快照前，正式快照按语义版本倒序，其余平局按路径排序

#### Scenario: 查看决策记录
- **WHEN** 读取 ADR 列表
- **THEN** 按有效的元数据日期倒序展示，同日按路径排序，缺少有效日期的记录排最后

### Requirement: 文档索引支持仓库内扫描目录
Web SHALL 从项目级扫描配置生成文档索引，默认使用配置的 OpenSpec 根目录，并保留存在的根目录 `README.md` 和 `AGENTS.md`。

#### Scenario: 使用默认目录
- **WHEN** 项目未配置额外目录
- **THEN** 递归收录正式规范和普通 Markdown，但跳过 OpenSpec 变更目录（包括归档），以及项目配置的架构、ADR 和代码规范目录；这些排除规则不可通过界面关闭

#### Scenario: 使用额外目录
- **WHEN** 用户确认添加仓库内的有效目录
- **THEN** 按与默认目录相同的排除规则生成索引，保存项目设置并刷新列表，按仓库相对路径去重；移除目录仅影响索引，不删除文件

#### Scenario: 拒绝不安全或过期的变更
- **WHEN** 路径不在仓库内、使用符号链接或确认预览已过期
- **THEN** 拒绝保存，不改变已有设置

#### Scenario: 兼容旧文档目录
- **WHEN** 旧 `docsDir` 中仍有未被扫描范围覆盖的合规 Markdown
- **THEN** 提示可以手动添加原目录，不改配置、不移动文件，保留旧文档原有读取权限

### Requirement: 文档扫描具有可配置的收录上限
系统 SHALL 对默认目录与额外目录的扫描结果合计限制收录数量，默认最多 1,000 篇 Markdown，按排除及去重后的结果计数，根目录固定入口不计入。

#### Scenario: 超过收录上限
- **WHEN** 符合条件且去重后的 Markdown 数量超过当前上限
- **THEN** 按稳定顺序收录到上限，显示结果已截断并提示可调整上限，不阻断已收录文档的浏览

#### Scenario: 修改收录上限
- **WHEN** 用户在「管理扫描目录」里输入新的正整数上限
- **THEN** 可预览索引变化并确认保存到项目配置，取消或无效输入不改变设置

### Requirement: 工作台 CLI 命令帮助
Web SHALL 在顶栏右侧提供可通过键盘操作的「?」帮助按钮。

#### Scenario: 浏览命令说明
- **WHEN** 用户打开帮助
- **THEN** 在可滚动的模态弹窗内说明 `specdesk init`、`specdesk ui`、`specdesk openspec` 的用途，并给出查看原生 OpenSpec 完整帮助的方法
- **AND** 弹窗可通过关闭按钮或 Esc 关闭，不执行命令、不修改仓库
