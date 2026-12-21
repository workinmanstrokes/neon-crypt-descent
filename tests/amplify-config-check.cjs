// Amplify Gen 3 build check. Usage: node tests/amplify-config-check.cjs
// The repo is connected to Amplify, which builds every push and pull request from amplify.jsonc.
// This runs that file's install + build commands in a scratch copy of the repo and checks the published folder
// holds the playable game (index.html and every local file it loads) and none of the dev-only files.
const fs = require('fs'), path = require('path'), os = require('os'), { execSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const results = []; const ok = (name, pass, info) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const done = () => { const f = results.filter(r => !r).length; console.log(`${results.length - f}/${results.length} passed`); process.exit(f ? 1 : 0); };

const cfgPath = path.join(ROOT, 'amplify.jsonc');
ok('amplify.jsonc exists', fs.existsSync(cfgPath));
if (!fs.existsSync(cfgPath)) done();
// jsonc: drop // and /* */ comments and trailing commas (no strings in this file contain // or /*).
const raw = fs.readFileSync(cfgPath, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1');
let cfg; try { cfg = JSON.parse(raw); } catch (e) { ok('amplify.jsonc parses', false, e.message); done(); }
ok('amplify.jsonc parses', true);
const d = cfg.deploy || {};
ok('app name matches the Amplify app', cfg.name === 'neon-crypt-descent', cfg.name);
for (const k of ['install', 'build', 'output_directory']) ok(`deploy.${k} is set (an empty one falls back to the app's stored npm defaults)`, typeof d[k] === 'string' && d[k].trim() !== '', d[k]);
ok('output_directory is a plain relative folder', /^[\w.-]+(\/[\w.-]+)*$/.test(d.output_directory || '') && !/(^|\/)\.\.?(\/|$)/.test(d.output_directory || ''), d.output_directory);
ok('no npm step (the repo has no package.json)', !/\b(npm|pnpm|yarn|bun)\b/.test(`${d.install} ${d.build}`) && !fs.existsSync(path.join(ROOT, 'package.json')));

// Run install + build the way the build service does: from the folder holding amplify.jsonc, in a clean checkout.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ncd-amplify-'));
const SKIP = new Set(['.git', 'node_modules', 'out', 'dist', d.output_directory]);
for (const e of fs.readdirSync(ROOT)) if (!SKIP.has(e)) fs.cpSync(path.join(ROOT, e), path.join(tmp, e), { recursive: true });
let ran = true;
for (const k of ['install', 'build']) {
  try { execSync(d[k], { cwd: tmp, stdio: 'pipe', shell: '/bin/sh' }); ok(`deploy.${k} runs`, true); }
  catch (e) { ran = false; ok(`deploy.${k} runs`, false, String(e.stderr || e.message).trim().slice(0, 300)); }
}
const out = path.join(tmp, d.output_directory);
if (ran) {
  ok('output folder exists', fs.existsSync(out));
  const html = fs.existsSync(path.join(out, 'index.html')) ? fs.readFileSync(path.join(out, 'index.html'), 'utf8') : '';
  ok('index.html published', html.length > 0);
  ok('published index.html is the game', html === fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'));
  const refs = [...html.matchAll(/(?:src|href)="([^"#?]+)"/g)].map(m => m[1]).filter(u => !/^(https?:|data:|\/\/|mailto:)/.test(u));
  const man = refs.find(r => r.endsWith('.json'));
  if (man && fs.existsSync(path.join(out, man))) for (const i of JSON.parse(fs.readFileSync(path.join(out, man), 'utf8')).icons || []) refs.push(i.src);
  const missing = refs.filter(r => !fs.existsSync(path.join(out, r)));
  ok('every local file index.html loads is published', refs.length > 0 && missing.length === 0, missing.length ? missing : refs);
  const leaked = ['tests', 'tools', '.claude', 'amplify.jsonc', 'README.md'].filter(f => fs.existsSync(path.join(out, f)));
  ok('dev-only files stay out of the site', leaked.length === 0, leaked);
}
fs.rmSync(tmp, { recursive: true, force: true });
done();
