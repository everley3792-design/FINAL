// P7 end-to-end: events in the real app — the live sim gives characters little
// moments (with comment and sound), the journal shows them, a line can be
// marked 名場面 and it persists, the memory timeline replays and filters, and
// player events can be added in one line or imported as JSON (a bad import
// changes nothing).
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
const ok = [];
const check = (name, cond, info = '') => ok.push([name, !!cond, info]);
const G = (fn, arg) => page.evaluate(fn, arg);
const nudge = () => G(() => { const g = window.OCS; for (const a of g.stage.actors) g.sim.evAt.set(a.rec.id, 0); });

await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.ready);
const ids = await G(() => window.OCS.stage.actors.map((a) => a.rec.id));
check('the event book is loaded', (await G(() => window.OCS.sim.events.all.length)) >= 280);

// live: wake everyone, bring them out together, and let moments happen
await G(() => {
  const g = window.OCS; g.setHour(10); g.setWeather('clear'); g.setSpeed(8);
  g.stage.actors.forEach((a, i) => { if (a.place !== 'out') a.crossDoor?.('out'); a.hidden = false; a.wake?.(); a.x = 820 + i * 120; a.y = 1180; });
});
let evs = 0;
for (let i = 0; i < 60 && evs < 3; i++) {
  await nudge();
  await page.waitForTimeout(400);
  evs = await G(() => window.OCS.sim.doc.journal.filter((j) => j.ev && j.cmt).length);
}
check('live events happen and are written with a comment', evs >= 1, `events=${evs}`);
const kinds = await G(() => [...new Set(window.OCS.sim.doc.journal.filter((j) => j.ev).map((j) => j.ev.split(':')[0]))]);
check('no placeholders leak into the journal', await G(() => !window.OCS.sim.doc.journal.some((j) => /\{[a-z]+\}/.test(j.text + (j.cmt ?? '')))), kinds.join(','));
await G(() => window.OCS.setSpeed(1));

// 日常: comment line and 名場面
await page.locator('nav button', { hasText: '日常' }).click();
await page.waitForTimeout(500);
check('journal shows the short comment', (await page.locator('.journal .cmt').count()) >= 1);
await page.locator('.journal .fav-btn').first().click();
await page.waitForTimeout(200);
const favT = await G(() => window.OCS.sim.doc.journal.find((j) => j.fav)?.t);
check('a line can be marked 名場面', !!favT);
await page.screenshot({ path: path.join(out, 'p7-journal.png') });

// 回憶: timeline replay
await page.locator('.daily-seg button', { hasText: '回憶' }).click();
await page.waitForTimeout(300);
check('timeline lists the journal', (await page.locator('.timeline .journal li:not(.day)').count()) >= 1);
await page.locator('.timeline .pill', { hasText: '1024×' }).click();
await page.locator('.timeline button', { hasText: '回放' }).click();
await page.waitForTimeout(150);
const early = await page.locator('.timeline .journal li:not(.day)').count();
await page.waitForTimeout(2500);
const later = await page.locator('.timeline .journal li:not(.day)').count();
check('replay reveals lines over time', later >= early && later >= 1, `${early}→${later}`);
const name0 = await G((id) => window.OCS.sim.name(id), ids[0]);
await page.locator('.timeline .pill', { hasText: name0 }).click();
await page.locator('.timeline button', { hasText: '全部顯示' }).click();
await page.waitForTimeout(300);
const filtered = await G((id) => window.OCS.sim.doc.journal.filter((j) => j.who.includes(id)).length, ids[0]);
check('filter by character', (await page.locator('.timeline .journal li:not(.day)').count()) <= Math.max(filtered, 1));
await page.locator('.timeline .pill', { hasText: '名場面' }).click();
await page.locator('.timeline .pill', { hasText: '大家' }).click();
await page.waitForTimeout(300);
check('名場面 filter keeps the marked line', (await page.locator('.timeline .journal li.fav').count()) >= 1);
await page.screenshot({ path: path.join(out, 'p7-timeline.png') });

// 自訂事件: one-line mode
await page.locator('.daily-seg button', { hasText: '自訂事件' }).click();
await page.waitForTimeout(300);
await page.locator('.ev-text').fill('在窗邊數雨滴，數到一半睡著了');
await page.locator('.ev-sfx').fill('滴答');
await page.locator('.ev-row select').selectOption(ids[0]);
await page.locator('.ev-editor .seg button', { hasText: '頻繁' }).click();
check('preview uses the character name', (await page.locator('.ev-preview').textContent()).includes(name0));
await page.locator('.ev-editor button', { hasText: '加入' }).click();
await page.waitForTimeout(200);
const c1 = await G(() => ({ n: window.OCS.sim.doc.custom?.length, inBook: !!window.OCS.sim.events.byId.get('u:1'), who: window.OCS.sim.doc.custom?.[0]?.when?.who }));
check('one-line event added and live in the book', c1.n === 1 && c1.inBook && c1.who === ids[0], JSON.stringify(c1));

// advanced: a bad import changes nothing
const before = await G(() => JSON.stringify(window.OCS.sim.doc.custom));
await page.locator('.ev-json').fill(JSON.stringify([{ id: 'u:1', category: 'daily', cast: 1, weight: 1, cooldown: 1, text: '{a}重複', sfx: '叮', note: '重複的 id' }, { id: 'u:bad', category: 'daily', cast: 1, weight: 1, cooldown: 1, text: '{a}和{b}', sfx: '叮', note: '少了 cast 2' }]));
await page.locator('.ev-editor button', { hasText: '匯入' }).click();
await page.waitForTimeout(200);
check('bad import shows the problems', (await page.locator('.ev-problems li').count()) >= 2);
check('bad import leaves the save untouched', (await G(() => JSON.stringify(window.OCS.sim.doc.custom))) === before);
await page.screenshot({ path: path.join(out, 'p7-import-error.png') });

// a good import, then it actually happens on the island
await page.locator('.ev-json').fill(JSON.stringify({ events: [{ id: 'u:wave', category: 'daily', cast: 1, weight: 20, cooldown: 0, text: '{a}對著海浪揮手，好像在跟誰打招呼。', sfx: '嘩——', note: '海浪也揮了回來', when: { who: ids[1] } }] }));
await page.locator('.ev-editor button', { hasText: '匯入' }).click();
await page.waitForTimeout(200);
check('good import is added', (await G(() => window.OCS.sim.doc.custom?.length)) === 2);
await page.locator('.ev-editor button', { hasText: '匯出' }).click();
check('export writes the pack', /ocs-events[\s\S]*u:wave/.test(await page.locator('.ev-json').inputValue()));
await page.screenshot({ path: path.join(out, 'p7-editor.png') });
await G(() => { window.OCS.sim.doc.ev.last = {}; });
let got = false;
for (let i = 0; i < 50 && !got; i++) {
  await nudge();
  await page.waitForTimeout(300);
  got = await G(() => window.OCS.sim.doc.journal.some((j) => j.ev === 'u:wave'));
}
check('an imported event happens to its character', got);

// offline: events while away carry the note
const away0 = await G(() => window.OCS.sim.doc.journal.filter((j) => j.ev && j.note?.includes('你不在的時候')).length);
await G(() => { const g = window.OCS; g.sim.catchUp(24); g.sim.onChange?.(); });
const away1 = await G(() => window.OCS.sim.doc.journal.filter((j) => j.ev && j.note?.includes('你不在的時候')).length);
check('events happen while you are away', away1 > away0, `${away0}→${away1}`);

// persistence
await G(async () => { const g = window.OCS; g.stage.actors.forEach((a) => a.persist()); await g.store.write(g.doc); });
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
const kept = await G((t) => ({ fav: window.OCS.sim.doc.journal.find((j) => j.t === t)?.fav, custom: window.OCS.sim.doc.custom?.map((e) => e.id), book: !!window.OCS.sim.events.byId.get('u:wave') }), favT);
check('名場面 and custom events persist across reload', kept.fav === true && kept.custom?.length === 2 && kept.book, JSON.stringify(kept));

await browser.close();
let fail = 0;
for (const [n, p, info] of ok) { console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${info ? `  (${info})` : ''}`); if (!p) fail++; }
console.log('errors', JSON.stringify(errors));
console.log(`${ok.length - fail}/${ok.length} PASS`);
process.exit(fail || errors.length ? 1 : 0);
