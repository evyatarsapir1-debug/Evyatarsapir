// Automated playtest (Playwright + headless Chromium with software WebGL).
// Usage: tests/serve.sh (port 8090) then: node tests/smoke.mjs [screenshotDir] [quality]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.GAME_URL || 'http://localhost:8090/index.html';
const OUT = process.argv[2] || '.', Q = process.argv[3] || 'low';
const results = []; const check = (n, ok, info = '') => { results.push({ n, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } }); page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
await page.addInitScript((q) => { localStorage.setItem('elements_settings', JSON.stringify({ quality: q, voice: false })); localStorage.removeItem('elements_save_v1'); }, Q);
const t0 = Date.now();
await page.goto(URL);
await page.waitForFunction(() => window.__game?.state.phase === 'title', null, { timeout: 240000 });
check('boots to the title screen', true, `${((Date.now() - t0) / 1000).toFixed(1)}s`);
// step the game with a fixed timestep (independent of the slow software renderer)
await page.evaluate(() => {
  window.__sim = (sec, o = {}) => { const g = __game, I = g.input; (o.keys || []).forEach((k) => I.keys.add(k)); const n = Math.round(sec * 30);
    for (let i = 0; i < n; i++) { (i === 0 ? o.press || [] : []).forEach((k) => I.pressed.add(k)); if (o.click && i === 0) I.mouse.leftPressed = true; if (o.yaw !== undefined) g.cam.yaw = o.yaw; g.__noRender = true; g.tick(1 / 30); } g.__noRender = false;
    (o.keys || []).forEach((k) => I.keys.delete(k)); };
  __game.renderer.setAnimationLoop(null);
  window.__draw = () => { const g = __game, t = performance.now(); g.post.draw(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); return performance.now() - t; };
});
const endTalk = async () => { for (let i = 0; i < 60 && await page.evaluate(() => __game.dialogue.active || document.getElementById('choose').classList.contains('show')); i++) { if (await page.evaluate(() => document.getElementById('choose').classList.contains('show'))) { await page.click('#chooseEls button'); continue; } await page.keyboard.press('Digit1'); await page.waitForTimeout(120); await page.keyboard.press('Space'); await page.waitForTimeout(120); await page.evaluate(() => __sim(0.2)); } };
const shot = async (path) => { const ms = await page.evaluate(() => __draw()); await page.screenshot({ path }); console.log('      shot', path.split('/').pop(), Math.round(ms) + 'ms'); };
await page.evaluate(() => { __game.audio.start(); __sim(1); });
check('audio engine starts', await page.evaluate(() => __game.audio.ready === true));
await shot( `${OUT}/01-title.png`);
await page.click('#btnNew');
await page.waitForFunction(() => __game.preview, null, { timeout: 60000 });
await page.evaluate(() => __sim(1.5));
await shot( `${OUT}/02-creator.png`);
check('character creator shows the hero', await page.evaluate(() => !!__game.preview));
await page.click('#crStart');
await page.waitForFunction(() => __game.state.phase === 'playing' && __game.npcById?.ivo, null, { timeout: 120000 });
check('new game starts in the village', true);
await page.evaluate(() => __sim(2));
await shot( `${OUT}/03-village.png`);
const s1 = await page.evaluate(() => { const p = __game.player; return { x: p.pos.x, z: p.pos.z, y: p.pos.y }; });
await page.evaluate(() => __sim(2, { keys: ['KeyW'] }));
const s2 = await page.evaluate(() => { const p = __game.player; return { x: p.pos.x, z: p.pos.z, y: p.pos.y, sp: __game.player.char.speed }; });
check('walks forward', Math.hypot(s2.x - s1.x, s2.z - s1.z) > 4, JSON.stringify([s1, s2]));
await page.evaluate(() => __sim(0.2, { press: ['Space'], keys: ['KeyW'] }));
const air = await page.evaluate(() => ({ g: __game.player.grounded, y: __game.player.pos.y }));
check('jumps', !air.g, JSON.stringify(air));
await shot( `${OUT}/04-jump.png`);
await page.evaluate(() => { __game.input.isTouch = true; __sim(1.5); });
// talk to the Keeper
const talk = await page.evaluate(async () => { const g = __game, ivo = g.npcById.ivo; g.player.place(ivo.pos.x, ivo.pos.z + 2, Math.PI); __sim(0.5); return !!g.interactable; });
check('the Keeper can be talked to', talk);
await page.evaluate(() => __sim(0.1, { press: ['KeyE'] }));
await page.evaluate(() => __sim(0.6));
check('dialogue opens', await page.evaluate(() => __game.dialogue.active));
await shot( `${OUT}/05-dialogue.png`);
// click through: answer choices with key 1
for (let i = 0; i < 30 && await page.evaluate(() => __game.dialogue.active); i++) {
  await page.keyboard.press('Digit1'); await page.waitForTimeout(150); await page.keyboard.press('Space'); await page.waitForTimeout(150); await page.evaluate(() => __sim(0.2));
}
check('dialogue ends and the quest advances', await page.evaluate(() => !__game.dialogue.active && __game.quests.state.main1.stage === 1), await page.evaluate(() => JSON.stringify(__game.quests.state)));
// go to the Circle of Four
await page.evaluate(() => { const C = __game.layout.PLACES.circle; __game.player.place(C.x + 12, C.z + 14, Math.PI); __sim(0.5); });
for (let i = 0; i < 30 && !(await page.evaluate(() => __game.dialogue.active)); i++) await page.evaluate(() => __sim(0.2));
for (let i = 0; i < 30 && await page.evaluate(() => __game.dialogue.active); i++) { await page.keyboard.press('Digit1'); await page.waitForTimeout(120); await page.keyboard.press('Space'); await page.waitForTimeout(120); await page.evaluate(() => __sim(0.2)); }
check('Rhea joins the party', await page.evaluate(() => __game.companion.inParty));
// hit training targets with the starting element
const hits = await page.evaluate(() => { const g = __game, t = g.village.targets; let n = 0;
  for (let k = 0; k < 6; k++) { const tg = t[k % t.length]; const p = tg.pos; const d = 7; g.player.place(p.x + Math.sin(k) * d, p.z + Math.cos(k) * d, 0); g.cam.yaw = Math.atan2(g.player.pos.x - p.x, g.player.pos.z - p.z); g.cam.pitch = 0.05; __sim(0.3); g.player.energy = 100; g.player.cds = {}; __sim(0.1, { click: true }); __sim(2.0); }
  return g.quests.state.main1; });
check('training targets count hits', hits.stage >= 3, JSON.stringify(hits));
await shot( `${OUT}/06-training.png`);
// cast every element ability once (learn everything for the test)
const casts = await page.evaluate(() => { const g = __game, P = g.progress, out = {}; for (const e of ['water', 'fire', 'earth', 'air']) { P.el[e].learned = true; P.el[e].lvl = 8; }
  for (const id of Object.keys(window.__abil || {})) {}
  const ids = Object.values(g.progress.slots).flatMap((o) => [...o.combat, ...o.special]).concat(['ice_path', 'tidal_wave', 'flame_ring', 'lightning', 'quake', 'lava_burst', 'cyclone']);
  for (const id of ids) P.known[id] = 1;
  const C = g.layout.PLACES.circle; g.player.place(C.x, C.z + 8, Math.PI); g.cam.yaw = 0;
  for (const id of ids) { g.player.energy = 100; g.player.cds = {}; let ok = true; try { g.player.castId(id); __sim(0.6); if (g.player.flying) g.player.castId('flight'); if (g.player.grip) g.player.castId('bloodbend'); } catch (e) { ok = String(e); } out[id] = ok; }
  __sim(1); g.player.frostWalk = false; return out; });
const bad = Object.entries(casts).filter(([, v]) => v !== true);
check('every ability casts without errors', bad.length === 0, JSON.stringify(bad));
await page.evaluate(() => { __game.player.castId('fireball'); __sim(0.35); });
await shot( `${OUT}/07-fireball.png`);
await page.evaluate(() => { __sim(2); __game.player.castId('water_shield'); __sim(0.8); });
await shot( `${OUT}/08-water-shield.png`);
await page.evaluate(() => { __sim(6); __game.player.castId('stone_wall'); __sim(0.9); });
await shot( `${OUT}/09-stone-wall.png`);
await page.evaluate(() => { __game.player.castId('cyclone'); __sim(1.2); });
await shot( `${OUT}/10-cyclone.png`);
await endTalk();
// enemies at the shrine
await page.evaluate(() => { const g = __game, S = g.layout.PLACES.shrine; g.quests.state.main1 = { stage: 4, n: 0, done: false }; g.player.place(S.x, S.z + 16, Math.PI); g.cam.yaw = 0; __sim(1.5); });
const en = await page.evaluate(() => __game.enemies.filter((e) => e.alive).length);
check('Hollows appear at the shrine', en >= 3, 'count ' + en);
await page.evaluate(() => __sim(3));
await shot( `${OUT}/11-hollows.png`);
const fight = await page.evaluate(() => { const g = __game; for (let i = 0; i < 40 && g.enemies.some((e) => e.alive); i++) { const e = g.enemies.find((x) => x.alive); g.player.hp = 100; g.player.energy = 100; g.player.cds = {}; const dd = e.pos.clone().sub(g.player.pos).setY(0).normalize(); g.player.place(e.pos.x - dd.x * 6, e.pos.z - dd.z * 6, 0); g.cam.yaw = Math.atan2(g.player.pos.x - e.pos.x, g.player.pos.z - e.pos.z); g.cam.pitch = 0; g.progress.el.fire.learned = true; g.progress.active = 'fire'; g.player.castId('fireball'); __sim(0.8); } return { alive: g.enemies.filter((e) => e.alive).length, q: g.quests.state.main1 }; });
check('Hollows can be defeated and the quest advances', fight.alive === 0 && fight.q.stage >= 6, JSON.stringify(fight));
await page.waitForTimeout(500); await endTalk();
// swimming
await page.evaluate(() => { const g = __game, L = g.layout.PLACES.lake; g.player.place(L.x - 20, L.z, Math.PI / 2); g.player.pos.y = 0; __sim(2); });
check('swims in the lake', await page.evaluate(() => __game.player.state === 'swim'), await page.evaluate(() => __game.player.state));
await page.evaluate(() => __sim(1.5, { keys: ['KeyW'] }));
await shot( `${OUT}/12-swim.png`);
// waterfall & night
await page.evaluate(() => { const g = __game, F = g.water.fallBase; g.player.place(F.x - 6, F.z + 26, Math.PI); g.cam.yaw = 0; g.cam.pitch = 0.1; g.sky.time = 18.3; g.sky.envTimer = 0; __sim(2); });
await shot( `${OUT}/13-falls-sunset.png`);
await page.evaluate(() => { const g = __game, V = g.layout.PLACES.village; g.player.place(V.x + 3, V.z + 12, Math.PI); g.cam.yaw = 0; g.sky.time = 22; g.sky.envTimer = 0; __sim(2); });
await shot( `${OUT}/14-village-night.png`);
await page.evaluate(() => { const g = __game; g.sky.time = 10; g.sky.setWeather('rain'); g.sky.cur.rain = 1; g.sky.cur.cover = 0.9; g.sky.envTimer = 0; __sim(2); });
await shot( `${OUT}/15-rain.png`);
// menu + save
await page.evaluate(() => { __game.sky.setWeather('clear'); __game.sky.cur.rain = 0; __game.openMenu('skills'); });
await shot( `${OUT}/16-skills.png`);
await page.evaluate(() => __game.hud.tab('map'));
await shot( `${OUT}/17-map.png`);
await page.evaluate(() => { __game.closeMenu(); __game.save.write(); });
check('game saves', await page.evaluate(() => !!localStorage.getItem('elements_save_v1')));
const fps = await page.evaluate(() => { const t = performance.now(); __sim(1); return (performance.now() - t) / 30; });
check('frame cost (software renderer, ms/frame)', true, fps.toFixed(1));
const errs = errors.filter((e) => !/GPU stall|WebGL|swiftshader|Automatic fallback|speech/i.test(e));
check('no script errors', errs.length === 0, errs.slice(0, 8).join(' | '));
await browser.close();
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
