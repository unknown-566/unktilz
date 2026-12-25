// Builds the Windows app (npm run desktop): unktilz.exe with everything it needs, in release/desktop/,
// and the .zip of it for the Variadex store, release/unktilz-<version>-win-x64.zip.
//
// unktilz.exe (desktop/Program.cs) is compiled with the C# compiler that comes with Windows. Node and
// Microsoft's WebView2 files are downloaded once into vendor/desktop/ and checked against the
// checksums below.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import sharp from 'sharp';

const NODE = { version: '24.22.0', sha256: 'ba93f9a70bd86fce3ebbb39ec758501458453467aa92a34a0a3602d1e3fc2b9c' };
const WEBVIEW2 = { version: '1.0.4370.26', sha256: '1c0dacac84b70109b3fd42f90c53a0ba942abc3a87590d7a4e0ccd86e4a06cf4' };

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (...p) => join(root, ...p);
const { version } = JSON.parse(readFileSync(at('package.json'), 'utf8'));
const cache = at('vendor', 'desktop');
const out = at('release', 'desktop');
const system = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');

const fail = (msg) => {
  console.error(`\n  ${msg}\n`);
  process.exit(1);
};
if (process.platform !== 'win32') fail('The Windows app can only be built on Windows.');

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: root, ...opts });
  if (r.status !== 0) fail(`${cmd} failed${r.error ? `: ${r.error.message}` : ''}`);
}

/** Downloads a file once; `sha256` is checked every time. */
async function fetched(name, url, sha256) {
  const file = join(cache, name);
  if (!existsSync(file)) {
    console.log(`  downloading ${url}`);
    const res = await fetch(url);
    if (!res.ok) fail(`${url}: ${res.status}`);
    mkdirSync(cache, { recursive: true });
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  }
  if (sha256 && createHash('sha256').update(readFileSync(file)).digest('hex') !== sha256) {
    rmSync(file);
    fail(`${name} doesn't match its checksum. Run this again.`);
  }
  return file;
}

/** The lime ">_" of public/favicon.svg as an .ico, drawn with shapes so it needs no font. */
async function icon() {
  const svg = (size) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#b6f24a"/><g fill="none" stroke="#0b0d10" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.6 11 L14.6 16 L9.6 21"/></g><rect x="16.6" y="19.7" width="7" height="2.6" rx="1" fill="#0b0d10"/></svg>`;
  const sizes = [16, 20, 24, 32, 40, 48, 64, 256];
  const images = await Promise.all(sizes.map((s) => sharp(Buffer.from(svg(s))).png().toBuffer()));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  images.forEach((img, i) => {
    const e = 6 + 16 * i;
    head[e] = head[e + 1] = sizes[i] % 256;
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(img.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  return Buffer.concat([head, ...images]);
}

/** Copies the packages the server needs: `names` and everything they depend on. */
function copyPackages(names) {
  const done = new Set();
  const visit = (name, optional) => {
    if (done.has(name)) return;
    const dir = at('node_modules', name);
    // (Programs for other systems, like @esbuild/linux-x64, aren't installed.)
    if (!existsSync(dir)) return optional ? undefined : fail(`${name} isn't installed. Run npm install.`);
    done.add(name);
    cpSync(dir, join(out, 'node_modules', name), { recursive: true });
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    for (const d of Object.keys(pkg.dependencies ?? {})) if (!existsSync(join(dir, 'node_modules', d)) && !pkg.optionalDependencies?.[d]) visit(d, false);
    for (const d of Object.keys(pkg.optionalDependencies ?? {})) visit(d, true);
  };
  names.forEach((n) => visit(n, false));
  return done.size;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

console.log('\n  Node and WebView2');
const node = await fetched(`node-${NODE.version}.exe`, `https://nodejs.org/dist/v${NODE.version}/win-x64/node.exe`, NODE.sha256);
const nodeLicense = await fetched(`node-${NODE.version}-LICENSE.txt`, `https://raw.githubusercontent.com/nodejs/node/v${NODE.version}/LICENSE`);
const nupkg = await fetched(`webview2-${WEBVIEW2.version}.zip`, `https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/${WEBVIEW2.version}/microsoft.web.webview2.${WEBVIEW2.version}.nupkg`, WEBVIEW2.sha256);
const sdk = join(cache, `webview2-${WEBVIEW2.version}`);
mkdirSync(sdk, { recursive: true });
run(join(system, 'tar.exe'), ['-xf', nupkg, '-C', sdk, 'lib/net462', 'runtimes/win-x64/native', 'LICENSE.txt']);
const dlls = [join(sdk, 'lib', 'net462', 'Microsoft.Web.WebView2.Core.dll'), join(sdk, 'lib', 'net462', 'Microsoft.Web.WebView2.WinForms.dll')];
cpSync(node, join(out, 'node.exe'));
cpSync(nodeLicense, join(out, 'LICENSE.node.txt'));
cpSync(join(sdk, 'LICENSE.txt'), join(out, 'LICENSE.webview2.txt'));
for (const f of [...dlls, join(sdk, 'runtimes', 'win-x64', 'native', 'WebView2Loader.dll')]) cpSync(f, join(out, f.split(/[\\/]/).pop()));

console.log('  unktilz.exe');
const ico = join(cache, 'unktilz.ico');
const versionFile = join(cache, 'Version.cs');
writeFileSync(ico, await icon());
writeFileSync(versionFile, `[assembly: System.Reflection.AssemblyVersion("${version}.0")]\n[assembly: System.Reflection.AssemblyFileVersion("${version}.0")]\n`);
run(join(system, '..', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warnaserror+', '/codepage:65001',
  `/out:${join(out, 'unktilz.exe')}`, `/win32icon:${ico}`, `/win32manifest:${at('desktop', 'app.manifest')}`,
  ...dlls.map((d) => `/reference:${d}`),
  at('desktop', 'Program.cs'), versionFile,
]);

console.log('  the site');
run(process.execPath, [at('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--logLevel', 'warn', '--outDir', join(out, 'dist'), '--emptyOutDir']);
// The server's settings, with the downloader that runs inside it, as one plain script.
await build({ entryPoints: [at('vite.config.ts')], outfile: join(out, 'vite.config.mjs'), bundle: true, packages: 'external', platform: 'node', format: 'esm', target: 'node24', logLevel: 'warning' });
for (const f of ['package.json', 'THIRD_PARTY_NOTICES.md']) cpSync(at(f), join(out, f));
console.log(`  ${copyPackages(['vite', '@vitejs/plugin-react'])} packages for the server`);

const zip = at('release', `unktilz-${version}-win-x64.zip`);
rmSync(zip, { force: true });
run(join(system, 'tar.exe'), ['-a', '-cf', zip, ...readdirSync(out)], { cwd: out });
console.log(`\n  release/desktop/unktilz.exe\n  ${zip}\n`);
