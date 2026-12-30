## ADDED Requirements

### Requirement: 项目配置固定位置
系统 SHALL 仅从仓库根目录下的 openspec/specdesk/config.yaml 加载和写回项目配置，配置内路径相对于仓库根目录解析。

#### Scenario: 仅存在旧配置
- **WHEN** 根目录有 specdesk.config.yml 且新配置缺失
- **THEN** 忽略旧文件，按既有治理目录检测规则预览初始化，保留旧文件

#### Scenario: 扫描设置预览已过期
- **WHEN** 预览后新路径配置被外部修改
- **THEN** 拒绝过期确认，保留外部修改
