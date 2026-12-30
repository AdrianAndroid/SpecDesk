## MODIFIED Requirements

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

### Requirement: 工作台 CLI 命令帮助
Web SHALL 在顶栏右侧提供可通过键盘操作的「?」帮助按钮。

#### Scenario: 浏览命令说明
- **WHEN** 用户打开帮助
- **THEN** 在可滚动的模态弹窗内说明 `specdesk init`、`specdesk ui`、`specdesk op`、`specdesk openspec` 的用途，并给出查看原生 OpenSpec 完整帮助的方法
- **AND** 弹窗可通过关闭按钮或 Esc 关闭，不执行命令、不修改仓库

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

## ADDED Requirements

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
