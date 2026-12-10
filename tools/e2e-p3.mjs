// P3 end-to-end: the simulation runs on its own — AI picks varied actions,
// needs move, the journal fills, social actions happen, status/daily sheets render.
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
const ok = [];
const check = (name, cond, info = '') => ok.push([name, !!cond, info]);

await page.evaluate(() => { const g = window.OCS; g.setHour(10); g.setWeather('clear'); g.setSpeed(32); });
// make one lonely and one hungry so behaviour is observable quickly
await page.evaluate(() => {
  const g = window.OCS, ids = g.stage.actors.map((a) => a.rec.id);
  g.sim.life(ids[0]).needs.social = 0.05;
  g.sim.life(ids[2]).needs.social = 0.1;
  g.sim.life(ids[1]).needs.hunger = 0.05;
});
const SOCIAL = ['chat', 'play_tag', 'care', 'share', 'makeup'];
const seen = new Set();
const bodies = new Set();
let hiddenSeen = false;
// observe until everything has shown up (the AI is stochastic; slow machines need longer)
for (let i = 0; i < 280; i++) {
  await page.waitForTimeout(500);
  const s = await page.evaluate(() => window.OCS.stage.actors.map((a) => ({ act: window.OCS.sim.life(a.rec.id).act?.id, body: a.body, hidden: a.hidden })));
  for (const x of s) { if (x.act) seen.add(x.act); bodies.add(x.body); if (x.hidden) hiddenSeen = true; }
  if (i === 20) await page.screenshot({ path: path.join(out, 'p3-island.png') });
  if (i >= 60 && i % 10 === 0) {
    const done = await page.evaluate(() => window.OCS.sim.doc.journal.length >= 2 && window.OCS.sim.life(window.OCS.stage.actors[1].rec.id).needs.hunger > 0.2);
    if (done && seen.size >= 4 && bodies.size >= 3 && [...seen].some((a) => SOCIAL.includes(a))) break;
  }
}
check('AI chose several different actions', seen.size >= 4, [...seen].join(','));
check('characters use several poses', bodies.size >= 3, [...bodies].join(','));
check('social action happened', [...seen].some((a) => SOCIAL.includes(a)));
const j = await page.evaluate(() => window.OCS.sim.doc.journal.length);
check('journal fills', j >= 2, String(j));
const hungerAfter = await page.evaluate(() => window.OCS.sim.life(window.OCS.stage.actors[1].rec.id).needs.hunger);
check('hungry character ate', hungerAfter > 0.2, hungerAfter.toFixed(2));

// status sheet
await page.evaluate(() => { const g = window.OCS; g.setSpeed(1); g.statusOf.value = g.stage.actors[0].rec.id; });
await page.waitForTimeout(700);
check('status shows needs', (await page.locator('.need').count()) === 8);
check('status shows wants', (await page.locator('.want').count()) >= 1);
await page.screenshot({ path: path.join(out, 'p3-status.png') });
await page.locator('.want').first().click();
await page.waitForTimeout(300);
check('want button runs an action', await page.evaluate(() => window.OCS.sim.life(window.OCS.stage.actors[0].rec.id).act?.by === 'player'));

// night: everyone heads home (stage windows lit)
await page.evaluate(() => { const g = window.OCS; g.setHour(23.5); g.setSpeed(8); g.stage.actors.forEach((a) => a.plan([])); });
await page.waitForTimeout(20000);
const home = await page.evaluate(() => window.OCS.stage.actors.filter((a) => a.hidden || window.OCS.sim.life(a.rec.id).act?.id === 'sleep_home').length);
check('bedtime → going home', home >= 2, String(home));
await page.screenshot({ path: path.join(out, 'p3-night.png') });

// daily sheet
await page.evaluate(() => { window.OCS.statusOf.value = null; });
await page.locator('nav button', { hasText: '日常' }).click();
await page.waitForTimeout(600);
check('journal renders', (await page.locator('.journal li').count()) >= 2);
await page.screenshot({ path: path.join(out, 'p3-daily.png') });

// persistence of life state
await page.evaluate(() => window.OCS.store.flush?.());
await page.evaluate(async () => { const g = window.OCS; g.stage.actors.forEach((a) => a.persist()); await g.store.write(g.doc); });
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
check('life persists', await page.evaluate(() => window.OCS.sim.doc.journal.length >= 2));

for (const [n, p, info] of ok) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${info ? '  (' + info + ')' : ''}`);
console.log('errors:', JSON.stringify(errors));
await browser.close();
process.exit(ok.every((x) => x[1]) && !errors.length ? 0 : 1);
