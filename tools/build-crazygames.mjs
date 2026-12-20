// CrazyGames upload build. Usage: node tools/build-crazygames.mjs [out.zip]
// Writes dist/crazygames/ and a zip with index.html at the root. Rewarded ads only (CrazyGames SDK v3 via portal.js),
// no service worker / PWA manifest, relative paths only. Fails if any CrazyGames technical limit is broken.
// Adapted from Final Cast's tools/build-crazygames.mjs.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const APP = 'neon-crypt-descent', FILES = ['index.html', 'portal.js'], DIST = path.join('dist', 'crazygames');
const ZIP = path.resolve(process.argv[2] || `out/${APP}-crazygames.zip`);
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });
for (const f of FILES) fs.copyFileSync(f, path.join(DIST, f));
const idx = path.join(DIST, 'index.html');
let html = fs.readFileSync(idx, 'utf8');
if (!html.includes('<script src="portal.js"></script>')) throw new Error('portal.js tag missing in index.html');
html = html.replace('<script src="portal.js"></script>', `<script>window.PORTAL_BUILD='crazygames';</script><script src="portal.js"></script>`);
html = html.replace(/<link[^>]+rel="manifest"[^>]*>\s*/g, '').replace(/<link[^>]+rel="apple-touch-icon"[^>]*>\s*/g, '');
fs.writeFileSync(idx, html);
const files = walk(DIST); let bytes = 0;
for (const f of files) {
  bytes += fs.statSync(f).size;
  if (!/\.(js|html)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (/serviceWorker\.register/.test(s)) throw new Error('service worker registration in ' + f);
  if (/\.html$/.test(f) && /<script[^>]+src="[^"]*(googlesyndication|imasdk|admob)/i.test(s)) throw new Error('external ad SDK in ' + f);
  if (/\.html$/.test(f) && /(src|href)="\/(?!\/)/.test(s)) throw new Error('absolute path in ' + f);
}
if (!fs.readFileSync(path.join(DIST, 'portal.js'), 'utf8').includes('crazygames-sdk-v3.js')) throw new Error('CrazyGames SDK v3 not referenced');
if (files.length > 1500) throw new Error(`${files.length} files (> 1500)`);
if (bytes > 50 * 1024 * 1024) throw new Error(`${(bytes / 1048576).toFixed(1)} MB (> 50 MB)`);
fs.mkdirSync(path.dirname(ZIP), { recursive: true }); fs.rmSync(ZIP, { force: true });
const ZIP_PY = `import os,sys,zipfile
d,z=sys.argv[1],sys.argv[2]
with zipfile.ZipFile(z,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as f:
  for r,_,fs in os.walk(d):
    for n in sorted(fs):
      p=os.path.join(r,n);f.write(p,os.path.relpath(p,d).replace(os.sep,'/'))`;
// python3 on Linux/macOS; on Windows python3 is often only the Store placeholder, so fall back to python / the py launcher.
let zipped = false;
for (const [cmd, pre] of [['python3', []], ['python', []], ['py', ['-3']]]) {
  try { execFileSync(cmd, [...pre, '-c', ZIP_PY, DIST, ZIP], { stdio: 'pipe' }); zipped = true; break } catch (e) { fs.rmSync(ZIP, { force: true }) }
}
if (!zipped) throw new Error('no working Python 3 found to write the zip (tried python3, python, py -3)');
console.log(`crazygames: ${DIST} ${files.length} files, ${(bytes / 1024).toFixed(0)} KB -> ${ZIP} ${(fs.statSync(ZIP).size / 1024).toFixed(0)} KB`);
