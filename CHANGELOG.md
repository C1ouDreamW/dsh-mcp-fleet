# Changelog

本插件的全部变更记录在这里。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [语义化版本](https://semver.org/lang/zh-CN/)。

## [0.1.0] - 2026-12-14

### Added

- 首个版本，目标 DSH `0.3.0-rc.1`（`engines.dsh: ^0.3.0-rc.1`）。
- **设置 → MCP 控制台** 页面：服务器列表、连接状态、工具数与工具明细。
- 添加与编辑：写入 `@deepseek-ai/dsh-mcp-manager/server` 独立行，支持 stdio 与 streamable-http。
- 启用 / 停用：经 `ctx.pluginManager.setPluginEnabled()` 写持久覆盖。
- 删除：只删本页插入的行，bundle 层插入的行返回明确提示。
- 重启与探活：`ctx.mcpManager.restart()`、`ctx.mcpManager.probe()`。
- 兼容两代行：`dsh-mcp-manager/server` 行带完整状态；`dsh-mcp-client` 行用已注册工具数判断握手。
- 管理器报告但无自有行的服务器（`config.servers`、插件注册）只读展示。
