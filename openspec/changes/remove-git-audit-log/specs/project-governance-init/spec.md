## ADDED Requirements

### Requirement: 默认初始化写入范围
默认初始化 SHALL 只在 openspec/ 内创建或修改文件。根目录协作规则与外部工具指令须经显式选择及预览确认。

#### Scenario: 新项目初始化
- **WHEN** 用户以默认选项确认初始化
- **THEN** 所有写入均在 openspec/ 内，根目录 AGENTS.md 和 Git 审计日志均不创建

#### Scenario: 已有外部目录配置
- **WHEN** 已配置的外部治理目录缺失
- **THEN** 保留配置并提示跳过该目录

#### Scenario: 终端选择附加文件
- **WHEN** 交互初始化有待写文件且未明确指定选装项
- **THEN** 逐项提示 [y/N]，回车跳过，选中后展示完整预览并再次确认；脚本模式不询问
