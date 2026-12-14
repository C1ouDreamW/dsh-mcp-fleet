// Browser half of dsh-mcp-console: the "MCP 控制台" page inside Settings.
//
// Hand-written in the lazy-CJS bundle protocol (`window.__ModuleLoader__.load`
// with a factory returning cordis-plugin exports), so there is no build step:
// everything it needs at runtime is already in the shell's module table — React
// plus the shared UI packages it requires by specifier.
//
// It depends on exactly two stable contracts:
//   - `settings.section` and `settings.section.icon`, the additive settings
//     page seats; and
//   - its own Host half's JSON API on the same origin.
//
// The page renders its own markup and CSS rather than importing product
// internals, so a shell that rearranges its components does not break it. All
// copy goes through the Client locale service so it follows the UI language.
window.__ModuleLoader__.load({
  id: 'dsh-mcp-console',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    var react = require('react');
    var h = react.createElement;
    var useState = react.useState;
    var useEffect = react.useEffect;
    var useCallback = react.useCallback;

    /** Locale namespace and the API prefix its Host half registered. */
    var NS = 'dsh-mcp-console';
    var API_PREFIX = '/mcp-console';

    /** Section id; the icon seat selects its icon by this id. */
    var SECTION_ID = 'mcpc';

    var DICT = {
      zh: {
        nav: 'MCP 控制台',
        title: 'MCP 服务器',
        subtitle: '查看、添加、编辑、启停、重启与探活，全部写入当前 profile 的补丁层。',
        reload: '刷新',
        add: '添加服务器',
        empty: '还没有 MCP 服务器。',
        emptyHint: '点「添加服务器」粘贴命令或 URL，或从下面的只读条目里查看已配置的服务。',
        loading: '加载中…',
        failed: '读取失败：{error}',
        name: '名称',
        state: '状态',
        tools: '工具',
        kind: '来源',
        actions: '操作',
        edit: '编辑',
        remove: '删除',
        restart: '重启',
        probe: '探活',
        enable: '启用',
        disable: '停用',
        expand: '查看工具',
        collapse: '收起工具',
        noTools: '没有注册任何工具。',
        readOnly: '只读',
        readOnlyHint: '该条目不是本页插入的行，只能在配置文件里改。',
        kindRow: '独立行',
        kindClient: '客户端行',
        kindEntry: 'servers 配置',
        kindRegistered: '插件注册',
        stConnected: '已连接',
        stConnecting: '连接中',
        stReconnecting: '重连中',
        stDisabled: '已停用',
        stFailed: '失败',
        stWaiting: '等待授权',
        stUnknown: '未知',
        save: '保存',
        cancel: '取消',
        dialogAdd: '添加 MCP 服务器',
        dialogEdit: '编辑 {name}',
        fieldName: '服务器名',
        nameHint: '1–32 位字母、数字、下划线或连字符；也是工具前缀。',
        fieldTransport: '传输方式',
        fieldCommand: '命令',
        fieldArgs: '参数（每行一个）',
        fieldCwd: '工作目录（可选）',
        fieldUrl: 'URL',
        fieldEnv: '环境变量（每行 KEY=VALUE）',
        fieldHeaders: '请求头（每行 KEY: VALUE）',
        fieldLoading: '工具加载',
        loadingEager: '随会话加载',
        loadingOnDemand: '按需加载',
        saving: '保存中…',
        probing: '探活中…',
        confirmRemove: '删除 {name}？该行会从 profile 补丁层移除。',
        needEditor: '当前 profile 没有配置编辑器，添加与编辑不可用。',
        needManager: '当前 profile 没有 MCP 管理器，重启与探活不可用。',
        probeOk: '握手成功，服务端广告 {count} 个工具。',
        probeFail: '探活未通过：{error}',
        argsHint: '每行一个参数。',
        noStatus: '无状态接口',
      },
      en: {
        nav: 'MCP console',
        title: 'MCP servers',
        subtitle: 'List, add, edit, toggle, restart, and probe. Every write lands in the current profile\'s patch layer.',
        reload: 'Reload',
        add: 'Add server',
        empty: 'No MCP server yet.',
        emptyHint: 'Use Add server to paste a command or a URL, or read the configured servers below.',
        loading: 'Loading…',
        failed: 'Could not read: {error}',
        name: 'Name',
        state: 'State',
        tools: 'Tools',
        kind: 'Source',
        actions: 'Actions',
        edit: 'Edit',
        remove: 'Remove',
        restart: 'Restart',
        probe: 'Probe',
        enable: 'Enable',
        disable: 'Disable',
        expand: 'Show tools',
        collapse: 'Hide tools',
        noTools: 'No tool is registered.',
        readOnly: 'Read-only',
        readOnlyHint: 'This entry is not a row this page inserts, so it can only be changed in the configuration file.',
        kindRow: 'Server row',
        kindClient: 'Client row',
        kindEntry: 'servers entry',
        kindRegistered: 'Plugin registration',
        stConnected: 'Connected',
        stConnecting: 'Connecting',
        stReconnecting: 'Reconnecting',
        stDisabled: 'Disabled',
        stFailed: 'Failed',
        stWaiting: 'Waiting for authorization',
        stUnknown: 'Unknown',
        save: 'Save',
        cancel: 'Cancel',
        dialogAdd: 'Add an MCP server',
        dialogEdit: 'Edit {name}',
        fieldName: 'Server name',
        nameHint: '1–32 letters, digits, underscores, or hyphens; also the tool prefix.',
        fieldTransport: 'Transport',
        fieldCommand: 'Command',
        fieldArgs: 'Arguments (one per line)',
        fieldCwd: 'Working directory (optional)',
        fieldUrl: 'URL',
        fieldEnv: 'Environment (KEY=VALUE per line)',
        fieldHeaders: 'Headers (KEY: VALUE per line)',
        fieldLoading: 'Tool loading',
        loadingEager: 'With the session',
        loadingOnDemand: 'On demand',
        saving: 'Saving…',
        probing: 'Probing…',
        confirmRemove: 'Remove {name}? Its row leaves the profile patch layer.',
        needEditor: 'This profile has no configuration editor, so adding and editing are unavailable.',
        needManager: 'This profile has no MCP manager, so restart and probe are unavailable.',
        probeOk: 'Handshake succeeded; the server advertises {count} tools.',
        probeFail: 'Probe did not pass: {error}',
        argsHint: 'One argument per line.',
        noStatus: 'No status surface',
      },
    };

    /** `{key}` substitution over the active dictionary. */
    function makeT(locale) {
      var table = DICT[locale === 'en' ? 'en' : 'zh'];
      return function t(key, params) {
        var text = table[key] ?? key;
        return params === undefined
          ? text
          : text.replace(/\{(\w+)\}/g, function (_, name) {
              return String(params[name] ?? '');
            });
      };
    }

    /** Turn `A=1\nB=2` into an object, ignoring blank and malformed lines. */
    function linesToMap(text, separator) {
      var out = {};
      String(text ?? '')
        .split(/\r?\n/)
        .forEach(function (line) {
          var trimmed = line.trim();
          if (trimmed === '' || trimmed.startsWith('#')) return;
          var at = trimmed.indexOf(separator);
          if (at <= 0) return;
          out[trimmed.slice(0, at).trim()] = trimmed.slice(at + separator.length).trim();
        });
      return out;
    }

    /** Render an object as `A=1` lines. */
    function mapToLines(map, separator) {
      return Object.keys(map ?? {})
        .map(function (key) {
          return key + separator + ' ' + String(map[key]);
        })
        .join('\n');
    }

    /** Call the Host half. */
    function api(route, body, locale) {
      var query = '?lang=' + (locale === 'en' ? 'en' : 'zh');
      var isRead = body === undefined;
      return fetch(API_PREFIX + route + query, {
        method: isRead ? 'GET' : 'POST',
        headers: isRead ? undefined : { 'content-type': 'application/json' },
        body: isRead ? undefined : JSON.stringify(body),
      })
        .then(function (response) {
          return response
            .json()
            .catch(function () {
              return {};
            })
            .then(function (payload) {
              if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
              return payload;
            });
        });
    }

    /** Inline SVG glyph; one stroked path set. */
    function Icon(props) {
      return h(
        'svg',
        {
          width: props.size || 14,
          height: props.size || 14,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        props.path,
      );
    }

    var PATHS = {
      plug: h('path', { d: 'M6 2v3M10 2v3M4.5 5h7v3a3.5 3.5 0 0 1-3.5 3.5A3.5 3.5 0 0 1 4.5 8V5ZM8 11.5V14' }),
      plus: h('path', { d: 'M8 3v10M3 8h10' }),
      refresh: h('path', { d: 'M13 8a5 5 0 1 1-1.5-3.5M13 2.5V5h-2.5' }),
      edit: h('path', { d: 'M10.5 2.5l3 3L6 13H3v-3l7.5-7.5Z' }),
      trash: h('path', { d: 'M3 5h10M6.5 5V3h3v2M5 5l.6 8h4.8L11 5' }),
      play: h('path', { d: 'M5 3.5l7 4.5-7 4.5v-9Z' }),
      pulse: h('path', { d: 'M1.5 8h3L6 4.5 8 11.5l1.5-3.5h5' }),
      chevron: h('path', { d: 'M5 6l3 3 3-3' }),
      close: h('path', { d: 'M4 4l8 8M12 4l-8 8' }),
    };

    /** One-time stylesheet, keyed by a data attribute so HMR re-adds it once. */
    function installStyles() {
      var existing = document.querySelector('style[data-mcpc-style]');
      if (existing !== null) return function () {};
      var style = document.createElement('style');
      style.setAttribute('data-mcpc-style', '');
      style.textContent = [
        '.mcpc{display:flex;flex-direction:column;gap:16px;color:var(--dsw-alias-label-primary);font-size:14px}',
        '.mcpc-head{display:flex;flex-direction:column;gap:4px}',
        '.mcpc-title{margin:0;font-size:18px;font-weight:600}',
        '.mcpc-sub{margin:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:18px}',
        '.mcpc-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
        '.mcpc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 10px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:1;white-space:nowrap;flex:0 0 auto;cursor:pointer}',
        '.mcpc-btn:hover{border-color:var(--dsw-alias-border-l2)}',
        '.mcpc-btn[disabled]{opacity:.45;cursor:default}',
        '.mcpc-btn.primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:#fff}',
        '.mcpc-btn.icon{width:28px;padding:0;justify-content:center}',
        '.mcpc-btn.danger:hover{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
        '.mcpc-card{border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}',
        '.mcpc-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 12px;border-top:1px solid var(--dsw-alias-border-l1)}',
        '.mcpc-row:first-child{border-top:0}',
        '.mcpc-row.disabled .mcpc-name{color:var(--dsw-alias-label-secondary)}',
        '.mcpc-main{min-width:0;display:flex;flex-direction:column;gap:3px}',
        '.mcpc-name{font-weight:500;display:flex;align-items:center;gap:6px;min-width:0;white-space:nowrap}',
        '.mcpc-name span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.mcpc-meta{display:flex;align-items:center;gap:8px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}',
        '.mcpc-meta i{font-style:normal;opacity:.5}',
        '.mcpc-meta b{font-weight:400;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
        '.mcpc-side{display:flex;align-items:center;gap:8px;flex:0 0 auto}',
        '.mcpc-sub2{color:var(--dsw-alias-label-secondary);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.mcpc-chip{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;font-size:12px;border:1px solid var(--dsw-alias-border-l1);white-space:nowrap}',
        '.mcpc-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}',
        '.mcpc-chip.connected .mcpc-dot{background:var(--dsw-alias-state-success-primary)}',
        '.mcpc-chip.failed .mcpc-dot{background:var(--dsw-alias-state-error-primary)}',
        '.mcpc-chip.connecting .mcpc-dot,.mcpc-chip.reconnecting .mcpc-dot{background:var(--dsw-alias-state-warn-primary)}',
        '.mcpc-chip.waiting-authorization .mcpc-dot{background:var(--dsw-alias-state-warn-primary)}',
        '.mcpc-acts{display:flex;gap:4px;justify-content:flex-end;flex-wrap:nowrap;flex:0 0 auto}',
        '.mcpc-tools{padding:6px 12px 12px 12px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}',
        '.mcpc-tool{display:flex;gap:10px;padding:5px 0;font-size:12px;align-items:baseline}',
        '.mcpc-tool code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--dsw-alias-brand-primary)}',
        '.mcpc-tool span{color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
        '.mcpc-empty{padding:28px 16px;text-align:center;color:var(--dsw-alias-label-secondary);font-size:13px;display:flex;flex-direction:column;gap:6px;align-items:center}',
        '.mcpc-notice{padding:8px 10px;border-radius:8px;font-size:12px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2)}',
        '.mcpc-notice.error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
        '.mcpc-overlay{position:fixed;inset:0;background:rgba(0,0,0,.42);display:flex;align-items:center;justify-content:center;z-index:60;padding:24px}',
        '.mcpc-dialog{width:min(640px,100%);max-height:86vh;overflow:auto;border-radius:12px;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);box-shadow:0 18px 48px rgba(0,0,0,.28)}',
        '.mcpc-dialog header{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--dsw-alias-border-l1)}',
        '.mcpc-dialog h3{margin:0;font-size:15px;font-weight:600}',
        '.mcpc-form{display:flex;flex-direction:column;gap:12px;padding:16px}',
        '.mcpc-field{display:flex;flex-direction:column;gap:5px}',
        '.mcpc-field label{font-size:12px;color:var(--dsw-alias-label-secondary)}',
        '.mcpc-field small{font-size:11px;color:var(--dsw-alias-label-secondary)}',
        '.mcpc-input,.mcpc-area,.mcpc-select{width:100%;box-sizing:border-box;padding:7px 9px;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;font-family:inherit}',
        '.mcpc-area{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;min-height:62px;resize:vertical}',
        '.mcpc-dialog footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-l1)}',
      ].join('\n');
      document.head.appendChild(style);
      return function () {
        style.remove();
      };
    }

    /** A labelled text input. */
    function Field(props) {
      return h(
        'div',
        { className: 'mcpc-field' },
        h('label', { htmlFor: props.id }, props.label),
        props.multiline === true
          ? h('textarea', {
              id: props.id,
              className: 'mcpc-area',
              value: props.value,
              spellCheck: false,
              placeholder: props.placeholder,
              onChange: function (event) {
                props.onChange(event.target.value);
              },
            })
          : h('input', {
              id: props.id,
              className: 'mcpc-input',
              value: props.value,
              spellCheck: false,
              placeholder: props.placeholder,
              onChange: function (event) {
                props.onChange(event.target.value);
              },
            }),
        props.hint === undefined ? null : h('small', {}, props.hint),
      );
    }

    /** The add/edit dialog. */
    function ServerDialog(props) {
      var t = props.t;
      var initial = props.server;
      var editing = initial !== null;
      var [name, setName] = useState(initial === null ? '' : initial.name);
      var [transport, setTransport] = useState(initial === null ? 'stdio' : initial.transport.kind === 'streamable-http' ? 'streamable-http' : 'stdio');
      var [command, setCommand] = useState(initial === null ? '' : initial.transport.command);
      var [args, setArgs] = useState(initial === null ? '' : initial.transport.args.join('\n'));
      var [cwd, setCwd] = useState(initial === null ? '' : initial.transport.cwd);
      var [url, setUrl] = useState(initial === null ? '' : initial.transport.url);
      var [env, setEnv] = useState('');
      var [headers, setHeaders] = useState('');
      var [loading, setLoading] = useState(initial === null ? 'eager' : initial.transport.toolLoading);
      var [busy, setBusy] = useState(false);
      var [error, setError] = useState(null);

      var submit = function () {
        setBusy(true);
        setError(null);
        api(
          '/save',
          {
            rowId: initial === null ? undefined : initial.rowId,
            name: name.trim(),
            transport: transport,
            command: command,
            args: args.split(/\r?\n/).map(function (line) {
              return line.trim();
            }).filter(Boolean),
            cwd: cwd,
            url: url,
            env: linesToMap(env, '='),
            headers: linesToMap(headers, ':'),
            toolLoading: loading,
          },
          props.locale,
        )
          .then(function () {
            setBusy(false);
            props.onDone();
          })
          .catch(function (failure) {
            setBusy(false);
            setError(String(failure.message ?? failure));
          });
      };

      return h(
        'div',
        {
          className: 'mcpc-overlay',
          role: 'presentation',
          onClick: function (event) {
            if (event.target === event.currentTarget) props.onClose();
          },
        },
        h(
          'div',
          { className: 'mcpc-dialog', role: 'dialog', 'aria-modal': 'true' },
          h(
            'header',
            {},
            h('h3', {}, editing ? t('dialogEdit', { name: initial.name }) : t('dialogAdd')),
            h(
              'button',
              { type: 'button', className: 'mcpc-btn icon', onClick: props.onClose, 'aria-label': t('cancel') },
              h(Icon, { path: PATHS.close }),
            ),
          ),
          h(
            'div',
            { className: 'mcpc-form' },
            h(Field, { id: 'mcpc-name', label: t('fieldName'), value: name, hint: t('nameHint'), onChange: setName }),
            h(
              'div',
              { className: 'mcpc-field' },
              h('label', { htmlFor: 'mcpc-transport' }, t('fieldTransport')),
              h(
                'select',
                {
                  id: 'mcpc-transport',
                  className: 'mcpc-select',
                  value: transport,
                  onChange: function (event) {
                    setTransport(event.target.value);
                  },
                },
                h('option', { value: 'stdio' }, 'stdio'),
                h('option', { value: 'streamable-http' }, 'streamable-http'),
              ),
            ),
            transport === 'stdio'
              ? h(Field, { id: 'mcpc-cmd', label: t('fieldCommand'), value: command, placeholder: 'npx', onChange: setCommand })
              : null,
            transport === 'stdio'
              ? h(Field, {
                  id: 'mcpc-args',
                  label: t('fieldArgs'),
                  value: args,
                  multiline: true,
                  hint: t('argsHint'),
                  onChange: setArgs,
                })
              : null,
            transport === 'stdio'
              ? h(Field, { id: 'mcpc-cwd', label: t('fieldCwd'), value: cwd, onChange: setCwd })
              : null,
            transport === 'streamable-http'
              ? h(Field, { id: 'mcpc-url', label: t('fieldUrl'), value: url, placeholder: 'https://mcp.example.com/mcp', onChange: setUrl })
              : null,
            transport === 'stdio'
              ? h(Field, { id: 'mcpc-env', label: t('fieldEnv'), value: env, multiline: true, onChange: setEnv })
              : h(Field, { id: 'mcpc-headers', label: t('fieldHeaders'), value: headers, multiline: true, onChange: setHeaders }),
            h(
              'div',
              { className: 'mcpc-field' },
              h('label', { htmlFor: 'mcpc-loading' }, t('fieldLoading')),
              h(
                'select',
                {
                  id: 'mcpc-loading',
                  className: 'mcpc-select',
                  value: loading,
                  onChange: function (event) {
                    setLoading(event.target.value);
                  },
                },
                h('option', { value: 'eager' }, t('loadingEager')),
                h('option', { value: 'on-demand' }, t('loadingOnDemand')),
              ),
            ),
            error === null ? null : h('div', { className: 'mcpc-notice error' }, error),
          ),
          h(
            'footer',
            {},
            h('button', { type: 'button', className: 'mcpc-btn', onClick: props.onClose }, t('cancel')),
            h('button', { type: 'button', className: 'mcpc-btn primary', disabled: busy, onClick: submit }, busy ? t('saving') : t('save')),
          ),
        ),
      );
    }

    /**
     * The settings page. `t` and `locale` arrive from `Bound` below, because a
     * section receives only the shell's owner props (`close`) and the standard
     * hooks — the locale service is reached through the plugin's own scope.
     */
    function McpConsolePage(props) {
      var locale = props.locale;
      var t = props.t;
      var [state, setState] = useState({ status: 'loading', data: null, error: null });
      var [expanded, setExpanded] = useState({});
      var [dialog, setDialog] = useState(null);
      var [notice, setNotice] = useState(null);
      var [busy, setBusy] = useState(null);

      var load = useCallback(
        function () {
          var expand = Object.keys(expanded).some(function (key) {
            return expanded[key];
          });
          return api('/list' + (expand ? '&expand=1' : ''), undefined, locale)
            .then(function (data) {
              setState({ status: 'ready', data: data, error: null });
            })
            .catch(function (error) {
              setState({ status: 'error', data: null, error: String(error.message ?? error) });
            });
        },
        [expanded, locale],
      );

      useEffect(function () {
        void load();
      }, [load]);

      var run = function (key, route, body) {
        setBusy(key);
        setNotice(null);
        return api(route, body, locale)
          .then(function (result) {
            setBusy(null);
            if (result.message !== undefined) setNotice({ text: result.message, error: false });
            if (result.action === 'probed') {
              var probe = result.result ?? {};
              setNotice({
                text:
                  probe.ok === true
                    ? t('probeOk', { count: (probe.toolNames ?? []).length })
                    : t('probeFail', { error: String(probe.error ?? probe.reason ?? 'unknown') }),
                error: probe.ok !== true,
              });
            }
            return load();
          })
          .catch(function (error) {
            setBusy(null);
            setNotice({ text: String(error.message ?? error), error: true });
          });
      };

      var data = state.data;
      var rows = data === null ? [] : data.rows;
      var caps = data === null ? {} : data.capabilities;

      var toggleExpand = function (key) {
        setExpanded(
          Object.assign({}, expanded, (function () {
            var next = {};
            next[key] = !expanded[key];
            return next;
          })()),
        );
      };

      var statusLabel = function (status) {
        switch (status.state) {
          case 'connected':
            return t('stConnected');
          case 'connecting':
            return t('stConnecting');
          case 'reconnecting':
            return t('stReconnecting');
          case 'disabled':
            return t('stDisabled');
          case 'failed':
            return t('stFailed');
          case 'waiting-authorization':
            return t('stWaiting');
          default:
            return t('stUnknown');
        }
      };

      var kindLabel = function (row) {
        if (row.kind === 'row') return t('kindRow');
        if (row.kind === 'client') return t('kindClient');
        if (row.kind === 'entry') return t('kindEntry');
        if (row.kind === 'registered') return t('kindRegistered');
        return String(row.kind);
      };

      var body = null;
      if (state.status === 'loading' && data === null) {
        body = h('div', { className: 'mcpc-empty' }, t('loading'));
      } else if (state.status === 'error') {
        body = h('div', { className: 'mcpc-empty' }, h('div', { className: 'mcpc-notice error' }, t('failed', { error: state.error })));
      } else if (rows.length === 0) {
        body = h(
          'div',
          { className: 'mcpc-empty' },
          h('div', {}, t('empty')),
          h('div', {}, t('emptyHint')),
        );
      } else {
        body = h(
          'div',
          { className: 'mcpc-card' },
          rows.map(function (row) {
            var key = row.key;
            var open = expanded[key] === true;
            var working = busy === key;
            return h(
              'div',
              { key: key },
              h(
                'div',
                { className: 'mcpc-row' + (row.enabled ? '' : ' disabled') },
                h(
                  'div',
                  { className: 'mcpc-main' },
                  h(
                    'div',
                    { className: 'mcpc-name' },
                    h('span', {}, row.name),
                    row.manageable ? null : h('span', { className: 'mcpc-chip', title: t('readOnlyHint') }, t('readOnly')),
                  ),
                  h(
                    'div',
                    { className: 'mcpc-meta' },
                    h('span', {}, kindLabel(row)),
                    h('i', {}, '·'),
                    h(
                      'b',
                      { title: row.transport.kind === 'streamable-http' ? row.transport.url : [row.transport.command].concat(row.transport.args).join(' ') },
                      row.transport.kind === 'streamable-http'
                        ? row.transport.url
                        : [row.transport.command].concat(row.transport.args).join(' '),
                    ),
                  ),
                ),
                h(
                  'div',
                  { className: 'mcpc-side' },
                  h(
                    'span',
                    { className: 'mcpc-chip ' + String(row.status.state), title: row.status.detail ?? '' },
                    h('i', { className: 'mcpc-dot' }),
                    statusLabel(row.status),
                  ),
                  h(
                    'span',
                    { className: 'mcpc-chip', title: t('tools') },
                    row.toolCount + (locale === 'en' ? (row.toolCount === 1 ? ' tool' : ' tools') : ' 个工具'),
                  ),
                  h(
                    'div',
                    { className: 'mcpc-acts' },
                    row.toolCount > 0
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn icon',
                            title: open ? t('collapse') : t('expand'),
                            onClick: function () {
                              toggleExpand(key);
                            },
                          },
                          h(Icon, { path: PATHS.chevron }),
                        )
                      : null,
                    row.toggleable === true && caps.pluginManager
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn',
                            disabled: working,
                            onClick: function () {
                              void run(key, '/toggle', { rowId: row.rowId, enabled: !row.enabled });
                            },
                          },
                          row.enabled ? t('disable') : t('enable'),
                        )
                      : null,
                    row.managed === true && caps.manager
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn icon',
                            title: t('restart'),
                            disabled: working,
                            onClick: function () {
                              void run(key, '/restart', { name: row.name });
                            },
                          },
                          h(Icon, { path: PATHS.play }),
                        )
                      : null,
                    row.managed === true && caps.probe
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn icon',
                            title: t('probe'),
                            disabled: working,
                            onClick: function () {
                              void run(key, '/probe', { name: row.name });
                            },
                          },
                          h(Icon, { path: PATHS.pulse }),
                        )
                      : null,
                    row.manageable === true && caps.editor
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn icon',
                            title: t('edit'),
                            onClick: function () {
                              setDialog({ kind: 'edit', server: row });
                            },
                          },
                          h(Icon, { path: PATHS.edit }),
                        )
                      : null,
                    row.manageable === true && caps.editor
                      ? h(
                          'button',
                          {
                            type: 'button',
                            className: 'mcpc-btn icon danger',
                            title: t('remove'),
                            disabled: working,
                            onClick: function () {
                              if (!window.confirm(t('confirmRemove', { name: row.name }))) return;
                              void run(key, '/remove', { rowId: row.rowId });
                            },
                          },
                          h(Icon, { path: PATHS.trash }),
                        )
                      : null,
                  ),
                ),
              ),
              open
                ? h(
                    'div',
                    { className: 'mcpc-tools' },
                    (row.tools ?? []).length === 0
                      ? h('div', { className: 'mcpc-tool' }, h('span', {}, t('noTools')))
                      : row.tools.map(function (tool) {
                          return h(
                            'div',
                            { key: tool.name, className: 'mcpc-tool' },
                            h('code', {}, tool.name),
                            h('span', {}, tool.description),
                          );
                        }),
                  )
                : null,
            );
          }),
        );
      }

      return h(
        'div',
        { className: 'mcpc' },
        h(
          'div',
          { className: 'mcpc-head' },
          h('h2', { className: 'mcpc-title' }, t('title')),
          h('p', { className: 'mcpc-sub' }, t('subtitle')),
        ),
        h(
          'div',
          { className: 'mcpc-bar' },
          h(
            'button',
            {
              type: 'button',
              className: 'mcpc-btn',
              onClick: function () {
                void load();
              },
            },
            h(Icon, { path: PATHS.refresh }),
            t('reload'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'mcpc-btn primary',
              disabled: !caps.editor,
              title: caps.editor ? undefined : t('needEditor'),
              onClick: function () {
                setDialog({ kind: 'add', server: null });
              },
            },
            h(Icon, { path: PATHS.plus }),
            t('add'),
          ),
          caps.manager ? null : h('span', { className: 'mcpc-sub2' }, t('needManager')),
        ),
        notice === null
          ? null
          : h('div', { className: 'mcpc-notice' + (notice.error ? ' error' : '') }, notice.text),
        body,
        dialog === null
          ? null
          : h(ServerDialog, {
              t: t,
              locale: locale,
              server: dialog.server,
              onClose: function () {
                setDialog(null);
              },
              onDone: function () {
                setDialog(null);
                void load();
              },
            }),
      );
    }

    /** The nav glyph the shell asks for beside the section title. */
    function NavIcon(props) {
      return h(Icon, { path: PATHS.plug, size: props.size || 16 });
    }

    /**
     * Bind the page to the plugin's locale scope. A registered section receives
     * the shell's owner props and standard hooks only, so the locale service is
     * read here and re-read whenever the active locale changes.
     * @param props - `{ scope }`, the registering plugin's client scope.
     */
    function Bound(props) {
      var locale = props.scope.get('locale');
      var read = function () {
        if (locale === undefined) return 'zh';
        try {
          return locale.getSnapshot().active === 'en' ? 'en' : 'zh';
        } catch (_error) {
          return 'zh';
        }
      };
      var [active, setActive] = useState(read);
      useEffect(function () {
        if (locale === undefined || typeof locale.subscribe !== 'function') return undefined;
        return locale.subscribe(function () {
          setActive(read());
        });
      }, [locale]);
      return h(McpConsolePage, { locale: active, t: makeT(active) });
    }

    exports.inject = ['slots'];
    exports.apply = function apply(ctx) {
      var cleanup = installStyles();
      ctx.effect(function () {
        return cleanup;
      }, 'dsh-mcp-console: stylesheet');

      var locale = ctx.get('locale');
      if (locale !== undefined && typeof locale.register === 'function') {
        ctx.effect(function () {
          return locale.register(NS, { zh: DICT.zh, en: DICT.en });
        }, 'dsh-mcp-console: dictionaries');
      }
      var t = function (key, params) {
        if (locale !== undefined && typeof locale.bind === 'function') {
          try {
            return locale.bind(NS)(key, params);
          } catch (_error) {
            /* fall through to the built-in dictionary */
          }
        }
        return makeT('zh')(key, params);
      };

      if (ctx.slots === undefined) {
        throw new Error('[dsh-mcp-console] the slots service is unavailable, so the page cannot be registered');
      }
      /** The client scope the two registrations close over. */
      var scope = ctx;
      ctx.effect(function () {
        return ctx.slots.inject('settings.section', function () {
          return ctx.slots.register(
            {
              name: 'settings.section',
              id: SECTION_ID,
              order: 36,
              label: function () {
                return t('nav');
              },
              locale: NS,
            },
            function McpConsoleSection() {
              return h(Bound, { scope: scope });
            },
          );
        });
      }, 'dsh-mcp-console: settings section');

      ctx.effect(function () {
        return ctx.slots.inject('settings.section.icon', function () {
          return ctx.slots.register({ name: 'settings.section.icon', id: SECTION_ID, locale: NS }, NavIcon);
        });
      }, 'dsh-mcp-console: settings section icon');
    };

    return module.exports;
  },
});
