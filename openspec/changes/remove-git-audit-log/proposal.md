## Why
提交和推送额外写入 Git 元数据目录，日志写入失败还会阻止命令执行。

## What Changes
- 移除 SpecDesk 的 Git 操作日志和 auditWarning 字段。
- 保留预览、确认、命令结果和错误反馈。

## Impact
影响 governance-console 的共享执行逻辑和 Git 集成测试。

默认初始化仅写 openspec/，根目录协作规则和工具指令显式选装。

交互初始化逐项询问是否安装根目录规则、Claude Code 和 Codex 指令。
