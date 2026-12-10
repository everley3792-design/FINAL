// P2 end-to-end: characters render, walk, tap → control + pie menu, stroke → pet.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = process.env.SHOT_DIR || path.join(root, 'shots');
(await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.ready);
await page.evaluate(() => window.OCS.setHour(10));
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(out, 'p2-home.png') });

const ok = [];
const check = (name, cond) => { ok.push([name, !!cond]); };

// line the cats up for a close-up
await page.evaluate(() => {
  const g = window.OCS, A = g.stage.actors;
  A.forEach((a, i) => { a.x = 300 + i * 190; a.y = 1900; a.command({ k: 'sit', dur: 999 }); });
  g.stage.setCamMode('free'); const c = g.stage.cam; c.x = c.tx = 490; c.y = c.ty = 1780; c.z = c.tz = 1.9; g.stage.applyCamera();
});
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(out, 'p2-close.png') });

// walk sequence
await page.evaluate(() => { const a = window.OCS.stage.actors[0]; a.command({ k: 'walk', x: 390, y: 1960 }); });
for (let i = 0; i < 4; i++) { await page.waitForTimeout(160); await page.screenshot({ path: path.join(out, `p2-walk${i}.png`), clip: { x: 0, y: 300, width: 412, height: 320 } }); }
const moved = await page.evaluate(() => window.OCS.stage.actors[0].x);
check('walk moves actor', moved > 330);

// tap on the middle cat → control + pie menu (wait for the walker to arrive first)
await page.waitForFunction(() => window.OCS.stage.actors[0].body !== 'walk', null, { timeout: 30000 });
await page.evaluate(() => { const a = window.OCS.stage.actors[1]; a.command({ k: 'sit', dur: 999 }); });
await page.waitForTimeout(400);
const pos = await page.evaluate(() => { const g = window.OCS, a = g.stage.actors[1]; return g.stage.toScreen(a.x, a.y - 130); });
await page.touchscreen.tap(pos.x, pos.y);
await page.waitForTimeout(500);
check('tap takes control', await page.evaluate(() => window.OCS.controlled.value === window.OCS.stage.actors[1].rec.id));
check('pie menu opens', await page.locator('.pie-item').count() >= 6);
await page.screenshot({ path: path.join(out, 'p2-pie.png') });
await page.locator('.pie-item', { hasText: '跳一跳' }).click({ timeout: 4000 });
await page.waitForTimeout(150);
check('menu command runs', await page.evaluate(() => window.OCS.stage.actors[1].body === 'hop'));
check('menu closes', (await page.locator('.pie').count()) === 0);

// stroke up/down on the cat → pet
await page.waitForTimeout(900);
const p2 = await page.evaluate(() => { const g = window.OCS, a = g.stage.actors[1]; return g.stage.toScreen(a.x, a.y - 130); });
const cdp = await page.context().newCDPSession(page);
const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p2.x, y }] });
const cam0 = await page.evaluate(() => ({ ...window.OCS.stage.cam }));
await touch('touchStart', p2.y);
for (let k = 0; k < 3; k++) {
  for (let d = 0; d <= 30; d += 6) { await touch('touchMove', p2.y - d); await page.waitForTimeout(16); }
  for (let d = 30; d >= 0; d -= 6) { await touch('touchMove', p2.y - d); await page.waitForTimeout(16); }
}
const petBody = await page.evaluate(() => window.OCS.stage.actors[1].body);
await page.screenshot({ path: path.join(out, 'p2-pet.png') });
await touch('touchEnd', p2.y);
check('vertical stroke pets', petBody === 'pet');
const cam1 = await page.evaluate(() => ({ ...window.OCS.stage.cam }));
check('stroke does not pan camera', Math.abs(cam1.x - cam0.x) < 2 && Math.abs(cam1.y - cam0.y) < 2);

// ground tap walks the controlled cat
await page.evaluate(() => window.OCS.stage.actors[1].command({ k: 'sit', dur: 0.01 }));
await page.waitForTimeout(300);
const tgt = await page.evaluate(() => { const g = window.OCS, a = g.stage.actors[1]; return g.stage.toScreen(a.x - 160, a.y + 70); });
await page.touchscreen.tap(tgt.x, tgt.y);
check('ground tap walks controlled', await page.waitForFunction(() => window.OCS.stage.actors[1].body === 'walk', null, { timeout: 3000 }).then(() => true, () => false));

// persistence of control across reload
await page.evaluate(async () => { window.OCS.stage.actors.forEach((a) => a.persist()); await window.OCS.store.write(window.OCS.doc); });
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
check('control persists', await page.waitForFunction(() => window.OCS.controlled.value === 'yuzu', null, { timeout: 3000 }).then(() => true, () => false));

console.log(ok.map(([n, v]) => `${v ? 'PASS' : 'FAIL'}  ${n}`).join('\n'));
console.log('errors:', errors);
await browser.close();
if (ok.some(([, v]) => !v) || errors.length) process.exit(1);
