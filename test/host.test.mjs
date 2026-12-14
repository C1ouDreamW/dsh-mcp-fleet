/**
 * Host-half behaviour test: drive the real `apply()` through a fake Cordis
 * context. The fake services answer with the shapes the installed 0.3.0-rc.1
 * packages document, so this proves the request routing, the row generation
 * split, the persisted-write calls, and the refusal wording — without a live
 * Host, a browser cookie, or a real MCP child process.
 *
 * Run with `node test/host.test.mjs`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const { apply } = await import(join(root, 'lib/index.js'));

/** A Loader entry with the fields the console reads. */
function entry(id, name, config, extra = {}) {
  return {
    id: `include:${id}`,
    options: { id, name, config },
    parent: { tree: { ctx: { fiber: { entry: { id: 'include' } } } } },
    fiber: { uid: 1 },
    disabled: false,
    ...extra,
  };
}

/**
 * Build a fake Host context holding the services the console probes.
 * @param options - `{ entries, servers, tools }`.
 * @returns `{ ctx, calls, route }`.
 */
function fakeContext(options) {
  const calls = [];
  const route = { value: null };
  const entries = options.entries ?? [];
  const servers = options.servers ?? [];
  const tools = options.tools ?? [];

  const loader = {
    entries() {
      return entries.map((row) => row.entry)[Symbol.iterator]();
    },
  };
  const mcpManager = {
    list: () => servers.map((server) => ({ name: server.name, configured: server.configured ?? true, status: server.status })),
    restart: async (name) => {
      calls.push({ op: 'restart', name });
    },
    probe: async (name) => {
      calls.push({ op: 'probe', name });
      return { ok: true, toolNames: ['a', 'b'], truncated: false, durationMs: 12, closeConfirmed: true };
    },
  };
  const configEditor = {
    insert: async (row) => {
      calls.push({ op: 'insert', row });
    },
    editRow: async (target, change) => {
      calls.push({ op: 'editRow', id: target.options.id, next: change(structuredClone(target.options.config)) });
    },
    remove: async (target) => {
      calls.push({ op: 'remove', id: target.options.id });
      if (options.removeRefuses === true) throw new Error('Configuration entry "x" is not a row this profile adds');
    },
  };
  const pluginManager = {
    listPlugins: async () => entries.map((row) => ({ entryId: row.entry.id, patchId: row.entry.options.id })),
    setPluginEnabled: async (entryId, enabled) => {
      calls.push({ op: 'setPluginEnabled', entryId, enabled });
    },
  };
  const services = { loader, mcpManager, configEditor, pluginManager, tools: { getAll: () => tools } };

  const ctx = {
    get: (name) => services[name],
    effect: (factory) => {
      const dispose = factory();
      return () => {
        if (typeof dispose === 'function') dispose();
      };
    },
    webServer: {
      register: (registered) => {
        route.value = registered;
        return () => {
          route.value = null;
        };
      },
    },
    slots: undefined,
  };
  apply(ctx);
  return { ctx, calls, route };
}

/**
 * Invoke the registered handler once.
 * @param handler - the route handler.
 * @param method - HTTP method.
 * @param path - path with query.
 * @param body - JSON body or undefined.
 * @returns `{ status, payload }`.
 */
async function call(handler, method, path, body) {
  const request = {
    method,
    url: path,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body), 'utf8');
    },
  };
  const response = {
    status: 0,
    headers: {},
    body: '',
    writeHead(status, headers) {
      this.status = status;
      this.headers = headers;
    },
    end(chunk) {
      this.body = chunk ?? '';
    },
  };
  await handler(request, response);
  return { status: response.status, payload: JSON.parse(response.body === '' ? '{}' : response.body) };
}

const checks = [];
/** Record one check. */
function check(label, fn) {
  checks.push({ label, fn });
}

const serverRow = entry('mcp-server-docs', '@deepseek-ai/dsh-mcp-manager/server', {
  serverName: 'docs',
  transport: 'streamable-http',
  url: 'https://mcp.example.com/mcp',
  enabled: true,
});

const clientRow = entry(
  'rea-mcp',
  '@deepseek-ai/dsh-mcp-client',
  { serverName: 'rea', transport: 'stdio', command: 'npx', args: ['-y', 'rea'], env: {}, cwd: '' },
  { disabled: true, fiber: undefined },
);

const tools = [
  { name: 'mcp__docs__search', description: 'Search the docs' },
  { name: 'mcp__docs__fetch', description: 'Fetch a page' },
  { name: 'bash', description: 'Run a command' },
];

check('the route is a prefix route on /mcp-console', () => {
  const { route } = fakeContext({});
  assert.equal(route.value.kind, 'prefix');
  assert.equal(route.value.path, '/mcp-console');
  assert.equal(typeof route.value.handler, 'function');
});

check('GET /list lists both row generations with their status', async () => {
  const { route } = fakeContext({
    entries: [
      { entry: serverRow },
      { entry: clientRow },
    ],
    servers: [
      { name: 'docs', status: { state: 'connected', toolCount: 2, connectedAt: 1 } },
      { name: 'global-fleet', configured: false, status: { state: 'connecting', attempt: 2 } },
    ],
    tools,
  });
  const { status, payload } = await call(route.value.handler, 'GET', '/mcp-console/list?lang=zh');
  assert.equal(status, 200);
  assert.equal(payload.ok, true);
  assert.equal(payload.lang, 'zh');
  assert.deepEqual(
    payload.rows.map((row) => `${row.kind}:${row.name}`),
    ['row:docs', 'registered:global-fleet', 'client:rea'],
  );
  const byName = Object.fromEntries(payload.rows.map((row) => [row.name, row]));
  const docs = byName.docs;
  assert.equal(docs.status.state, 'connected');
  assert.equal(docs.toolCount, 2);
  assert.equal(docs.toggleable, true);
  assert.equal(docs.transport.kind, 'streamable-http');
  assert.equal(docs.transport.url, 'https://mcp.example.com/mcp');
  const rea = byName.rea;
  assert.equal(rea.enabled, false);
  assert.equal(rea.status.state, 'disabled');
  assert.equal(rea.toolCount, 0);
  const fleet = byName['global-fleet'];
  assert.equal(fleet.manageable, false);
  assert.equal(fleet.toggleable, false);
});

check('GET /list expands tool rows only when asked', async () => {
  const { route } = fakeContext({ entries: [{ entry: serverRow }], servers: [{ name: 'docs', status: { state: 'connected', toolCount: 2, connectedAt: 1 } }], tools });
  const plain = await call(route.value.handler, 'GET', '/mcp-console/list');
  assert.equal(plain.payload.rows[0].tools, undefined);
  const expanded = await call(route.value.handler, 'GET', '/mcp-console/list?expand=1');
  assert.deepEqual(expanded.payload.rows[0].tools.map((tool) => tool.name), ['search', 'fetch']);
  assert.equal(expanded.payload.rows[0].tools[0].description, 'Search the docs');
});

check('POST /save inserts a new manager server row', async () => {
  const { route, calls } = fakeContext({});
  const { status, payload } = await call(route.value.handler, 'POST', '/mcp-console/save?lang=zh', {
    name: 'weather',
    transport: 'stdio',
    command: 'uvx',
    args: ['weather-mcp'],
    env: { KEY: 'value' },
    toolLoading: 'on-demand',
  });
  assert.equal(status, 200);
  assert.equal(payload.action, 'created');
  const insert = calls.find((call_) => call_.op === 'insert');
  assert.equal(insert.row.id, 'mcp-server-weather');
  assert.equal(insert.row.name, '@deepseek-ai/dsh-mcp-manager/server');
  assert.deepEqual(insert.row.config, {
    serverName: 'weather',
    transport: 'stdio',
    command: 'uvx',
    args: ['weather-mcp'],
    env: { KEY: 'value' },
    url: '',
    toolLoading: 'on-demand',
  });
});

check('POST /save edits an existing manager row by replacing its config', async () => {
  const { route, calls } = fakeContext({ entries: [{ entry: serverRow }] });
  const { status, payload } = await call(route.value.handler, 'POST', '/mcp-console/save', {
    rowId: 'mcp-server-docs',
    name: 'docs',
    transport: 'stdio',
    command: 'node',
  });
  assert.equal(status, 200);
  assert.equal(payload.action, 'updated');
  const edit = calls.find((call_) => call_.op === 'editRow');
  assert.equal(edit.id, 'mcp-server-docs');
  // A manager row's schema defaults every unstated field, so an omitted field is
  // genuinely cleared by the replacement.
  assert.equal(edit.next.args, undefined);
  assert.equal(edit.next.headers, undefined);
  assert.equal(edit.next.url, '');
  assert.equal(edit.next.command, 'node');
});

check('POST /save merges into a client row so its own required fields survive', async () => {
  const { route, calls } = fakeContext({ entries: [{ entry: clientRow }] });
  const { status } = await call(route.value.handler, 'POST', '/mcp-console/save', {
    rowId: 'rea-mcp',
    name: 'rea',
    transport: 'stdio',
    command: 'uvx',
  });
  assert.equal(status, 200);
  const edit = calls.find((call_) => call_.op === 'editRow');
  assert.equal(edit.next.startupTimeoutMs, undefined);
  assert.equal(edit.next.serverName, 'rea');
  assert.equal(edit.next.command, 'uvx');
  assert.deepEqual(edit.next.args, ['-y', 'rea']);
});

check('POST /save refuses a bad name and an empty command', async () => {
  const { route, calls } = fakeContext({});
  const badName = await call(route.value.handler, 'POST', '/mcp-console/save?lang=en', { name: 'has space', transport: 'stdio', command: 'x' });
  assert.equal(badName.status, 400);
  assert.match(badName.payload.error, /1–32 letters/);
  const noCommand = await call(route.value.handler, 'POST', '/mcp-console/save?lang=zh', { name: 'ok', transport: 'stdio', command: '  ' });
  assert.equal(noCommand.status, 400);
  assert.match(noCommand.payload.error, /可执行命令/);
  const noUrl = await call(route.value.handler, 'POST', '/mcp-console/save?lang=zh', { name: 'ok2', transport: 'streamable-http', url: '' });
  assert.equal(noUrl.status, 400);
  assert.match(noUrl.payload.error, /URL/);
  assert.equal(calls.length, 0);
});

check('POST /save refuses a duplicate name', async () => {
  const { route } = fakeContext({ entries: [{ entry: serverRow }] });
  const { status, payload } = await call(route.value.handler, 'POST', '/mcp-console/save?lang=zh', { name: 'docs', transport: 'stdio', command: 'node' });
  assert.equal(status, 400);
  assert.match(payload.error, /同名/);
});

check('POST /toggle addresses the composed entry identity', async () => {
  const { route, calls } = fakeContext({ entries: [{ entry: clientRow }] });
  const { status, payload } = await call(route.value.handler, 'POST', '/mcp-console/toggle?lang=zh', { rowId: 'rea-mcp', enabled: true });
  assert.equal(status, 200);
  assert.equal(payload.action, 'enabled');
  assert.deepEqual(calls.find((call_) => call_.op === 'setPluginEnabled'), {
    op: 'setPluginEnabled',
    entryId: 'include:rea-mcp',
    enabled: true,
  });
});

check('POST /remove deletes a page-inserted row and reports a bundle refusal', async () => {
  const { route, calls } = fakeContext({ entries: [{ entry: serverRow }] });
  const ok = await call(route.value.handler, 'POST', '/mcp-console/remove?lang=zh', { rowId: 'mcp-server-docs' });
  assert.equal(ok.status, 200);
  assert.equal(ok.payload.action, 'removed');
  assert.equal(calls.find((call_) => call_.op === 'remove').id, 'mcp-server-docs');

  const refusing = fakeContext({ entries: [{ entry: serverRow }], removeRefuses: true });
  const refused = await call(refusing.route.value.handler, 'POST', '/mcp-console/remove?lang=zh', { rowId: 'mcp-server-docs' });
  assert.equal(refused.status, 400);
  assert.match(refused.payload.error, /本 profile 补丁插入的行/);
});

check('POST /restart and /probe reach the manager and refuse an unknown name', async () => {
  const { route, calls } = fakeContext({ servers: [{ name: 'docs', status: { state: 'failed', reason: 'gave-up' } }] });
  const restarted = await call(route.value.handler, 'POST', '/mcp-console/restart?lang=zh', { name: 'docs' });
  assert.equal(restarted.status, 200);
  assert.equal(calls.find((call_) => call_.op === 'restart').name, 'docs');

  const probed = await call(route.value.handler, 'POST', '/mcp-console/probe?lang=zh', { name: 'docs' });
  assert.equal(probed.status, 200);
  assert.equal(probed.payload.result.ok, true);
  assert.equal(probed.payload.result.toolNames.length, 2);

  const unknown = await call(route.value.handler, 'POST', '/mcp-console/probe?lang=zh', { name: 'nope' });
  assert.equal(unknown.status, 400);
  assert.match(unknown.payload.error, /未找到名为 nope/);
});

check('a profile without the manager, editor, or plugin manager still lists', async () => {
  const ctxCalls = [];
  const route = { value: null };
  apply({
    get: () => undefined,
    effect: (factory) => factory(),
    webServer: {
      register: (registered) => {
        route.value = registered;
        return () => {};
      },
    },
  });
  const { status, payload } = await call(route.value.handler, 'GET', '/mcp-console/list');
  assert.equal(status, 200);
  assert.deepEqual(payload.capabilities, { manager: false, probe: false, editor: false, pluginManager: false });
  assert.deepEqual(payload.rows, []);
  const refused = await call(route.value.handler, 'POST', '/mcp-console/save?lang=en', { name: 'x', transport: 'stdio', command: 'y' });
  assert.equal(refused.status, 400);
  assert.match(refused.payload.error, /no configuration editor/);
  assert.equal(ctxCalls.length, 0);
});

check('an unknown route answers 404 with the requested language', async () => {
  const { route } = fakeContext({});
  const zh = await call(route.value.handler, 'GET', '/mcp-console/nope?lang=zh');
  assert.equal(zh.status, 404);
  assert.match(zh.payload.error, /未知接口/);
  const en = await call(route.value.handler, 'GET', '/mcp-console/nope?lang=en');
  assert.match(en.payload.error, /Unknown route/);
});

check('status projection covers every managed state', async () => {
  const { route } = fakeContext({
    servers: [
      { name: 'a-disabled', status: { state: 'disabled' } },
      { name: 'b-connecting', status: { state: 'connecting', attempt: 1 } },
      { name: 'c-reconnecting', status: { state: 'reconnecting', attempt: 2, maxAttempts: 5, nextRetryAtMs: 1, lastError: 'boom' } },
      { name: 'd-waiting', status: { state: 'waiting-authorization', reason: 'missing', lastError: 'no grant' } },
      { name: 'e-failed-load', status: { state: 'failed', reason: 'load', lastError: 'schema rejected' } },
      { name: 'f-failed-cleanup', status: { state: 'failed', reason: 'cleanup', result: { closeConfirmed: false } } },
    ],
  });
  const { payload } = await call(route.value.handler, 'GET', '/mcp-console/list');
  const states = Object.fromEntries(payload.rows.map((row) => [row.name, row.status.state]));
  assert.deepEqual(states, {
    'a-disabled': 'disabled',
    'b-connecting': 'connecting',
    'c-reconnecting': 'reconnecting',
    'd-waiting': 'waiting-authorization',
    'e-failed-load': 'failed',
    'f-failed-cleanup': 'failed',
  });
  const cleanup = payload.rows.find((row) => row.name === 'f-failed-cleanup');
  assert.match(cleanup.status.detail, /cleanup/);
});

check('the package name and inject declaration match the manifest', () => {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const source = readFileSync(join(root, 'lib/index.js'), 'utf8');
  assert.match(source, new RegExp(`export const name = '${manifest.name}'`));
  assert.match(source, /export const inject = \['webServer'\]/);
});

let failed = 0;
for (const { label, fn } of checks) {
  try {
    await fn();
    console.log(`ok   ${label}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${label}\n     ${String(error.message).split('\n').join('\n     ')}`);
  }
}
console.log(failed === 0 ? '\nall host checks passed' : `\n${failed} host check(s) failed`);
if (failed > 0) process.exitCode = 1;
