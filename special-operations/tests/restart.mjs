// Round: dying in a vehicle and starting the mission again leaves nothing behind; the objective, the "moving away" line
// and the action pill say clearly what to do; the picture is sharp.
// node tests/restart.mjs <screenshot dir>
import { createRequire } from 'module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.';
const URL = process.env.GAME_URL || 'http://localhost:8099/index.html';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results = []; const check = (n, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  — ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const errors = [];
async function open(ctxOpts) {
  const { mission, ...co } = ctxOpts; const ctx = await browser.newContext(co); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__noLoop = true; window.__test = true; });
  await page.goto(URL);
  await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 300000 });
  await page.evaluate(() => {
    window.__sim = (sec, each) => { const g = __game, I = g.input; const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) { if (each?.(g, i) === false) break; g.time += 1 / 30; const r = g.render; g.render = (dt) => g.fx.update(dt, (x) => 0, g.scene.fog); g.playFrame(1 / 30); g.render = r; g.touch?.update(); I.endFrame(); } };
  });
  const g = (fn, a) => page.evaluate(fn, a);
  const shot = async (n) => { await g(() => __game.render(0.016)); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 120000 }); };
  await g((id) => import('/js/game/missions.js').then((m) => __game.startMission(m.MISSIONS.find((x) => x.id === id), 'operator')), mission || 'open');
  await page.waitForFunction(() => __game.state === 'playing' && __game.mission?.team?.length === 4, null, { timeout: 300000 });
  await g(() => { __game.god = true; __sim(0.5); });
  return { page, g, shot, ctx };
}

const state = () => { const G = __game, P = G.player, V = G.vehicles, vis = (id) => { const e = document.getElementById(id); return !!e && getComputedStyle(e).display !== 'none' && e.classList.contains('show'); };
  return { veh: !!P.vehicle, cur: !!V.cur, dead: P.dead, hp: P.health, touchVeh: G.touch.el.classList.contains('veh'), away: vis('away'), awayLine: document.getElementById('oDist').classList.contains('away'), awayOn: G.hud.awayOn,
    vm: G.vm.root.visible, hurt: +G.post.U.uHurt.value.toFixed(2), fov: +G.camera.fov.toFixed(0), fire: getComputedStyle(document.querySelector('#touch [data-a=fire]')).display !== 'none', obj: document.getElementById('oText').textContent, dist: document.getElementById('oDist').textContent, toast: document.getElementById('toast').textContent }; };
const clean = (A) => !A.veh && !A.cur && !A.dead && A.hp >= 99 && !A.touchVeh && !A.away && !A.awayLine && !A.awayOn && A.fire && A.hurt < 0.05 && A.fov > 60;
const hitInCar = () => { const G = __game, V = G.vehicles, P = G.player; G.god = false;
  const v = V.list.find((x) => (x.type === 'jeep' || x.type === 'police') && !x.dead); V.enter(v); __sim(1); G.input.keys.add('KeyW'); __sim(2); G.input.keys.delete('KeyW');
  const a = document.getElementById('away'); G.hud.awayOn = true; G.hud.minD = 5; a.classList.add('show'); a.innerHTML = '<b>אתה מתרחק מהיעד</b><span>המשך ישר · 53 מ׳</span>'; document.getElementById('oDist').classList.add('away');
  const inCar = P.vehicle === v; P.hurt(500, null); __sim(0.5); return { inCar, dead: P.dead }; };
// open world: hit at the wheel -> evacuated to the base, everything as new
{
  const { page, g, shot, ctx } = await open({ ...devices['iPhone 13 landscape'] });
  await g(`window.__st = ${state.toString()}; window.__hit = ${hitInCar.toString()};`);
  const B = await g(() => __hit());
  await g(() => __sim(6.5)); const A = await g(() => __st());
  await shot('respawn');
  check('open world: hit while driving -> back at the base, nothing left over', B.inCar && B.dead && clean(A) || false, { B, A });
  await ctx.close();
}
// a mission: hit at the wheel -> mission failed -> again: starts clean
{
  const { page, g, shot, ctx } = await open({ ...devices['iPhone 13 landscape'], mission: 'base' });
  await g(`window.__st = ${state.toString()}; window.__hit = ${hitInCar.toString()};`);
  const B0 = await g(() => __hit()); await page.waitForTimeout(3500); const B = { ...B0, result: await g(() => document.getElementById('result').classList.contains('show')) };
  check('mission: hit while driving -> mission over', B.inCar && B.dead && B.result, B);
  await g(() => document.getElementById('rRetry').click());
  await page.waitForFunction(() => __game.state === 'playing' && __game.mission?.team?.length === 4, null, { timeout: 300000 });
  await g(() => __sim(1.5)); const A = await g(() => __st());
  await shot('restart');
  check('mission again: nothing left from before (not in a car, no warning, weapon in hand, no red screen)', clean(A) || false, A);
  check('the objective is announced in full, F reads as the action button on a phone', A.toast.includes('משימה') && !/\(F\)/.test(A.obj + A.toast) && A.toast.includes('פעולה'), A.toast);
  await ctx.close();
}
console.log(errors.length ? errors : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
