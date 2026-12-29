## ADDED Requirements

### Requirement: 工作区面包屑导航
Web SHALL 提供可通过鼠标或键盘返回上级的共享面包屑；当前项只显示位置。

#### Scenario: 从详情返回
- **WHEN** 用户在需求或文档详情激活模块面包屑
- **THEN** 返回对应模块的列表，清除详情状态；即使正文加载失败也能返回

#### Scenario: 返回总览
- **WHEN** 用户在其他模块激活工作区面包屑
- **THEN** 返回工作区总览
