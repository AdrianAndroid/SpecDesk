## ADDED Requirements

### Requirement: 通用工具提示
生成的 Skill 添加提示词 SHALL 按文件用途说明过滤范围，不假设用户安装特定客户端。

#### Scenario: 本机配置
- **WHEN** 用户勾选含有本机工具配置的候选包
- **THEN** 提示词要求跳过系统隐藏项和本机工具配置并报告，其他可能属于包内容的隐藏项先说明
