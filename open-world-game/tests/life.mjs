// Life & wealth test: start poor in the rented studio, needs drop, sleep in your bed, buy a business and a home at their doors,
// daily income / costs, bank, panel tabs. Usage: server on :8080, then node tests/life.mjs [screenshotDir]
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
await page.evaluate(() => { const S = __game.story; if (S.talk) S._endTalk(); });
await page.evaluate(() => { __game.slowMo = 0; window.__step = (sec, o = {}) => { const g = __game, inp = g.input; (o.keys || []).forEach((k) => inp.keys.add(k)); const n = Math.round(sec * 30); for (let i = 0; i < n; i++) { if (i === 0) (o.press || []).forEach((b) => inp.pressed.add(b)); g.clock.getDelta = () => 1 / 30; g.frame(); } (o.keys || []).forEach((k) => inp.keys.delete(k)); }; });

let r = await page.evaluate(() => { const g = __game, L = g.life; return { money: g.econ.money, home: L.s.home, lvl: L.level(), villa: L.ownsVilla(), homes: L.homes.length, biz: L.biz.length }; });
check('new game: ₪1,000, homeless, level 1, villa not yours', r.money === 1000 && !r.home && r.lvl === 1 && !r.villa && r.homes === 6 && r.biz >= 9, JSON.stringify(r));
await page.screenshot({ path: `${OUT}/life-01-start.png` });

r = await page.evaluate(() => { const g = __game, d = g.life.home('studio').door; g.teleport(d.x, d.z, 0); __step(1.5); return { prompt: g.player.prompt?.text || '', hud: !!document.getElementById('needH'), btn: !!document.getElementById('lifeBtn') }; });
check('door prompt of your studio + needs HUD + side button', /שכור/.test(r.prompt) && r.hud && r.btn, JSON.stringify(r));

// needs drop with the clock
r = await page.evaluate(() => { const g = __game, L = g.life, h0 = L.s.hunger, e0 = L.s.energy; g.env.hour = (g.env.hour + 1.5) % 24; __step(0.2); return { dh: h0 - L.s.hunger, de: e0 - L.s.energy }; });
check('hunger and energy drop as game time passes', r.dh > 8 && r.de > 6, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, L = g.life; L.s.hunger = 30; g.econ.addFood('burger'); g.econ.eat('burger'); return L.s.hunger; });
check('eating fills you up', r > 80, String(r));
r = await page.evaluate(() => { const g = __game; g.life.s.energy = 3; __step(0.1); return g.player.tired; });
check('no energy: tired (cannot run)', r === true);

// renting the studio needs pay slips
r = await page.evaluate(() => { const g = __game, L = g.life; const no = L.rentStudio(); L.s.jobTasks.test = 6; const ok = L.rentStudio(); return { no, ok, home: L.s.home, money: g.econ.money }; });
check('the studio: refused without pay slips, rented after 6 work tasks (deposit ₪450)', /תלושי/.test(r.no) && r.home === 'studio' && r.money === 550, JSON.stringify(r));
// sleep in your own bed in the studio
r = await page.evaluate(async () => {
  const g = __game, L = g.life, H = L.home();
  // walk-in not needed: put the player at a bed inside the studio building and lie down
  const b = H.b; g.teleport(b.x, b.z, 0); __step(1);
  for (let k = 0; k < 40; k++) { __step(0.1); if (g.interiors.places().some((P) => P.b === b)) break; }
  const Lp = g.interiors.places().find((P) => P.b === b); if (!Lp) return { err: 'no interior' };
  const bed = (Lp.spec.seats || []).find((s) => s.kind === 'sleep'); if (!bed) return { err: 'no bed' };
  g.teleport(bed.x + Math.sin(bed.yaw) * 0.8, bed.z + Math.cos(bed.yaw) * 0.8, 0, bed.y + 0.1); __step(0.2);
  g.player.useSeat(bed); __step(2.5);
  const offer = g.player.prompt?.text || '';
  g.env.hour = 22.5; L.s.lastHour = 22.5; const day0 = L.s.day, m0 = g.econ.money;
  g.input.pressed.add('interact'); __step(0.1);
  await new Promise((res) => setTimeout(res, 1400)); __step(0.1);
  return { offer, hour: g.env.hour, energy: L.s.energy, day: L.s.day - day0, rent: m0 - g.econ.money, state: g.player.state };
});
check('lying in your own bed offers a night\'s sleep; you wake at 7:00 with full energy, a new day, rent paid', /לישון עד הבוקר/.test(r.offer) && Math.abs(r.hour - 7) < 0.05 && r.energy === 100 && r.day === 1 && r.rent === 90, JSON.stringify(r));
await page.screenshot({ path: `${OUT}/life-02-bed.png` });

// buy a business at its door
r = await page.evaluate(() => {
  const g = __game, L = g.life, B = L.biz.find((b) => b.id === 'cafe');
  g.player.useSeat && (g.player.state = 'foot', g.player.seq = null);
  g.teleport(B.door.x, B.door.z, 0); __step(1);
  const prompt = g.player.prompt?.text || '';
  const locked = L.buyBiz('cafe'); L.s.level = 3; const poor = L.buyBiz('cafe');
  g.econ.money = 30000; const ok = L.buyBiz('cafe');
  return { prompt, locked, poor, ok, own: !!L.s.biz.cafe, money: g.econ.money };
});
check('business door prompt; cannot buy without money; buying works', /עסק למכירה/.test(r.prompt) && /רמה 3/.test(r.locked) && /חסר/.test(r.poor) && r.own && r.money === 12000, JSON.stringify(r));
r = await page.evaluate(() => { const g = __game, L = g.life, m0 = g.econ.money; const d = L.settle(); return { inc: d.inc, cost: d.cost, delta: g.econ.money - m0 }; });
check('a new day pays the business profit and takes the rent', r.inc > 500 && r.cost === 90 && r.delta === r.inc - r.cost, JSON.stringify(r));

// bank
r = await page.evaluate(() => { const g = __game, L = g.life; L.deposit(10000); const b = L.s.bank; L.settle(); return { b, after: L.s.bank, cash: g.econ.money }; });
check('bank deposit earns interest', r.b === 10000 && r.after > 10000, JSON.stringify(r));

// buy the flat with cash+bank at its door; it becomes home, studio returned
r = await page.evaluate(() => {
  const g = __game, L = g.life, H = L.home('flat');
  g.econ.money = 250000; g.teleport(H.door.x, H.door.z, 0); __step(1);
  const prompt = g.player.prompt?.text || '';
  const m = L.buyHome('flat', false);
  return { prompt, m, home: L.s.home, studio: L.s.owned.studio || null, villaPrompt: null, nw: L.netWorth(), status: L.status() };
});
check('buying a flat at its door makes it your home and ends the studio rent', /למכירה/.test(r.prompt) && r.home === 'flat' && r.studio === null, JSON.stringify(r));

// mortgage needs business income
r = await page.evaluate(() => { const g = __game, L = g.life; g.econ.money = 600000; L.s.bank = 0; const refused = L.buyHome('house', true); L.s.biz.dealer = { lvl: 1, since: 1, earned: 0 }; const m = L.buyHome('house', true); return { refused, m, owned: L.s.owned.house || null, mort: L.s.mortgages.house || null }; });
check('mortgage: refused without business income; with it the deposit is paid and daily payments set', /הבנק דורש/.test(r.refused) && r.owned === 'mortgage' && r.mort && r.mort.daily > 0, JSON.stringify(r));

// panel: every tab renders and has working buttons
r = await page.evaluate(() => {
  const g = __game, L = g.life; L.open('me'); const out = {};
  for (const t of ['me', 'homes', 'biz', 'bank', 'cars']) { L.tab = t; L.render(); out[t] = L.el.querySelectorAll('.srow').length; }
  L.tab = 'bank'; L.render(); const btn = [...L.el.querySelectorAll('.sbuy')].find((b) => b.textContent === 'הכול' && !b.disabled); const c0 = g.econ.money; btn?.click();
  out.deposited = c0 - g.econ.money; out.state = g.state;
  return out;
});
check('life panel: all tabs render; bank buttons move money; game paused while open', r.me > 8 && r.homes >= 6 && r.biz >= 12 && r.bank >= 3 && r.cars >= 1 && r.deposited > 0 && r.state === 'life', JSON.stringify(r));
await page.evaluate(() => { __game.life.tab = 'homes'; __game.life.render(); });
await page.screenshot({ path: `${OUT}/life-03-panel.png` });
await page.evaluate(() => __game.life.close());

// save + reload keeps everything
r = await page.evaluate(() => { const g = __game; g.save(); const s = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /save/i.test(k)))); return { life: !!s.life, home: s.life?.home, biz: Object.keys(s.life?.biz || {}) }; });
check('saved with the game', r.life && r.home === 'house' && r.biz.includes('cafe'), JSON.stringify(r));

// mobile layout: nothing overlaps badly
await page.setViewportSize({ width: 740, height: 360 }); await page.evaluate(() => { __game.resize?.(); __step(0.3); });
await page.screenshot({ path: `${OUT}/life-04-mobile.png` });
r = await page.evaluate(() => { const a = document.getElementById('lifeBtn').getBoundingClientRect(), b = document.getElementById('charBtn')?.getBoundingClientRect(); return { overlap: b ? !(a.top >= b.bottom || a.bottom <= b.top) : false, inView: a.bottom < innerHeight }; });
check('mobile: life button does not overlap others and fits', !r.overlap && r.inView, JSON.stringify(r));

check('no errors', errors.length === 0, errors.slice(0, 5).join(' | '));
await browser.close();
const fails = results.filter((x) => !x).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
process.exit(fails ? 1 : 0);
