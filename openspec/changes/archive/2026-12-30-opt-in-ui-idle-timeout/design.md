## Decisions
CLI 与 serve 默认使用 0 秒。保留原有活动判定和参数范围。CLI 在服务关闭时报告空闲超时或收到的信号。JSON 模式将诊断写入 stderr，保持 stdout 单条 JSON。无法捕获 SIGKILL。`specdesk ui --help` 和 Web 顶栏命令帮助都说明默认不因空闲退出，以及如何用 `--idle` 显式开启。
