# MCP 控制台

在 **设置 → MCP 控制台** 里管理当前 profile 的 MCP 服务器。所有写入都落在 profile 补丁层
（`$DSH_HOME/profiles/<profile>/cordis.patch.yml`），因此重启 DSH 之后仍然有效。

## 能做什么

| 操作 | 落到哪个接口 |
| --- | --- |
| 列出服务器、连接状态、工具数 | `ctx.mcpManager.list()`、`ctx.tools.getAll()`、`ctx.loader.entries()` |
| 添加服务器 | `ctx.configEditor.insert()` 写一行 `@deepseek-ai/dsh-mcp-manager/server` |
| 编辑服务器 | `ctx.configEditor.editRow()` |
| 删除本页插入的行 | `ctx.configEditor.remove()` |
| 启用 / 停用一行 | `ctx.pluginManager.setPluginEnabled()` |
| 就地重启一个服务器 | `ctx.mcpManager.restart()` |
| 探活（不影响运行中的实例） | `ctx.mcpManager.probe()` |

## 两种行都能看到

- **独立行** `@deepseek-ai/dsh-mcp-manager/server`：0.3 的 MCP 服务器行，带连接状态、重启与探活。
- **客户端行** `@deepseek-ai/dsh-mcp-client`：0.3 仍把它当普通插件挂载。它没有连接状态接口，
  所以本页用「当前注册的工具数」判断握手是否完成；工具数为 0 时显示「无状态接口」。

管理器报告但不是本页插入的条目（管理器行的 `config.servers`、或其它插件 `register()` 的服务器）
只读显示，来源标为 `servers 配置` / `插件注册`。

## 已知限制

- 只编辑 profile 补丁层的行。bundle 层插入的行会在删除时被拒绝，需要改配置文件。
- 不管理 OAuth 授权、凭据模板与项目绑定：这些各有自己的界面。
- 工具列表来自 `ctx.tools.getAll()` 的当前可见集合，按 `mcp__<serverName>__<rawName>` 归属；
  `on-demand` 加载的服务器在首次使用前不会出现在列表里。
- 保存后页面会重新拉取列表；MCP 子进程的握手是异步的，状态列可能短暂显示「连接中」。
