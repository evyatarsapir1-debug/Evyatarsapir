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

{
  const { g, shot, ctx } = await open({ viewport: { width: 1280, height: 720 } });
  const st = await g(() => { const G = __game, P = G.player, M = G.mission; return { inv: P.inv, team: M.team.length, zones: M.zones.length, obj: document.getElementById('objective').textContent, cur: M.cur?.id }; });
  check('open world starts: 3 weapons, 4 teammates, 6 positions, objective set', st.inv.length === 3 && st.inv.includes('sniper') && st.team === 4 && st.zones === 6 && /סע אל/.test(st.obj), st);
  // weapons: X cycles carbine -> sniper -> pistol
  const w = await g(() => { const G = __game, P = G.player, out = [P.cur]; for (let i = 0; i < 3; i++) { G.input.tap('KeyX'); __sim(0.6); out.push(P.cur); } return out; });
  check('X switches through all three weapons (incl. the sniper)', w[1] === 'sniper' && w[2] === 'pistol' && w[3] === w[0], w);
  // zoom (+/-), and in the scope
  const z = await g(() => { const G = __game, P = G.player, I = G.input; const f0 = G.camera.fov; I.tap('Equal'); __sim(0.05); I.tap('Equal'); __sim(0.6); const f1 = G.camera.fov, z1 = P.zoomMul; I.tap('Minus'); I.tap('Minus'); __sim(0.05); I.tap('Minus'); __sim(0.6); return { f0: Math.round(f0), f1: Math.round(f1), z1: +z1.toFixed(2), back: P.zoomMul }; });
  check('+ / - zoom the view (closer at most ×2)', z.z1 > 1.9 && z.z1 <= 2 && z.f1 < z.f0 * 0.6 && Math.abs(z.back - 1) < 0.01, z);
  // zoomed out past 1: the camera goes behind you and you see your own soldier, aiming brings it back to your eyes
  const tp = await g(() => new Promise((res) => { const G = __game, P = G.player; G.setZoom(0.4); let n = 0; const step = () => { __sim(0.2); if (G.tpBody?.ready || ++n > 300) {
    __sim(1.0); const back = G.camera.position.distanceTo(P.eyeW), vis = G.tpBody?.root.visible, vm = G.vm.root.visible, feet = G.tpBody ? G.tpBody.root.position.distanceTo(P.pos) : -1;
    const shots0 = P.shots; G.input.clicks.add(0); G.input.buttons |= 1; __sim(0.1); G.input.buttons = 0; const fired = P.shots - shots0;
    G.input.press('KeyW'); __sim(1.0); G.input.release('KeyW'); const walkFeet = G.tpBody.root.position.distanceTo(P.pos);
    G.input.buttons |= 4; __sim(0.6); const adsBack = G.camera.position.distanceTo(P.eyeW); G.input.buttons = 0; G.setZoom(1); __sim(0.6);
    res({ back: +back.toFixed(2), vis, vm, feet: +feet.toFixed(2), fired, walkFeet: +walkFeet.toFixed(2), adsBack: +adsBack.toFixed(2), after: +G.camera.position.distanceTo(P.eyeW).toFixed(2), bodyAfter: G.tpBody.root.visible }); } else setTimeout(step, 50); }; step(); }));
  check('pinch out = third person: you see your soldier, he fires and walks with you', tp.back > 2.5 && tp.vis && !tp.vm && tp.feet < 0.3 && tp.walkFeet < 0.4 && tp.fired === 1, tp);
  check('aiming / zoom 1 returns to your own eyes', tp.adsBack < 0.3 && tp.after < 0.05 && !tp.bodyAfter, tp);
  // ---- the team keeps where you can see them when you turn round
  const T = await g(() => { const G = __game, P = G.player, M = G.mission; P.pos.set(-20, 0, 20); P.vel.set(0, 0, 0); __sim(10);
    const p0 = M.team.map((a) => a.pos.clone()); let maxMove = 0;
    __sim(6, (g, i) => { P.yaw += 0.2; });   // spin on the spot
    M.team.forEach((a, i) => { maxMove = Math.max(maxMove, a.pos.distanceTo(p0[i])); });
    const dist = M.team.map((a) => +a.pos.distanceTo(P.pos).toFixed(1));
    // how many are in front of you (within the view) after turning to face the group
    const c = M.team.reduce((s, a) => s.add(a.pos), new P.pos.constructor()).divideScalar(4); P.yaw = Math.atan2(-(c.x - P.pos.x), -(c.z - P.pos.z)); __sim(3);
    const seen = M.team.filter((a) => { const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, f = (-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) / Math.hypot(dx, dz); return f > 0.5; }).length;
    return { maxMove: +maxMove.toFixed(1), dist, seen }; });
  check('turning on the spot: the team stays put (does not circle behind you)', T.maxMove < 2, T);
  check('turn to face them: they are in front of you', T.seen >= 3, T);
  // walk at one of them: he lets you come, steps aside if you walk into him
  const A = await g(() => { const G = __game, P = G.player, M = G.mission, a = M.team[0]; const a0 = a.pos.clone();
    const d = a.pos.clone().sub(P.pos).setY(0); P.yaw = Math.atan2(-d.x, -d.z); let minD = 99, behind = 0;
    G.input.keys.add('KeyW'); __sim(4, () => { minD = Math.min(minD, a.pos.distanceTo(P.pos)); const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z; if ((-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) < -1) behind++; return Math.hypot(dx, dz) > 2.6; }); G.input.keys.delete('KeyW'); __sim(2);
    const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z; if ((-Math.sin(P.yaw) * dx - Math.cos(P.yaw) * dz) < -1) behind += 100;
    return { start: +a0.distanceTo(P.pos).toFixed(1), moved: +a.pos.distanceTo(a0).toFixed(1), minD: +minD.toFixed(1), behindFrames: behind }; });
  check('walking up to a teammate: he waits for you in front, does not run round behind you', A.behindFrames === 0 && A.moved < 2.5, A);
  // aiming at a teammate: he steps out of the line of fire
  const L = await g(() => { const G = __game, P = G.player, M = G.mission, a = M.team[1]; P.pos.set(-20, 0, 20); __sim(4); const d = a.pos.clone().sub(P.pos).setY(0); P.yaw = Math.atan2(-d.x, -d.z);
    G.input.buttons |= 4; __sim(3); G.input.buttons &= ~4; const dx = a.pos.x - P.pos.x, dz = a.pos.z - P.pos.z, side = Math.abs(dx * -Math.cos(P.yaw) - dz * -Math.sin(P.yaw) * -1); const f = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); const lat = Math.abs(dx * fz - dz * f);
    return { lat: +lat.toFixed(2) }; });
  check('aiming at a teammate: he steps out of your line of fire', L.lat > 1.2, L);
  // walking off: they follow
  const F = await g(() => { const G = __game, P = G.player, M = G.mission; P.yaw = 0; G.input.keys.add('KeyW'); __sim(8); G.input.keys.delete('KeyW'); __sim(4); return M.team.map((a) => +a.pos.distanceTo(P.pos).toFixed(1)); });
  check('walk away: the team follows', Math.max(...F) < 12, F);
  await shot('ow1-team');
  // ---- a teammate drives: order 8
  const D = await g(() => { const G = __game, P = G.player, M = G.mission, V = G.vehicles, I = G.input; P.pos.set(-25, 0, -10); P.yaw = Math.PI; __sim(3);
    I.tap('KeyT'); __sim(0.05); I.tap('Digit8'); __sim(0.05);
    let v = null; __sim(40, () => { v = V.list.find((x) => x.ai); return !(v && v.ai.mode === 'pickup' && v.pos.distanceTo(P.pos) < 10 && Math.abs(v.speed) < 0.5); });
    return { ai: !!v, mode: v?.ai?.mode, d: v ? +v.pos.distanceTo(P.pos).toFixed(1) : null, drv: v?.ai?.driver?.M.short, type: v?.type }; });
  check('order 8: a teammate takes a car and comes to pick you up', D.ai && D.d < 12, D);
  const D2 = await g(() => { const G = __game, P = G.player, M = G.mission, V = G.vehicles, I = G.input, v = V.list.find((x) => x.ai);
    // walk to a free door and get in
    const si = v.seats.findIndex((s) => !s.occ && !s.driver), e = v.entryWorld(v.seats[si].door, new P.pos.constructor()); P.pos.set(e.x, 0, e.z); __sim(0.3);
    const pr = document.getElementById('prompt').textContent; I.tap('KeyF'); __sim(1.5);
    const pass = !!P.vehicle && V.pSeat > 0; let n = 0; __sim(20, () => { n = v.seats.filter((s) => s.occ && s.occ !== 'player').length; return v.ai?.mode === 'board'; });
    const zc = M.cur, d0 = Math.hypot(zc.x - v.pos.x, zc.z - v.pos.z);
    __sim(70, () => v.ai && v.ai.mode !== 'arrived');
    const d1 = Math.hypot(zc.x - v.pos.x, zc.z - v.pos.z);
    return { pr, pass, seated: n, mode: v.ai?.mode, d0: Math.round(d0), d1: Math.round(d1), hull: v.hull, hud: document.getElementById('veh').textContent.slice(0, 50) }; });
  check('get in as a passenger (prompt names the driver)', /נוהג/.test(D2.pr) && D2.pass, D2);
  check('the team boards and the driver drives you to the objective, stopping short of it', D2.seated >= 3 && D2.mode === 'arrived' && D2.d1 < D2.d0 - 80 && D2.d1 > 60, D2);
  await shot('ow2-passenger');
  const D3 = await g(() => { const G = __game, P = G.player, V = G.vehicles; const v = P.vehicle; G.input.tap('KeyF'); __sim(2.5); const r = { out: !P.vehicle, seatedHere: G.mission.team.filter((a) => a.seatedIn === v).length, convoy: G.mission.team.filter((a) => a.seatedIn && a.seatedIn !== v).length }; __sim(45, () => G.mission.team.some((a) => a.seatedIn)); r.later = G.mission.team.filter((a) => a.seatedIn).length; return r; });
  check('F gets everyone out (the ones who followed in another car pull up and get out too)', D3.out && D3.seatedHere === 0 && D3.later === 0, D3);
  // ---- positions populate when you come close, and clear
  const Z = await g(async () => { const G = __game, P = G.player, M = G.mission, z = M.zones.find((x) => x.id === 'camp'); P.pos.set(z.x + 300, 0, z.z); __sim(0.5);
    for (let i = 0; i < 60 && z.state !== 'live'; i++) { await new Promise((r) => setTimeout(r, 100)); __sim(0.05); }
    const n = z.list.length; P.pos.set(z.x + 90, 0, z.z); __sim(1); const obj1 = document.getElementById('objective').textContent;
    for (const e of z.list) if (!e.dead) e.h.damage(999, new P.pos.constructor(0, 0, 1), 'torso', 'player');
    __sim(1); return { n, state: z.state, obj1, cleared: M.cleared, next: M.cur?.id, obj2: document.getElementById('objective').textContent.slice(0, 80) }; });
  check('a position fills with enemies as you approach', Z.n >= 8, Z);
  check('killing them all clears it and points to the next one', Z.state === 'clear' && Z.cleared === 1 && Z.next && Z.next !== 'camp', Z);
  await shot('ow3-minimap');
  // ---- down -> back at the base
  const R = await g(() => { const G = __game, P = G.player; G.god = false; P.hurt(500); __sim(6); G.god = true; return { dead: P.dead, d: Math.round(Math.hypot(P.pos.x, P.pos.z)), state: G.state, cleared: G.mission.cleared }; });
  check('killed: respawn at the base, cleared positions stay cleared', !R.dead && R.d < 60 && R.state === 'playing' && R.cleared === 1, R);
  // ---- the scope reaches far: a sniper shot at 600 m hits
  const S = await g(async () => { const G = __game, P = G.player, M = G.mission, z = M.zones.find((x) => x.id === 'radar'); P.pos.set(z.x - 600, 0, z.z); P.pos.y = G.physics.groundAt(P.pos.x, P.pos.z, 99); __sim(0.5);
    for (let i = 0; i < 60 && z.state !== 'live'; i++) { await new Promise((r) => setTimeout(r, 100)); __sim(0.05); }
    for (const a of G.agents) if (a.team === 'red') { a.update = () => {}; }
    // a firing point ~550 m out with a clear line to one of them
    let e = null; const eye = new P.pos.constructor();
    for (let k = 0; k < 48 && !e; k++) { const ang = k / 48 * Math.PI * 2, x = z.x + Math.sin(ang) * 550, zz = z.z + Math.cos(ang) * 550, y = G.physics.groundAt(x, zz, 999);
      for (const c of z.list) { if (c.dead) continue; const t = c.pos.clone().setY(c.pos.y + 1.3); eye.set(x, y + 1.64, zz); const d = t.clone().sub(eye), L = d.length(); d.divideScalar(L); if (!G.physics.ray(eye.x, eye.y, eye.z, d.x, d.y, d.z, L - 0.5)) { e = c; P.pos.set(x, y, zz); break; } } }
    if (!e) return { noLine: true };
    P.cur = 'sniper'; G.vm.equip('sniper'); P.zero = 550; P.ammo.sniper.mag = 5; __sim(1);
    const t = e.pos.clone().setY(e.pos.y + 1.25); let hit = false, shots = 0;
    for (let k = 0; k < 4 && !e.dead; k++) { const eye = new P.pos.constructor(P.pos.x, P.pos.y + P.eye, P.pos.z), d = t.clone().sub(eye); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); G.input.buttons |= 4; P.stance = 2; G.input.keys.add('ShiftLeft'); __sim(1.2); G.input.clicks.add(0); __sim(0.2); G.input.keys.delete('ShiftLeft'); __sim(2.3); shots++; }
    G.input.buttons &= ~4; return { dist: Math.round(e.pos.distanceTo(P.pos)), dead: e.dead, shots }; });
  check('sniper rifle hits at long range', S.dead, S);
  await ctx.close();
}

// phone: pinch zoom
{
  const { g, shot, ctx } = await open({ ...devices['iPhone 13 landscape'] });
  const pz = await g(() => { const G = __game, el = document.getElementById('touch'), ev = (t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, bubbles: true, clientX: x, clientY: y, pointerType: 'touch' }));
    const W = innerWidth, H = innerHeight, cx = W * 0.62, cy = H * 0.45, yaw0 = G.player.yaw;
    ev('pointerdown', 21, cx - 30, cy); ev('pointerdown', 22, cx + 30, cy);
    for (let i = 1; i <= 10; i++) { ev('pointermove', 21, cx - 30 - i * 9, cy); ev('pointermove', 22, cx + 30 + i * 9, cy); __sim(0.03); }
    __sim(0.6); const z1 = G.player.zoomMul, fov1 = G.camera.fov, dyaw = Math.abs(G.player.yaw - yaw0);
    for (let i = 9; i >= -2; i--) { ev('pointermove', 21, cx - 30 - i * 9, cy); ev('pointermove', 22, cx + 30 + i * 9, cy); __sim(0.03); }
    ev('pointerup', 21, cx, cy); ev('pointerup', 22, cx, cy); __sim(0.6);
    return { z1: +z1.toFixed(2), fov1: Math.round(fov1), dyaw: +dyaw.toFixed(3), z2: G.player.zoomMul, badge: document.getElementById('zoomBadge').textContent }; });
  check('two-finger pinch zooms in (at most ×2) and out to third person, without turning the view', pz.z1 >= 1.99 && pz.z1 <= 2 && pz.fov1 < 40 && pz.z2 < 0.95 && pz.dyaw < 0.05, pz);
  await g(() => { __game.setZoom(1); __sim(0.6); });
  // a tap on the screen (not the fire button) never fires: the phone's own "mouse click" after a tap is ignored
  const tap = await g(() => { const G = __game, P = G.player, el = document.getElementById('touch'), s0 = P.shots, x = innerWidth * 0.6, y = innerHeight * 0.4;
    for (let i = 0; i < 3; i++) { el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 60 + i, bubbles: true, clientX: x, clientY: y, pointerType: 'touch' })); el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 60 + i, bubbles: true, clientX: x, clientY: y, pointerType: 'touch' }));
      window.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: x, clientY: y })); __sim(0.1); window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); __sim(0.2); }
    const tapShots = P.shots - s0; const b = document.querySelector('#touch [data-a=fire]'), r = b.getBoundingClientRect();
    b.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 70, bubbles: true, clientX: r.x + 30, clientY: r.y + 30, pointerType: 'touch' })); __sim(0.05); el.dispatchEvent(new PointerEvent('pointerup', { pointerId: 70, bubbles: true, clientX: r.x + 30, clientY: r.y + 30, pointerType: 'touch' })); __sim(0.2);
    return { tapShots, fireBtn: P.shots - s0 - tapShots }; });
  check('tapping the screen does not fire, only the fire button does', tap.tapShots === 0 && tap.fireBtn >= 1, tap);
  // the switch button cycles to the sniper
  const sw = await g(() => { const b = document.querySelector('#touch [data-a=switch]'), r = b.getBoundingClientRect(); const ev = (t) => (t === 'pointerdown' ? b : document.getElementById('touch')).dispatchEvent(new PointerEvent(t, { pointerId: 30, bubbles: true, clientX: r.x + 5, clientY: r.y + 5 })); ev('pointerdown'); __sim(0.1); ev('pointerup'); __sim(0.6); return __game.player.cur; });
  check('touch: "החלף נשק" goes to the sniper rifle', sw === 'sniper', sw);
  await g(() => { __game.touch.aim = true; __sim(0.8); });
  const pz2 = await g(() => { const G = __game, el = document.getElementById('touch'), ev = (t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, bubbles: true, clientX: x, clientY: y, pointerType: 'touch' })); const cx = innerWidth * 0.55, cy = innerHeight * 0.4; const f0 = G.camera.fov;
    ev('pointerdown', 41, cx - 20, cy); ev('pointerdown', 42, cx + 20, cy); for (let i = 1; i <= 8; i++) { ev('pointermove', 41, cx - 20 - i * 8, cy); ev('pointermove', 42, cx + 20 + i * 8, cy); __sim(0.03); } ev('pointerup', 41, 0, 0); ev('pointerup', 42, 0, 0); __sim(0.8); return { f0: +f0.toFixed(1), f1: +G.camera.fov.toFixed(1), z: +G.player.zoomMul.toFixed(2) }; });
  check('pinch inside the sniper scope magnifies further', pz2.f1 < pz2.f0 * 0.75, pz2);
  await shot('ow4-touch-scope');
  await g(() => { __game.touch.aim = false; __game.setZoom(1); __sim(0.5); });
  await shot('ow5-touch');
  await ctx.close();
}
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
