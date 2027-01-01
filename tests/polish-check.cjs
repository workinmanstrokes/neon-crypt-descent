// Presentation-overhaul check: settings, keyboard flow, boon keys, low quality, rng isolation, layouts.
// Usage: PW_PATH=<playwright-core> CHROME=<Chrome/Edge> node tests/polish-check.cjs
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.svg') ? 'image/svg+xml' : f.endsWith('.json') ? 'application/json' : 'text/html' }); r.end(b); }); });
const results = []; const ok = (name, pass, info) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };

(async () => {
  await new Promise(r => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  async function open(vw, vh) {
    const ctx = await browser.newContext({ viewport: { width: vw || 412, height: vh || 915 }, isMobile: true, hasTouch: true });
    await ctx.clock.install();
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.goto(base); await page.clock.runFor(600);
    return { ctx, page, errs };
  }
  const T = (page, fn, a) => page.evaluate(fn, a);
  const mode = page => T(page, () => NCD.getState() ? NCD.getState().mode : 'none');

  // 1. keyboard-only: focus the primary button, start, pause/resume, die, results, retry
  { const { ctx, page, errs } = await open();
    await page.keyboard.press('ArrowDown'); await page.clock.runFor(100);
    const focused = await T(page, () => document.activeElement && document.activeElement.id);
    ok('keyboard: arrows focus a menu button', !!focused && focused.startsWith('btn-'), focused);
    await T(page, () => document.getElementById('btn-start').focus());
    await page.keyboard.press('Enter'); await page.clock.runFor(400);
    ok('keyboard: Enter on ENTER THE CRYPT starts a run', (await mode(page)) === 'playing');
    await page.keyboard.down('d'); await page.clock.runFor(600); await page.keyboard.up('d');
    const moved = await T(page, () => { const p = NCD.getState().player; return { x: Math.round(p.x), vx: Math.round(p.vx) }; });
    ok('keyboard: D moves the player right with smoothed velocity', moved.x > 412 / 2 + 40, moved);
    await page.keyboard.press('p'); await page.clock.runFor(200);
    ok('keyboard: P pauses', (await mode(page)) === 'paused' && await page.locator('#pause').isVisible());
    await page.keyboard.press('p'); await page.clock.runFor(200);
    ok('keyboard: P resumes', (await mode(page)) === 'playing');
    await T(page, () => { const st = NCD.getState(); st.player.iframes = 0; st.player.rollT = 0; NCD.playerHit(st, 99999); });
    await page.clock.runFor(150);
    ok('death beat: mode is dead at once, results not yet shown', (await mode(page)) === 'dead' && !(await page.locator('#over').isVisible()));
    await page.clock.runFor(350);
    ok('death beat: results screen appears within 500 ms', await page.locator('#over').isVisible());
    const stats = await page.locator('#over-stats .stat').count();
    ok('results: six stat cards', stats === 6, stats);
    await page.locator('#btn-retry').click(); await page.clock.runFor(300);
    ok('results: RUN IT BACK starts a fresh run', (await mode(page)) === 'playing');
    ok('no page errors (keyboard flow)', errs.length === 0, errs);
    await ctx.close(); }

  // 2. boon pick by number key, room advances, descend fade runs
  { const { ctx, page, errs } = await open();
    await T(page, () => NCD.startRun()); await page.clock.runFor(700);
    await T(page, () => { const st = NCD.getState(); st.player.iframes = 99; for (const e of st.enemies.slice()) NCD.killEnemy(st, e); });
    await page.clock.runFor(1800);
    ok('room clear opens the boon pick', (await mode(page)) === 'boon' && await page.locator('#boon').isVisible());
    const before = await T(page, () => Object.keys(NCD.getState().boons).length);
    await page.keyboard.press('2'); await page.clock.runFor(120);
    const after = await T(page, () => { const st = NCD.getState(); return { boons: Object.keys(st.boons).length, room: st.room, trans: st.transT }; });
    ok('key 2 picks the second boon and descends to room 2', (await mode(page)) === 'playing' && after.boons === before + 1 && after.room === 2 && after.trans > 0, after);
    ok('no page errors (boon keys)', errs.length === 0, errs);
    await ctx.close(); }

  // 3. settings persist across reloads and drive presentation
  { const { ctx, page, errs } = await open();
    await page.locator('#btn-settings').click(); await page.clock.runFor(300);
    ok('settings screen opens from the menu', await page.locator('#settings').isVisible());
    await page.locator('#settings [data-set="quality"] [data-v="low"]').click();
    await page.locator('#settings [data-set="shake"] [data-v="0"]').click();
    await page.locator('#settings [data-set="flash"] [data-v="reduced"]').click();
    await page.locator('#settings [data-set="music"] [data-v="off"]').click();
    const pressed = await T(page, () => Array.from(document.querySelectorAll('#settings [aria-pressed="true"]')).map(b => b.getAttribute('data-v')));
    ok('segmented controls show the chosen values', JSON.stringify(pressed) === JSON.stringify(['low', '0', 'reduced', 'off', 'on']), pressed);
    await page.reload(); await page.clock.runFor(600);
    const s = await T(page, () => ({ q: NCD.settings.get('quality'), sh: NCD.settings.get('shake'), f: NCD.settings.get('flash'), m: NCD.settings.get('music'), hi: NCD.settings.hiFx() }));
    ok('settings survive a reload', s.q === 'low' && s.sh === 0 && s.f === 'reduced' && s.m === 'off' && !s.hi, s);
    await T(page, () => NCD.startRun());
    await page.mouse.move(206, 700); await page.mouse.down();
    for (let i = 0; i < 20; i++) { await page.mouse.move(206 + Math.sin(i) * 60, 640); await page.clock.runFor(100); }
    await page.mouse.up(); await page.clock.runFor(2000);
    ok('low quality + no shake + reduced flash: 4 s of play without errors', errs.length === 0, errs);
    const dpr = await T(page, () => { const c = document.getElementById('game'); return c.width / c.clientWidth; });
    ok('low quality renders at <= 1.5x resolution', dpr <= 1.51, dpr);
    await page.keyboard.press('Escape'); await page.clock.runFor(200);
    await page.locator('#btn-pause-settings').click(); await page.clock.runFor(200);
    await page.locator('#btn-settings-back').click(); await page.clock.runFor(200);
    ok('settings opened from pause return to pause', await page.locator('#pause').isVisible() && (await mode(page)) === 'paused');
    await ctx.close(); }

  // 4. visuals never advance the seeded gameplay rng (daily runs stay deterministic)
  { const { ctx, page, errs } = await open();
    const r = await T(page, () => {
      const save = NCD.defaultSave();
      const a = NCD.newRun(save, 412, 915, { seed: 4242 }), b = NCD.newRun(save, 412, 915, { seed: 4242 });
      const c = document.createElement('canvas'); c.width = 412; c.height = 915; const g = c.getContext('2d');
      for (let i = 0; i < 90; i++) { NCD.tickPresentation(a, 1 / 60); NCD.draw(a, g); }
      const plan = s => s.roomPlan.map(x => x.id).join(',');
      const spawns = s => s.enemies.map(e => e.type + '@' + Math.round(e.x) + ',' + Math.round(e.y)).join(' ');
      return { samePlan: plan(a) === plan(b), sameSpawns: spawns(a) === spawns(b), sameNext: a.rng() === b.rng() };
    });
    ok('same seed -> same room plan and spawns', r.samePlan && r.sameSpawns, r);
    ok('90 rendered frames do not consume the gameplay rng', r.sameNext, r);
    ok('no page errors (rng check)', errs.length === 0, errs);
    await ctx.close(); }

  // 5. layouts: small phone and landscape keep menus inside the screen, no console errors
  for (const [w, h] of [[320, 568], [915, 412], [1280, 720]]) {
    const { ctx, page, errs } = await open(w, h);
    // decorative blurred orbs may bleed (the overlay clips them); real content must sit inside the screen
    const out = await T(page, () => Array.from(document.querySelectorAll('#menu > :not(.orb), #menu > :not(.orb) *')).map(e => e.getBoundingClientRect()).filter(r => r.width && (r.left < -1 || r.right > innerWidth + 1)).length);
    ok(`menu content fits horizontally at ${w}x${h}`, out === 0, out);
    await T(page, () => NCD.startRun()); await page.clock.runFor(1500);
    ok(`gameplay renders at ${w}x${h} without errors`, errs.length === 0, errs);
    await ctx.close();
  }

  await browser.close(); srv.close();
  const pass = results.filter(Boolean).length;
  console.log(pass === results.length ? `ALL PASSED (${pass})` : `FAILED ${results.length - pass} of ${results.length}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
