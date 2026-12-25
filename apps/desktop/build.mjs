// Gathers what the desktop app ships: the shell, the server, the built web app and PostgreSQL.
// node build.mjs [win32|linux|darwin]   (the default is this computer)
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
const out = path.join(here, 'build');
const platform = process.argv[2] ?? process.platform;
rmSync(out, { recursive: true, force: true });
mkdirSync(out);

/** Packages that carry programs of their own, which cannot be joined into one file. */
const WHOLE = ['sharp', '@embedpdf/pdfium'];
const shared = { bundle: true, platform: 'node', format: 'esm', target: 'node24', legalComments: 'linked', logLevel: 'warning' };
await build({ ...shared, entryPoints: [path.join(here, 'src/main.ts')], outfile: path.join(out, 'app/main.js'), external: ['electron'] });
await build({
  ...shared,
  entryPoints: [path.join(root, 'apps/api/src/local.ts')],
  outfile: path.join(out, 'server/local.js'),
  external: ['pg-native', ...WHOLE],
  // Some packages inside still ask for `require`, which an ES module does not have by itself.
  banner: { js: "import { createRequire as fahimRequire } from 'node:module'; import { fileURLToPath as fahimPath } from 'node:url'; const require = fahimRequire(import.meta.url); const __filename = fahimPath(import.meta.url); const __dirname = fahimPath(new URL('.', import.meta.url));" },
});
cpSync(path.join(here, 'package.json'), path.join(out, 'server/package.json')); // tells Node these files are ES modules
for (const name of WHOLE) copyPackage(name);
cpSync(path.join(root, 'packages/database/migrations'), path.join(out, 'migrations'), { recursive: true });
for (const file of ['splash.html']) cpSync(path.join(here, 'src', file), path.join(out, 'app', file));
cpSync(path.join(here, 'assets/icon.png'), path.join(out, 'app/icon.png'));
execFileSync(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', path.join(out, 'web'), '--emptyOutDir', '--logLevel', 'warn'], { cwd: path.join(root, 'apps/web'), stdio: 'inherit' });

const unused = /^(wx.*|testplug|libecpg.*|libpgtypes)\.dll$|^(pl|hstore_pl|jsonb_pl|ltree_pl|bool_pl)(perl|python).*|^pltcl.*|\.(lib|a|pdb)$|^(pgxs|pkgconfig|doc|man)$/i;
cpSync(postgresFor(platform), path.join(out, 'postgres'), { recursive: true, verbatimSymlinks: true, filter: (from) => !unused.test(path.basename(from)) });
if (platform === 'win32') {
  const runtime = path.join(here, 'vendor/vcruntime');
  if (!existsSync(runtime)) throw new Error('The Microsoft runtime files are missing. Run: node vendor.mjs');
  for (const file of readdirSync(runtime)) cpSync(path.join(runtime, file), path.join(out, 'postgres/bin', file));
}

/** Copies a package with everything it needs, leaving out parts made for other systems, which npm did not install. */
function copyPackage(name, copied = new Set()) {
  const from = path.join(root, 'node_modules', name);
  if (copied.has(name) || !existsSync(from)) return;
  copied.add(name);
  cpSync(from, path.join(out, 'server/node_modules', name), { recursive: true, filter: (f) => !/\.(map|md|d\.[cm]?ts)$|[\\/](src|install)$/.test(f) });
  const { dependencies, optionalDependencies } = JSON.parse(readFileSync(path.join(from, 'package.json'), 'utf8'));
  for (const next of Object.keys({ ...dependencies, ...optionalDependencies })) if (!next.includes('wasm32')) copyPackage(next, copied);
}

/** PostgreSQL for another system is not in node_modules, so it is fetched from npm at the exact locked version. */
function postgresFor(target) {
  const name = `@embedded-postgres/${target === 'win32' ? 'windows' : target}-${target === 'darwin' ? process.arch : 'x64'}`;
  const installed = path.join(root, 'node_modules', name, 'native');
  if (existsSync(installed)) return installed;
  const { version, integrity } = JSON.parse(readFileSync(path.join(root, 'package-lock.json'), 'utf8')).packages[`node_modules/${name}`];
  const cache = path.join(here, 'vendor', `${path.basename(name)}-${version}`);
  if (!existsSync(cache)) {
    mkdirSync(cache, { recursive: true });
    const [pack] = JSON.parse(execFileSync('npm', ['pack', `${name}@${version}`, '--json', '--pack-destination', cache], { encoding: 'utf8' }));
    if (pack.integrity !== integrity) throw new Error(`${name} is not the locked version`);
    execFileSync('tar', ['xzf', path.join(cache, pack.filename), '-C', cache]);
    rmSync(path.join(cache, pack.filename));
  }
  return path.join(cache, 'package', 'native');
}
