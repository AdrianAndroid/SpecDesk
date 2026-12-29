## Design

仅对 `project init` 的默认文本模式启用交互，要求 stdin、stdout 都是 TTY，并且未传 `--dry-run`、`--yes`、`--confirm`。先按现有共享 Core 生成并展示预览；没有待写文件时不询问。通过 readline 等待 `y` 或 `yes`，其余输入、EOF 或中断均取消、不写入；批准后把原预览令牌传回共享 Core，保留过期校验。

非交互、JSON 和显式 dry-run 仍只预览；脚本确认仍需 `--yes --confirm <token>`。同步更新 README 和 Web 命令帮助提示。不新增子命令、不改变 HTTP 确认流程、不接触用户正在测试的目标仓库。