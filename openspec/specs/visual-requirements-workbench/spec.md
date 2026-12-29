# visual-requirements-workbench Specification

## Purpose
让用户在讨论期间直接查看和编辑完整需求草稿、识别每轮变化，并在切换引擎时保留草稿与修订记录。草稿在审阅和确认之前不会写入正式需求文档。

## Requirements

### Requirement: 讨论结果可视化
系统 SHALL 在主栏展示完整草稿与本轮条目变化，并允许基于当前版本手工编辑。

#### Scenario: 迟到回复
- **WHEN** 模型回复期间用户保存了手工修订
- **THEN** 保留用户版本，将模型结果作为待处理建议，不覆盖草稿

### Requirement: 引擎选择与授权
系统 SHALL 支持显式选择受策略许可的 Pi 个人模型。不可用的引擎不得接收讨论内容，系统不得自动切换到其他模型。网页内直连 MyFlicker 不属于本规范的交付范围。

#### Scenario: 切换引擎
- **WHEN** 用户切换引擎
- **THEN** 保留当前草稿与修订，重新授权，不发送切换前的聊天历史
