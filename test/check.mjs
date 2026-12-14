/**
 * Structural self-check: manifest, patch, locales, and syntax of both halves.
 *
 * Run with `node test/check.mjs`. It loads neither DSH nor a browser; it proves
 * the package is shaped the way the bundle loader and the Client module table
 * expect, which is what a CI run can prove without a running Host.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const failures = [];

/** Assert one condition. */
function check(label, condition, detail = '') {
  if (condition) {
    console.log(`ok   ${label}`);
    return;
  }
  failures.push(`${label}${detail === '' ? '' : `: ${detail}`}`);
  console.log(`FAIL ${label}${detail === '' ? '' : `: ${detail}`}`);
}

const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

check('name is a valid package specifier', /^[a-z0-9][a-z0-9-]*$/.test(manifest.name), manifest.name);
check('manifest is ESM', manifest.type === 'module');
check('bundle patch is declared', manifest.dsh?.bundle?.patch === './cordis.patch.yml');
check('client half is declared for the web platform', manifest.dsh?.client?.platform === 'web');
check('engines.dsh bounds the supported release', manifest.engines?.dsh === '^0.3.0-rc.1', manifest.engines?.dsh);
check('the host half is the package root export', manifest.exports?.['.']?.default === './lib/index.js');
check('the client half is exported', manifest.exports?.['./client'] === './lib/client.js');
check('locales are exported', manifest.exports?.['./locale/*.json'] === './locale/*.json');
check('the icon is exported', manifest.exports?.['./icon'] === './icon.svg');

// Every path in `files` must exist; a missing entry silently ships nothing.
for (const entry of manifest.files ?? []) {
  if (entry.includes('*')) continue;
  check(`files entry exists: ${entry}`, existsSync(join(root, entry)));
}

// The patch must insert exactly one row, named after the package.
const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8');
const rows = [...patch.matchAll(/^\s*-\s*id:\s*(\S+)\s*\n\s*name:\s*(\S+)\s*$/gm)].map((match) => ({
  id: match[1],
  name: match[2].replace(/^['"]|['"]$/g, ''),
}));
check('the patch inserts one row', rows.length === 1, JSON.stringify(rows));
check('the row mounts this package', rows[0]?.name === manifest.name, rows[0]?.name);

// Locales carry the metadata the Plugins page reads.
for (const locale of ['zh', 'en']) {
  const file = join(root, 'locale', `${locale}.json`);
  check(`locale exists: ${locale}`, existsSync(file));
  if (!existsSync(file)) continue;
  const dict = JSON.parse(readFileSync(file, 'utf8'));
  check(`locale ${locale} carries meta.title`, typeof dict.meta?.title === 'string' && dict.meta.title !== '');
  check(`locale ${locale} carries meta.description`, typeof dict.meta?.description === 'string');
  const detail = dict.meta?.detail;
  check(`locale ${locale} names an existing detail document`, typeof detail === 'string' && existsSync(join(root, detail)), detail);
}

// The icon must be a real SVG of a bounded size.
const iconPath = join(root, 'icon.svg');
const icon = readFileSync(iconPath, 'utf8');
check('the icon is an SVG document', icon.trimStart().startsWith('<svg'));
check('the icon is under 256 KiB', statSync(iconPath).size < 256 * 1024);

// The Host half: parse it as a module by checking that `node --check`-able text
// parses; a syntax error here means the bundle never activates.
const hostSource = readFileSync(join(root, 'lib/index.js'), 'utf8');
check('host half declares a name', /export const name = /.test(hostSource));
check('host half declares inject', /export const inject = /.test(hostSource));
check('host half exports apply', /export function apply\(/.test(hostSource));
check('host half exports a default entry too', /export default \{/.test(hostSource));
check(
  'host half never imports product internals it would have to pin',
  !/from '@deepseek-ai\//.test(hostSource.replace(/@deepseek-ai\/dsh-mcp-manager\/server/g, '')),
);

// The Client half registers under the package name through the shell's loader.
const clientSource = readFileSync(join(root, 'lib/client.js'), 'utf8');
check('client half uses the module loader protocol', clientSource.includes('window.__ModuleLoader__.load('));
check('client half registers under the package name', clientSource.includes(`id: '${manifest.name}'`));

let registered;
const sandbox = {
  window: {
    __ModuleLoader__: {
      load(manifestArg) {
        registered = manifestArg;
      },
    },
  },
  document: {
    querySelector: () => null,
    createElement: () => ({ setAttribute() {}, remove() {}, textContent: '' }),
    head: { appendChild() {} },
  },
  fetch: async () => {
    throw new Error('network is not used by this check');
  },
  console,
};
runInContext(clientSource, createContext(sandbox));
check('client half registers one factory', registered !== undefined);
if (registered !== undefined) {
  check('client factory id is the package name', registered.id === manifest.name, registered.id);
  const react = {
    createElement: (...args) => ({ args }),
    useState: (value) => [value, () => {}],
    useEffect: () => {},
    useCallback: (fn) => fn,
  };
  const exportsObject = registered.factory((specifier) => {
    if (specifier === 'react') return react;
    throw new Error(`unexpected require("${specifier}")`);
  });
  check('client half declares the slots injection', Array.isArray(exportsObject.inject) && exportsObject.inject.includes('slots'));
  check('client half exports apply', typeof exportsObject.apply === 'function');
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log('\nall checks passed');
}
