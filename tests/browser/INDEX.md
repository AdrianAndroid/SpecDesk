# 浏览器验收

| 用例 | 覆盖 | 脚本 |
| --- | --- | --- |
| ego-lite smoke | 总览、Mermaid、表格、任务列表、相对链接、主题切换、ADR 预览 | `smoke.js` |

先运行 `npm run build` 与 `./bin/specdesk ui --no-open`。在 ego-lite 创建名为「SpecDesk 首版本机验收」的 task space，用 `p1` 打开命令输出的一次性 URL。然后运行 `ego-browser nodejs < tests/browser/smoke.js`。

手动补测：在同一地址新建一个非现有 ID 的测试 ADR，先预览并确认仓库中没有该路径，再点击「确认并执行」检查 `docs/adr/<id>.md`，仅清理自己创建的测试文件。停止服务后等待 health 提示，确认页面提示重新运行 CLI。其他 Mermaid 图型可另加 Markdown 样例逐项回归。
