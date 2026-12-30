# governance-console Specification

## Purpose
提供本地仓库治理工作台，让用户通过 CLI 或 Web 查看同一份需求、规范、架构和 Git 状态，并在预览和人工确认后执行受控操作。仓库文件与 Git 是唯一事实源。

## Requirements

### Requirement: 仓库文件是事实源
系统 SHALL 从仓库文件和 Git 获取治理数据，Web 与 SpecDesk 的受控 CLI 操作 SHALL 使用共享 Core。

#### Scenario: 刷新投影
- **WHEN** 用户更新仓库 Markdown 后刷新总览
- **THEN** 系统返回最新文件内容且不需要独立数据库

#### Scenario: 读取正式版本
- **WHEN** 一项更高版本仍属于进行中的变更
- **THEN** 系统在 pending 中展示它而不改变已发布版本

### Requirement: 受控操作
SpecDesk 的 Web 操作和 CLI 受控操作 SHALL 使用共享 Core 校验操作、提供预览，并要求确认后执行；Web 归档 SHALL 由 OpenSpec 完成。CLI 的原生 OpenSpec 入口遵循 OpenSpec 自身的确认规则。

#### Scenario: 仅预览新建
- **WHEN** 用户发起新建 ADR 但尚未确认
- **THEN** 系统展示拟写路径和补丁而不改动仓库

#### Scenario: 仅预览写入
- **WHEN** 用户通过 Web 或 `specdesk op` 发起写入操作但尚未确认
- **THEN** 系统展示拟写路径、差异或结果并返回预览 token，不修改仓库

#### Scenario: 确认后执行
- **WHEN** 用户使用当前预览返回的 token 确认 CLI 写入操作，或使用 Web 预览确认写入
- **THEN** Core 重新校验操作和预览是否过期，仅在令牌有效时执行；取消、错误或过期令牌不写入仓库

### Requirement: 本地安全预览
系统 SHALL 只在回环地址提供带凭证的 Web API，并拦截仓库外文件读取。

#### Scenario: Mermaid 渲染异常
- **WHEN** 图表无法渲染
- **THEN** 页面展示错误和图表源文而非中断文档

### Requirement: 工作区面包屑导航
Web SHALL 提供可通过鼠标或键盘返回上级的共享面包屑；当前项只显示位置。

#### Scenario: 从详情返回
- **WHEN** 用户在需求或文档详情激活模块面包屑
- **THEN** 返回对应模块的列表，清除详情状态；即使正文加载失败也能返回

#### Scenario: 返回总览
- **WHEN** 用户在其他模块激活工作区面包屑
- **THEN** 返回工作区总览

### Requirement: 需求按时间排序
系统 SHALL 将未归档需求按创建时间倒序排列，已归档需求置后并按归档日期倒序。无法确定同日具体时间的历史需求使用稳定顺序，不按编辑时间推断。

#### Scenario: 同日创建需求
- **WHEN** 用户通过 SpecDesk 确认创建多个需求
- **THEN** 记录实际创建时间，最新需求排列在前；编辑既有需求不改变顺序

#### Scenario: 查看归档与旧需求
- **WHEN** 列表中存在只有日期的旧记录与已归档需求
- **THEN** 旧记录继续可见，归档项按归档日期倒序显示在未归档需求之后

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

### Requirement: 文档页提供扫描目录管理
Web SHALL 在现有「文档」Tab 的中间列表区显示左侧目录筛选与右侧文档列表，不改变外层全局导航、右侧上下文或正文布局。「管理扫描目录」入口位于筛选栏，提供自定义目录的添加和移除操作；默认目录不可移除。

#### Scenario: 按目录浏览文档
- **WHEN** 用户进入「文档」Tab 的列表，或切换筛选项
- **THEN** 默认选中「全部文档」并显示完整索引；选择某个扫描目录时，右侧只显示该目录收录的文档，不修改项目配置

#### Scenario: 在文档页添加或移除目录
- **WHEN** 用户通过「管理扫描目录」输入有效的仓库相对目录，或选择移除一个自定义目录，并请求预览
- **THEN** 展示将新增或从索引移除的文档，取得当前变更的有效预览后才允许确认，取消不保存
- **AND** 移除预览明确提示不删除文件，确认保存后刷新目录与文档列表，添加成功后自动选中新目录

#### Scenario: 输入无效路径
- **WHEN** 用户预览添加无效的目录路径
- **THEN** 在输入框旁显示错误，不允许确认保存

#### Scenario: 已配置目录不存在
- **WHEN** 已配置的自定义目录后来不存在
- **THEN** 标记该目录为「目录不存在」且仍可移除，不阻断其他目录及其文档的展示

### Requirement: 顶栏 GitHub 仓库入口
Web SHALL 在右上角提供跳转到当前仓库的 GitHub 图标链接（如 Git `origin` 指向可识别的 github.com 仓库）。

#### Scenario: 打开 GitHub 仓库
- **WHEN** 当前仓库的 `origin` 使用可识别的 GitHub HTTPS、SSH 或 SCP 地址
- **THEN** 主题按钮旁显示 GitHub 图标，点击在新标签页打开仓库 HTTPS 首页，链接不包含远端凭证

#### Scenario: 没有 GitHub 远端
- **WHEN** 当前仓库没有 `origin` 或 `origin` 不是可识别的 github.com 仓库
- **THEN** 不显示图标，不影响顶栏其他操作

### Requirement: 工作台 CLI 命令帮助
Web SHALL 在顶栏右侧提供可通过键盘操作的「?」帮助按钮。

#### Scenario: 浏览命令说明
- **WHEN** 用户打开帮助
- **THEN** 在可滚动的模态弹窗内说明 `specdesk init`、`specdesk ui`、`specdesk op`、`specdesk openspec` 的用途，并给出查看原生 OpenSpec 完整帮助的方法
- **AND** 弹窗可通过关闭按钮或 Esc 关闭，不执行命令、不修改仓库

### Requirement: UI idle shutdown is opt-in
本地服务 SHALL 默认禁用空闲退出，启动时显示策略，正常关闭时显示原因。

#### Scenario: Manual shutdown
- **WHEN** 用户省略 --idle 或指定 0 后按 Ctrl+C
- **THEN** 服务启动时提示不会因空闲退出，停止时报告 SIGINT

#### Scenario: Explicit timeout
- **WHEN** 用户指定正数秒且空闲达到该时长
- **THEN** 服务关闭并报告空闲超时

#### Scenario: Discover idle policy in command help
- **WHEN** 用户查看 `specdesk ui --help` 或 Web 顶栏命令帮助中的 `specdesk ui`
- **THEN** 两处均说明默认不因空闲退出，并给出显式开启空闲退出的用法

### Requirement: Current and historical architecture
Web SHALL separate current architecture from historical records and remove standalone ADR controls without changing existing ADR files or links.

#### Scenario: Browse architecture
- **WHEN** the architecture page loads
- **THEN** show the explicitly configured valid overview first, keep other current files readable, and show history collapsed only if records exist

#### Scenario: Missing overview
- **WHEN** no valid overview is configured
- **THEN** explain how to configure it and do not pick a substitute automatically

### Requirement: Repository architecture prompt
Web SHALL display a copyable architecture prompt and support previewed project-level edits and restoring the built-in text.

#### Scenario: Use the default
- **WHEN** no customization exists and the dialog opens
- **THEN** show the built-in prompt without writing a file or calling a model

#### Scenario: Save or restore
- **WHEN** the user confirms a valid, current preview
- **THEN** save the setting under the configured OpenSpec root, preserve other keys, and reject stale previews

### Requirement: Minimal SpecDesk CLI
SpecDesk SHALL 公开 `init`、`ui`、`op` 和 `openspec` 四个入口，并在终端和 Web 命令帮助中准确说明用法。

#### Scenario: Help and removed commands
- **WHEN** 用户无参运行、查看帮助，或尝试旧 CLI 命令
- **THEN** 帮助列出四个入口，旧领域命令不再注册，Web 治理功能不因此移除

#### Scenario: Initialize or repair structure
- **WHEN** 用户执行 `specdesk init`
- **THEN** 沿用首次接入和补齐结构的原预览确认流程，不迁移或覆盖现有文档

#### Scenario: Native OpenSpec passthrough
- **WHEN** 用户调用 `specdesk openspec` 并传入原生命令或选项
- **THEN** 保持原生语法、交互、帮助和退出状态，外层 `--repo` 只指定运行目录

### Requirement: CLI 可调用当前 Web 操作
SpecDesk SHALL 提供 `specdesk op <操作名> [--args <JSON>] [--confirm <token>]`，将当前 Web 页面使用的共享 Core 操作暴露给不开界面的用户、AI 和脚本。

#### Scenario: 查询可用操作
- **WHEN** 用户执行 `specdesk op --list`
- **THEN** 输出包含当前 Web 操作名数组的 v1 JSON，不启动 Web 服务

#### Scenario: 只读操作直接返回
- **WHEN** 用户调用只读操作并提供可选 JSON 参数
- **THEN** 直接使用共享 Core 执行并输出 v1 JSON，不写仓库；非法操作、非法参数或只读操作携带 `--confirm` 时返回统一错误并以非零状态退出

#### Scenario: 写入操作预览并确认
- **WHEN** 用户调用写入操作且未带 `--confirm`
- **THEN** 输出预览结果与 token，不写入仓库
- **AND** 使用该 token 携带 `--confirm` 再次调用后写入，过期或错误 token 被拒绝

#### Scenario: 范围与未来一致性
- **WHEN** 当前 Web 页面通过 Core 提供操作
- **THEN** 该操作在 `op` 可用操作清单中并有对应调用方式；Web 已移除的 ADR 管理等旧能力不由 `op` 重新暴露

### Requirement: 按当前页面提供提示词
总览与架构页 SHALL 各提供一个「AI 提示词」入口，直接展示当前任务，无全局任务选择器。

#### Scenario: 打开与复制
- **WHEN** 用户打开架构提示词
- **THEN** 按最新仓库状态显示对应标题和完整文本，复制结果与展示一致，查看和复制不写文件

#### Scenario: 定制与恢复
- **WHEN** 用户编辑正文或恢复已有定制
- **THEN** 同一弹窗预览差异并确认，仅处理当前场景，动态上下文不进入模板，取消或过期确认不写入
