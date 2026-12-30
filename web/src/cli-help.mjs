export const commands = [
  ['init','首次接入或补齐缺失的治理目录。交互终端先选装 协作规则、共享 Skill 或工具专用指令，回车跳过。查看预览后输入 y 或 yes 确认，回车取消。使用 --dry-run 只预览。'],
  ['ui','启动并打开网页工作台。默认空闲不自动退出（等同于 --idle 0）；--idle 1800 表示空闲 30 分钟后退出。--no-open 不自动打开浏览器。--skill-plan 从标准输入读取 JSON，仅预览项目 Skill 写操作，不启动 Web。','[--no-open] [--idle <seconds>] [--skill-plan]'],
  ['op','调用 Web 同源的 Core 操作，始终输出 v1 JSON；只读操作直接返回，写入操作先预览并返回 token，再加 --confirm 执行。使用 --list 查看当前 Web 对应的操作名。','<操作名> [--args <JSON>] [--confirm <token>] | --list'],
  ['openspec','原样运行随附的 OpenSpec，参数与原生命令相同。运行 specdesk openspec --help 查看完整列表。','[原生命令和参数...]'],
];
