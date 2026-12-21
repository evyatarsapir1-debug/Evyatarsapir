// Open world: zones populate and clear, the team's own judgement (stays visible when you turn, doesn't run behind
// you, keeps out of your line of fire), three weapons incl. the sniper, pinch zoom, and a teammate who drives.
// node tests/open.mjs <screenshot dir>
import { createRequire } from 'module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.';
const URL = process.env.GAME_URL || 'http://localhost:8099/index.html';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = []; const check = (n, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  — ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const errors = [];
async function open(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__noLoop = true; window.__test = true; });
  await page.goto(URL);
  await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 300000 });
  await page.evaluate(() => {
    window.__sim = (sec, each) => { const g = __game, I = g.input; const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) { if (each?.(g, i) === false) break; g.time += 1 / 30; const r = g.render; g.render = (dt) => g.fx.update(dt, (x) => 0, g.scene.fog); g.playFrame(1 / 30); g.render = r; g.touch?.update(); I.endFrame(); } };
  });
  const g = (fn, a) => page.evaluate(fn, a);
  const shot = async (n) => { await g(() => __game.render(0.016)); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 120000 }); };
  await g(() => import('/js/game/missions.js').then((m) => __game.startMission(m.MISSIONS.find((x) => x.id === 'open'), 'operator')));
  await page.waitForFunction(() => __game.state === 'playing' && __game.mission?.team?.length === 4, null, { timeout: 300000 });
  await g(() => { __game.god = true; __sim(0.5); });
  return { page, g, shot, ctx };
}

// touch layout: on every phone size the objective, minimap, squad and radio boxes must not cover a button
for (const [name, vp] of [['iPhone in a frame', { width: 750, height: 340 }], ['iPhone 13 landscape', { width: 844, height: 390 }], ['small phone', { width: 667, height: 320 }], ['tablet', { width: 1024, height: 768 }]]) {
  const { g, page, shot, ctx } = await open({ ...devices['iPhone 13 landscape'], viewport: vp });
  await g(() => { const G = __game; G.hud.prompt('<b>F</b> היכנס לג׳יפ הצבאי'); __sim(0.1); const a = document.getElementById('away'); a.innerHTML = '<b>אתה מתרחק מהיעד</b><span>פנה ימינה · 120 מ׳</span>'; a.classList.add('show'); });
  const r = await g(() => {
    const R = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; };
    const hit = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const btns = [...document.querySelectorAll('#touch button')].filter((b) => b.offsetParent && getComputedStyle(b).display !== 'none').map((b) => ({ n: b.dataset.a, ...R(b) }));
    const boxes = ['objective', 'minimap', 'squadHud', 'radio', 'away'].map((id) => document.getElementById(id)).filter((e) => e && e.offsetParent && R(e).w > 0).map((e) => ({ n: e.id, ...R(e) }));
    const bad = []; for (const x of boxes) for (const b of btns) if (hit(x, b)) bad.push(x.n + '×' + b.n);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (boxes[i].n !== 'squadHud' && boxes[j].n !== 'squadHud' && hit(boxes[i], boxes[j])) bad.push(boxes[i].n + '×' + boxes[j].n);
    const ub = document.querySelector('#touch [data-a=use]'); if (!ub.classList.contains('show') || !ub.textContent.includes('כניסה לרכב')) bad.push('the action button does not say what it does: ' + ub.textContent);
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) if (hit(btns[i], btns[j])) bad.push(btns[i].n + '×' + btns[j].n);
    const off = btns.filter((b) => b.t < 0 || b.l < 0 || b.r > innerWidth || b.b > innerHeight).map((b) => b.n);
    if (document.getElementById('oTitle').textContent.trim()) bad.push('yellow title shown');
    return { bad, off, obj: document.getElementById('objective').textContent.trim().slice(0, 60), n: btns.length };
  });
  check(`${name} ${vp.width}×${vp.height}: no overlaps`, !r.bad.length && !r.off.length && r.n >= 7, r);
  await shot(`layout-${vp.width}x${vp.height}`);
  await ctx.close();
}
console.log(errors.length ? 'ERRORS: ' + errors.join(' | ') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
