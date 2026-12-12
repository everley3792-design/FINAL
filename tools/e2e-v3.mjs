// V3 end-to-end: the new content in the real app. Watching bugs logs them in
// the 圖鑑 without keeping them, the kitchen lists 24 dishes (what can be made
// first, the last few marked), crafts from new finds, a life moment tied to a
// piece of furniture really fires live, and the new achievements are listed.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = process.env.SHOT_DIR || path.join(root, 'shots');
(await import('node:fs')).mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ok = [];
const check = (name, cond, info = '') => ok.push([name, !!cond, info]);
const G = (fn, arg) => page.evaluate(fn, arg);
const url = 'file://' + path.join(root, 'dist/index.html') + '?quick';

await page.goto(url);
await page.waitForFunction(() => window.OCS?.ready);
await G(() => { const g = window.OCS; g.setHour(10); g.setWeather('clear'); g.setSeason('summer'); });
const id = await G(() => window.OCS.roster.value[0].id);
const actor = (id) => G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id), l = g.sim.life(id); return { p: a.place, act: l.act?.id ?? null }; }, id);
const waitDone = async (id, act, max = 320) => { let started = false; for (let i = 0; i < max; i++) { await page.waitForTimeout(250); const s = await actor(id); if (s.act === act) started = true; else if (started) return true; } return false; };

// ---- bugs: watched at the flowerbed, written in the log, let go
let bugs = [];
for (let tries = 0; tries < 4 && !bugs.length; tries++) {
  await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 5; g.sim.doAction(id, 'bugs'); }, id);
  await waitDone(id, 'bugs');
  bugs = await G(() => { const s = window.OCS.sim.doc.stuff ?? { dex: {} }; return Object.keys(s.dex).filter((k) => ['cabbage_white', 'ladybug', 'dragonfly', 'snail', 'cicada', 'cricket', 'swallowtail', 'firefly', 'stag_beetle', 'luna_moth'].includes(k)); });
}
check('watching bugs writes one into the 圖鑑', bugs.length > 0, bugs.join(','));
check('…and lets it go (nothing in the bag)', await G((b) => b.every((k) => !(window.OCS.sim.doc.stuff.bag[k] > 0)), bugs));
await G((id) => { window.OCS.stage.actors.find((x) => x.rec.id === id).speedMul = 1; }, id);

// ---- the 圖鑑 has a 蟲蟲 section; a seen bug says it was let go
await page.click('.nav-btn:has-text("世界")');
await page.click('.daily-seg button:has-text("圖鑑")');
await page.waitForSelector('.dex');
const bugSec = page.locator('.dex section', { hasText: '蟲蟲' });
check('the 圖鑑 lists 10 bugs', (await bugSec.locator('.dex-cell').count()) === 10);
if (bugs.length) {
  await page.click(`.dex-cell[data-item="${bugs[0]}"]`);
  check('a seen bug’s card says it was let go', /放走/.test(await page.locator('.dex-card').innerText()));
}
await page.screenshot({ path: path.join(out, 'v3-dex.png') });

// ---- the kitchen: 24 dishes, what can be made first, the last ones marked
await G(() => { const s = window.OCS.sim.doc.stuff; for (const k of Object.keys(s.bag)) delete s.bag[k]; Object.assign(s.bag, { corn: 4, eggplant: 2, tomato: 3, potato: 2, radish: 2, lavender: 3, wild_herb: 3 }); window.OCS.lifeVer.value++; });
await page.click('.daily-seg button:has-text("菜園")');
await page.waitForSelector('.kitchen .recipes li');
const rec = page.locator('.kitchen .recipes').first();
check('the kitchen lists all 24 dishes', (await rec.locator('li').count()) === 24, String(await rec.locator('li').count()));
const firstRows = await rec.locator('li').evaluateAll((ls) => ls.slice(0, 5).map((l) => l.classList.contains('ok')));
check('…what can be made comes first', firstRows.slice(0, 4).every(Boolean), JSON.stringify(firstRows));
const made = [];
for (let i = 0; i < 2; i++) {
  const before = await G(() => window.OCS.sim.doc.stuff.cooked?.length ?? 0);
  await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 5; g.sim.doAction(id, 'cook'); }, id);
  await waitDone(id, 'cook');
  const c = await G(() => window.OCS.sim.doc.stuff.cooked ?? []);
  if (c.length > before) made.push(c[0]);
}
check('cooking twice uses up ingredients and records the dishes', made.length === 2, made.join(','));
check('…with a different dish the second time', made.length === 2 && made[0] !== made[1], made.join(','));
await G(() => window.OCS.lifeVer.value++);
await page.waitForTimeout(300);
check('the dishes just made are marked 最近做過', (await rec.locator('.recent').count()) >= 1);
await page.screenshot({ path: path.join(out, 'v3-kitchen.png') });

// ---- crafts from new finds
await G(() => { const s = window.OCS.sim.doc.stuff; for (const k of Object.keys(s.bag)) delete s.bag[k]; s.bag.lavender = 2; window.OCS.lifeVer.value++; });
await G((id) => { const g = window.OCS; g.sim.doAction(id, 'craft'); }, id);
await waitDone(id, 'craft');
check('lavender becomes a sachet at the craft table', await G(() => (window.OCS.sim.doc.stuff.bag.lavender_sachet ?? 0) === 1 && !window.OCS.sim.doc.stuff.bag.lavender));
await G((id) => { window.OCS.stage.actors.find((x) => x.rec.id === id).speedMul = 1; }, id);

// ---- a life moment tied to the furniture fires live
await G(() => { const g = window.OCS, d = g.deco(); if (!d.own.includes('garland')) d.own.push('garland'); });
await G(() => window.OCS.placeDeco('w1', 'garland', true));
await G(() => window.OCS.setHour(20));
await G((id) => { const g = window.OCS; const a = g.actor(id); a.speedMul = 5; if (a.place !== 'home') g.sim.goTo(a, 'home'); }, id);
let home = false;
for (let i = 0; i < 160 && !home; i++) { await page.waitForTimeout(250); home = (await actor(id)).p === 'home'; }
await G((id) => { window.OCS.actor(id).speedMul = 1; }, id);
check('the character is home with the fairy lights up', home && (await G(() => Object.values(window.OCS.deco().set).includes('garland'))));
// only this moment in the book, and a synchronous loop so nobody walks off between tries
const fired = await G((id) => {
  const g = window.OCS, sim = g.sim;
  const keep = sim.events.all;
  sim.events.all = keep.filter((e) => e.id === 'h:garland_glow');
  let hit = false;
  for (let i = 0; i < 40 && !hit; i++) {
    sim.evAt.set(id, g.clock.now() - 1);
    sim.liveEvents(g.clock.now());
    hit = sim.doc.journal.some((j) => j.ev === 'h:garland_glow');
  }
  sim.events.all = keep;
  return hit;
}, id);
check('h:garland_glow happens at home under the fairy lights', fired);
check('…and is written in the journal with its sound', await G(() => window.OCS.sim.doc.journal.some((j) => j.ev === 'h:garland_glow' && j.sfx && /星星燈串/.test(j.text))));
await G(() => window.OCS.clearDeco('w1'));
const gated = await G((id) => {
  const g = window.OCS, sim = g.sim, ev = sim.events.byId.get('h:garland_glow');
  sim.doc.ev.last[`${id}|h:garland_glow`] = 0;
  return { lights: sim.events.byId.has('h:garland_glow'), ok: ev.when.deco.some((d) => Object.values(g.deco().set).includes(d)) };
}, id);
check('…and cannot happen once the lights are taken down', gated.lights && !gated.ok, JSON.stringify(gated));

// ---- the new achievements are on the board
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
await page.waitForTimeout(400);
await page.click('.nav-btn:has-text("日常")');
await page.locator('.daily-seg button', { hasText: '任務' }).click();
await page.waitForTimeout(500);
const board = await page.locator('.sheet-root').innerText();
check('new achievements are listed (昆蟲觀察家, 夢想小屋, 巨無霸)', /昆蟲觀察家/.test(board) && /夢想小屋/.test(board) && /巨無霸/.test(board));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
for (const [n, p, i] of ok) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
console.log(`${ok.filter((x) => x[1]).length}/${ok.length} passed`);
process.exit(ok.every((x) => x[1]) ? 0 : 1);
