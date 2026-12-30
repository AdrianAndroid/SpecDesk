## ADDED Requirements

### Requirement: UI idle shutdown is opt-in
本地服务 SHALL 默认禁用空闲退出，启动时显示策略，正常关闭时显示原因。

#### Scenario: Manual shutdown
- **WHEN** 用户省略 --idle 或指定 0 后按 Ctrl+C
- **THEN** 服务启动时提示不会因空闲退出，停止时报告 SIGINT

#### Scenario: Explicit timeout
- **WHEN** 用户指定正数秒且空闲达到该时长
- **THEN** 服务关闭并报告空闲超时
