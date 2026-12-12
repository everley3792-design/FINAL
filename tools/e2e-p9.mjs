// P9 end-to-end: the economy in the real app. Shop (buy, refusal with a reason),
// selling, the quest board (claim once — never twice, also after a reload),
// the quick bag (tap-to-give and drag-onto-a-character), the workshop stall,
// jobs and skills in the status sheet, the photo album and a festival day.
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
await G(() => { const g = window.OCS; g.setHour(11); g.setWeather('clear'); });
const ids = await G(() => window.OCS.stage.actors.map((a) => a.rec.id));

// ---- shop: buy, the coin chip follows, a refusal says why
await page.click('.nav-btn:has-text("世界")');
await page.click('.daily-seg button:has-text("商店")');
await page.waitForSelector('.goods .good');
const c0 = await G(() => window.OCS.coins.value);
await page.locator('.good', { hasText: '小魚乾' }).locator('button').click();
const c1 = await G(() => window.OCS.coins.value);
check('buying takes the price and the chip shows the new balance', c1 < c0 && (await page.locator('.pal-chip .coin').innerText()).includes(String(c1)), `${c0}→${c1}`);
check('the bag holds what was bought', await G(() => window.OCS.sim.doc.stuff.bag.fishsnack === 1));
await page.locator('.good', { hasText: '音樂盒' }).locator('button').click();
const warn = await page.locator('.toast.warn').innerText().catch(() => '');
check('a purchase that can not be paid shows the reason', /金幣不夠（還差 \d+）/.test(warn), warn);
check('…and changes nothing', (await G(() => window.OCS.coins.value)) === c1);
await page.screenshot({ path: path.join(out, 'p9-shop.png') });

// ---- sell
await G(() => { const g = window.OCS; const s = g.sim.doc.stuff; s.bag.sardine = 3; s.dex.sardine = { t: Date.now(), by: 'x', n: 3 }; g.lifeVer.value++; });
await page.click('.shop .seg button:has-text("賣出")');
await page.locator('.good', { hasText: '沙丁魚' }).locator('button', { hasText: '全賣' }).click();
check('selling pays and empties the stack', await G(() => !window.OCS.sim.doc.stuff.bag.sardine && window.OCS.coins.value > 0));

// ---- workshop stall: list one thing, it sells later and pays exactly once
await G(() => { const g = window.OCS; const s = g.sim.doc.stuff; s.bag.conch = 1; s.dex.conch = { t: Date.now(), by: 'x', n: 1 }; g.lifeVer.value++; });
await page.click('.shop .seg button:has-text("工坊")');
await page.selectOption('.stall-new select', 'conch');
await page.fill('.stall-new input', '1');
await page.click('.stall-new button:has-text("上架")');
check('listing puts it on the stall and out of the bag', await G(() => window.OCS.sim.doc.stall.list.length === 1 && !window.OCS.sim.doc.stuff.bag.conch));
const cS = await G(() => window.OCS.coins.value);
await G(() => { const g = window.OCS; g.sim.doc.stall.at = g.clock.now() - 48 * 3600e3; });
await page.waitForFunction(() => window.OCS.sim.doc.stall.list.length === 0, null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(1500);
check('the stall sells it and pays once', (await G(() => window.OCS.coins.value)) === cS + 1, `${cS}→${await G(() => window.OCS.coins.value)}`);
await page.click('.sheet .sheet-close, .sheet button[aria-label="關閉"]').catch(() => G(() => window.OCS.back()));
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));

// ---- quests: finish one, claim it, the second tap can't pay, a reload can't either
const key = await G(() => {
  const g = window.OCS; const b = g.quests(); const q = b.daily[0];
  const t = g.sim.doc.tally; t.d[q.def.metric] = q.def.n; t.w[q.def.metric] = q.def.n; t.all[q.def.metric] = (t.all[q.def.metric] ?? 0) + q.def.n;
  g.refreshQuests(); g.lifeVer.value++;
  return q.key;
});
await page.waitForTimeout(1200);
check('a finished quest puts a badge on 日常', await page.locator('.nav-btn:has-text("日常") .badge').count() === 1);
await page.click('.nav-btn:has-text("日常")');
await page.click('.daily-seg button:has-text("任務")');
await page.waitForSelector('.quest');
await page.screenshot({ path: path.join(out, 'p9-quests.png') });
const qc0 = await G(() => window.OCS.coins.value);
await page.locator('.quest.done').first().locator('button:has-text("領取")').click();
const qc1 = await G(() => window.OCS.coins.value);
check('claiming pays the reward once', qc1 > qc0, `${qc0}→${qc1}`);
check('the claimed quest shows 已領取', await page.locator('.quest.claimed .q-tag', { hasText: '已領取' }).count() >= 1);
const dup = await G((k) => window.OCS.claim(k), key);
check('claiming again is refused', dup === false && (await G(() => window.OCS.coins.value)) === qc1);
await G(() => window.OCS.flushNow());
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
const again = await G((k) => window.OCS.claim(k), key);
check('after a reload the same quest still can not pay twice', again === false && (await G(() => window.OCS.coins.value)) === qc1, `${qc1} vs ${await G(() => window.OCS.coins.value)}`);

// ---- quick bag: tap a thing, pick who → gift; drag a thing onto a character → gift
await G(() => { const g = window.OCS; g.setHour(11); const s = g.sim.doc.stuff; s.bag.cake = 2; g.lifeVer.value++; for (const a of g.stage.actors) { g.sim.held.add(a.rec.id); a.plan([]); } });
await page.click('.bag-btn');
await page.waitForSelector('.bag-cell');
await page.screenshot({ path: path.join(out, 'p9-bag.png') });
await page.locator('.bag-cell[aria-label^="草莓小蛋糕"]').click();
await page.locator('.give-chip').first().click();
const g1 = await G(() => ({ n: window.OCS.sim.doc.stuff.bag.cake ?? 0, found: Object.values(window.OCS.sim.doc.chars).some((c) => c.likesFound?.cake !== undefined) }));
check('tap-to-give hands it over and records the reaction', g1.n === 1 && g1.found, JSON.stringify(g1));
// drag the last cake onto a visible character
const target = await G((id) => {
  const g = window.OCS; const a = g.stage.actors.find((x) => x.rec.id === id);
  g.stage.setView(a.place); g.stage.setCamMode('follow', id);
  return id;
}, ids[1]);
await page.waitForTimeout(900);
const pt = await G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id); const p = g.stage.toScreen(a.x, a.y - 40); return { ...p, under: g.stage.pickActor(p.x, p.y)?.rec.id }; }, target);
const cell = await page.locator('.bag-cell[aria-label^="草莓小蛋糕"]').boundingBox();
await page.mouse.move(cell.x + cell.width / 2, cell.y + cell.height / 2);
await page.mouse.down();
await page.mouse.move(cell.x - 40, cell.y - 40, { steps: 4 });
await page.mouse.move(pt.x, pt.y, { steps: 10 });
await page.screenshot({ path: path.join(out, 'p9-drag.png') });
await page.mouse.up();
// whoever is in front at the drop point receives it (someone may be standing in front of the one aimed at)
const g2 = await G((id) => ({ n: window.OCS.sim.doc.stuff.bag.cake ?? 0, t: window.OCS.sim.doc.chars[id]?.likesFound?.cake }), pt.under ?? target);
check('dragging a thing onto a character gives it to them', g2.n === 0 && g2.t !== undefined, JSON.stringify(g2));
await G(() => { for (const a of window.OCS.stage.actors) window.OCS.sim.held.delete(a.rec.id); });

// ---- a wish comes true through the bag
const wish = await G((id) => {
  const g = window.OCS, c = g.sim.doc.chars[id];
  c.wish = { item: 'bouquet', since: g.day(), n: 1 };
  g.sim.doc.stuff.bag.bouquet = 1;
  const before = g.coins.value;
  g.give(id, 'bouquet');
  return { paid: g.coins.value - before, left: !!c.wish, rc: g.doc.ledger.receipts.filter((r) => r === `wish:${id}:1`).length };
}, ids[0]);
check('giving a wished-for thing makes the wish come true (+reward, once)', wish.paid > 0 && !wish.left && wish.rc === 1, JSON.stringify(wish));

// ---- status sheet: skills + job
await G((id) => { window.OCS.statusOf.value = id; }, ids[0]);
await page.locator('.st-tabs button', { hasText: '能力' }).click();
await page.waitForSelector('.skills .skill');
check('the status sheet shows all seven skills', (await page.locator('.skills .skill').count()) === 7);
await page.locator('.status button:has-text("找工作")').click();
await page.locator('.jobs button', { hasText: '咖啡館店員' }).click();
check('a job can be taken from the status sheet', await G((id) => window.OCS.sim.doc.chars[id].job === 'barista', ids[0]));
await page.screenshot({ path: path.join(out, 'p9-status.png') });
// a shift on a working day pays the wage once
const wage = await G((id) => {
  const g = window.OCS; const before = g.coins.value;
  g.payWage(id, 'barista', g.day(), g.clock.now());
  g.payWage(id, 'barista', g.day(), g.clock.now());
  return g.coins.value - before;
}, ids[0]);
check('a day of work pays once, never twice', wage >= 90 && wage < 180, `+${wage}`);
await G(() => { window.OCS.statusOf.value = null; });

// ---- photos: the camera button stores a picture and an album entry; the album shows it
await page.click('.round-btn[aria-label="拍照"]');
await page.waitForFunction(() => (window.OCS.sim.doc.album?.length ?? 0) >= 1, null, { timeout: 8000 }).catch(() => {});
const ph = await G(async () => { const g = window.OCS; const p = g.sim.doc.album?.[0]; const b = p && await g.photoBlob(p.id); return { n: g.sim.doc.album?.length ?? 0, size: b?.size ?? 0, type: b?.type }; });
check('the camera button takes a photo into the album (JPEG in the asset store)', ph.n === 1 && ph.size > 5000 && ph.type === 'image/jpeg', JSON.stringify(ph));
await page.click('.nav-btn:has-text("日常")');
await page.click('.daily-seg button:has-text("相簿")');
await page.waitForSelector('.ph-thumb img');
await page.click('.ph-thumb');
await page.waitForSelector('.ph-view img');
await page.fill('.ph-meta input', '第一張照片');
await page.locator('.ph-meta input').blur();
await page.click('.ph-meta button:has-text("加入最愛")');
const meta = await G(() => window.OCS.sim.doc.album[0]);
check('a photo can be captioned and marked favourite', meta.cap === '第一張照片' && meta.fav === true, JSON.stringify({ cap: meta.cap, fav: meta.fav }));
await page.screenshot({ path: path.join(out, 'p9-photo.png') });
await G(() => window.OCS.back());
await page.waitForTimeout(600); // past the sheet's close animation: a closing sheet is still in the DOM
check('the back button closes the photo, not the album behind it', (await page.locator('.ph-view').count()) === 0 && (await page.locator('.ph-grid').count()) === 1);
await page.click('.ph-thumb');
await page.waitForSelector('.ph-view img');
await page.click('.ph-meta button:has-text("刪除")');
check('deleting asks first', (await G(() => window.OCS.sim.doc.album.length)) === 1 && await page.locator('button:has-text("確定刪除？")').count() === 1);
await page.click('button:has-text("確定刪除？")');
await page.waitForTimeout(300);
const gone = await G(async () => { const g = window.OCS; return { n: g.sim.doc.album.length, blob: !!(await g.photoBlob(window.__lastPh ?? '')) }; });
check('…and then removes the photo', gone.n === 0, JSON.stringify(gone));
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));

// ---- a festival night: the plaza is dressed, fireworks go up, everyone gathers, the board offers the festival quest
await G(() => { const g = window.OCS; const d = g.clock.date(); d.setMonth(6, 20); d.setHours(20, 10, 0, 0); g.clock.s.anchorGame = d.getTime(); g.clock.s.anchorReal = Date.now(); g.setWeather('clear'); g.touchClock?.(); });
await page.waitForTimeout(1500);
const fest = await G(() => { const g = window.OCS; return { f: g.festival()?.id, deco: g.stage.festival?.id, quest: g.quests().fest.map((q) => q.def.id) }; });
check('on 7/20 it is 夏日祭: the stage dresses for it and the festival quest is on the board', fest.f === 'summer' && fest.deco === 'summer' && fest.quest.includes('summer'), JSON.stringify(fest));
await G(() => { const g = window.OCS; g.stage.setCamMode('free'); g.stage.setView('plaza'); });
await page.waitForTimeout(3500);
const sparks = await G(() => window.OCS.stage.sparks);
check('fireworks burst in the night sky', sparks > 0, `sparks=${sparks}`);
await page.screenshot({ path: path.join(out, 'p9-festival.png') });
// going (the sim has started them on it, or it's what they want next) — once there, repetition makes them mingle instead
// the clock jumped from late morning: they first finish what they were doing (a picnic, the garden), so look for a few seconds
let gath = [];
for (let i = 0; i < 20; i++) {
  gath = await G(() => { const g = window.OCS; return g.stage.actors.map((a) => { const id = a.rec.id; return g.sim.doc.chars[id]?.act?.id === 'fest_gather' || (g.sim.recent.get(id) ?? []).includes('fest_gather') || g.sim.choices(id).slice(0, 3).some((c) => c.act.id === 'fest_gather'); }); });
  if (gath.filter(Boolean).length > gath.length / 2) break;
  await page.waitForTimeout(500);
}
check('the evening gathering is what most of them want to do', gath.filter(Boolean).length > gath.length / 2, JSON.stringify(gath));
const attended = await G(() => Object.keys(window.OCS.sim.doc.tally.seen).filter((k) => k.startsWith('fest:')));
check('being there on the day counts as attending', attended.includes('fest:summer'), attended.join(','));

console.log(ok.map(([n, p, i]) => `${p ? 'PASS' : 'FAIL'}  ${n}${i ? `  (${i})` : ''}`).join('\n'));
console.log(errors.length ? 'PAGE ERRORS:\n' + errors.join('\n') : 'no page errors');
await browser.close();
if (ok.some(([, p]) => !p) || errors.length) process.exit(1);
