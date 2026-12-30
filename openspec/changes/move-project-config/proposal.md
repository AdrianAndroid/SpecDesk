## Why
项目配置和治理资料分散，根目录额外出现工具专用文件。

## What Changes
- **BREAKING** 项目配置统一使用 openspec/specdesk/config.yaml，停止读取根目录旧配置。
- 移动本仓库配置，统一初始化、文档扫描、界面提示和使用说明。

## Impact
影响 project-governance-init 和使用项目配置的 CLI、Web 操作。其他仓库需要自行移动原配置。
