---
createdAt: '2026-12-29T09:40:17.473Z'
title: 需求终端直接启动本机 Shell
---

## Why

现有右栏终端找不到 tmux 就无法输入命令。用户需要点开即用，在需求所在仓库手动运行已安装的 CLI（如 `flick`）。

## What Changes

- 保留 xterm.js，经 PTY 直接启动本机交互式 Shell，不再要求或调用 tmux。
- 将终端停靠在正文底部，支持上下拖动调高或调低、收起与最大化，右侧保留需求状态。
- 同一服务与未归档需求复用会话；服务停止后不提供恢复，旧 tmux 会话不主动迁移或清理。

## Capabilities

### Modified Capabilities

- `requirement-tmux-terminal`：保留侧栏与鉴权边界，改用服务内 Shell 会话。
