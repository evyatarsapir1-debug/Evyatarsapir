// Round: every vehicle drives (smaller, clean paint), helicopter camera zoom, a still sniper scope,
// recruitable squads at the base + order 9, and free play without missions.
// node tests/free.mjs <screenshot dir>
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


// ---- every vehicle drives; they are a little smaller and cleanly painted; the helicopter's camera zooms
{
  const { g, shot, ctx } = await open({ viewport: { width: 1280, height: 720 } });
  const W = await g(() => { const V = __game.vehicles; return { n: V.list.length, types: [...new Set(V.list.map((v) => v.type))], world: __game.world.cars.length, jeepScale: V.list.find((v) => v.type === 'jeep').group.scale.x, clean: V.list.filter((v) => v.paintMat).every((v) => !v.paintMat.map && v.paintMat.isMeshPhysicalMaterial) }; });
  check('parked vehicles around the world are real vehicles', W.world >= 11 && W.n >= 5 + W.world && W.types.includes('civcar'), W);
  check('vehicles a little smaller (×0.9), clean paint (no stretched texture)', W.jeepScale === 0.9 && W.clean, W);
  const cars = await g(() => { const G = __game, V = G.vehicles, P = G.player, out = [];
    const wc = V.list.filter((x) => __game.world.cars.some((c) => Math.hypot(c.x - x.home.x, c.z - x.home.z) < 0.5)), pick = ['mrap', 'jeep', 'civcar'].map((t) => wc.find((x) => x.type === t)).concat(wc.filter((x) => x.type === 'civcar').slice(-1));
    for (const v of pick) {
      const e = v.entryWorld(v.seats[0].door, new P.pos.constructor()); P.pos.set(e.x, G.physics.groundAt(e.x, e.z, 99), e.z); P.vel.set(0, 0, 0); __sim(0.3);
      G.input.tap('KeyF'); __sim(1.4); const inIt = P.vehicle === v, p0 = v.pos.clone(); G.input.keys.add('KeyW'); __sim(2.5); G.input.keys.delete('KeyW');
      const moved = v.pos.distanceTo(p0); G.input.keys.add('Space'); __sim(4, () => Math.abs(v.speed) > 0.3); G.input.keys.delete('Space'); G.input.tap('KeyF'); __sim(1.5);
      out.push({ t: v.type, inIt, moved: +moved.toFixed(1), out: !P.vehicle }); }
    return out; });
  check('walk up to parked vehicles around the map, get in and drive them', cars.length === 4 && cars.every((c) => c.inIt && c.moved > 3 && c.out), cars);
  const H = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'heli'); V.enter(v); __sim(1.5);
    const cp = () => ({ d: +G.camera.position.distanceTo(v.pos).toFixed(1), up: +(G.camera.position.y - v.pos.y).toFixed(1) });
    const c0 = { mode: V.camMode, ...cp() }; G.setZoom(1); __sim(0.6); const c1 = { mode: V.camMode, ...cp() }; G.setZoom(0.4); __sim(1.2); const c2 = { mode: V.camMode, ...cp(), body: V.body?.root.visible }; G.setZoom(3); __sim(0.6); const c3 = { mode: V.camMode, ...cp() };
    G.input.tap('Minus'); __sim(0.3); G.input.tap('Minus'); __sim(0.3); const c4 = V.camMode; V.forceOut(); __sim(0.5); return { c0, c1, c2, c3, c4 }; });
  check('helicopter: zoom out = outside camera, further and higher, you are visible; zoom in = cockpit', H.c1.mode === 'chase' && H.c1.d < 14 && H.c2.mode === 'chase' && H.c2.d > H.c1.d * 1.8 && H.c2.up > H.c1.up + 6 && H.c3.mode === 'cockpit' && H.c3.d < 4 && H.c4 === 'chase', H);
  await ctx.close();
}
// ---- the sniper scope does not drift by itself
{
  const { g, ctx } = await open({ viewport: { width: 1280, height: 720 } });
  const S = await g(() => { const G = __game, P = G.player, I = G.input; I.tap('Digit2'); __sim(1); I.buttons |= 4; __sim(1.5); const q0 = G.camera.quaternion.clone(); let mx = 0; __sim(4, () => { mx = Math.max(mx, G.camera.quaternion.angleTo(q0)); }); I.buttons = 0; return { cur: P.cur, ads: P.ads, drift: +mx.toFixed(6) }; });
  check('sniper scope: the crosshair stays still (no sway)', S.cur === 'sniper' && S.drift < 1e-4, S);
  // ---- squads at the base: walk up and recruit; order 9 calls the next one to you
  const R = await g(() => { const G = __game, M = G.mission, P = G.player; const r0 = M.reserves.map((g) => g.list.length), t0 = M.team.length, inTeam0 = M.reserves.some((g) => g.list.some((a) => M.team.includes(a)));
    const a = M.reserves[0].list[0]; P.pos.set(a.pos.x + 2, a.pos.y, a.pos.z); P.vel.set(0, 0, 0); __sim(0.4); const prompt = document.getElementById('prompt').textContent;
    G.input.tap('KeyF'); __sim(0.3); const t1 = M.team.length; P.pos.set(-4, G.physics.groundAt(-4, -298, 99), -260); __sim(0.2);
    G.input.tap('KeyT'); __sim(0.05); G.input.tap('Digit9'); __sim(0.2); const t2 = M.team.length; __sim(22); const near = M.reserves[1].list.map((m) => +m.pos.distanceTo(P.pos).toFixed(0));
    __sim(6); const follow = M.reserves[1].list.map((m) => m.order);
    return { r0, t0, inTeam0, prompt, t1, t2, near, follow, slots: M.team.map((m) => m.slot) }; });
  check('three squads wait at the base, not in your team', R.r0.join() === '3,3,3' && R.t0 === 4 && !R.inTeam0, R);
  check('walk up + F: the squad joins you', /צרף/.test(R.prompt) && R.t1 === 7, R);
  check('order 9 from far away: the next squad comes out and arrives behind you', R.t2 === 10 && R.near.every((d) => d < 45) && R.follow.every((o) => o === 'follow'), R);
  await ctx.close();
}
// ---- scope + / −, speech in the message box (not the middle of the screen), no dark blob from a body on the camera
{
  const { g, page, shot, ctx } = await open({ ...devices['iPhone 13 landscape'] });
  const Z = await g(() => { const G = __game, P = G.player, el = document.getElementById('touch');
    const tap = (a) => { const b = document.querySelector(`#touch [data-a=${a}]`), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 80, bubbles: true, clientX: r.x + 20, clientY: r.y + 20, pointerType: 'touch' })); __sim(0.05); el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 80, bubbles: true, clientX: r.x + 20, clientY: r.y + 20, pointerType: 'touch' })); __sim(0.6); };
    while (P.cur !== 'sniper') { G.input.tap('KeyX'); __sim(0.6); }
    G.touch.aim = true; __sim(1.2); const shown = [...document.querySelectorAll('#touch button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim());
    const f0 = G.camera.fov, m0 = P.scopeMag; tap('sin'); tap('sin'); const f1 = G.camera.fov, m1 = P.scopeMag; tap('sout'); tap('sout'); tap('sout'); const f2 = G.camera.fov, m2 = P.scopeMag;
    const info = document.getElementById('scInfo').textContent; G.touch.aim = false; __sim(0.6);
    return { shown, f0: +f0.toFixed(1), f1: +f1.toFixed(1), f2: +f2.toFixed(1), m0, m1: +m1.toFixed(1), m2: +m2.toFixed(1), info: info.slice(0, 6) }; });
  check('sniper scope: + brings closer, − further; no "זום" button', Z.f1 < Z.f0 * 0.6 && Z.f2 > Z.f1 * 2 && Z.m1 > 11 && Z.m2 < Z.m1 && !Z.shown.includes('זום') && Z.shown.includes('+') && Z.shown.includes('−'), Z);
  const S = await g(() => { const G = __game, a = G.mission.team[0]; G.radio.clear(); G.radio.say(a.who, 'בדיקה של דיבור קרוב', { local: true }); __sim(0.3);
    const sub = document.getElementById('subtitle'); return { subVisible: getComputedStyle(sub).display !== 'none' && sub.textContent.trim() !== '', box: document.getElementById('radio').textContent.includes('בדיקה') }; });
  check('people near you talk in the message box at the top, nothing in the middle', !S.subVisible && S.box, S);
  const B = await g(() => { const G = __game, P = G.player, a = G.mission.team[1]; a.order = 'hold'; a.holdAt = { x: P.pos.x, z: P.pos.z }; a.h.setPos(G.camera.position.x + 0.1, G.camera.position.z + 0.1); a.stop(); __sim(0.1);
    const hid = !a.h.model.visible; a.h.setPos(P.pos.x + 5, P.pos.z + 5); a.order = 'follow'; __sim(0.2); const back = a.h.model.visible;
    G.setZoom(0.4); let n = 0, closeShown = false; __sim(2, () => { if (G.tpBody && G.tpBody.root.visible && G.camera.position.distanceTo(P.eyeW) < 1.0) closeShown = true; });
    G.input.buttons |= 4; __sim(1, () => { if (G.tpBody && G.tpBody.root.visible && G.camera.position.distanceTo(P.eyeW) < 1.0) closeShown = true; }); G.input.buttons = 0; G.setZoom(1); __sim(0.5);
    return { hid, back, closeShown }; });
  check('no dark blob: a body right on the camera is hidden, your own body only shows with the camera clear of it', B.hid && B.back && !B.closeShown, B);
  await ctx.close();
}
// ---- realistic hits: red mist and spray (bigger for the sniper than the pistol), a wound that stays on the body,
// blood on the ground, a leg hit puts him down sitting (not dead), a pool spreads under the fallen; the scope shows the range
{
  const { g, shot, ctx } = await open({ viewport: { width: 1280, height: 720 } });
  const H = await g(async () => { const G = __game, P = G.player, M = G.mission, fx = G.fx;
    P.pos.set(-20, G.physics.groundAt(-20, -120, 99), -120); P.yaw = Math.PI; for (const a of M.team) { a.h.setPos(-60, -60); a.order = 'hold'; a.holdAt = { x: -60, z: -60 }; }
    const e = await M.spawnEnemy(-20, -185, { kind: 'guard', view: 1 }), e2 = await M.spawnEnemy(-14, -185, { kind: 'guard', view: 1 }); __sim(0.5);
    window.__E = [e, e2]; return 'ok'; });
  const R = await g(async () => { const G = __game, P = G.player, fx = G.fx, { WEAPONS } = await import('/js/game/weapons.js');
    const [e, e2] = window.__E; const alive = () => { let n = 0; for (let i = 3; i < fx.pCol.length; i += 4) if (fx.pCol[i] > 0) n++; return n; };
    const shoot = (h, bone, wid) => { __sim(3); const t = h.B[bone].getWorldPosition(h.pos.clone()), o = G.camera.position.clone(), n0 = alive(), s0 = fx.splats.count; G.ballistics.fire({ from: o, dir: t.sub(o).normalize(), W: { ...WEAPONS[wid], vel: 3000 }, owner: 'player' }); __sim(0.06); return { parts: alive() - n0, splats: fx.splats.count - s0 }; };
    const pistol = shoot(e2.h, 'spine1', 'pistol'); const sniperLeg = shoot(e.h, 'lc', 'sniper'); __sim(2);
    const down = { downed: e.h.downed, dead: e.h.dead, wounds: e.h.wounds?.length, hp: e.h.hp, pelvis: +(e.h.B.pelvis.getWorldPosition(e.h.pos.clone()).y - G.physics.groundAt(e.h.pos.x, e.h.pos.z, e.h.pos.y + 2)).toFixed(2) };
    const p0 = fx.pools.length; shoot(e.h, 'spine2', 'sniper'); __sim(4); const kill = { dead: e.h.dead, pools: fx.pools.length - p0, size: +(fx.pools.at(-1)?.t || 0).toFixed(1) };
    return { pistol, sniperLeg, down, kill }; });
  check('a hit throws red mist and spray, bigger for the sniper than the pistol; blood lands on the ground', R.sniperLeg.parts > R.pistol.parts * 1.4 && R.pistol.parts >= 8 && R.sniperLeg.splats >= 2, R);
  check('shot in the leg: he goes down sitting on the ground (not dead, not under the sand), the wound stays on him', R.down.downed && !R.down.dead && R.down.wounds >= 1 && R.down.pelvis > -0.05 && R.down.pelvis < 0.4, R.down);
  check('killed: a pool of blood spreads under him', R.kill.dead && R.kill.pools >= 1 && R.kill.size > 2, R.kill);
  const S = await g(async () => { const G = __game, P = G.player, e = await G.mission.spawnEnemy(-26, -190, { kind: 'guard', view: 1 }); e.h.hp = e.h.maxHp = 1e6; __sim(0.3); while (P.cur !== 'sniper') { G.input.tap('KeyX'); __sim(0.6); } G.input.buttons |= 4; __sim(1.2); let d; for (let k = 0; k < 3; k++) { const t = e.h.B.spine2.getWorldPosition(e.h.pos.clone()); d = t.sub(G.camera.position); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); __sim(0.3); } G.hud.update(0.016); const r = document.getElementById('scRng').textContent; G.input.buttons = 0; return { r, d: Math.round(d.length()), dead: e.dead }; });
  check('scope: the range next to the crosshair, measured to the man you aim at', /^\d+m$/.test(S.r) && Math.abs(parseInt(S.r) - S.d) < 6, S);
  await ctx.close();
}
// ---- free play: no objective, patrols wander in, cleared positions fill up again
{
  const { g, shot, ctx } = await open({ viewport: { width: 1280, height: 720 }, mission: 'sandbox' });
  const F = await g(() => new Promise((res) => { const G = __game, M = G.mission; const obj = document.getElementById('objective').textContent; M.roamT = 0; __sim(0.2); let n = 0;
    const step = () => { __sim(0.1); if (M.roamers.length || ++n > 200) {
      const z = M.zones[0]; z.state = 'clear'; z.clearT = G.time - 999; G.player.pos.set(400, 0, 400); __sim(0.3); const refill = z.state;
      res({ obj, sandbox: M.sandbox, roam: M.roamers.length, roamD: M.roamers.length ? Math.round(M.roamers[0].pos.distanceTo(G.player.pos)) : 0, refill, done: M.done, reserves: M.reserves.length, team: M.team.length }); } else setTimeout(step, 50); }; step(); }));
  check('open world: no mission, no objective text at all', F.sandbox && !F.obj.trim() && !F.done && F.reserves === 3 && F.team === 4, F);
  check('free play: armed patrols wander in, cleared positions fill up again', F.roam === 3 && F.refill === 'idle', F);
  await shot('free1');
  await ctx.close();
}
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
