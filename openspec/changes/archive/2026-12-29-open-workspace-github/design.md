## 实现

从当前仓库的 Git `origin` 读取地址，识别 `github.com` 的 HTTPS、SSH 和 SCP 格式，重建不带用户信息、查询或片段的 `https://github.com/<owner>/<repo>`。不发送请求验证仓库，也不使用推送地址。没有可识别的 GitHub origin 就不显示入口。

顶栏主题按钮左侧放 GitHub 图标，提供悬停提示和可访问名称，在新标签页打开，不影响当前工作台。沿用现有顶栏布局和主题颜色。
