## Context

CLI 和 Web 都从共享 Core 取得列表，原先沿用目录扫描的路径字典序。

## Decisions

架构使用 frontmatter `date`，缺失或无效时回退到文件名的 `YYYY-MM-DD-` 前缀；ADR 使用 frontmatter `date`。只按记录日期，不读文件修改时间。同一日期的架构记录先排未发版里程碑，再排正式版本（语义版本倒序）；仍相同则按路径。ADR 同日用路径打破平局。两类列表均将无日期项放在最后，保留现有返回结构和历史文件。
