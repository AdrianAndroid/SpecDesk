## ADDED Requirements

### Requirement: 终端内确认项目初始化
CLI SHALL 在交互终端执行默认的 `specdesk project init` 时，先显示预览，再提供同一命令内的确认。

#### Scenario: 同一命令内批准
- **WHEN** 有待写文件且用户输入 `y` 或 `yes`
- **THEN** 使用原预览令牌调用共享 Core 确认，不要求用户手动复制令牌，过期预览仍须拒绝

#### Scenario: 不批准或无需写入
- **WHEN** 用户直接回车、输入其他内容、结束输入或中断，或者没有待写文件
- **THEN** 不写入仓库；没有待写文件时不询问

#### Scenario: 保留脚本契约
- **WHEN** stdin 或 stdout 不是终端，或用户指定 `--json` 或 `--dry-run`
- **THEN** 默认只预览且不询问；显式使用已有的 `--yes --confirm <token>` 仍可执行确认
