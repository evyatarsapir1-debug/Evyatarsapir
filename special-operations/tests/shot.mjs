// Quick camera screenshots of the world: node tests/shot.mjs outDir "name:x,y,z,tx,ty,tz[,time]" ...
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, ...views] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
await page.addInitScript(() => { window.__noLoop = true; window.__test = true; });
await page.goto(process.env.GAME_URL || 'http://localhost:8099/index.html');
await page.waitForFunction(() => window.__game && window.__game.state === 'menu', null, { timeout: 240000 });
for (const v of views) {
  const [name, spec] = v.split(':'); const a = spec.split(',');
  await page.evaluate((a) => __game.look(+a[0], +a[1], +a[2], +a[3], +a[4], +a[5], a[6]), a);
  await page.screenshot({ path: `${out}/${name}.png`, timeout: 120000 });
}
console.log(errors.slice(0, 20).join('\n') || 'no errors');
await browser.close();
