## ADDED Requirements

### Requirement: 工作台 CLI 命令帮助
Web SHALL 在顶栏右侧提供可通过键盘操作的「?」帮助按钮。

#### Scenario: 浏览命令说明
- **WHEN** 用户打开帮助
- **THEN** 在可滚动的模态弹窗内按用途列出当前版本的全部 CLI 业务命令、参数和用途，并明确 OpenSpec 初始化使用 `specdesk project init`
- **AND** 弹窗可通过关闭按钮或 Esc 关闭，不执行命令、不修改仓库
