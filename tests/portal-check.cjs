// CrazyGames rewarded-ad check, 412x915 touch. Usage: node tests/portal-check.cjs
// Needs playwright(-core) via PW_PATH (or `playwright` installed) and a Chromium/Chrome/Edge at CHROME.
// The CrazyGames SDK is stubbed in the page; AD = 'finish' | 'error' decides how the rewarded ad ends.
const path = require('path'), fs = require('fs'), http = require('http');
const { chromium } = require(process.env.PW_PATH || 'playwright');
const ROOT = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'text/html' }); r.end(b); }); });
const results = []; const ok = (name, pass, info) => { results.push(!!pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); };
const STUB = mode => `window.__sdkLog=[];window.CrazyGames={SDK:{init:()=>Promise.resolve(),
  game:{loadingStart(){__sdkLog.push('loadingStart')},loadingStop(){__sdkLog.push('loadingStop')},gameplayStart(){__sdkLog.push('gameplayStart')},gameplayStop(){__sdkLog.push('gameplayStop')}},
  ad:{requestAd(t,cb){__sdkLog.push('requestAd:'+t);cb.adStarted&&cb.adStarted();setTimeout(()=>${mode === 'error' ? "cb.adError({code:'other'})" : 'cb.adFinished()'},800)}}}};`;

(async () => {
  await new Promise(r => srv.listen(0, r)); const base = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--autoplay-policy=no-user-gesture-required"] });
  async function open(mode) {
    const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
    await ctx.clock.install();
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.route(/crazygames-sdk-v3\.js/, r => r.abort());
    if (mode) await page.addInitScript(STUB(mode));
    await page.goto(base + (mode ? '?portal=crazygames' : '')); await page.clock.runFor(500);
    return { ctx, page, errs };
  }
  const T = (page, fn, a) => page.evaluate(fn, a);
  const start = page => T(page, () => { NCD.startRun(); });
  const die = page => T(page, () => { const st = NCD.getState(); st.player.iframes = 0; st.player.rollT = 0; NCD.playerHit(st, 99999); });
  const info = page => T(page, () => { const st = NCD.getState(), s = NCD.loadSave(); return { mode: st.mode, hp: st.player.hp, maxHp: st.player.maxHp, revived: !!st.revived, gold: s.gold, runs: s.runs, kills: s.kills, earned: Math.round(st.goldEarned) }; });
  const btn = page => page.locator("#btn-revive");

  // 1. No SDK: no offer, no errors after 20 s of play
  { const { ctx, page, errs } = await open(null);
    await start(page); await page.clock.runFor(20000);
    await die(page); await page.clock.runFor(500);
    ok("no SDK: the death screen shows no second-wind offer", (await info(page)).mode === "dead" && !(await btn(page).isVisible()));
    ok("no SDK: 20 s of play without page errors", errs.length === 0, errs);
    await ctx.close(); }

  // 2 + 4 + 5. Ad finishes: revive at half HP once per run, gold banked once; offered again next run
  { const { ctx, page, errs } = await open("finish");
    const g0 = await T(page, () => NCD.loadSave().gold);
    await start(page); await page.clock.runFor(1500);
    await T(page, () => { const st = NCD.getState(); st.goldEarned = 40; st.kills = 3; });
    await die(page); await page.clock.runFor(500);
    ok("stubbed SDK: the death screen offers a second wind", await btn(page).isVisible());
    await page.locator("#btn-mute").dispatchEvent("pointerdown").catch(() => {}); await T(page, () => NCD.sfxInit());
    await btn(page).click(); await page.clock.runFor(300);
    ok("the music stops while the ad plays", await T(page, () => !!(NCD.sfxAdPaused && NCD.sfxAdPaused())));
    await page.clock.runFor(1200);
    ok("the music is back after the ad", await T(page, () => !!NCD.sfxAdPaused && !NCD.sfxAdPaused()));
    const r = await info(page);
    ok("a finished ad revives at half HP and undoes the banking", r.mode === "playing" && r.revived && r.hp === Math.ceil(r.maxHp / 2) && r.gold === g0, r);
    await T(page, () => { NCD.getState().goldEarned += 10; }); await page.clock.runFor(2500);
    await die(page); await page.clock.runFor(500);
    const d2 = await info(page);
    ok("after a revive and a second death the run is banked once", d2.mode === "dead" && d2.gold === g0 + d2.earned && d2.earned >= 50 && d2.runs === 1, { g0, d2 });
    ok("the second wind is not offered twice in one run", !(await btn(page).isVisible()));
    const log = await T(page, () => window.__sdkLog);
    const gs = log.indexOf("gameplayStart"), ad = log.indexOf("requestAd:rewarded"), stop = log.lastIndexOf("gameplayStop", ad);
    ok("gameplayStart when play starts, gameplayStop before the ad", gs >= 0 && stop > gs && stop < ad, log);
    await page.locator("#btn-retry").click(); await page.clock.runFor(800);
    await die(page); await page.clock.runFor(500);
    ok("a new run offers the second wind again", await btn(page).isVisible());
    ok("no page errors (ad finishes)", errs.length === 0, errs);
    await ctx.close(); }

  // 3. Ad errors: no revive, death screen stays, banking untouched
  { const { ctx, page, errs } = await open("error");
    await start(page); await page.clock.runFor(1500);
    await die(page); await page.clock.runFor(500);
    const before = await info(page);
    await btn(page).click(); await page.clock.runFor(1500);
    const after = await info(page);
    ok("an ad error gives no revive and keeps the death screen", after.mode === "dead" && !after.revived && after.gold === before.gold && await page.locator("#over").isVisible(), { before, after });
    ok("no page errors (ad error)", errs.length === 0, errs);
    await ctx.close(); }

  await browser.close(); srv.close();
  const pass = results.filter(Boolean).length;
  console.log(pass === results.length ? `ALL PASSED (${pass})` : `FAILED ${results.length - pass} of ${results.length}`);
  process.exit(pass === results.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
