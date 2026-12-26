// Open world with operations: the menu, the town (apartment block with stairs, houses), glass, the cinematic
// briefing (skip, choice), the sniper overwatch, the team assault with flashbangs, hostages, the debrief.
// node tests/ops.mjs <screenshot dir>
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
  await page.addInitScript(() => { window.__noLoop = true; window.__test = true; window.__noAudio = true; });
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

// ---- the menu: one open world, no missions
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { window.__noLoop = true; window.__test = true; window.__noAudio = true; });
  await page.goto(URL); await page.waitForFunction(() => window.__game && __game.state === 'menu', null, { timeout: 300000 });
  const m = await page.evaluate(() => ({ btns: [...document.querySelectorAll('.menu-list button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()), home: document.getElementById('p-home').classList.contains('show'), start: !!document.getElementById('hStart')?.offsetParent }));
  check('menu: one open world, no campaign / missions', m.btns.length === 4 && /עולם פתוח/.test(m.btns[0]) && !m.btns.some((t) => /קמפיין|משימות/.test(t)) && m.home && m.start, m);
  await ctx.close();
}

const SH = OUT;
const { page, g, shot } = await open({ viewport: { width: 1280, height: 720 }, mission: 'sandbox' });

// ---- no mission objective on the screen; the town is there
{
  const r = await g(() => { const W = __game.world; return { obj: getComputedStyle(document.getElementById('objective')).display, blds: W.buildings.map((b) => b.rooms.length), panes: W.panes.length, title: __game.missionDef.title }; });
  check('open world: no objective panel, title "עולם פתוח"', r.obj === 'none' && r.title === 'עולם פתוח', r);
  check('town: two apartment blocks (6 + 8 apartments) + 4 houses (3 rooms each), glass windows', r.blds.join() === '6,3,3,8,3,3' && r.panes > 250, r);
}

// ---- a teammate climbs the stairs to the second floor (walking graph)
{
  const r = await g(() => { const G = __game, T = G.world.tower, a = G.mission.team[1], n = T.byId['W2A'];
    a.order = 'hold'; a.holdAt = null; a.h.setPos(T.entry.x - 1, T.entry.z + 5, 0); a.goTo(n.x, n.z, 3.2, 'stand', n.y);
    __sim(45, () => { a.order = 'hold'; a.holdAt = null; if (!a.path && !a.arrived(1)) a.goTo(n.x, n.z, 3.2, 'stand', n.y); });
    return { dx: Math.hypot(a.pos.x - n.x, a.pos.z - n.z).toFixed(2), dy: (a.pos.y - n.y).toFixed(2), floor2: n.y.toFixed(1) }; });
  check('a teammate walks in and up two flights to a back room on the 2nd floor', +r.dx < 1.2 && Math.abs(+r.dy) < 0.3, r);
  await g(() => { const G = __game, T = G.world.tower, a = G.mission.team[1]; a.h.setPos(T.entry.x, T.entry.z + 6, 0); a.order = 'follow'; a.stop(); });
}

// ---- you walk up the stairs yourself (W, turning at the landings)
{
  const r = await g(() => { const G = __game, T = G.world.tower, P = G.player, I = G.input, E = T.entry; G.vehicles.forceOut(true);
    P.pos.set(E.x, G.physics.groundAt(E.x, E.z + 1), E.z + 1); P.vel.set(0, 0, 0);
    const route = T.graph(T.entry, T.byId['C2']); let k = 0;
    __sim(30, () => { const n = route[k]; if (!n) { I.release('KeyW'); return false; } const dx = n.x - P.pos.x, dz = n.z - P.pos.z; if (Math.hypot(dx, dz) < 0.45) { k++; return; } P.yaw = Math.atan2(-dx, -dz); P.pitch = 0; I.press('KeyW'); });
    I.release('KeyW'); return { k, n: route.length, dy: (P.pos.y - T.byId['C2'].y).toFixed(2) }; });
  check('you climb the stairs yourself: two floors up', r.k === r.n && Math.abs(+r.dy) < 0.2, r);
}

// ---- glass: the bullet breaks the window and goes on to hit the man behind it
{
  const r = await g(async () => { const G = __game, T = G.world.tower, V = G.camera.position.constructor;
    const q = G.world.panes.find((p) => T.inside(p.x, p.z, 0.5) && p.nz > 0.9 && p.y < T.Y0 + 3 && Math.abs(p.x - T.cx + 8) < 0.3);
    const e = await G.mission.spawnEnemy(q.x, q.z - 2.0, { y: T.Y0, roof: true, view: 1 }); __sim(0.2);
    const hp0 = e.h.hp, from = new V(q.x, e.h.chest(new V()).y, q.z + 12);
    G.ballistics.fire({ from, dir: new V(0, 0, -1), W: { vel: 900, dmg: 30, range: 300 }, owner: 'player' }); __sim(0.3);
    const out = { broken: q.broken, shards: G.fx.shards.length, hp0, hp: e.h.hp }; e.h.damage(999, new V(0, 0, 1), 'torso', null); return out; });
  check('glass: the pane shatters (shards) and the bullet still hits the gunman behind it', r.broken && r.shards > 20 && r.hp < r.hp0, r);
}

// ---- approaching the apartment block: a cinematic briefing (English voice, Hebrew subtitles), skip, the choice
{
  await g(() => { window.__opsTest = true; const G = __game, T = G.world.tower; G.mission.ops.t0 = -99; G.player.pos.set(T.cx + 200, G.physics.groundAt(T.cx + 200, T.cz), T.cz); G.mission.team.forEach((a, i) => a.h.setPos(T.cx + 204, T.cz + i * 2 - 3, 0)); });
  for (let k = 0; k < 4 && !(await g(() => __game.state === 'film')); k++) await g(() => __sim(1));
  await g(() => { const G = __game; for (let i = 0; i < 60; i++) { G.time += 1 / 30; G.frame(1 / 30); } }); await page.waitForTimeout(900);
  const r = await g(() => ({ st: __game.state, op: __game.mission.ops.active?.z.id, he: document.getElementById('filmHe').textContent, en: document.getElementById('filmEn').textContent, skip: !!document.getElementById('filmSkip').offsetParent, bars: document.getElementById('film').classList.contains('in') ? 1 : 0, hud: getComputedStyle(document.getElementById('hud')).display }));
  check('near the block: a cinematic briefing (bars, Hebrew subtitle + English line, skip, no HUD)', r.st === 'film' && r.op === 'tower' && /[א-ת]/.test(r.he) && /[a-z]/i.test(r.en) && r.skip && r.bars && r.hud === 'none', r);
  await page.screenshot({ path: `${SH}/ops-brief.png` });
  await g(() => document.getElementById('filmSkip').click()); await g(() => __game.frame(1 / 30)); await page.waitForFunction(() => __game.mission.ops.active?.spot, null, { timeout: 60000 }).catch(() => {}); await g(() => __sim(0.2));
  const c = await g(() => { const G = __game, P = G.player, T = G.world.tower, A = G.mission.ops.active; return { st: G.state, b: document.querySelectorAll('#filmEnd button').length, sniper: P.inv.includes('sniper'), d: Math.round(Math.hypot(P.pos.x - T.cx, P.pos.z - T.cz)), mode: A.mode, team: G.mission.team.map((a) => a.order), people: A.z.list.length }; });
  check('skip: no choice buttons — the film ends, you stay where you are (sniper rifle in your kit), the team stays with you', c.st === 'playing' && c.b === 0 && c.sniper && c.d > 150 && c.mode === 'free' && c.team.every((o) => o === 'follow'), c);
  await g(() => __sim(1)); await shot(`${SH}/ops-after`.replace(OUT + '/', ''));
  const h = await g(() => { __sim(6); const G = __game, P = G.player; return { o: G.mission.team.map((a) => a.order), d: G.mission.team.map((a) => Math.round(a.pos.distanceTo(P.pos))) }; });
  check('the team always stays with you: still following, close by', h.o.every((o) => o === 'follow') && h.d.every((d) => d < 30), h);
  // to send them in on their own: the attack order
  await g(() => { const G = __game, A = G.mission.ops.active; for (const a of G.mission.team) { a.order = 'hunt'; a.huntOp = A.hunt; a.prey = null; } });
}

// ---- the assault: flashbangs, rooms cleared, hostages freed by the team
{
  await g(() => { const G = __game; window.__deaths = []; for (const a of G.mission.team) { const f = a.h.onDeath; a.h.onDeath = (...x) => { const L = a.h.lastHit, T = G.world.tower; window.__deaths.push([Math.round(G.time), (a.pos.x - T.cx).toFixed(1), (a.pos.y - T.Y0).toFixed(1), (a.pos.z - T.cz).toFixed(1), L?.from?.pos ? [(L.from.pos.x - T.cx).toFixed(0), (L.from.pos.y - T.Y0).toFixed(1), (L.from.pos.z - T.cz).toFixed(0)].join() : String(L?.from?.team)]); return f?.(...x); }; } });
  const r = await g(() => { const G = __game, A = G.mission.ops.active; let stun = 0; const n0 = A.z.list.filter((e) => !e.dead).length;
    __sim(150, () => { if (G.agents.some((a) => a.team === 'red' && a.stunT > 0)) stun++; });
    return { deaths: window.__deaths, n0, left: A.z.list.filter((e) => !e.dead).length, stun, freed: A.rooms.filter((r) => r.freed).length, alive: G.mission.team.filter((a) => !a.dead).length, floors: G.mission.team.map((a) => a.pos.y.toFixed(1)) }; });
  check('the team storms the block: flashbangs stun the guards, gunmen go down', r.stun > 0 && r.left < r.n0 - 4, r);
  const dr = await g(() => { const G = __game, T = G.world.tower, D = G.doors.list.filter((d) => T.inside(d.x, d.z, 0.6)); return { n: D.length, open: D.filter((d) => d.open).length, kicked: D.filter((d) => d.how === 'kick').length }; });
  check('doors: the block has real doors, the team kicked its way in', dr.n >= 18 && dr.kicked >= 2, dr);
}

// ---- you free hostages yourself: room clear, walk up, F
{
  const r = await g(() => { const G = __game, A = G.mission.ops.active, V = G.camera.position.constructor, R = A.rooms.find((x) => !x.freed && x.hostages.some((h) => !h.dead)) || A.rooms.find((x) => x.hostages.some((h) => !h.dead));
    if (R.freed) { R.freed = false; for (const h of R.hostages) if (!h.dead) h.agent.state = 'captive'; }
    for (const e of R.guards) if (!e.dead) e.h.damage(999, new V(0, 0, 1), 'torso', null);
    const h = R.hostages.find((x) => !x.dead), P = G.player; G.vehicles.forceOut(true); P.pos.set(h.pos.x + 1.2, h.pos.y, h.pos.z + 0.5); P.vel.set(0, 0, 0);
    __sim(0.5); const prompt = document.getElementById('prompt').textContent;
    G.input.tap('KeyF'); __sim(0.5);
    return { prompt, freed: R.freed, state: R.hostages.filter((x) => !x.dead).map((x) => x.agent.state) }; });
  check('a cleared room: "שחרר את החטופים" (F) — they are free and follow you', /שחרר/.test(r.prompt) && r.freed && r.state.every((s) => s === 'follow'), r);
}

// ---- all down: the debrief, then back to the team
{
  const r0 = await g(() => { const G = __game, A = G.mission.ops.active, V = G.camera.position.constructor; for (const e of A.z.list) if (!e.dead) e.h.damage(999, new V(0, 0, 1), 'torso', null); __sim(1.5); return { done: A.done }; });
  await page.waitForTimeout(3200); await g(() => __sim(0.5));
  const r = await g(() => ({ st: __game.state, he: document.getElementById('filmHe').textContent, tag: document.getElementById('filmTag').textContent, freed: __game.mission.ops.active?.rooms.every((x) => x.freed || !x.hostages.some((h) => !h.dead)) }));
  check('all gunmen down: the team frees the rest, a debrief plays', r0.done && r.st === 'film' && /CLEAR/.test(r.tag) && /[א-ת]/.test(r.he) && r.freed, { ...r0, ...r });
  await page.screenshot({ path: `${SH}/ops-debrief.png` });
  await g(() => document.getElementById('filmSkip').click()); await g(() => __game.frame(1 / 30)); await page.waitForTimeout(300);
  const b = await g(() => document.querySelectorAll('#filmEnd button').length);
  const e = await g(() => { const G = __game, P = G.player, L = G.mission.team.find((a) => !a.dead); return { st: G.state, active: !!G.mission.ops.active, back: G.mission.team.filter((a) => !a.dead).every((a) => a.returning || a.pos.distanceTo(P.pos) < 5), civ: G.actors.filter((h) => h.team === 'civ' && G.world.tower.inside(h.pos.x, h.pos.z, 2)).length, zone: G.mission.zones.find((z) => z.id === 'tower').state }; });
  check('debrief ends by itself (no buttons): the team comes back to you, hostages taken out, block clear', b === 0 && e.st === 'playing' && !e.active && e.back && e.civ === 0 && e.zone === 'clear', { b, ...e });
}

// ---- order 5: everyone to me (far away ones arrive behind you)
{
  const r = await g(() => { window.__opsTest = false; const G = __game, P = G.player, team = G.mission.team.filter((a) => !a.dead); if (G.film.on) { G.film.finish(null, true); G.state = 'playing'; } G.mission.ops.busy = false; team.forEach((a, i) => { a.order = 'hold'; a.holdAt = { x: P.pos.x + 400, z: P.pos.z + i * 3 }; a.h.setPos(P.pos.x + 400, P.pos.z + i * 3, 0); });
    P.yaw = 0; __sim(0.2); G.input.tap('KeyT'); __sim(0.1); G.input.tap('Digit5'); __sim(0.2); const label = [...document.querySelectorAll('#orders div')].map((d) => d.textContent).join('|');
    return { d: team.map((a) => Math.round(a.pos.distanceTo(P.pos))), ord: team.map((a) => a.order + (a.returning ? '+' : '')), label }; });
  check('order 5 "כולם אליי": every soldier drops what he does and comes back (from 400 m: arrives behind you)', r.d.every((d) => d < 40) && r.ord.every((o) => o === 'follow+'), r);
  const hud = await g(() => document.getElementById('squadHud').textContent.trim());
  check('the team on the screen: one short line, no list of names', !/שועל|דנה|יוני|עומר|אבי/.test(hud) && hud.length < 40, hud);
}

// ---- you kick in a door; a grenade throw the hands actually do
{
  const r = await g(() => { window.__opsTest = false; const G = __game, P = G.player, H = G.world.buildings[2], d = G.doors.list.find((x) => H.inside(x.x, x.z, 0.6) && !x.open && x.nz * x.nz > 0.9);
    G.vehicles.forceOut(true); P.pos.set(d.x + d.nx * 0.8, d.y, d.z + d.nz * 0.8); P.vel.set(0, 0, 0); __sim(0.3); const prompt = document.getElementById('prompt').textContent;
    const blocked = !G.physics.clear({ x: d.x + d.nx, y: d.y + 1, z: d.z + d.nz }, { x: d.x - d.nx, y: d.y + 1, z: d.z - d.nz });
    G.input.tap('KeyF'); __sim(0.6); const through = G.physics.clear({ x: d.x + d.nx, y: d.y + 1, z: d.z + d.nz }, { x: d.x - d.nx, y: d.y + 1, z: d.z - d.nz });
    return { prompt, blocked, open: d.open, ang: +d.ang.toFixed(2), through }; });
  check('a shut door blocks; F "פרוץ את הדלת" kicks it in (it swings open, the way is clear)', /פרוץ/.test(r.prompt) && r.blocked && r.open && Math.abs(r.ang) > 1.2 && r.through, r);
  const n = await g(() => { const G = __game, P = G.player; P.grenades = 3; P.pos.x += 30; __sim(0.2); const n0 = G.grenades.list.length; G.input.tap('KeyG'); __sim(0.45);
    const mid = { nade: G.vm.s.nade, gun: G.vm.cur.group.visible, inHand: !!G.vm.nadeM?.visible, flying: G.grenades.list.length - n0 }; __sim(0.6);
    const out = { flying: G.grenades.list.length - n0 }; __sim(0.6); return { mid, out, gunBack: G.vm.cur.group.visible, done: G.vm.s.nade < 0 }; });
  check('grenade: the weapon goes away, the grenade in the hand (pin, swing), it flies, the weapon comes back', n.mid.nade >= 0 && !n.mid.gun && n.mid.inHand && n.mid.flying === 0 && n.out.flying === 1 && n.gunBack && n.done, n);
}

// ---- order 7 at a shut door in the town: the team stacks on it and kicks it in
{
  const r = await g(() => { const G = __game, P = G.player, H = G.world.buildings[5], d = G.doors.list.find((x) => H.inside(x.x, x.z, 0.6) && !x.open && x.nz * x.nz > 0.9 && Math.abs(x.z - H.cz) > 3);
    P.pos.set(d.x + d.nx * 5, d.y, d.z + d.nz * 5); P.vel.set(0, 0, 0); G.mission.team.filter((a) => !a.dead).forEach((a, i) => { a.order = 'follow'; a.returning = false; a.h.setPos(P.pos.x + (i - 1.5) * 1.2, P.pos.z + d.nz * 1.5, 0); a.path = null; a.goal = null; });
    __sim(0.3); G.input.tap('KeyT'); __sim(0.1); G.input.tap('Digit7'); let t = 0; __sim(14, () => { t += 1 / 30; if (d.open) return false; });
    __sim(2); const inside = G.mission.team.filter((a) => !a.dead && H.inside(a.pos.x, a.pos.z, 0)).length;
    return { open: d.open, how: d.how, t: +t.toFixed(1), inside }; });
  check('order 7 at a town door: the team stacks on it, kicks it in and goes through', r.open && r.how === 'kick' && r.t < 14 && r.inside >= 1, r);
}

// ---- the second block across the street and the other houses are there too
{
  const z = await g(() => __game.mission.zones.filter((z) => z.blds).map((z) => z.id + ':' + z.blds.map((b) => b.rooms.length).join('+')));
  check('more buildings with hostages: two blocks and four houses', z.join() === 'tower:6,houses:3+3,tower2:8,houses2:3+3', z);
}

// ---- going in with the team: the houses on the main street
{
  await g(() => { window.__opsTest = true; const G = __game, Z = G.mission.zones.find((z) => z.id === 'houses'); G.player.pos.set(Z.x - 20, G.physics.groundAt(Z.x - 20, Z.z - 120), Z.z - 120); G.mission.team.forEach((a, i) => { if (!a.dead) a.h.setPos(Z.x - 24 + i * 2, Z.z - 124, 0); }); __sim(1); });
  for (let k = 0; k < 4 && !(await g(() => __game.state === 'film')); k++) await g(() => __sim(1));
  const st = await g(() => __game.state);
  await g(() => document.getElementById('filmSkip').click()); await g(() => __game.frame(1 / 30)); await page.waitForFunction(() => __game.mission.ops.active?.spot, null, { timeout: 60000 }).catch(() => {});
  const r = await g(() => { const G = __game, A = G.mission.ops.active; return { st: G.state, op: A?.z.id, mode: A?.mode, n: A?.z.list.length, rooms: A?.rooms.map((x) => x.hostages.length + '/' + x.guards.length).join(' '), cur: G.player.cur }; });
  check('the houses: briefing, then straight in — 6 rooms, 2 hostages + 2 gunmen each', st === 'film' && r.st === 'playing' && r.op === 'houses' && r.mode === 'free' && r.rooms === '2/2 2/2 2/2 2/2 2/2 2/2' && r.n === 12, r);
  const o = await g(() => { const G = __game; G.input.tap('KeyT'); __sim(0.1); G.input.tap('Digit6'); __sim(0.1); return G.mission.team.filter((a) => !a.dead).map((a) => a.order); });
  check('order 6 (attack) in an operation = the team clears the position', o.length && o.every((x) => x === 'hunt'), o);
}

// ---- the opening cinematic (after "how to play")
{
  await g(() => { window.__opsTest = false; const G = __game; G.mission.ops.active && G.mission.ops.abandon(G.mission.ops.active); G.mission.ops.intro(); });
  const r = await g(() => ({ st: __game.state, tag: document.getElementById('filmTag').textContent, he: document.getElementById('filmHe').textContent }));
  await g(() => document.getElementById('filmSkip').click()); await g(() => __game.frame(1 / 30)); await page.waitForTimeout(200);
  const b = await g(() => document.querySelectorAll('#filmEnd button').length);
  const e = await g(() => __game.state);
  check('the opening: the commander talks (English + Hebrew), skip, and you are in the world (no buttons)', r.st === 'film' && /OPEN WORLD/.test(r.tag) && /[א-ת]/.test(r.he) && b === 0 && e === 'playing', { ...r, b, e });
}

check('no page errors', errors.length === 0, errors.slice(0, 4));
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
