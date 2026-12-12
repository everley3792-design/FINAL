// V2 end-to-end: home decoration in the real app. Buy furniture in the shop's
// 家具 tab (it goes straight into the room), a refusal says why and changes
// nothing, rearrange live in the 佈置 dock, a character uses the new piece,
// and everything survives a reload.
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
await G(() => { const g = window.OCS; g.setHour(14); g.setWeather('clear'); g.doc.ledger.coins = 3000; g.coins.value = 3000; });

// ---- the shop's 家具 tab: buy, it goes straight into the room
await page.click('.nav-btn:has-text("世界")');
await page.click('.daily-seg button:has-text("商店")');
await page.click('.shop .seg button:has-text("家具")');
await page.waitForSelector('.furn-shop .deco-row');
check('the furniture tab lists pieces with thumbnails', (await page.locator('.furn-shop .deco-row img.d-th').count()) >= 5);
await page.locator('.d-tabs button', { hasText: /^家具$/ }).click();
await page.locator('.deco-row', { hasText: '扶手沙發' }).locator('button').click();
await page.waitForTimeout(300);
const s1 = await G(() => { const g = window.OCS; const d = g.deco(); return { coins: g.coins.value, own: d.own.includes('armchair'), slot: Object.entries(d.set).find(([, v]) => v === 'armchair')?.[0] ?? null }; });
check('buying takes the price', s1.coins === 3000 - 320, String(s1.coins));
check('…owns the piece and puts it in an empty spot', s1.own && s1.slot === 'f0', JSON.stringify(s1));
check('…and the row now says it stands in the house', (await page.locator('.deco-row', { hasText: '扶手沙發' }).locator('.q-tag').innerText()) === '擺著');
await page.waitForFunction(() => window.OCS.stage && (window.OCS.sim && true), null);
await page.waitForTimeout(800);
check('the room is redrawn with it (its use spot is laid out)', await G(() => window.OCS.sim.world().deco.has('armchair')));
await page.screenshot({ path: path.join(out, 'v2-shop.png') });

// ---- a refusal says why and changes nothing
await G(() => { const g = window.OCS; g.doc.ledger.coins = 10; g.coins.value = 10; g.lifeVer.value++; });
await page.locator('.d-tabs button', { hasText: /^家具$/ }).click();
await page.locator('.deco-row', { hasText: '直立鋼琴' }).locator('button').click();
const warn = await page.locator('.toast.warn').innerText().catch(() => '');
check('a purchase that can not be paid says why', /金幣不夠/.test(warn), warn);
check('…and changes nothing', await G(() => window.OCS.coins.value === 10 && !window.OCS.deco().own.includes('piano')));
await G(() => { const g = window.OCS; g.doc.ledger.coins = 3000; g.coins.value = 3000; g.buyDeco('wp_night'); g.buyDeco('easel'); });
check('a finish goes straight onto the walls', await G(() => window.OCS.deco().set.wallpaper === 'wp_night'));

// ---- the 佈置 dock: live rearranging inside the house
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
await page.waitForTimeout(400);
// a follow camera may have gone to town after someone: the door button then reads 回小島 — come back first
const door = page.locator('.cam-bar button[aria-label="進屋看看"], .cam-bar button[aria-label="回小島"], .cam-bar button[aria-label="回到戶外"]');
if ((await door.getAttribute('aria-label')) !== '進屋看看') { await door.click(); await page.waitForTimeout(600); }
await page.click('.cam-bar button[aria-label="進屋看看"]');
await page.waitForTimeout(800);
await page.click('.cam-bar button[aria-label="佈置小屋"]');
await page.waitForSelector('.decor-dock');
check('the dock opens with the home score', (await page.locator('.dd-score').innerText()).includes('舒適'));
check('…and the room stays in view above it', await G(() => window.OCS.view.value.place === 'home' && window.OCS.stage.inset > 150), String(await G(() => window.OCS.stage.inset)));
await page.locator('.dd-slot', { hasText: '角落・二' }).click();
await page.locator('.dd-item', { hasText: '畫架' }).click();
await page.waitForTimeout(300);
check('tapping a piece puts it in the chosen spot', await G(() => window.OCS.deco().set.f1 === 'easel'));
await page.locator('.dd-slot', { hasText: '角落・一' }).click();
await page.locator('.dd-item', { hasText: '畫架' }).click();
await page.waitForTimeout(300);
const moved = await G(() => window.OCS.deco().set);
check('putting it somewhere else moves it (no copies)', moved.f0 === 'easel' && !moved.f1 && !Object.values(moved).includes('armchair'), JSON.stringify(moved));
await page.locator('.dd-slot', { hasText: '角落・二' }).click();
await page.locator('.dd-item', { hasText: '扶手沙發' }).click();
await page.locator('.dd-slot', { hasText: '壁紙' }).click();
await page.locator('.dd-item', { hasText: '原本的樣子' }).click();
await page.waitForTimeout(300);
check('「原本的樣子」 takes the wallpaper back off (still owned)', await G(() => !window.OCS.deco().set.wallpaper && window.OCS.deco().own.includes('wp_night')));
await page.locator('.dd-item', { hasText: '夜空星星壁紙' }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(out, 'v2-dock.png') });
const journal = await G(() => window.OCS.sim.doc.journal.slice(-6).map((e) => e.text).join(' / '));
check('housemates have opinions about the new things', /沙發|畫架|壁紙/.test(journal), journal.slice(0, 120));
const easel = await G(() => window.OCS.sim.doc.journal.filter((e) => e.text.includes('畫架')).map((e) => e.text));
check('…once per piece: moving it around does not start the chatter again', easel.length >= 1 && new Set(easel).size === easel.length && easel.length <= 3, easel.join(' / ').slice(0, 120));
await page.click('.decor-dock button:has-text("完成")');
await page.waitForTimeout(300);
check('完成 closes the dock and brings back the HUD', (await page.locator('.decor-dock').count()) === 0 && (await page.locator('.bottom-nav').count()) === 1);

// ---- a character uses the piece
const who = await G(() => window.OCS.stage.actors[0].rec.id);
await G((id) => { const g = window.OCS; g.setSpeed(1); const c = g.sim.life(id); c.needs.comfort = 0.1; c.needs.energy = 0.5; }, who);
const offered = await G((id) => window.OCS.sim.choices(id).map((c) => c.act?.id ?? c.id), who);
check('the armchair is on the character\'s menu', offered.includes('deco_armchair'), offered.join(','));
await G((id) => window.OCS.doAction(id, 'deco_armchair'), who);
const used = await page.waitForFunction((id) => { const g = window.OCS; const c = g.sim.life(id); const a = g.actor(id); return c.act?.id === 'deco_armchair' && c.act.phase === 'do' && a.place === 'home'; }, who, { timeout: 40000 }).then(() => true).catch(() => false);
const where = await G((id) => { const a = window.OCS.actor(id); const s = window.OCS.sim.life(id).act; return `${a.place} ${Math.round(a.x)},${Math.round(a.y)} ${s?.id}/${s?.phase} spot ${s?.spot}`; }, who);
check('…walks home and settles into it', used, where);
await page.screenshot({ path: path.join(out, 'v2-use.png') });

// ---- persists across a reload
await G(() => window.OCS.flushNow());
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
await page.waitForTimeout(800);
const after = await G(() => ({ set: window.OCS.deco().set, own: window.OCS.deco().own.length, usable: [...window.OCS.sim.world().deco] }));
check('after a reload the room is as it was left', after.set.f0 === 'easel' && after.set.f1 === 'armchair' && after.set.wallpaper === 'wp_night', JSON.stringify(after.set));
check('…and the pieces are usable straight away', after.usable.includes('armchair') && after.usable.includes('easel'), after.usable.join(','));

// ---- back button closes the dock
await G(() => window.OCS.goInside(false));
await page.waitForTimeout(500);
await page.click('.cam-bar button[aria-label="佈置小屋"]');
await page.waitForSelector('.decor-dock');
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
await page.waitForTimeout(300);
check('the back button closes the dock', (await page.locator('.decor-dock').count()) === 0);

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const [n, pass, info] of ok) console.log(`${pass ? 'PASS' : 'FAIL'}  ${n}${info ? `  (${info})` : ''}`);
console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
process.exit(ok.every(([, p]) => p) ? 0 : 1);
