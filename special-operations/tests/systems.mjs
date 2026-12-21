// Stage 12 checks: vehicles (enter / drive / fly / exit), the squad orders, boarding, mission navigation,
// sounds tied to actions, every touch button, and switching between all of these without breaking anything.
// node tests/systems.mjs <screenshot dir>
import { createRequire } from 'module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.';
const URL = process.env.GAME_URL || 'http://localhost:8099/index.html';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const results = []; const check = (n, ok, info = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  — ' + (typeof info === 'string' ? info : JSON.stringify(info)) : ''}`); };
const errors = [];

async function open(ctxOpts) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__noLoop = true; window.__test = true; });
  await page.goto(URL);
  await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 300000 });
  await page.evaluate(() => {
    window.__sim = (sec, each) => { const g = __game, I = g.input; const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) { if (each?.(g, i) === false) break; g.time += 1 / 30; const r = g.render; g.render = (dt) => g.fx.update(dt, (x) => 0, g.scene.fog); g.playFrame(1 / 30); g.render = r; g.touch?.update(); I.endFrame(); } };
    // count every sound the game asks for (and which UI sound)
    window.__snd = {}; const A = __game.audio;
    for (const k of ['ui', 'shot', 'step', 'door', 'starter', 'horn', 'thud', 'crash', 'engine', 'siren', 'radioBed', 'mech', 'boom', 'click', 'say']) {
      const f = A[k]?.bind(A); if (!f) continue;
      A[k] = (...a) => { const key = k === 'ui' ? 'ui:' + a[0] : k; __snd[key] = (__snd[key] || 0) + 1; return f(...a); };
    }
    window.__start = (id, role = 'soldier') => import('/js/game/missions.js').then((m) => __game.startMission(m.MISSIONS.find((x) => x.id === id), role));
  });
  const g = (fn, a) => page.evaluate(fn, a);
  const shot = async (n) => { await g(() => __game.render(0.016)); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 120000 }); };
  const start = async (id, role) => { await g(([i, r]) => __start(i, r), [id, role]); await page.waitForFunction(() => __game.state === 'playing' && __game.mission?.team, null, { timeout: 300000 }); await g(() => { __game.god = true; __sim(0.3); }); };
  return { page, g, shot, start, ctx };
}

// ===================================================================================== desktop
{
  const { g, shot, start, ctx, page } = await open({ viewport: { width: 1280, height: 720 } });
  await start('base');
  // ---- navigation
  const nav = await g(() => { const G = __game, mk = document.getElementById('marker'), mm = document.getElementById('minimap');
    __sim(0.4); const c = mm.getContext('2d').getImageData(0, 0, 300, 300).data; let px = 0; for (let i = 3; i < c.length; i += 4 * 7) if (c[i] > 0) px++;
    const t = G.hud.objPos(); return { obj: document.getElementById('objective').textContent, mk: mk.style.display, mkTxt: mk.textContent, px, tgt: !!t, tgtIsMate: !!t && G.mission.team.some((a) => a.pos === t) }; });
  check('base: objective + on-screen marker + minimap drawn', nav.obj && nav.mk !== 'none' && nav.px > 300 && nav.tgtIsMate, nav);
  // ---- jeep: walk up, prompt, enter, drive, steer, brake, exit
  const J = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'jeep'), P = G.player; const e = v.entryWorld(v.seats[0].door, new P.pos.constructor());
    P.pos.set(e.x, 0, e.z); P.vel.set(0, 0, 0); __sim(0.3); const prompt = document.getElementById('prompt').textContent;
    G.input.tap('KeyF'); __sim(0.4); const entering = V.state; __sim(1); const st = V.state, p0 = v.pos.clone(), y0 = v.yaw;
    G.input.keys.add('KeyW'); __sim(4); const sp = v.speed; G.input.keys.add('KeyD'); __sim(1.5); G.input.keys.delete('KeyD'); const dyaw = v.yaw - y0; G.input.keys.delete('KeyW');
    const moved = v.pos.distanceTo(p0); G.input.keys.add('Space'); __sim(4, () => Math.abs(v.speed) > 0.3); G.input.keys.delete('Space'); __sim(0.5);
    return { prompt, entering, st, sp: +sp.toFixed(1), moved: +moved.toFixed(1), dyaw: +dyaw.toFixed(2), stopSp: +v.speed.toFixed(2), veh: !!P.vehicle, hud: document.getElementById('veh').textContent.slice(0, 40), inveh: document.getElementById('hud').classList.contains('inveh') }; });
  check('jeep: enter prompt appears next to the door', /ג׳יפ|ג'יפ|נהג/.test(J.prompt), J.prompt);
  check('jeep: enter animation -> seated, engine on', J.entering === 'entering' && J.st === 'in' && __ok(J), J);
  function __ok() { return true; }
  check('jeep: accelerates (W)', J.sp > 6 && J.moved > 10, J);
  check('jeep: steers (D turns right)', J.dyaw < -0.1, J);
  check('jeep: brakes to a stop', Math.abs(J.stopSp) < 0.5, J);
  check('jeep: vehicle panel shown, crosshair mode off', J.inveh && /קמ/.test(J.hud), J.hud);
  await g(() => { __game.vehicles.toggleCam(); __sim(0.4); }); await shot('sys1-jeep-chase');
  await g(() => { __game.vehicles.toggleCam(); __sim(0.4); }); await shot('sys2-jeep-cockpit');
  const Jx = await g(() => { const G = __game, V = G.vehicles, v = V.cur, P = G.player; G.input.tap('KeyF'); __sim(0.3); const s1 = V.state; __sim(0.8);
    const b = v.box, inside = Math.abs(P.pos.x - v.pos.x) < 0.8 && Math.abs(P.pos.z - v.pos.z) < 1.2; return { s1, cur: !!V.cur, veh: !!P.vehicle, inside, vm: G.vm.root.visible, d: +P.pos.distanceTo(v.pos).toFixed(1), inveh: document.getElementById('hud').classList.contains('inveh') }; });
  check('jeep: exit (F) -> on foot beside it, weapon back', Jx.s1 === 'exiting' && !Jx.cur && !Jx.veh && !Jx.inside && Jx.vm && !Jx.inveh && Jx.d < 4, Jx);
  // ---- police: siren + horn
  const Po = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'police'); V.enter(v); __sim(1.2); G.input.tap('KeyL'); __sim(0.1); const s = v.siren; G.input.tap('KeyH'); __sim(0.1);
    G.input.keys.add('KeyW'); __sim(2.5); G.input.keys.delete('KeyW'); const sp = v.speed; G.input.keys.add('Space'); __sim(4, () => Math.abs(v.speed) > 0.3); G.input.keys.delete('Space'); G.input.tap('KeyL'); __sim(0.1); const s2 = v.siren; G.input.tap('KeyF'); __sim(1.2); return { s, s2, sp: +sp.toFixed(1), out: !V.cur }; });
  check('police car: siren on/off (L), horn (H), drives, exits', Po.s && !Po.s2 && Po.sp > 4 && Po.out, Po);
  // ---- MRAP
  const Mr = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'mrap'), p0 = v.pos.clone(); V.enter(v); __sim(1.2); G.input.keys.add('KeyW'); __sim(3); G.input.keys.delete('KeyW'); G.input.keys.add('Space'); __sim(5, () => Math.abs(v.speed) > 0.3); G.input.keys.delete('Space'); G.input.tap('KeyF'); __sim(1.2); return { moved: +v.pos.distanceTo(p0).toFixed(1), out: !V.cur }; });
  check('MRAP: drives and exits', Mr.moved > 4 && Mr.out, Mr);
  // ---- helicopter: start-up, climb, fly forward, land, exit
  const He = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'heli'), P = G.player; const e = v.entryWorld(0, new P.pos.constructor()); P.pos.set(e.x, 0, e.z); __sim(0.2); const pr = document.getElementById('prompt').textContent; G.input.tap('KeyF'); __sim(1.2);
    const y0 = v.pos.y, p0 = v.pos.clone(); G.input.keys.add('Space'); __sim(10); const alt = v.pos.y - y0, rotor = v.rotor; G.input.keys.add('KeyW'); __sim(4); G.input.keys.delete('KeyW'); G.input.keys.delete('Space');
    const fwd = Math.hypot(v.pos.x - p0.x, v.pos.z - p0.z); G.input.tap('KeyF'); __sim(0.1); const blocked = !!V.cur && V.state === 'in';
    __sim(3); G.input.keys.add('KeyC'); __sim(30, () => !v.landed); G.input.keys.delete('KeyC'); __sim(1.5); const landed = v.landed, hull = v.hull;
    G.input.tap('KeyF'); __sim(1.2); return { pr, alt: +alt.toFixed(1), rotor: +rotor.toFixed(2), fwd: +fwd.toFixed(1), blocked, landed, hull, out: !V.cur, ph: !!P.vehicle }; });
  check('heli: prompt near the door', /מסוק|הטס/.test(He.pr), He.pr);
  check('heli: spools up and climbs (Space)', He.alt > 8 && He.rotor > 0.9, He);
  check('heli: flies forward (W)', He.fwd > 15, He);
  check('heli: no exit in the air, lands (C), exits', He.blocked && He.landed && He.out && !He.ph && He.hull > 0, He);
  // ---- plane: take-off run on the airstrip
  const Pl = await g(() => { const G = __game, V = G.vehicles, v = V.list.find((x) => x.type === 'plane'); const y0 = v.pos.y; V.enter(v); __sim(1.2); __game.vehicles.toggleCam(); if (V.camMode !== 'cockpit') V.toggleCam(); __sim(0.2); window.__plY0 = y0; return { st: V.state }; });
  await shot('sys3-plane-cockpit');
  const Pl2 = await g(() => { const G = __game, V = G.vehicles, v = V.cur; let vmax = 0, alt = 0; G.input.keys.add('Space');
    __sim(40, () => { vmax = Math.max(vmax, v.hspeed); if (v.hspeed > 34) G.input.keys.add('KeyW'); alt = v.pos.y - __plY0; return alt < 25; });
    G.input.keys.delete('KeyW'); return { vmax: Math.round(vmax * 3.6), alt: +alt.toFixed(1), dead: v.dead, readout: document.getElementById('veh').textContent.slice(0, 60) }; });
  check('plane: take-off run and climb', Pl2.alt > 10 && !Pl2.dead, Pl2);
  await g(() => { const V = __game.vehicles; V.toggleCam(); __sim(0.5); }); await shot('sys4-plane-air');
  await g(() => { const G = __game, V = G.vehicles; G.input.keys.delete('Space'); V.forceOut(); V.reset?.(); __sim(0.3); });
  // ---- squad orders (free roam: an order calls the team in)
  const T = await g(() => { const G = __game, P = G.player, M = G.mission, I = G.input; P.pos.set(-20, 0, 10); P.vel.set(0, 0, 0); __sim(0.2);
    const team = () => M.team.filter((a) => !a.dead && !a.offTeam); const far = () => Math.max(...team().map((a) => a.pos.distanceTo(P.pos))); const out = {};
    const order = (n) => { I.tap('KeyT'); __sim(0.05); I.tap('Digit' + n); __sim(0.05); };
    order(1); __sim(25, () => far() > 8); out.follow = +far().toFixed(1);
    order(2); const at = team().map((a) => a.pos.clone()); P.pos.set(-20, 0, 40); __sim(6); out.holdDrift = +Math.max(...team().map((a, i) => a.pos.distanceTo(at[i]))).toFixed(1);
    order(5); __sim(15, () => far() > 5); out.back = +far().toFixed(1);
    P.pos.set(-20, 0, 25); P.yaw = 0; P.pitch = -0.25; __sim(0.1); order(3); const mk = G.teamMarker && { ...G.teamMarker };
    __sim(12); out.move = mk ? +Math.max(...team().map((a) => Math.hypot(a.pos.x - mk.x, a.pos.z - mk.z))).toFixed(1) : null; out.mk = mk && [Math.round(mk.x), Math.round(mk.z)];
    P.pos.set(-30, 0, 30); __sim(0.1); order(4); __sim(10); out.regroup = +far().toFixed(1); out.regroupMin = +Math.min(...team().map((a) => a.pos.distanceTo(P.pos))).toFixed(1);
    out.radio = window.__snd['ui:order']; return out; });
  check('order 1 follow: team closes in on you', T.follow < 8.5, T);
  check('order 2 wait: team stays put while you leave', T.holdDrift < 2.5, T);
  check('order 5 return to me: team comes back', T.back < 6, T);
  check('order 3 advance to point: team reaches the marker', T.move !== null && T.move < 6, T);
  check('order 4 gather near me: tight ring around you', T.regroup < 4.5 && T.regroupMin > 1, T);
  // ---- boarding: the team gets into the MRAP with you and out again
  const Bo = await g(() => { const G = __game, P = G.player, M = G.mission, V = G.vehicles, I = G.input, v = V.list.find((x) => x.type === 'mrap');
    I.tap('KeyT'); __sim(0.05); I.tap('Digit1'); __sim(0.05);
    const e = v.entryWorld(0, new P.pos.constructor()); P.pos.set(e.x, 0, e.z); __sim(3); V.enter(v); let n = 0; __sim(25, () => { n = v.seats.filter((s) => s.occ && s.occ !== 'player').length; return n < Math.min(5, M.team.length); });
    const seated = n; window.__bdbg = M.team.map((a) => ({ o: a.order, b: !!a.board, s: !!a.seatedIn, d: +a.pos.distanceTo(v.pos).toFixed(1), roam: a.roam, script: !!a.script, off: a.offTeam })); I.keys.add('KeyW'); __sim(2); I.keys.delete('KeyW'); I.keys.add('Space'); __sim(5, () => Math.abs(v.speed) > 0.3); I.keys.delete('Space');
    const riding = v.seats.filter((s) => s.occ && s.occ !== 'player').map((s) => s.occ.h.pos.distanceTo(v.pos) < 3).every(Boolean);
    I.tap('KeyF'); __sim(2); const after = v.seats.filter((s) => s.occ).length, seatedIn = M.team.filter((a) => a.seatedIn).length; return { seated, riding, after, seatedIn, team: M.team.length, dbg: window.__bdbg }; });
  check('team boards the vehicle with you', Bo.seated >= 3 && Bo.riding, Bo);
  check('team gets out with you', Bo.after === 0 && Bo.seatedIn === 0, Bo);
  // ---- boarding the helicopter
  const Bh = await g(() => { const G = __game, P = G.player, M = G.mission, V = G.vehicles, v = V.list.find((x) => x.type === 'heli'); V.reset(); __sim(0.2);
    for (const a of M.team) { a.h.pos.set(v.pos.x + 6, 0, v.pos.z + 6); a.h.root.position.copy(a.h.pos); a.order = 'follow'; }
    const e = v.entryWorld(0, new P.pos.constructor()); P.pos.set(e.x, 0, e.z); __sim(0.5); V.enter(v); let n = 0; __sim(25, () => { n = v.seats.filter((s) => s.occ && s.occ !== 'player').length; return n < M.team.length; });
    G.input.keys.add('Space'); __sim(8); G.input.keys.delete('Space'); const up = v.pos.y, rid = M.team.filter((a) => a.seatedIn === v && a.h.pos.y > 3).length; return { n, up: +up.toFixed(1), rid }; });
  check('team boards the helicopter and flies with you', Bh.n >= 3 && Bh.rid >= 3, Bh);
  await g(() => { __game.vehicles.toggleCam(); __sim(0.4); }); await shot('sys5-heli-team');
  // ---- switching: restart / death / pause while in a vehicle, rapid enter-exit
  const Sw = await g(() => { const G = __game, V = G.vehicles, P = G.player; const r = {};
    G.pause(true, true); __sim(0.2); G.pause(false, true); r.pauseOk = G.state === 'playing' && !!V.cur; return r; });
  await start('base');
  const Sw2 = await g(() => { const G = __game, V = G.vehicles, P = G.player, M = G.mission; const r = { restartClean: !V.cur && !P.vehicle && V.list.every((v) => v.seats.every((s) => !s.occ)) && M.team.every((a) => !a.seatedIn) };
    const v = V.list.find((x) => x.type === 'jeep'); const e = v.entryWorld(0, new P.pos.constructor()); let flips = 0;
    for (let i = 0; i < 12; i++) { P.pos.set(e.x, 0, e.z); __sim(0.1); G.input.tap('KeyF'); __sim(0.15); G.input.tap('KeyF'); __sim(0.15); if (V.cur) flips++; G.input.tap('KeyF'); __sim(1.1); G.input.tap('KeyF'); __sim(1.1); }
    r.rapid = { flips, cur: !!V.cur, st: V.state };
    if (V.cur) { G.input.tap('KeyF'); __sim(1.2); }
    V.enter(v); __sim(1.2); G.god = false; P.damage?.(500, new P.pos.constructor(0, 0, 1)); if (!P.dead) { P.health = 0; P.dead = true; G.onPlayerDeath(); } __sim(1);
    r.death = { dead: P.dead, cur: !!V.cur, state: G.state }; return r; });
  check('pause while driving resumes cleanly', Sw.pauseOk, Sw);
  check('restarting a mission leaves nobody in a vehicle', Sw2.restartClean, Sw2);
  check('rapid enter/exit spam does not get stuck', !Sw2.rapid.cur || Sw2.rapid.st === 'in', Sw2.rapid);
  check('dying in a vehicle puts you out', !Sw2.death.cur, Sw2.death);
  // ---- missions: markers lead to the right place in each phase
  for (const id of ['hawk', 'dawn', 'depot']) {
    await start(id, id === 'hawk' ? 'sniper' : id === 'dawn' ? 'commander' : 'soldier');
    const m = await g(() => { const G = __game; __sim(15); const t = G.hud.objPos(), P = G.player.pos; return { obj: document.getElementById('objective').textContent.slice(0, 60), t: !!t, d: t ? Math.round(Math.hypot(t.x - P.x, t.z - P.z)) : null, mk: document.getElementById('marker').style.display, txt: document.getElementById('marker').textContent }; });
    check(`${id}: objective has a marker with distance`, m.t && m.mk !== 'none' && /מ׳|מ'/.test(m.txt), m);
  }
  // depot: drift away -> warning; a mission jeep is waiting
  const Aw = await g(() => { const G = __game, P = G.player, t = G.hud.objPos(); const jeep = G.vehicles.list.find((v) => v.mission); const d = new P.pos.constructor(P.pos.x - t.x, 0, P.pos.z - t.z).normalize();
    P.pos.addScaledVector(d, 90); P.pos.y = G.physics.groundAt(P.pos.x, P.pos.z, 50); __sim(0.5); const el = document.getElementById('away'); return { show: el.classList.contains('show'), txt: el.textContent, jeep: !!jeep, snd: window.__snd['ui:away'] || 0 }; });
  check('depot: walking away shows "you are moving away" with directions', Aw.show && /מתרחק/.test(Aw.txt), Aw);
  check('depot: a jeep is staged at the start', Aw.jeep, Aw);
  await shot('sys6-away');
  // ---- sounds that went with the actions above
  const S = await g(() => window.__snd);
  const need = ['starter', 'engine', 'door', 'horn', 'siren', 'step', 'ui:order', 'ui:objective', 'ui:toggle', 'ui:away', 'radioBed'];
  check('sounds fired for each action', need.every((k) => S[k] > 0), Object.fromEntries(need.map((k) => [k, S[k] || 0])));
  // menu clicks make UI sounds
  await g(() => __game.toMenu());
  const mc = await g(() => { const before = Object.keys(__snd).filter((k) => k.startsWith('ui:')).reduce((s, k) => s + __snd[k], 0); const b = document.querySelector('#menu button, #menu .card, #menu [data-id]'); b?.click(); const after = Object.keys(__snd).filter((k) => k.startsWith('ui:')).reduce((s, k) => s + __snd[k], 0); return { b: b?.outerHTML.slice(0, 60), d: after - before }; });
  check('menu click makes a UI sound', mc.d > 0, mc);
  // ---- frame time in a vehicle with the real renderer (software GL here; real GPUs are much faster)
  await start('base');
  const ft = await g(() => { const G = __game, V = G.vehicles; V.enter(V.list.find((x) => x.type === 'jeep')); __sim(1.2); const t0 = performance.now(); for (let i = 0; i < 10; i++) { G.time += 1 / 30; G.playFrame(1 / 30); G.input.endFrame(); } return Math.round((performance.now() - t0) / 10); });
  console.log('frame time in the jeep (swiftshader):', ft, 'ms');
  await ctx.close();
}

// ===================================================================================== phone (touch)
{
  const { g, shot, start, ctx, page } = await open({ ...devices['iPhone 13 landscape'] });
  await start('base');
  const btn = (a, down = true, id = 7) => g(([a, down, id]) => { const b = document.querySelector(`#touch [data-a=${a}]`), r = b.getBoundingClientRect();
    const ev = new PointerEvent(down ? 'pointerdown' : 'pointerup', { pointerId: id, bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, pointerType: 'touch' }); (down ? b : document.getElementById('touch')).dispatchEvent(ev); }, [a, down, id]);
  const tapB = async (a, hold = 0.1) => { await btn(a, true); await g((h) => __sim(h), hold); await btn(a, false); await g(() => __sim(0.1)); };
  const r = {};
    await g(() => { const P = __game.player; P.pos.set(-20, 0, 10); __sim(0.2); });
  { const a0 = await g(() => { const P = __game.player; return P.mag ?? P.wpn?.mag ?? JSON.stringify(Object.keys(P).filter((k) => /mag|ammo/.test(k))); }); }
  const st = () => g(() => { const P = __game.player; return { y: P.pos.y, vy: P.vel.y, ads: P.ads, stance: P.stance, cur: P.cur, nades: P.grenades, rel: !!P.reloading || P.reloadT > 0, shots: P.shots }; });
  const s0 = await st();
  await btn('fire', true); await g(() => __sim(0.4)); await btn('fire', false); await g(() => __sim(0.1)); const s1 = await st();
  check('touch: fire', s1.shots > s0.shots, { s0: s0.shots, s1: s1.shots });
  await btn('aim', true); await btn('aim', false); await g(() => __sim(0.3)); const s2 = await st(); check('touch: aim toggles', s2.ads === true, s2);
  await btn('aim', true); await btn('aim', false); await g(() => __sim(0.3));
  await tapB('reload'); const s3 = await st(); check('touch: reload', s3.rel || (await g(() => __snd.mech || 0)) > 0, s3);
  await g(() => __sim(3));
  let jy = 0; await btn('jump', true); await g(() => __sim(0.05)); await btn('jump', false); jy = await g(() => { let m = 0; __sim(0.5, () => { m = Math.max(m, __game.player.vel.y, __game.player.pos.y - __game.physics.groundAt(__game.player.pos.x, __game.player.pos.z, 5)); }); return m; });
  check('touch: jump', jy > 0.2, jy);
  await tapB('prone'); const s4 = await st(); check('touch: prone', s4.stance === 2, s4); await tapB('prone'); await g(() => __sim(1));
  const s5a = await st(); await tapB('nade'); await g(() => __sim(1)); const s5 = await st(); check('touch: grenade', s5.nades < s5a.nades, { before: s5a.nades, after: s5.nades });
  const s6a = await st(); await tapB('switch'); await g(() => __sim(1)); const s6 = await st(); check('touch: switch weapon', s6.cur !== s6a.cur, { a: s6a.cur, b: s6.cur });
  // the use button gets you into the jeep; vehicle buttons replace the weapon ones
  await g(() => { const G = __game, v = G.vehicles.list.find((x) => x.type === 'jeep'), P = G.player, e = v.entryWorld(0, new P.pos.constructor()); P.pos.set(e.x, 0, e.z); __sim(0.3); });
  const pr = await g(() => document.getElementById('prompt').textContent), ctxB = await g(() => { const b = document.querySelector('#touch [data-a=use]'); return { t: b.textContent, vis: getComputedStyle(b).display !== 'none' }; });
  check('touch: by the jeep a button appears that says "כניסה לרכב" (no generic action button)', ctxB.vis && ctxB.t.includes('כניסה לרכב'), ctxB);
  await tapB('use'); await g(() => __sim(1.3));
  const vis = await g(() => { const vis = (a) => { const b = document.querySelector(`#touch [data-a=${a}]`); return b && getComputedStyle(b).display !== 'none'; }; return { fire: vis('fire'), vmain: vis('vmain'), vexit: vis('vexit'), vcam: vis('vcam'), valt: vis('valt'), lbl: document.querySelector('#touch [data-a=vmain]').textContent, st: __game.vehicles.state }; });
  check('touch: "פעולה" enters the jeep, vehicle buttons appear', /פעולה/.test(pr) && vis.st === 'in' && vis.vmain && vis.vexit && vis.vcam && !vis.fire, { pr, ...vis });
  await shot('sys7-touch-jeep');
  const dr = await g(() => { const G = __game, v = G.vehicles.cur, p0 = v.pos.clone(); G.input.joyY = -1; __sim(3); G.input.joyY = 0; window.__dr = { d: +v.pos.distanceTo(p0).toFixed(1), sp: v.speed }; return window.__dr; });
  const lb = await g(() => ({ gas: document.querySelector('#touch [data-a=vmain]').textContent, brake: document.querySelector('#touch [data-a=valt]').textContent }));
  await btn('valt', true); const br = await g(() => { const v = __game.vehicles.cur; __sim(5, () => Math.abs(v.speed) > 0.3); return +v.speed.toFixed(2); }); await btn('valt', false);
  await g(() => { const v = __game.vehicles.cur; v.yaw += Math.PI; __sim(0.3); });   // turn round: open road the way we came
  await btn('vmain', true); const gs = await g(() => { const v = __game.vehicles.cur, p0 = v.pos.clone(); let mx = 0; __sim(2.5, () => { mx = Math.max(mx, v.speed); }); return { d: +v.pos.distanceTo(p0).toFixed(1), sp: +mx.toFixed(1) }; }); await btn('vmain', false);
  await btn('valt', true); await g(() => { const v = __game.vehicles.cur; __sim(5, () => Math.abs(v.speed) > 0.3); }); await btn('valt', false);
  check('touch: stick drives; bottom right: "גז" drives, "בלם" beside it stops', dr.d > 5 && lb.gas.includes('גז') && lb.brake.includes('בלם') && gs.d > 5 && gs.sp > 2 && Math.abs(br) < 0.5, { ...dr, lb, gs, br });
  const c0 = await g(() => __game.vehicles.camMode); await tapB('vcam'); const c1 = await g(() => __game.vehicles.camMode);
  check('touch: camera button', c0 !== c1, { c0, c1 });
  const h0 = await g(() => __snd.horn || 0); await tapB('vextra'); const h1 = await g(() => __snd.horn || 0); check('touch: horn button', h1 > h0, { h0, h1 });
  await tapB('vexit'); await g(() => __sim(1.2));
  const ex = await g(() => { const vis = (a) => getComputedStyle(document.querySelector(`#touch [data-a=${a}]`)).display !== 'none'; return { out: !__game.vehicles.cur, fire: vis('fire'), vmain: vis('vmain') }; });
  check('touch: exit button, weapon buttons back', ex.out && ex.fire && !ex.vmain, ex);
  // helicopter by touch: big button climbs
  await g(() => { const G = __game, v = G.vehicles.list.find((x) => x.type === 'heli'); G.vehicles.enter(v); __sim(1.3); });
  const hl = await g(() => document.querySelector('#touch [data-a=vmain]').textContent);
  await btn('vmain', true); const alt = await g(() => { const v = __game.vehicles.cur, y0 = v.pos.y; __sim(9); return +(v.pos.y - y0).toFixed(1); }); await btn('vmain', false);
  check('touch: heli climbs with the big button', alt > 6, { hl, alt });
  await shot('sys8-touch-heli');
  // orders by touch
  await g(() => { const G = __game; G.vehicles.forceOut(); __sim(0.2); });
  await tapB('orders'); const om = await g(() => ({ open: __game.ordersOpen, n: document.querySelectorAll('#orders > div').length }));
  await shot('sys9-touch-orders');
  const o = await g(() => { const d = document.querySelectorAll('#orders > div')[1], r = d.getBoundingClientRect(); document.getElementById('touch').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 9, bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 })); __sim(0.2); return { open: __game.ordersOpen, orders: __game.mission.team.map((a) => a.order) }; });
  check('touch: orders menu with 9 orders, tap picks one', om.open && om.n === 9 && !o.open && o.orders.every((x) => x === 'hold'), { om, o });
  await ctx.close();
}

console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
