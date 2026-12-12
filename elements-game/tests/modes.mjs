// Test of the element mode system (combat / special), the ability wheel, the five control buttons and loadouts.
// Usage: tests/serve.sh (port 8090) then: node tests/modes.mjs [screenshotDir] [quality]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.', Q = process.argv[3] || 'low';
const results = []; const check = (n, ok, info = '') => { results.push({ n, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 620 } }); page.setDefaultTimeout(240000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.addInitScript((q) => { localStorage.setItem('elements_settings', JSON.stringify({ quality: q, voice: false })); localStorage.removeItem('elements_save_v1'); }, Q);
await page.goto('http://localhost:8090/index.html');
await page.waitForFunction(() => window.__game?.state.phase === 'title', null, { timeout: 240000 });
await page.evaluate(() => {
  __game.renderer.setAnimationLoop(null);
  window.__sim = (sec, o = {}) => { const g = __game, I = g.input; I.mouse.dx = I.mouse.dy = 0; (o.keys || []).forEach((k) => I.keys.add(k)); const n = Math.max(1, Math.round(sec * 30));
    for (let i = 0; i < n; i++) { if (i === 0) { (o.press || []).forEach((k) => I.pressed.add(k)); if (o.click) I.mouse.leftPressed = true; } g.__noRender = true; g.tick(1 / 30); }
    (o.keys || []).forEach((k) => I.keys.delete(k)); g.__noRender = false; };
  window.__draw = () => { const g = __game; g.post.draw(); const gl = g.renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
});
const shot = async (n) => { await page.evaluate(() => __draw()); await page.screenshot({ path: `${OUT}/${n}.png` }); };
await page.click('#btnNew'); await page.waitForFunction(() => __game.preview); await page.click('#crStart');
await page.waitForFunction(() => __game.state.phase === 'playing' && __game.npcById?.ivo && __game.quests.state.main1);
// all four elements awakened, standing at the training plaza facing a target
await page.evaluate(() => { const g = __game, P = g.progress; g.input.isTouch = true; /* headless drops pointer lock: no auto-pause */ for (const e of ['water', 'fire', 'earth', 'air']) P.learnElement(e) || 0; g.quests.state.main1.stage = 2; g.sky.weatherTimer = 1e9; __sim(0.5); });
const setup = `const g = __game, t = g.village.targets[0], p = t.pos; g.player.place(p.x + 7, p.z, -Math.PI / 2); g.cam.yaw = Math.PI / 2; g.cam.pitch = 0.05; g.player.energy = 100; g.player.hp = 100; g.player.cds = {}; __sim(0.3);`;
const hotbar = () => page.evaluate(() => [...document.querySelectorAll('#hotbar .slot .nm')].map((e) => e.textContent));

for (const el of ['water', 'fire', 'earth', 'air']) {
  await page.evaluate(new Function(`${setup} g.progress.setActive('${el}'); g.progress.setMode('combat'); g.hud.elementChanged(); g.hud.modeChanged(); __sim(0.1);`));
  const hb1 = await hotbar(), lo1 = await page.evaluate(() => __game.progress.loadout().map((id) => window.__game.progress.has(id) ? id : null));
  check(`${el}: combat buttons show the combat loadout (primary, secondary, defense, dodge filled)`, hb1.length === 5 && hb1.slice(0, 4).every((x) => x !== '—'), hb1.join(' | '));
  // primary combat ability
  const r1 = await page.evaluate(new Function(`${setup} const before = g.village.targets[0].hits, id = g.progress.slotAbility(0); __sim(0.05, { click: true }); const used = g.player.cds[id] > 0; __sim(1.6); return { id, used, hits: g.village.targets[0].hits - before };`));
  check(`${el}: combat primary works (${r1.id})`, r1.used && r1.hits > 0, JSON.stringify(r1));
  // secondary combat ability (Q)
  const r2 = await page.evaluate(new Function(`${setup} const id = g.progress.slotAbility(1), before = g.village.targets.reduce((a, t) => a + t.hits, 0); __sim(0.05, { press: ['KeyQ'] }); __sim(2.0); return { id, cd: g.player.cds[id] > 0, hits: g.village.targets.reduce((a, t) => a + t.hits, 0) - before };`));
  check(`${el}: combat secondary works (${r2.id})`, r2.cd, JSON.stringify(r2));
  if (el === 'fire') await shot('m-fire-wave');
  // switch mode with X
  await page.evaluate(() => __sim(0.05, { press: ['KeyX'] }));
  const m = await page.evaluate(() => ({ mode: __game.progress.activeMode, chip: document.getElementById('modeChip').textContent }));
  const hb2 = await hotbar();
  check(`${el}: X switches to the special mode and the buttons update`, m.mode === 'special' && hb2.join() !== hb1.join(), `${m.chip} :: ${hb2.join(' | ')}`);
  await page.evaluate(() => __sim(0.5));
}

// special abilities, each verified by what it does
// water: Mending Touch heals; Healing Spring heals over time
const w = await page.evaluate(new Function(`${setup} g.progress.setActive('water'); g.progress.setMode('special'); g.player.hp = 40; __sim(0.05, { click: true }); __sim(1.2); const a = g.player.hp; g.player.hp = 40; g.player.energy = 100; __sim(0.05, { press: ['KeyR'] }); __sim(3); return { mend: a, zone: g.player.hp, id0: g.progress.slotAbility(0), id4: g.progress.slotAbility(4) };`));
check('water healing: Mending Touch heals', w.mend > 45, JSON.stringify(w));
check('water healing: Healing Spring heals over time', w.zone > 50, JSON.stringify(w));
await shot('m-heal-zone');
// fire: lightning hits a target; thunderstrike from the sky
const f = await page.evaluate(new Function(`${setup} g.progress.setActive('fire'); g.progress.setMode('special'); __sim(3); const b = g.village.targets.reduce((a, t) => a + t.hits, 0); __sim(0.05, { click: true }); let flash = 0; for (let i = 0; i < 24; i++) { __sim(1 / 30); flash = Math.max(flash, g.flash, g.magic.lights.filter((l) => l.userData.busy && l.intensity > 10).length ? 1 : 0); } __sim(0.6); const h1 = g.village.targets.reduce((a, t) => a + t.hits, 0) - b; g.player.energy = 100; __sim(0.05, { press: ['KeyQ'] }); __sim(0.5); return { lightningHits: h1, flash, busyLights: g.magic.lights.filter((l) => l.userData.busy).length };`));
check('fire lightning: the bolt strikes and lights up the scene', f.lightningHits > 0 && f.flash > 0, JSON.stringify(f));
await shot('m-thunderstrike');
// earth: iron shards orbit, then launch and hit
const e = await page.evaluate(new Function(`${setup} g.progress.setActive('earth'); g.progress.setMode('special'); __sim(0.05, { click: true }); __sim(1.2); const n0 = g.player.shards?.length || 0; const b = g.village.targets.reduce((a, t) => a + t.hits, 0); for (let i = 0; i < 3; i++) { g.player.cds = {}; __sim(0.05, { click: true }); __sim(0.5); } return { summoned: n0, left: g.player.shards.length, hits: g.village.targets.reduce((a, t) => a + t.hits, 0) - b };`));
check('earth metal: six shards are summoned and launched at the target', e.summoned === 6 && e.left === 3 && e.hits > 0, JSON.stringify(e));
await shot('m-metal-shards');
const pull = await page.evaluate(new Function(`const g = __game, s = g.scraps.find((x) => !x.taken); g.player.place(s.m.position.x + 6, s.m.position.z, -Math.PI / 2); g.cam.yaw = Math.PI / 2; g.player.cds = {}; g.player.energy = 100; const n0 = g.player.shards.length; __sim(0.05, { press: ['KeyQ'] }); __sim(1.5); return { taken: s.taken, before: n0, after: g.player.shards.length };`));
check('earth metal: Magnetic Pull draws scrap metal from the world', pull.taken && pull.after > pull.before, JSON.stringify(pull));
// air: real flight - take off, climb, fly forward, land
const fl = await page.evaluate(new Function(`${setup} g.progress.setActive('air'); g.progress.setMode('special'); const y0 = g.player.pos.y, x0 = g.player.pos.x; __sim(0.05, { press: ['KeyR'] }); __sim(0.3); const flying = g.player.flying; __sim(2, { keys: ['Space'] }); const y1 = g.player.pos.y; __sim(3, { keys: ['KeyW'] }); const dx = Math.hypot(g.player.pos.x - x0, g.player.pos.z - ${'g.village.targets[0].pos.z'}); const y2 = g.player.pos.y; return { flying, climb: y1 - y0, dist: dx, alt: y2 - g.terrain.heightAt(g.player.pos.x, g.player.pos.z), state: g.player.state, flyK: g.player.char.flyK };`));
check('air flight: takes off, climbs and flies forward', fl.flying && fl.climb > 3 && fl.dist > 15 && fl.state === 'fly', JSON.stringify(fl));
await shot('m-flight');
const land = await page.evaluate(() => { const g = __game; for (let i = 0; i < 40 && g.player.flying; i++) __sim(0.25, { keys: ['ControlLeft'] }); __sim(0.5); return { flying: g.player.flying, grounded: g.player.grounded, state: g.player.state }; });
check('air flight: lands smoothly on the ground', !land.flying && land.grounded, JSON.stringify(land));
// the ability wheel (hold Tab), pick fire / special with the mouse direction
await page.evaluate(() => { const g = __game; g.progress.setActive('water'); g.progress.setMode('combat'); g.hud.elementChanged(); });
await page.keyboard.down('Tab'); await page.waitForTimeout(400);
const wo = await page.evaluate(() => ({ open: __game.hud.wheelOpen, slow: __game.timeScale }));
await page.evaluate(() => { const i = __game.hud.wheelOpts.findIndex((o) => o.e === 'fire' && o.m === 'special'); __game.hud._wheelHover(i); });
await shot('m-wheel');
await page.keyboard.up('Tab'); await page.waitForTimeout(100);
const wr = await page.evaluate(() => ({ el: __game.progress.active, mode: __game.progress.activeMode, open: __game.hud.wheelOpen, hb: [...document.querySelectorAll('#hotbar .slot .nm')].map((e) => e.textContent).join(' | ') }));
check('ability wheel opens with slow motion and switches element + mode', wo.open && wo.slow < 0.5 && wr.el === 'fire' && wr.mode === 'special' && !wr.open, JSON.stringify([wo, wr]));
// tap Tab = next element
await page.keyboard.press('Tab'); await page.waitForTimeout(50);
check('tapping Tab cycles to the next element', await page.evaluate(() => __game.progress.active !== 'fire'));
// change the loadout: put Ice Wall on the primary button of water combat
const eq = await page.evaluate(() => { const g = __game, P = g.progress; P.known.ice_wall = 1; P.setActive('water'); P.setMode('combat'); const ok = P.equip('water', 'combat', 0, 'ice_wall'); g.hud._hot(true); return { ok, primary: P.slotAbility(0), label: document.querySelector('#hotbar .slot .nm').textContent }; });
check('loadout: an ability can be assigned to a button and the hotbar follows', eq.ok && eq.primary === 'ice_wall' && eq.label === 'חומת קרח', JSON.stringify(eq));
const menu = await page.evaluate(() => { __game.openMenu('skills'); const n = document.querySelectorAll('#tabBody [data-eq]').length; __game.closeMenu(); return n; });
check('skill tree shows equip buttons for both modes', menu > 20, 'buttons ' + menu);
// Bloodbending: locked until the first chapter is done, then lifts a villager, moves, releases gently
const bb = await page.evaluate(() => { const g = __game, P = g.progress; P.el.water.lvl = 6; P.el.water.points = 2; const lockedBefore = !P.canLearn('bloodbend'); g.quests.state.main1.done = true; const can = P.canLearn('bloodbend'); P.learn('bloodbend'); P.setActive('water'); P.setMode('special'); P.equip('water', 'special', 4, 'bloodbend'); return { lockedBefore, can, has: P.has('bloodbend') }; });
check('Bloodbending is locked before the end of Chapter One, learnable after', bb.lockedBefore && bb.can && bb.has, JSON.stringify(bb));
await page.waitForFunction(() => __game.npcs.filter((n) => n.o.villager).length >= 2, null, { timeout: 120000 });
const grab = await page.evaluate(() => { const g = __game, v = g.npcs.find((n) => n.o.villager && !n.hidden); v.hidden = false; v.char.visible = true; v.mode = 'idle'; v.path = []; v.wait = 99;
  g.player.place(v.pos.x + 6, v.pos.z, -Math.PI / 2); g.cam.yaw = Math.PI / 2; g.cam.pitch = 0.0; g.player.energy = 100; g.player.cds = {}; __sim(0.2); v.pos.set(g.player.pos.x - 6, v.pos.y, g.player.pos.z); __sim(0.2);
  const y0 = v.pos.y; __sim(0.05, { press: ['KeyR'] }); __sim(1.0); const held = !!g.player.grip, lift = v.pos.y - y0, x1 = v.pos.x, z1 = v.pos.z;
  g.cam.yaw += 0.6; __sim(1.0); const moved = Math.hypot(v.pos.x - x1, v.pos.z - z1);
  return { held, lift, moved, bent: v.bent, energy: g.player.energy, name: v.name, slot: g.progress.slotAbility(4), dlg: g.dialogue.active, ui: g.uiBlocking, wheel: g.hud.wheelOpen, yaw: g.cam.yaw, cd: g.player.cds.bloodbend, toast: [...document.querySelectorAll('.toast')].map((t) => t.textContent).slice(-2) }; });
check('Bloodbending lifts the person into the air and moves them with the aim', grab.held && grab.lift > 1.2 && grab.moved > 1, JSON.stringify(grab));
await shot('m-bloodbend');
const rel = await page.evaluate(() => { const g = __game, v = g.npcs.find((n) => n.bent); g.player.cds = {}; __sim(0.05, { press: ['KeyR'] }); __sim(2); return { grip: !!g.player.grip, bent: v?.bent, onGround: v ? Math.abs(v.pos.y - g.collision.groundAt(v.pos.x, v.pos.z, 1e9)) < 0.3 : false }; });
check('Bloodbending releases on the second press and sets the person down gently', !rel.grip && rel.bent === false && rel.onGround, JSON.stringify(rel));
// every ability of every element casts without errors
const all = await page.evaluate(() => { const g = __game, P = g.progress, { ABILITIES } = { ABILITIES: null }; const ids = Object.keys(g.magic.constructor.prototype).filter((k) => /^_[a-z]+(_[a-z]+)*$/.test(k)).map((k) => k.slice(1));
  const bad = []; const S = g.layout.PLACES.circle; for (const id of ['water_whip', 'ice_spear', 'water_shield', 'tide_step', 'tidal_wave', 'mend', 'healing_tide', 'ice_wall', 'heal_zone', 'fireball', 'fire_wave', 'fire_wall', 'flame_dash', 'flame_ring', 'lightning', 'thunderstrike', 'heat_shield', 'storm_call', 'rock_throw', 'rock_wave', 'stone_wall', 'earth_step', 'quake', 'metal_shards', 'metal_pull', 'metal_shield', 'metal_forge', 'air_blast', 'air_orb', 'wind_shield', 'wind_dash', 'cyclone', 'flight']) {
    P.known[id] = P.known[id] || 1; g.player.place(S.x, S.z + 6, Math.PI); g.player.energy = 100; g.player.cds = {}; try { g.player.castId(id); __sim(0.7); if (g.player.flying) g.player.castId('flight'); __sim(0.3); } catch (e) { bad.push(id + ': ' + e.message); } }
  __sim(2); return bad; });
check('all 33 combat + special abilities cast without errors', all.length === 0, all.join(' | '));
// save keeps modes and loadouts
const sv = await page.evaluate(() => { const g = __game; g.progress.setActive('earth'); g.progress.setMode('special'); g.save.write(); const d = JSON.parse(localStorage.getItem('elements_save_v1')); return { mode: d.progress.mode.earth, primary: d.progress.slots.water.combat[0] }; });
check('save keeps the modes and the loadouts', sv.mode === 'special' && sv.primary === 'ice_wall', JSON.stringify(sv));
check('no script errors', errors.length === 0, errors.slice(0, 6).join(' | '));
await browser.close();
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
