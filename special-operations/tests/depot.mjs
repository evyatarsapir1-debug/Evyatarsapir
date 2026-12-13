// The depot raid, end to end: yard -> breach charge -> hall -> weapon pickup -> cache charge -> explosion -> exfil.
// node tests/depot.mjs <screenshot dir>
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { window.__noLoop = true; window.__test = true; });
await page.goto(process.env.GAME_URL || 'http://localhost:8099/index.html');
await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 300000 });
const results = []; const check = (n, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info !== '' ? '  — ' + info : ''}`); };
await page.evaluate(() => { window.__sim = (sec, each) => { const g = __game, I = g.input; const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { each?.(g, i); g.time += 1 / 30; const r = g.render; g.render = (dt) => g.fx.update(dt, (x) => 0, g.scene.fog); g.playFrame(1 / 30); g.render = r; I.endFrame(); } }; });
const g = (fn, a) => page.evaluate(fn, a);
const shot = async (n) => { await g(() => __game.render(0)); await page.screenshot({ path: `${OUT}/${n}.png`, timeout: 120000 }); };
await g(() => import('/js/game/missions.js').then((m) => __game.startMission(m.MISSIONS.find((x) => x.id === 'depot'), 'soldier')));
await page.waitForFunction(() => __game.state === 'playing', null, { timeout: 300000 });
check('depot mission starts', await g(() => __game.mission.team.length === 3 && __game.mission.enemies.length >= 18), await g(() => `${__game.mission.team.length} team, ${__game.mission.enemies.length} enemies`));
await g(() => __sim(0.5)); await shot('dp1-start');
// grenade: throw one at a yard guard
const gr = await g(() => { const G = __game, P = G.player, e = G.mission.outside.find((x) => !x.dead && !x.roof && x.pos.distanceTo(new (P.pos.constructor)(G.world.spots.depotGate.x, 0, G.world.spots.depotGate.z)) < 6);
  e.update = () => {}; P.pos.set(e.pos.x, 0, e.pos.z + 16); const d = e.pos.clone().sub(P.pos); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = 0.12; G.god = true;
  const ex = G.grenades.explode.bind(G.grenades); let at = null; G.grenades.explode = (p, ...r) => { at = p.clone(); return ex(p, ...r); };
  G.input.tap('KeyG'); __sim(3.6); G.grenades.explode = ex; return { dead: e.dead, n: P.grenades, at: at && at.toArray().map((v) => +v.toFixed(1)), e: e.pos.toArray().map((v) => +v.toFixed(1)), hp: e.h.hp }; });
check('grenade explodes and kills', gr.dead, JSON.stringify(gr));
// clear the yard (scripted), go to the door
await g(() => { const G = __game; for (const e of G.mission.outside) if (!e.dead) e.h.damage(999, new (G.player.pos.constructor)(0, 0, 1), 'torso', 'player'); __sim(0.5); });
check('yard clear -> breach objective', await g(() => __game.mission.phase === 2), await g(() => 'phase ' + __game.mission.phase));
await g(() => { const G = __game, D = G.world.spots.depotDoor, P = G.player; P.pos.set(D.x + 0.3, 0, D.z + 1.6); P.yaw = 0; P.pitch = 0; P.vel.set(0, 0, 0); __sim(0.3); G.input.tap('KeyF'); __sim(0.2); });
check('breach charge planted', await g(() => __game.mission.phase === 2.5));
await g(() => { const P = __game.player; P.pos.z += 5; __sim(5); });
check('door blown, team breaches', await g(() => !__game.mission.door && __game.mission.phase === 3 && __game.physics.ray(__game.world.spots.depotDoor.x, 1.2, __game.world.spots.depotDoor.z + 1, 0, 0, -1, 2) === null));
await g(() => { const G = __game, D = G.world.spots.depotDoor, P = G.player; P.pos.set(D.x, 0, D.z - 2); P.yaw = 0.3; __sim(0.5); }); await shot('dp2-inside');
await g(() => { const G = __game; for (const e of G.mission.inside) if (!e.dead) e.h.damage(999, new (G.player.pos.constructor)(0, 0, 1), 'torso', 'player'); __sim(0.5); });
check('hall clear -> cache objective', await g(() => __game.mission.phase === 4));
// weapon pickup
const w = await g(() => { const G = __game, w = G.mission.guns.find((x) => x.id === 'dmr'), P = G.player; P.pos.set(w.x, 0, w.z + 1.1); P.yaw = 0; P.pitch = -0.5; __sim(0.3); G.render(0); return 1; });
await shot('dp3-armoury');
await g(() => { __game.input.tap('KeyF'); __sim(1.5); });
check('picks up a weapon from the table', await g(() => __game.player.cur === 'dmr' && __game.player.inv[0] === 'dmr'), await g(() => __game.player.cur));
await g(() => { const G = __game, c = G.world.spots.depotCache, P = G.player; P.pos.set(c.x, 0, c.z + 1.5); __sim(0.3); G.input.tap('KeyF'); __sim(0.3); });
check('cache charge set, timer running', await g(() => __game.mission.phase === 5), await g(() => document.querySelector('#objective').textContent));
await g(() => { const G = __game, E = G.world.spots.depotExfil, P = G.player; P.pos.set(E.x + 20, 0, E.z); __sim(45.2); const c = G.world.spots.depotCache; P.pos.set(c.x - 25, 0, c.z + 55); P.yaw = Math.atan2(-25, 55); P.pitch = 0.12; __sim(1.2); window.__alive = [...G.fx.pCol].filter((v, i) => i % 4 === 3 && v > 0.01).length; });
console.log('alive particles', await g(() => window.__alive));
await shot('dp4-boom');
check('cache blows up', await g(() => __game.mission.phase === 6));

await g(() => { const G = __game, E = G.world.spots.depotExfil, P = G.player; G.vm.root.visible = true; P.pos.set(E.x, 0, E.z); __sim(6); });
check('exfil -> mission won', await g(() => __game.state === 'result' || __game.mission?.done), await g(() => __game.state));
// dune sniper: glints first, fires only after ~2.6 s, a hit hurts but is not instant death
const sn = await g(() => { const G = __game, S = G.mission.snipers[1], P = G.player; if (!S || S.dead) return null; S.snipeT = 0; S.target = null; S.warned = false;
  for (const a of G.agents) if (a !== S && a.team === 'red') a.update = () => {};
  P.dead = false; P.health = 100; G.god = false; P.pos.set(S.pos.x - 45, 0, S.pos.z + 40); P.stance = 0;
  let firstGlint = -1, firstHit = -1, minH = 100; __sim(8, (g, i) => { if (firstGlint < 0 && S.glint?.visible) firstGlint = i; if (firstHit < 0 && P.health < 100) firstHit = i; minH = Math.min(minH, P.health); });
  G.god = true; return { firstGlint, firstHit, minH: Math.round(minH), st: S.snipeT, ammo: S.ammo, mag: S.W.mag, eye: S.h.eyePos(new P.pos.constructor()).toArray().map(Math.round), pp: P.pos.toArray().map(Math.round), tg: !!S.target, d: Math.round(S.pos.distanceTo(P.pos)), state: S.state, done: !!G.mission.done }; });
check('enemy sniper glints before he shoots', sn && sn.firstGlint >= 0 && (sn.firstHit < 0 || sn.firstHit - sn.firstGlint >= 60), JSON.stringify(sn));
check('a sniper hit is not instant death', sn && sn.minH > 25, JSON.stringify(sn));
await g(() => { const G = __game, S = G.mission.snipers[1], P = G.player; if (!S || S.dead) return; P.dead = false; P.health = 100; P.pos.set(S.pos.x - 45, 0, S.pos.z + 40); const e = S.h.eyePos(new P.pos.constructor()); const d = e.sub(P.pos).setY(e.y - P.pos.y - P.eye); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); S.snipeT = 1.5; __sim(0.1); window.__gl = { v: S.glint.visible, s: S.glint.scale.x }; });
await shot('dp9-glint');
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 10).join('\n') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
await browser.close(); process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
