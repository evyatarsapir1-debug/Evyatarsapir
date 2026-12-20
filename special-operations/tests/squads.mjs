// Round: the squads menu (send a squad to you by car or on foot), the top-left action / squads pills,
// smoother teammates, a real jump, and fewer draw calls (static vehicle parts merged).
// node tests/squads.mjs <screenshot dir>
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

// ---- phone: the action button is a pill at the top left beside the orders, a squads pill beside it opens the menu
{
  const { page, g, shot, ctx } = await open({ ...devices['iPhone 13 landscape'], mission: 'sandbox' });
  const L = await g(() => { const R = (b) => { const r = b.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }; }, q = (a) => document.querySelector(`#touch [data-a=${a}]`);
    return { orders: R(q('orders')), squads: R(q('squads')), use: R(q('use')), oldUse: !!document.querySelector('#touch .t-use'), sl: q('squads').textContent.trim(), ul: q('use').textContent.trim() }; });
  check('top left: orders, squads and action pills side by side (no pop-up action button)', !L.oldUse && L.orders.y < 80 && Math.abs(L.squads.y - L.orders.y) < 4 && Math.abs(L.use.y - L.orders.y) < 4 && L.squads.x > L.orders.x + L.orders.w - 2 && L.use.x > L.squads.x + L.squads.w - 2 && L.sl.includes('צוותים') && L.ul.includes('פעולה'), L);
  const H = await g(() => { const G = __game, M = G.mission, P = G.player, a = M.reserves[0].list[0]; P.pos.set(a.pos.x + 2, a.pos.y, a.pos.z); P.vel.set(0, 0, 0); __sim(0.4);
    const hot = document.querySelector('#touch [data-a=use]').classList.contains('hot'); P.pos.set(420, G.physics.groundAt(420, 380, 99), 380); __sim(0.4); return { hot, pr: document.getElementById('prompt').textContent, cold: !document.querySelector('#touch [data-a=use]').classList.contains('hot') }; });
  check('the action pill lights up when there is something to do', H.hot && H.cold, H);
  const box = await page.locator('#touch [data-a=squads]').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await g(() => __sim(0.2));
  const m = await g(() => { const e = document.getElementById('squadMenu'); return { open: __game.squadsOpen, vis: !!e && getComputedStyle(e).display !== 'none', rows: e ? e.querySelectorAll('.sm-row').length : 0, car: e ? e.querySelectorAll('[data-k]').length : 0, txt: e?.textContent.slice(0, 80) }; });
  await shot('sq_menu');
  check('squads pill opens the squads menu: each squad, by car or on foot', m.open && m.vis && m.rows === 3 && m.car === 7, m);
  const x = await page.locator('#squadMenu [data-k="0"]').boundingBox(); await page.touchscreen.tap(x.x + x.width / 2, x.y + x.height / 2); await g(() => __sim(0.2));
  check('the ✕ closes it', await g(() => !__game.squadsOpen && getComputedStyle(document.getElementById('squadMenu')).display === 'none'));
  await ctx.close();
}
// ---- by car: the squad boards a vehicle, drives to you, gets out and joins; on foot: they come and join
{
  const { g, shot, ctx } = await open({ viewport: { width: 1280, height: 720 }, mission: 'sandbox' });
  const C = await g(() => { const G = __game, M = G.mission, P = G.player, I = G.input, s = M.reserves[0];
    P.pos.set(s.x - 10, G.physics.groundAt(s.x - 10, s.z + 110, 99), s.z + 110); P.vel.set(0, 0, 0); __sim(0.3);
    const t0 = M.team.length; I.tap('KeyY'); __sim(0.1); const open = G.squadsOpen; I.tap('Digit1'); __sim(0.5);
    const v = s.list[0].seatedIn, aboard = s.list.filter((a) => a.seatedIn === v).length, mode = v?.ai?.mode, d0 = v ? +v.pos.distanceTo(P.pos).toFixed(0) : -1;
    let t = 0; __sim(90, () => { t += 1 / 30; return !s.joined; }); __sim(2);
    return { open, aboard, mode, d0, t: +t.toFixed(1), joined: s.joined, team: M.team.length - t0, out: s.list.every((a) => !a.seatedIn), near: s.list.map((a) => +a.pos.distanceTo(P.pos).toFixed(0)), vd: v ? +v.pos.distanceTo(P.pos).toFixed(0) : -1 }; });
  await shot('sq_car');
  check('by car: the squad gets in a vehicle and drives to you', C.open && C.aboard === 3 && C.mode === 'deliver' && C.d0 > 40, C);
  check('…stops beside you, gets out and joins the team', C.joined && C.team === 3 && C.out && C.near.every((d) => d < 30) && C.vd < 25, C);
  const F = await g(() => { const G = __game, M = G.mission, P = G.player, I = G.input, s = M.reserves[1]; const t0 = M.team.length;
    I.tap('KeyY'); __sim(0.1); I.tap('Digit4'); __sim(0.5); const st = { joined: s.joined, team: M.team.length - t0 }; __sim(24);
    return { ...st, near: s.list.map((a) => +a.pos.distanceTo(P.pos).toFixed(0)), again: M.sendSquad(s, true) }; });
  check('on foot: the squad joins and comes to you', F.joined && F.team === 3 && F.near.every((d) => d < 45) && F.again === false, F);
  // teammates far behind sprint to catch up
  const S = await g(() => { const G = __game, M = G.mission, P = G.player, a = M.reserves[0].list.find((x) => !x.dead); P.pos.set(-20, G.physics.groundAt(-20, -8, 99), -8); P.vel.set(0, 0, 0); __sim(0.3); a.h.setPos(P.pos.x + 30, P.pos.z + 30); a.settled = null; a.goal = null; a.path = null; let mx = 0; __sim(3, () => { mx = Math.max(mx, a.h.speed); }); return { mx: +mx.toFixed(1), order: a.order, ret: a.returning, path: !!a.path, rs: a.runSpeed, d: +a.pos.distanceTo(P.pos).toFixed(0), roam: a.roam, tgt: !!a.target }; });
  check('a teammate far behind sprints to catch up', S.mx > 5, S);
  // jump: the weapon floats in the air and dips on landing, then settles back (no stuck-low weapon)
  const J = await g(() => { const G = __game, P = G.player, I = G.input; __sim(1); I.tap('Space'); let air = 0, land = 0; __sim(1.2, () => { air = Math.max(air, Math.abs(G.vm.s.air)); land = Math.max(land, G.vm.s.land); }); __sim(2); return { air: +air.toFixed(2), land: +land.toFixed(2), after: +G.vm.s.land.toFixed(3), lk: P.landedK }; });
  check('jump: weapon moves in the air, dips on landing, then settles', J.air > 0.4 && J.land > 0.2 && J.after < 0.01 && J.lk === 0, J);
  // draw calls in check
  const D = await g(() => { const G = __game, P = G.player, R = G.renderer; P.pos.set(-4, G.physics.groundAt(-4, -280, 99), -280); __sim(0.3); R.info.autoReset = false; R.info.reset(); G.render(0.016); const c = R.info.render.calls; R.info.autoReset = true; let vm = 0; for (const v of G.vehicles.list) v.group.traverse((o) => { if (o.isMesh) vm++; }); return { calls: c, vehMeshesPer: +(vm / G.vehicles.list.length).toFixed(0) }; });
  check('vehicles drawn in few pieces (static parts merged), base view draw calls in budget', D.vehMeshesPer < 90 && D.calls < 2400, D);
  await ctx.close();
}
console.log(errors.length ? errors : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
