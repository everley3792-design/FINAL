// V5 acceptance: weather you can see (puddles fill, snow settles, a storm
// flashes), the town places furnished front to back with lamps lit at dusk,
// the portrait overview framing, and the reworked status sheet and journal.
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
const waitFor = async (fn, ms, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await G(fn, arg)) return true; await page.waitForTimeout(250); } return false; };

await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.ready);
await G(() => { const g = window.OCS; g.setHour(13); g.setWeather('clear'); g.setPaused(true); g.stage.setCamMode('overview'); });
await page.waitForTimeout(600);

// ---- weather on the ground
await G(() => window.OCS.setWeather('rain'));
check('rain: puddles fill within ~10 s of play', await waitFor(() => window.OCS.stage.wfx.wet > 0.9, 25000));
check('…the island has its weather layer, showing', await G(() => { const l = window.OCS.stage.planes.out.root.getChildByLabel('weather'); return !!l && l.visible; }));
await page.screenshot({ path: path.join(out, 'v5-rain.png') });
await G(() => window.OCS.setWeather('clear'));
await page.waitForTimeout(3000);
check('…and dry slowly, not at once', await G(() => window.OCS.stage.wfx.wet > 0.8 && window.OCS.stage.wfx.wet < 1));
await G(() => window.OCS.setWeather('storm'));
check('a storm lights the sky now and then', await waitFor(() => window.OCS.stage.wfx.flashing, 9000));
await G(() => window.OCS.setWeather('snow'));
check('snow settles into a cover', await waitFor(() => window.OCS.stage.wfx.cover > 0.9, 30000));
await page.screenshot({ path: path.join(out, 'v5-snow.png') });
await G(() => { window.OCS.setWeather('fog'); });
check('fog rolls in', await waitFor(() => window.OCS.stage.wfx.fog > 0.9, 9000));
await G(() => { window.OCS.setWeather('clear'); window.OCS.stage.wfx.settle('clear'); });

// ---- the town places, furnished
const counts = {};
for (const p of ['plaza', 'street', 'beach', 'forest', 'cafe', 'library']) {
  await G((p) => window.OCS.stage.setView(p), p);
  await waitFor((p) => window.OCS.stage.viewPlace === p, 8000, p);
  await page.waitForTimeout(400);
  counts[p] = await G((p) => window.OCS.stage.planes[p].items.length, p);
}
check('every town place has plenty to look at', Object.entries(counts).every(([p, n]) => n >= (p === 'cafe' || p === 'library' ? 14 : 18)), JSON.stringify(counts));
await G(() => window.OCS.stage.setView('plaza'));
await waitFor(() => window.OCS.stage.viewPlace === 'plaza', 8000);
await page.waitForTimeout(600);
const cam = await G(() => ({ ...window.OCS.stage.cam }));
check('portrait overview comes in closer on the town places', Math.abs(cam.tz - 0.8) < 0.01, JSON.stringify({ z: cam.tz, y: cam.ty }));
check('…and the far art reaches into the sky (tiles above y 800)', await G(() => window.OCS.stage.planes.plaza.town.far.children.some((s) => s.y < 800)));
check('things move on their own (the fountain sprays)', await G(() => window.OCS.stage.planes.plaza.items.filter((i) => i.anim).length >= 3));
await G(() => window.OCS.setHour(21.5));
check('lamps and shop windows light up at dusk', await waitFor(() => { const lc = window.OCS.stage.lightsOf.plaza; return !!lc && lc.visible && lc.children.filter((g) => g.alpha > 0.5).length >= 2; }, 5000));
await page.screenshot({ path: path.join(out, 'v5-plaza-night.png') });
await G(() => window.OCS.stage.setView('street'));
await waitFor(() => window.OCS.stage.viewPlace === 'street', 8000);
await page.waitForTimeout(800);
check('…the street\'s shop windows too', await G(() => window.OCS.stage.lightsOf.street.children.filter((g) => g.alpha > 0.5).length >= 7));
check('…and only the place you look at shows its lights', await G(() => !window.OCS.stage.lightsOf.plaza.visible));
await page.screenshot({ path: path.join(out, 'v5-street-night.png') });
await G(() => { window.OCS.setHour(13); window.OCS.stage.setView('out'); });
await waitFor(() => window.OCS.stage.viewPlace === 'out', 8000);

// ---- the status sheet: a card, then tabs
await G(() => { const g = window.OCS; g.setPaused(false); g.setSpeed(256); });
await page.waitForTimeout(5000);
await G(() => { const g = window.OCS; g.setSpeed(1); g.statusOf.value = g.roster.value[0].id; });
await page.waitForSelector('.st-hero');
check('status: a card with name, mood and what they are doing', await page.locator('.st-hero .st-now').count() === 1 && await page.locator('.st-hero .st-emo').count() === 1);
check('…four tabs', await page.locator('.st-tabs button').count() === 4);
check('…the first shows needs and wants', await page.locator('.need').count() === 8);
await G(() => { const g = window.OCS, id = g.roster.value[0].id; g.sim.life(id).needs.hunger = 0.05; g.lifeVer.value++; });
check('…and follows the sim live (a need that drops turns to a warning)', await waitFor(() => document.querySelectorAll('.need.low').length >= 1, 3000));
await page.locator('.st-tabs button', { hasText: '個性' }).click();
check('…個性 shows traits and dimensions', await page.locator('.dims .dim').count() >= 3);
await page.locator('.st-tabs button', { hasText: '關係' }).click();
check('…關係 lists the others', await page.locator('.rel-head').count() >= 1);
await page.locator('.st-tabs button', { hasText: '能力' }).click();
check('…能力 shows the skills', await page.locator('.skills .skill').count() === 7);
await page.screenshot({ path: path.join(out, 'v5-status.png') });
await G(() => { window.OCS.statusOf.value = null; });
await page.waitForTimeout(400);
await page.click('.nav-btn:has-text("日常")');
await page.waitForSelector('.journal li');
check('journal: divided into parts of the day', await page.locator('.journal li.part').count() >= 1);
check('…each line shows who was there', await page.locator('.journal .j-who').count() >= 1);
await page.screenshot({ path: path.join(out, 'v5-journal.png') });

check('no page errors', errors.length === 0, errors.join(' | '));
const bad = ok.filter((r) => !r[1]);
for (const [n, pass, info] of ok) console.log(`${pass ? 'PASS' : 'FAIL'} ${n}${info ? ` — ${info}` : ''}`);
console.log(`\n${ok.length - bad.length}/${ok.length} passed`);
await browser.close();
process.exit(bad.length ? 1 : 0);
