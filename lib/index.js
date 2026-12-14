/**
 * dsh-mcp-console — Host half.
 *
 * Serves one loopback JSON API that the Settings page (lib/client.js) reads and
 * writes. Every operation lands on a 0.3.x native surface; nothing here reads or
 * patches another package's internals:
 *
 *   read    `ctx.mcpManager.list()`           managed servers and their status
 *           `ctx.tools.getAll(scope)`         the tools each server contributes
 *           `ctx.loader.entries()`            profile rows, for editing prefill
 *   write   `ctx.configEditor.insert()`       a new `…/mcp-manager/server` row
 *           `ctx.configEditor.editRow()`      a row's saved config
 *           `ctx.configEditor.remove()`       an inserted row
 *           `ctx.pluginManager.setPluginEnabled()`
 *                                             the `disabled` override of a row
 *   act     `ctx.mcpManager.restart()`        recover one server in place
 *           `ctx.mcpManager.probe()`          negotiate without touching the live set
 *
 * Two row generations are listed side by side, because a profile may hold both:
 *
 *   - `@deepseek-ai/dsh-mcp-manager/server` rows (0.3, managed: status, restart,
 *     probe, add, edit, remove);
 *   - `@deepseek-ai/dsh-mcp-client` rows (still a plugin in 0.3, mounted on its
 *     own without the manager, so it has tools but no manager-visible status).
 *
 * A server the manager reports but no row declares (`config.servers` of the
 * manager row, or a plugin that called `register()`) is listed read-only: this
 * page owns rows only.
 *
 * @module dsh-mcp-console
 */

/** API prefix the two halves share. */
const API_PREFIX = '/mcp-console';

/** Row module names this page manages. */
const SERVER_ROW_PACKAGE = '@deepseek-ai/dsh-mcp-manager/server';
const CLIENT_ROW_PACKAGE = '@deepseek-ai/dsh-mcp-client';

/** Row id this page mints for a server it creates. */
const ROW_ID_PREFIX = 'mcp-server-';

/** The `serverName` rule the MCP client enforces; checked here for a clear refusal. */
const SERVER_NAME = /^[A-Za-z0-9_-]{1,32}$/;

/** Canned messages, so every refusal carries the same wording in both languages. */
const MESSAGES = {
  zh: {
    badName: '服务器名只能包含字母、数字、下划线和连字符，长度 1–32。',
    badTransport: '传输方式必须是 stdio 或 streamable-http。',
    noCommand: 'stdio 服务器需要填写可执行命令。',
    noUrl: 'streamable-http 服务器需要填写 URL。',
    noEditor: '当前 profile 没有配置编辑器，无法保存到 profile 补丁层。',
    noManager: '当前 profile 没有 MCP 管理器，无法重启或探活。',
    noPlugins: '当前 profile 没有插件管理器，无法启用或停用行。',
    noRow: '找不到该行，可能已被其它层移除。',
    notInserted: '这不是本 profile 补丁插入的行，不能在页面里删除。',
    duplicate: '已有同名的服务器或行。',
    unknownName: '未找到名为 {name} 的服务器。',
    saved: '已保存 {name}。',
    removed: '已删除 {name}。',
    enabled: '已启用 {name}。',
    disabled: '已停用 {name}。',
    restarted: '已重启 {name}。',
    unknownRoute: '未知接口 {route}。',
  },
  en: {
    badName: 'A server name holds 1–32 letters, digits, underscores, or hyphens.',
    badTransport: 'The transport must be stdio or streamable-http.',
    noCommand: 'A stdio server needs a command.',
    noUrl: 'A streamable-http server needs a URL.',
    noEditor: 'This profile has no configuration editor, so nothing can be saved to the profile patch.',
    noManager: 'This profile has no MCP manager, so restart and probe are unavailable.',
    noPlugins: 'This profile has no plugin manager, so a row cannot be switched on or off.',
    noRow: 'That row is gone; another layer may have removed it.',
    notInserted: 'This row is not one the profile patch inserts, so the page cannot remove it.',
    duplicate: 'A server or row with that name already exists.',
    unknownName: 'No server is named {name}.',
    saved: 'Saved {name}.',
    removed: 'Removed {name}.',
    enabled: 'Enabled {name}.',
    disabled: 'Disabled {name}.',
    restarted: 'Restarted {name}.',
    unknownRoute: 'Unknown route {route}.',
  },
};

/**
 * Message lookup with `{key}` substitution.
 * @param lang - `'zh'` or `'en'`.
 * @param key - message key.
 * @param params - substitutions.
 * @returns the message text.
 */
function tr(lang, key, params = {}) {
  const table = MESSAGES[lang === 'en' ? 'en' : 'zh'];
  const text = table[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

/**
 * Read the request body as JSON, bounded.
 * @param req - the HTTP request.
 * @returns the parsed body, or `{}` for an empty one.
 */
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error('request body exceeds 1 MB');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (text === '') return {};
  const parsed = JSON.parse(text);
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('request body must be a JSON object');
  }
  return parsed;
}

/**
 * Answer one request.
 * @param res - the HTTP response.
 * @param status - the HTTP status.
 * @param payload - the JSON payload.
 */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

/**
 * The row's `config` object, as a plain copy.
 * @param entry - a Loader entry.
 * @returns a detached config object.
 */
function configOf(entry) {
  const raw = entry?.options?.config;
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? structuredClone(raw) : {};
}

/**
 * One row's transport, reduced to what the form shows.
 * @param config - the row's config.
 * @returns the transport summary.
 */
function transportOf(config) {
  const kind = config.transport === 'streamable-http' ? 'streamable-http' : 'stdio';
  return {
    kind,
    command: typeof config.command === 'string' ? config.command : '',
    args: Array.isArray(config.args) ? config.args.map(String) : [],
    url: typeof config.url === 'string' ? config.url : '',
    cwd: typeof config.cwd === 'string' ? config.cwd : '',
    envKeys: Object.keys(config.env ?? {}),
    headerKeys: Object.keys(config.headers ?? {}),
    toolLoading: config.toolLoading === 'on-demand' ? 'on-demand' : 'eager',
  };
}

/**
 * Every tool definition the model currently sees.
 * @param ctx - the Host plugin context.
 * @returns `[{ name, description }]`.
 */
function allTools(ctx) {
  const tools = ctx.get('tools');
  if (tools === undefined || typeof tools.getAll !== 'function') return [];
  try {
    return tools.getAll(undefined).map((definition) => ({
      name: String(definition.name),
      description: typeof definition.description === 'string' ? definition.description : '',
    }));
  } catch {
    return [];
  }
}

/**
 * The tools one MCP server contributes, by the bridge's naming contract
 * `mcp__<serverName>__<rawName>`.
 * @param tools - every visible tool.
 * @param serverName - the server namespace.
 * @returns `[{ name, description }]` with the raw tool name.
 */
function toolsOf(tools, serverName) {
  const prefix = `mcp__${serverName}__`;
  return tools
    .filter((tool) => tool.name.startsWith(prefix))
    .map((tool) => ({ name: tool.name.slice(prefix.length), description: tool.description }));
}

/**
 * Normalize one manager status into the page's shape.
 * @param status - `McpManagedServerStatus` as `mcpManager.list()` reports it.
 * @returns `{ state, detail }`.
 */
function statusOf(status) {
  if (status === null || typeof status !== 'object') return { state: 'unknown' };
  switch (status.state) {
    case 'disabled':
      return { state: 'disabled' };
    case 'connecting':
      return { state: 'connecting', detail: `attempt ${String(status.attempt ?? 0)}` };
    case 'connected':
      return { state: 'connected', detail: `${String(status.toolCount ?? 0)} tools` };
    case 'reconnecting':
      return {
        state: 'reconnecting',
        detail: `${String(status.attempt ?? 0)}/${String(status.maxAttempts ?? 0)} · ${status.lastError ?? ''}`.trim(),
      };
    case 'waiting-authorization':
      return { state: 'waiting-authorization', detail: String(status.lastError ?? '') };
    case 'failed':
      return {
        state: 'failed',
        detail: String(status.lastError ?? (status.reason === 'cleanup' ? 'cleanup did not confirm closure' : status.reason ?? '')),
      };
    default:
      return { state: 'unknown', detail: String(status.state ?? '') };
  }
}

/**
 * Locate one addressable profile row: an entry whose owning Include is the
 * profile root, as `configEditor` addresses rows.
 * @param ctx - the Host plugin context.
 * @param rowId - the row's patch id.
 * @returns the Loader entry, or undefined.
 */
function findRow(ctx, rowId) {
  const loader = ctx.get('loader');
  if (loader === undefined || typeof loader.entries !== 'function') return undefined;
  for (const entry of loader.entries()) {
    if (entry?.options?.id !== rowId) continue;
    if (entry.parent?.tree?.ctx?.fiber?.entry?.id !== 'include') continue;
    return entry;
  }
  return undefined;
}

/** Every profile row this page can see, by module name. */
function rowsOf(ctx, packageName) {
  const loader = ctx.get('loader');
  if (loader === undefined || typeof loader.entries !== 'function') return [];
  const rows = [];
  for (const entry of loader.entries()) {
    if (entry?.options?.name !== packageName) continue;
    if (typeof entry.options.id !== 'string') continue;
    rows.push(entry);
  }
  return rows;
}

export const name = 'dsh-mcp-console';

// `webServer` is a hard dependency: the page has no other channel. The manager,
// editor, and plugin manager are probed per request, so a profile without one
// still serves the list and says what it cannot do.
export const inject = ['webServer'];

/**
 * Register the console API on the loopback Web server.
 * @param ctx - the Host plugin context.
 */
export function apply(ctx) {
  /**
   * Build the page's inventory.
   * @param options - `{ lang, expand }`.
   * @returns the list payload.
   */
  const inventory = (options) => {
    const lang = options.lang === 'en' ? 'en' : 'zh';
    const manager = ctx.get('mcpManager');
    const editor = ctx.get('configEditor');
    const plugins = ctx.get('pluginManager');
    const tools = allTools(ctx);

    const managed = new Map();
    if (manager !== undefined && typeof manager.list === 'function') {
      for (const server of manager.list()) managed.set(server.name, server);
    }

    const rows = [];
    const seen = new Set();

    // Generation 1: rows that register a server with the manager.
    for (const entry of rowsOf(ctx, SERVER_ROW_PACKAGE)) {
      const config = configOf(entry);
      const serverName = typeof config.serverName === 'string' ? config.serverName : entry.options.id;
      const server = managed.get(serverName);
      const own = toolsOf(tools, serverName);
      seen.add(serverName);
      rows.push({
        key: `row:${entry.options.id}`,
        name: serverName,
        rowId: entry.options.id,
        kind: 'row',
        // Whether the manager reports this server, so the page offers restart
        // and probe only where they can actually answer.
        managed: server !== undefined,
        manageable: true,
        toggleable: true,
        enabled: entry.disabled !== true,
        status: statusOf(server?.status ?? (entry.disabled === true ? { state: 'disabled' } : entry.fiber === undefined ? { state: 'failed', reason: 'load' } : undefined)),
        toolCount: own.length,
        transport: transportOf(config),
        tools: options.expand ? own : undefined,
        note: server === undefined ? 'unregistered' : undefined,
      });
    }

    // Generation 2: standalone client rows. 0.3 still mounts this plugin on its
    // own, but the bridge exports no connection status, so the registered tools
    // are the only evidence the handshake completed.
    for (const entry of rowsOf(ctx, CLIENT_ROW_PACKAGE)) {
      const config = configOf(entry);
      const serverName = typeof config.serverName === 'string' ? config.serverName : entry.options.id;
      const own = toolsOf(tools, serverName);
      seen.add(serverName);
      const enabled = entry.disabled !== true;
      rows.push({
        key: `row:${entry.options.id}`,
        name: serverName,
        rowId: entry.options.id,
        kind: 'client',
        managed: managed.has(serverName),
        manageable: true,
        toggleable: true,
        enabled,
        status: !enabled
          ? { state: 'disabled' }
          : own.length > 0
            ? { state: 'connected', detail: `${String(own.length)} tools` }
            : entry.fiber === undefined
              ? { state: 'failed', detail: 'row did not start' }
              : { state: 'unknown', detail: 'no status surface' },
        toolCount: own.length,
        transport: transportOf(config),
        tools: options.expand ? own : undefined,
      });
    }

    // Servers the manager reports without a row of their own: read-only here.
    for (const [serverName, server] of managed) {
      if (seen.has(serverName)) continue;
      const own = toolsOf(tools, serverName);
      rows.push({
        key: `srv:${serverName}`,
        name: serverName,
        rowId: null,
        kind: server.configured ? 'entry' : 'registered',
        managed: true,
        manageable: false,
        toggleable: false,
        enabled: server.status?.state !== 'disabled',
        status: statusOf(server.status),
        toolCount: own.length,
        transport: { kind: 'unknown', command: '', args: [], url: '', cwd: '', envKeys: [], headerKeys: [], toolLoading: 'eager' },
        tools: options.expand ? own : undefined,
        note: server.configured ? 'config.servers' : 'plugin registration',
      });
    }

    rows.sort((a, b) => a.name.localeCompare(b.name));

    return {
      ok: true,
      lang,
      revision: revisionOf(),
      capabilities: {
        manager: manager !== undefined && typeof manager.restart === 'function',
        probe: manager !== undefined && typeof manager.probe === 'function',
        editor: editor !== undefined && typeof editor.insert === 'function',
        pluginManager: plugins !== undefined && typeof plugins.setPluginEnabled === 'function',
      },
      rows,
    };
  };

  /**
   * A stamp that changes when the profile composition or the tool set changes,
   * so the page can tell a stale save from a current one.
   * @param ctx - the Host plugin context.
   * @returns the stamp text.
   */
  function revisionOf() {
    const loader = ctx.get('loader');
    let count = 0;
    if (loader !== undefined && typeof loader.entries === 'function') {
      for (const _entry of loader.entries()) count += 1;
    }
    return `${String(count)}:${String(allTools(ctx).length)}`;
  }

  /**
   * Persist a new server row, or the edited config of one.
   * @param body - the request body.
   * @param lang - message language.
   * @returns the result payload.
   */
  const save = async (body, lang) => {
    const editor = ctx.get('configEditor');
    if (editor === undefined || typeof editor.insert !== 'function') throw new Error(tr(lang, 'noEditor'));

    const serverName = String(body.name ?? '').trim();
    if (!SERVER_NAME.test(serverName)) throw new Error(tr(lang, 'badName'));

    const kind = body.transport === 'streamable-http' ? 'streamable-http' : 'stdio';
    if (body.transport !== 'stdio' && body.transport !== 'streamable-http') throw new Error(tr(lang, 'badTransport'));

    /** A string dictionary from the form, or undefined when it sent none. */
    const dictOf = (value) =>
      value !== null && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).map(([key, item]) => [String(key), String(item)]))
        : undefined;

    // Only the fields the form actually submitted are stated; the row schema
    // defaults the rest, and a field the client omitted is not a field the user
    // cleared. `transport` decides which half carries values so a switch from
    // one transport to the other cannot leave the other half's fields behind.
    const config = {
      serverName,
      transport: kind,
      command: kind === 'stdio' && body.command !== undefined ? String(body.command).trim() : '',
      ...(kind === 'stdio' && Array.isArray(body.args) ? { args: body.args.map(String) } : {}),
      ...(kind === 'stdio' && dictOf(body.env) !== undefined ? { env: dictOf(body.env) } : {}),
      ...(kind === 'stdio' && typeof body.cwd === 'string' ? { cwd: body.cwd.trim() } : {}),
      url: kind === 'streamable-http' && body.url !== undefined ? String(body.url).trim() : '',
      ...(kind === 'streamable-http' && dictOf(body.headers) !== undefined ? { headers: dictOf(body.headers) } : {}),
      ...(body.toolLoading === 'on-demand' || body.toolLoading === 'eager' ? { toolLoading: body.toolLoading } : {}),
    };
    if (kind === 'stdio' && config.command === '') throw new Error(tr(lang, 'noCommand'));
    if (kind === 'streamable-http' && config.url === '') throw new Error(tr(lang, 'noUrl'));

    // An explicit `rowId` addresses an edit. Without one this is a new server,
    // so a name another row already holds is refused instead of silently
    // rewriting that row's config.
    const addressing = typeof body.rowId === 'string' && body.rowId !== '';
    const rowId = addressing ? body.rowId : `${ROW_ID_PREFIX}${serverName}`;
    const existing = addressing ? findRow(ctx, rowId) : undefined;
    if (!addressing) {
      const taken = [...rowsOf(ctx, SERVER_ROW_PACKAGE), ...rowsOf(ctx, CLIENT_ROW_PACKAGE)].some(
        (row) => row.options.id === rowId || configOf(row).serverName === serverName,
      );
      if (taken) throw new Error(tr(lang, 'duplicate'));
    }

    if (existing === undefined) {
      if (addressing) throw new Error(tr(lang, 'noRow'));
      await editor.insert({ id: rowId, name: SERVER_ROW_PACKAGE, config });
      return { ok: true, action: 'created', rowId, message: tr(lang, 'saved', { name: serverName }) };
    }

    if (existing.options.name === CLIENT_ROW_PACKAGE) {
      // A client row's own `Config` requires fields this form does not show
      // (`startupTimeoutMs`, budgets, reconnect policy). Merge so the saved
      // config stays valid and only the edited fields move.
      await editor.editRow(existing, (current) => ({ ...current, ...config }));
      return { ok: true, action: 'updated', rowId, message: tr(lang, 'saved', { name: serverName }) };
    }
    if (existing.options.name !== SERVER_ROW_PACKAGE) throw new Error(tr(lang, 'noRow'));
    // A manager server row defaults every field it does not state, so replacing
    // its config whole is what makes a cleared field actually clear.
    await editor.editRow(existing, () => config);
    return { ok: true, action: 'updated', rowId, message: tr(lang, 'saved', { name: serverName }) };
  };

  /**
   * Switch one row on or off through the plugin manager's persisted override.
   * @param body - the request body.
   * @param lang - message language.
   * @returns the result payload.
   */
  const toggle = async (body, lang) => {
    const plugins = ctx.get('pluginManager');
    if (plugins === undefined || typeof plugins.setPluginEnabled !== 'function') throw new Error(tr(lang, 'noPlugins'));
    const rowId = String(body.rowId ?? '');
    const entry = findRow(ctx, rowId);
    if (entry === undefined) throw new Error(tr(lang, 'noRow'));
    const enabled = body.enabled !== false;
    // `listPlugins()` keys a row by its profile patch id, while
    // `setPluginEnabled()` takes the composed Loader identity it reports.
    const row = (await plugins.listPlugins()).find((item) => item.patchId === rowId);
    if (row === undefined) throw new Error(tr(lang, 'noRow'));
    await plugins.setPluginEnabled(row.entryId, enabled);
    return {
      ok: true,
      action: enabled ? 'enabled' : 'disabled',
      message: tr(lang, enabled ? 'enabled' : 'disabled', { name: configOf(entry).serverName ?? rowId }),
    };
  };

  /**
   * Remove a row the profile patch inserts.
   * @param body - the request body.
   * @param lang - message language.
   * @returns the result payload.
   */
  const remove = async (body, lang) => {
    const editor = ctx.get('configEditor');
    if (editor === undefined || typeof editor.remove !== 'function') throw new Error(tr(lang, 'noEditor'));
    const rowId = String(body.rowId ?? '');
    const entry = findRow(ctx, rowId);
    if (entry === undefined) throw new Error(tr(lang, 'noRow'));
    const label = configOf(entry).serverName ?? rowId;
    try {
      await editor.remove(entry);
    } catch (error) {
      // `remove()` refuses a row a bundle layer adds; say so instead of
      // forwarding its internal wording.
      if (/profile adds|not a row/i.test(String(error?.message ?? ''))) throw new Error(tr(lang, 'notInserted'));
      throw error;
    }
    return { ok: true, action: 'removed', message: tr(lang, 'removed', { name: label }) };
  };

  /**
   * Restart one managed server in place.
   * @param body - the request body.
   * @param lang - message language.
   * @returns the result payload.
   */
  const restart = async (body, lang) => {
    const manager = ctx.get('mcpManager');
    if (manager === undefined || typeof manager.restart !== 'function') throw new Error(tr(lang, 'noManager'));
    const serverName = String(body.name ?? '');
    if (!manager.list().some((server) => server.name === serverName)) throw new Error(tr(lang, 'unknownName', { name: serverName }));
    await manager.restart(serverName);
    return { ok: true, action: 'restarted', message: tr(lang, 'restarted', { name: serverName }) };
  };

  /**
   * Negotiate with one managed server without touching the live instance.
   * @param body - the request body.
   * @param lang - message language.
   * @returns the probe result.
   */
  const probe = async (body, lang) => {
    const manager = ctx.get('mcpManager');
    if (manager === undefined || typeof manager.probe !== 'function') throw new Error(tr(lang, 'noManager'));
    const serverName = String(body.name ?? '');
    if (!manager.list().some((server) => server.name === serverName)) throw new Error(tr(lang, 'unknownName', { name: serverName }));
    const result = await manager.probe(serverName, {});
    return { ok: true, action: 'probed', result };
  };

  /**
   * One request against the console API.
   * @param req - the HTTP request.
   * @param res - the HTTP response.
   */
  const handler = async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const route = url.pathname.slice(API_PREFIX.length) || '/';
    const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'zh';

    try {
      if (route === '/list' && req.method === 'GET') {
        sendJson(res, 200, inventory({ lang, expand: url.searchParams.get('expand') === '1' }));
        return;
      }
      if (req.method === 'POST') {
        const body = await readJson(req);
        switch (route) {
          case '/save':
            sendJson(res, 200, await save(body, lang));
            return;
          case '/toggle':
            sendJson(res, 200, await toggle(body, lang));
            return;
          case '/remove':
            sendJson(res, 200, await remove(body, lang));
            return;
          case '/restart':
            sendJson(res, 200, await restart(body, lang));
            return;
          case '/probe':
            sendJson(res, 200, await probe(body, lang));
            return;
          default:
            break;
        }
      }
      sendJson(res, 404, { ok: false, error: tr(lang, 'unknownRoute', { route }) });
    } catch (error) {
      sendJson(res, 400, { ok: false, error: String(error?.message ?? error) });
    }
  };

  ctx.effect(
    () =>
      ctx.webServer.register({
        kind: 'prefix',
        path: API_PREFIX,
        handler,
      }),
    'dsh-mcp-console: management API',
  );

  // The page reloads on demand and after every write; a status stream would
  // duplicate `mcpManager.watch()` without changing what the list shows.
}

export default { name, inject, apply };
