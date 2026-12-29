## ADDED Requirements

### Requirement: 顶栏 GitHub 仓库入口
Web SHALL 在右上角提供跳转到当前仓库的 GitHub 图标链接（如 Git `origin` 指向可识别的 github.com 仓库）。

#### Scenario: 打开 GitHub 仓库
- **WHEN** 当前仓库的 `origin` 使用可识别的 GitHub HTTPS、SSH 或 SCP 地址
- **THEN** 主题按钮旁显示 GitHub 图标，点击在新标签页打开仓库 HTTPS 首页，链接不包含远端凭证

#### Scenario: 没有 GitHub 远端
- **WHEN** 当前仓库没有 `origin` 或 `origin` 不是可识别的 github.com 仓库
- **THEN** 不显示图标，不影响顶栏其他操作
