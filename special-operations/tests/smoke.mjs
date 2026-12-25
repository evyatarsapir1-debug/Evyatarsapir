// Automated test (Playwright + headless Chromium, software GL): loads the game, checks the menu, runs each mission
// with a fixed timestep and checks movement, shooting, AI and mission flow. Screenshots go to the given folder.
// Usage: (cd special-operations && python3 -m http.server 8099) then: node tests/smoke.mjs [outDir]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.';
const URL = process.env.GAME_URL || 'http://localhost:8099/index.html';
const results = []; const check = (n, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.addInitScript(() => { window.__noLoop = true; window.__test = true; window.__dev = true; });
await page.goto(URL);
await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 240000 });
check('loads to the main menu', true);
await page.evaluate(() => __game.frame(0.016));
await page.screenshot({ path: `${OUT}/01-menu.png`, timeout: 120000 });
// fixed-step sim
await page.evaluate(() => { window.__sim = (sec, o = {}) => { const g = __game, I = g.input; (o.keys || []).forEach((k) => I.keys.add(k)); if (o.mouse) I.buttons |= o.mouse; const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { if (i === 0) (o.press || []).forEach((k) => I.pressed.add(k)); if (o.each) o.each(g); g.time += 1 / 30; const r = g.render; if (i < n - 1) g.render = () => {}; g.playFrame(1 / 30); g.render = r; I.endFrame(); } (o.keys || []).forEach((k) => I.keys.delete(k)); I.buttons = 0; }; });
const sim = (s, o = {}) => page.evaluate(([s, o]) => { if (o.each) o.each = new Function('g', o.each); __sim(s, o); }, [s, o]);
const g = (fn, a) => page.evaluate(fn, a);
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, timeout: 120000 });
const start = async (id, role) => { await g(([id, role]) => { const G = __game; const M = (window.__M ||= null); return import('/js/game/missions.js').then((m) => G.startMission(m.MISSIONS.find((x) => x.id === id), role)); }, [id, role]); await page.waitForFunction(() => __game.state === 'playing', null, { timeout: 240000 }); };

// ---- free roam at the base: movement, collisions, talking
await start('base', 'soldier');
check('base: free roam starts', await g(() => __game.actors.length === 4), await g(() => __game.actors.length + ' actors'));
const p0 = await g(() => __game.player.pos.toArray());
await sim(2, { keys: ['KeyW'] });
const p1 = await g(() => __game.player.pos.toArray());
const walked = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
check('walks forward ~3 m/s', walked > 4 && walked < 9, walked.toFixed(2) + ' m in 2 s');
await sim(2, { keys: ['KeyW', 'ShiftLeft'] });
const p2 = await g(() => __game.player.pos.toArray()); const ran = Math.hypot(p2[0] - p1[0], p2[2] - p1[2]);
check('sprints faster', ran > walked * 1.4, ran.toFixed(2) + ' m');
await sim(0.5, { press: ['KeyC'] }); check('crouch lowers the eye', await g(() => __game.player.eye < 1.3));
await sim(0.5, { press: ['KeyC'] });
await sim(0.1, { press: ['Space'] }); const jy = await g(() => __game.player.pos.y); await sim(0.25); const jy2 = await g(() => __game.player.pos.y);
check('jumps', jy2 > jy + 0.2, (jy2 - jy).toFixed(2));
await sim(1.5);
// walk into the TOC wall: must not pass through
await g(() => { const P = __game.player; P.pos.set(-32, 0.2, -26); P.yaw = Math.PI; P.vel.set(0, 0, 0); });
await sim(3, { keys: ['KeyW'] });
check('walls block the player', await g(() => __game.player.pos.z < -23.6), await g(() => __game.player.pos.z.toFixed(2)));
// enter the TOC through the door (east side)
await g(() => { const P = __game.player; P.pos.set(-17, 0.2, -18); P.yaw = Math.PI / 2; P.vel.set(0, 0, 0); });
await sim(2.5, { keys: ['KeyW'] });
check('enters the operations room through the door', await g(() => __game.player.pos.x < -24), await g(() => __game.player.pos.x.toFixed(2)));
await sim(0.5, { each: 'g.player.yaw = Math.PI * 0.6; g.player.pitch = -0.1' });
await g(() => __game.frame(0)); await shot('02-toc-inside');
// shooting: ammo goes down, a bullet flies, an impact happens
await g(() => { const P = __game.player; P.pos.set(10, 0, 0); P.yaw = 0; P.pitch = -0.05; });
const a0 = await g(() => __game.player.ammo[__game.player.cur].mag);
await sim(0.4, { mouse: 1 });
const a1 = await g(() => __game.player.ammo[__game.player.cur].mag);
check('fires (automatic)', a0 - a1 >= 3, `${a0} -> ${a1}`);
// a long aimed burst must not walk the aim up: the view comes back to where it was
await g(() => { const P = __game.player; P.pitch = 0; P.yaw = 0; P.ammo[P.cur].mag = 30; }); await sim(0.3);
await sim(1.5, { mouse: 1 | 4 }); await sim(0.8);
const climb = await g(() => { const c = __game.camera, e = new (c.rotation.constructor)().setFromQuaternion(c.quaternion, 'YXZ'); return [e.x, __game.player.pitch]; });
check('recoil returns to the aim point', Math.abs(climb[0]) < 0.01 && Math.abs(climb[1]) < 1e-6, `camera pitch ${climb[0].toFixed(4)}, aim ${climb[1].toFixed(4)}`);
await sim(0.1, { press: ['KeyR'] }); await sim(3);
check('reloads', await g(() => __game.player.ammo[__game.player.cur].mag === 60));
await g(() => { const P = __game.player; P.pos.set(5, 0, -10); P.yaw = 0.3; P.pitch = 0; }); await sim(0.5);
await sim(0.4, { mouse: 4 }); await g(() => __game.frame(0)); await shot('03-fp-hip');
await sim(0.6, { mouse: 4, each: 'g.input.buttons |= 4' }); await g(() => { __game.input.buttons |= 4; __game.frame(0); __game.input.buttons = 0; }); await shot('04-fp-ads');
// teammates: talk
await g(() => { const P = __game.player, a = __game.mission.team[0]; P.pos.set(a.pos.x + 1.5, a.pos.y, a.pos.z); P.yaw = Math.atan2(-(a.pos.x - P.pos.x), -(a.pos.z - P.pos.z)); P.pitch = 0; });
await sim(0.3, { press: ['KeyF'] }); await sim(1.5);
check('talks to a teammate (F)', await g(() => __game.radio.log.length >= 2), await g(() => __game.radio.log.slice(-1)[0]));
await g(() => __game.frame(0)); await shot('05-talk');

// ---- mission 1: sniper
await start('hawk', 'sniper');
check('hawk: team, spotter, enemies and hostage spawned', await g(() => __game.mission.team.length === 5 && __game.mission.enemies.length >= 13 && !!__game.mission.hostage), await g(() => `${__game.mission.team.length} team, ${__game.mission.enemies.length} enemies`));
await sim(3);
await g(() => __game.frame(0)); await shot('06-sniper-nest');
// scope on the first lookout
const look = await g(() => { const G = __game, L = G.mission.lookouts[0], P = G.player, e = G.camera.position, t = L.h.eyePos(); t.y -= 0.35; const d = t.clone().sub(e); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); P.zero = Math.round(d.length() / 50) * 50; return d.length(); });
await sim(1.2, { mouse: 4, each: 'g.input.buttons |= 4; g.input.keys.add("ShiftLeft")' });
await g(() => { __game.input.buttons |= 4; __game.frame(0); __game.input.buttons = 0; }); await shot('07-scope');
await sim(0.1, { mouse: 4, each: 'g.input.buttons |= 4; g.input.keys.add("ShiftLeft"); g.input.clicks.add(0)' });
await sim(1.5, { each: 'g.input.keys.delete("ShiftLeft")' });
const l0 = await g(() => __game.mission.lookouts[0].dead);
check('sniper shot at the lookout (bullet travel + drop + zero)', l0, `range ${look.toFixed(0)} m`);
// let the scenario run: the second lookout by script, then the team goes
await g(() => { const L = __game.mission.lookouts[1]; if (!L.dead) L.h.damage(999, new (L.pos.constructor)(1, 0, 0), 'head', 'player'); });
await sim(2);
check('lookouts down -> flag', await g(() => !!__game.flags.lookoutsDown));
const tp0 = await g(() => __game.mission.ground[0].pos.toArray());
await sim(20);
const tp1 = await g(() => __game.mission.ground[0].pos.toArray());
check('team advances (AI pathing)', Math.hypot(tp1[0] - tp0[0], tp1[2] - tp0[2]) > 20, Math.hypot(tp1[0] - tp0[0], tp1[2] - tp0[2]).toFixed(1) + ' m');
// third person look at the team
await g(() => { const a = __game.mission.ground[0], c = __game.camera; __game.vm.root.visible = false; c.position.set(a.pos.x + 4, a.pos.y + 1.8, a.pos.z + 5); c.lookAt(a.pos.x, a.pos.y + 1.2, a.pos.z); __game.render(0); });
await shot('08-team');
await browser.close().catch(() => {});
console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 15).join('\n') : 'no page errors');
console.log(`${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) && !errors.length ? 0 : 1);
