## ADDED Requirements

### Requirement: 通用共享指令
初始化 SHALL 允许选择通用 agents 目标，向支持共享 Skill 目录的工具提供相同工作流。默认跳过，写入前预览确认。

#### Scenario: 共享目录
- **WHEN** 用户选择通用指令
- **THEN** 通过随附 OpenSpec 生成 .agents/skills/ 文件，保留原有文件，不额外创建专用目录

#### Scenario: 重复目标
- **WHEN** 两项配置要求使用不同标记写入相同的共享目录
- **THEN** 拒绝冲突并提示只选择一个目标

#### Scenario: 先定制提示词再初始化
- **WHEN** 默认治理目录仅存在 settings/prompts.yaml
- **THEN** 正常初始化并保留提示词文件，其他未登记内容仍按占用处理
