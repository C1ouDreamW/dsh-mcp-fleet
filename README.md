# dsh-mcp-console

MCP 服务器控制台 for DeepSeek Harness **0.3.x**（在 `0.3.0-rc.1` 上验证）。
在 **设置 → MCP 控制台** 里查看、添加、编辑、启停、重启与探活 MCP 服务器。

- 全部通过 0.3 原生接口工作：`ctx.mcpManager`、`ctx.configEditor`、`ctx.pluginManager`、`ctx.tools.getAll`。
- 写入落在当前 profile 的补丁层，重启 DSH 后仍生效。
- 同时识别 0.3 的独立服务器行 `@deepseek-ai/dsh-mcp-manager/server` 与仍在使用的
  `@deepseek-ai/dsh-mcp-client` 行。

## 安装

本地目录安装：**插件 → Add plugin**，选择本目录；或用插件管理器以绝对路径安装。
安装后在 **插件** 里确认 `dsh-mcp-console` 这一行已启用，再打开 **设置 → MCP 控制台**。

## 开发

无构建步骤：`lib/index.js` 是 Host 半，`lib/client.js` 是按 `window.__ModuleLoader__.load`
协议手写的浏览器半，`lib/index.js` 与 `lib/client.js` 都只依赖运行时已有的模块表。

```sh
npm test          # 结构与清单自检
```

## 兼容性

`package.json` 声明 `engines.dsh: ^0.3.0-rc.1`，即接受 `0.3.0-rc.1`、`0.3.0`、`0.3.x`，
不接受 `0.4.0`。接口变更时跟随 DSH 的升级指南调整。

详见 [docs/DETAIL.md](docs/DETAIL.md)。
