// Story test: the opening cut scene, the first missions (talk + choices, eat, sleep on a bench, work, a timed run),
// the level gate, a random street encounter, save/load. Usage: server on :8080, then node tests/story.mjs [screenshotDir]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL = process.env.GAME_URL || 'http://localhost:8080/index.html';
const OUT = process.argv[2] || '.';
const results = [];
const check = (name, ok, info = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 650 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.addInitScript(() => { localStorage.clear(); localStorage.setItem('azura_city_settings_v1', JSON.stringify({ quality: 'low', traffic: 8 })); localStorage.setItem('azura_dev_menu', '1'); });
await page.goto(URL);
await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 120000 });
await page.click('#btnNew'); await page.waitForTimeout(400);
if (await page.isVisible('#cStart')) await page.click('#cStart');
await page.waitForFunction(() => ['playing', 'story'].includes(window.__game.state));
await page.evaluate(() => {
  __game.slowMo = 0;
  window.__step = (sec, o = {}) => { const g = __game, inp = g.input; (o.keys || []).forEach((k) => inp.keys.add(k)); const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { if (i === 0) (o.press || []).forEach((b) => inp.pressed.add(b)); g.clock.getDelta = () => 1 / 30; g.frame(); } (o.keys || []).forEach((k) => inp.keys.delete(k)); };
  // click through a whole conversation; pick choice k when offered
  window.__talk = (k = 0) => { const g = __game, S = g.story; let n = 0; while (S.talk && n++ < 60) { if (S.talk.typing) S.talk.shown = 1e9; __step(0.1); if (S.talk?.pendingChoices && !S.talk.typing && !S.talk.chose) S._choose(k); else g.input.pressed.add('interact'); __step(0.1); } __step(0.3); return !S.talk; };
});

let r = await page.evaluate(() => { __step(0.5); const g = __game; return { state: g.state, bars: document.getElementById('cineBars')?.classList.contains('on'), text: document.querySelector('#dlg .dl-text')?.textContent, money: g.econ.money, home: g.life.s.home }; });
check('new game: the opening cut scene (black bars, narration), ₪1,000, no home', r.state === 'story' && r.bars && r.money === 1000 && !r.home, JSON.stringify(r));
await page.waitForTimeout(100); await page.evaluate(() => __step(3)); await page.screenshot({ path: `${OUT}/story-01-intro.png`, timeout: 90000 }).catch((e) => console.log("(screenshot skipped)"));
r = await page.evaluate(() => { const ok = __talk(); const g = __game; return { ok, state: g.state, lm: g.landmarks().some((l) => l.icon === '❗') }; });
check('the intro ends, the game goes on, the first mission is on the map', r.ok && r.state === 'playing' && r.lm, JSON.stringify(r));

// walk up to Shaul: he is a real person standing there, E starts the mission
r = await page.evaluate(() => { const g = __game, S = g.story, at = S.next().at(g); g.teleport(at.x + 2, at.z, 0); __step(1.5); return { npc: !!S.npc && S.npc.who, av: S.npc?.rpAvatar, prompt: g.player.prompt?.text || '' }; });
check('Shaul waits at the plaza (a real person) and the prompt offers the mission', r.npc === 'shaul' && /הלילה הראשון/.test(r.prompt), JSON.stringify(r));
r = await page.evaluate(() => { const g = __game; g.input.pressed.add('interact'); __step(0.2); return { state: g.state, active: g.story.s.active, who: document.querySelector('#dlg .dl-who').textContent }; });
await page.evaluate(() => __step(1.5)); await page.screenshot({ path: `${OUT}/story-02-shaul.png`, timeout: 90000 }).catch((e) => console.log("(screenshot skipped)"));
check('E: a cut scene with Shaul', r.state === 'story' && r.active === 'night' && /שאול/.test(r.who), JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, rep0 = g.story.s.rep; const ok = __talk(0); return { ok, rep: g.story.s.rep - rep0, step: g.story.s.step, obj: document.getElementById('storyObj')?.textContent, gps: !!g.gps.dest }; });
check('choice → reputation; objective banner "eat" + GPS', r.ok && r.rep === 1 && r.step === 1 && /לאכול/.test(r.obj) && r.gps, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game; g.econ.addFood('burger'); g.econ.log.unshift({ what: 'בורגר', amount: -30 }); g.econ.eat('burger'); __step(0.5); return { step: g.story.s.step, obj: document.getElementById('storyObj')?.textContent }; });
check('ate → next: sleep on a bench in the park', r.step === 2 && /ספסל/.test(r.obj), JSON.stringify(r));
r = await page.evaluate(() => { const g = __game; g.player.onSleep('bench'); __step(0.6); return { step: g.story.s.step, state: g.state }; });
check('slept on a bench → the morning cut scene', r.state === 'story' && r.step === 3, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game; __talk(); return { done: !!g.story.s.done.night, next: g.story.next().id }; });
check('mission 1 done → next "dishes" (Jamil)', r.done && r.next === 'dishes', JSON.stringify(r));

// dishes: talk → work 40 s at the falafel → timed delivery run
r = await page.evaluate(() => { const g = __game, S = g.story; S.begin('dishes'); __talk(); const at = S._target(S.def().steps[1]); g.teleport(at.x, at.z, 0); __step(3); const half = S.workT; S.workT = 39.5; __step(1); return { half, step: S.s.step, state: g.state }; });
check('work step: the shift fills while you stay at the restaurant', r.half > 1 && r.step === 2 && r.state === 'story', JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, S = g.story; __talk(0); return { step: S.s.step, timer: S.timer, obj: document.getElementById('storyObj')?.textContent }; });
check('"take the bag" → a timed run with a countdown', r.step === 3 && r.timer > 170 && /⏱️/.test(r.obj), JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, S = g.story; S.timer = 0.05; __step(0.3); return { step: S.s.step, state: g.state }; });
check('time ran out → back to Jamil to try again', r.step === 2 && r.state === 'story', JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, S = g.story; __talk(0); const t = S._target(S.def().steps[3]); g.teleport(t.x, t.z, 0); __step(0.5); const m0 = g.econ.money; __talk(0); return { done: !!S.s.done.dishes, honest: !!S.s.flags.honest, paid: g.econ.money - m0, next: S.next().id }; });
check('delivered → honesty choice → ₪350 for the shift, next mission "miriam"', r.done && r.honest && r.paid === 350 && r.next === 'miriam', JSON.stringify(r));

// escort Miriam
r = await page.evaluate(() => { const g = __game, S = g.story; const at = S.next().at(g); g.teleport(at.x + 1.5, at.z, 0); __step(1); S.begin('miriam'); __talk(0); const q = S.npc; const t = S._target(S.def().steps[S.s.step]); g.teleport(t.x, t.z, 0); __step(0.2); q.x = t.x + 1; q.z = t.z; __step(0.5); return { follow: q.state, step: S.s.step, state: g.state }; });
check('escort: Miriam follows you to the pharmacy', r.step === 2 && r.state === 'story', JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, S = g.story; __talk(); return { done: !!S.s.done.miriam, landlord: !!S.s.flags.landlord }; });
check('Miriam: done, her son becomes your landlord (flag)', r.done && r.landlord, JSON.stringify(r));

// the level gate: chapter 3 waits for level 2
r = await page.evaluate(() => { const g = __game, S = g.story; S.s.done.warehouse = S.s.done.home1 = true; g.landmarksDirty(); const nx = S.next(); return { nx: nx.id, ready: S.ready(nx), lvl: g.life.level(), lm: g.landmarks().some((l) => l.icon === '❗') }; });
check('chapter 3 is locked until level 2 (no marker on the map)', r.nx === 'interview' && !r.ready && r.lvl === 1 && !r.lm, JSON.stringify(r));

// the journal tab
r = await page.evaluate(() => { const g = __game; g.life.open('story'); const t = document.getElementById('lifePanel')?.innerText || ''; g.life.close(); return { t: t.slice(0, 400), state: g.state }; });
check('journal tab: chapters, your decisions, what is next', /הסיפור שלי/.test(r.t) && /פרק 1/.test(r.t) && /רמה 2/.test(r.t) && r.state === 'playing', JSON.stringify(r).slice(0, 300));

// a random encounter on the street
r = await page.evaluate(() => { const g = __game, S = g.story; S.s.sideT = 0; g.player.state = 'foot'; __step(0.2); const st = g.state, tl = S.side?.def?.title; __talk(1); return { st, tl, after: g.state, n: S.s.sides }; });
check('random street encounter: a cut scene with a choice', r.st === 'story' && !!r.tl && r.after === 'playing' && r.n === 1, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game; if (g.story.side?.work) { g.story.side.work.t = 99; __step(0.2); } if (g.story.side?.find) g.story._endSide(); return !g.story.side; });
check('the encounter ends cleanly', r);

// save / load keeps the story
r = await page.evaluate(() => { const g = __game; g.save(); const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /save/.test(k)))); return { done: Object.keys(s.story?.done || {}), rep: s.story?.rep }; });
check('the story is saved', r.done.includes('miriam') && typeof r.rep === 'number', JSON.stringify(r));

// chapter 4: the stolen van — choose to take it back, a van appears, get in against the clock, drive it to the warehouse
r = await page.evaluate(() => {
  const g = __game, S = g.story; g.life.s.level = 3; Object.assign(S.s.done, { interview: true, firstcar: true, mentor: true, deal: true });
  const at = S.next().at(g); g.teleport(at.x + 1.5, at.z, 0); __step(1); S.begin('shipment'); __talk(1);
  const van = S.spawned, t = S.timer;
  g.player.enterVehicle(van, g); for (let k = 0; k < 40 && g.player.state !== 'driving'; k++) __step(0.25);
  __step(0.3); const step2 = S.s.step, obj = document.getElementById('storyObj')?.textContent;
  const dbg = { step: S.s.step, van: van && [Math.round(van.x), Math.round(van.z)], wh: S._target(S.def().steps[2]), active: S.s.active };
  const w = S._target(S.def().steps[S.s.step]); if (!w) return { dbg }; van.x = w.x; van.z = w.z; __step(0.5);
  return { van: van?.typeKey, t, driving: g.player.state, step2, obj, state: g.state, took: !!S.s.flags.tookTruck };
});
check('the stolen van: spawned for you, a countdown, get in → drive it back', r.van === 'van' && r.t > 200 && r.step2 === 2 && /מחסני הנמל/.test(r.obj) && r.state === 'story' && r.took, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, S = g.story, m0 = g.econ.money; __talk(); return { done: !!S.s.done.shipment, paid: g.econ.money - m0, next: S.next().id }; });
check('van returned: ₪15,000, the story continues ("twist")', r.done && r.paid === 15000 && r.next === 'twist', JSON.stringify(r));

await page.screenshot({ path: `${OUT}/story-03-end.png`, timeout: 90000 }).catch((e) => console.log("(screenshot skipped)"));
check('no page errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
