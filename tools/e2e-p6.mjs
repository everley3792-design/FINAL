// P6 end-to-end: relationships in the real app — the live sim drives the
// social engine at high speed, the status sheet shows relationship cards the
// player can shape (nickname, identity, romance), major transitions arrive as
// decisions in 日常, an offline gap is caught up socially, and it all persists.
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

await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.ready);
const ids = await G(() => window.OCS.stage.actors.map((a) => a.rec.id));
check('three companions on the island', ids.length >= 3, ids.join(','));

// live: let the island run fast for a while; relationships should start
await G(() => { const g = window.OCS; g.setHour(9); g.setWeather('clear'); g.setSpeed(48); for (const a of g.stage.actors) g.sim.life(a.rec.id).needs.social = 0.1; });
for (let i = 0; i < 80; i++) {
  await page.waitForTimeout(500);
  const met = await G(() => Object.values(window.OCS.sim.doc.rels).filter((r) => r.met).length);
  if (met >= 2 && i > 20) break;
}
const live = await G(() => Object.values(window.OCS.sim.doc.rels).map((r) => ({ met: !!r.met, fam: r.fam, aff: r.aff })));
check('live sim: characters meet and bonds grow', live.filter((r) => r.met && r.fam > 0).length >= 1, JSON.stringify(live));
check('relationship numbers are finite', live.every((r) => Number.isFinite(r.fam) && Number.isFinite(r.aff)));
await G(() => window.OCS.setSpeed(1));

// shape a relationship from the status sheet
await G(([a, b]) => {
  const g = window.OCS;
  const r = g.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`] ?? (g.sim.editRel(a, b, {}), g.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`]);
  Object.assign(r, { fam: 0.6, aff: 0.65, met: Date.now(), state: 'friend', trust: { [a]: 0.5, [b]: 0.4 }, romance: { [a]: 0.3, [b]: 0.2 } });
  g.statusOf.value = a;
}, ids);
await page.waitForTimeout(600);
check('relationship cards render', (await page.locator('.rel-head').count()) === ids.length - 1);
const head = page.locator('.rel-head').first();
check('card shows the state label', /好友/.test(await head.textContent()), await head.textContent());
await head.click();
await page.waitForTimeout(300);
check('card opens with chemistry', /相性/.test(await page.locator('.rel-body').textContent()));
await page.locator('.rel-body input.text').fill('小糰子');
await page.locator('.rel-body input.text').press('Enter');
await page.locator('.rel-body input.text').blur();
await page.waitForTimeout(200);
check('nickname saved', await G(([a, b]) => window.OCS.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`].nick?.[a] === '小糰子', ids));
await page.locator('.rel-body .pill', { hasText: '青梅竹馬' }).click();
await page.waitForTimeout(200);
check('identity set', await G(([a, b]) => window.OCS.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`].ids?.includes('childhood'), ids));
check('nickname shown on the card', /小糰子/.test(await page.locator('.rel-head').first().textContent()));
await page.screenshot({ path: path.join(out, 'p6-rel.png') });
await page.locator('.rel-body .seg button', { hasText: '只當朋友' }).click();
await page.waitForTimeout(200);
check('"just friends" clears romance', await G(([a, b]) => { const r = window.OCS.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`]; return r.noRomance === true && Object.keys(r.romance ?? {}).length === 0; }, ids));
await page.locator('.rel-body .seg button', { hasText: '順其自然' }).click();
await page.locator('.rel-body .pill', { hasText: '兄弟姊妹' }).click();
await page.waitForTimeout(200);
check('family hides the romance switch', (await page.locator('.rel-body .seg button', { hasText: '只當朋友' }).count()) === 0);
await page.locator('.rel-body .pill', { hasText: '兄弟姊妹' }).click();

// a major transition becomes a decision in 日常
await G(([a, b]) => {
  const g = window.OCS, k = a < b ? `${a}|${b}` : `${b}|${a}`;
  Object.assign(g.sim.doc.rels[k], { state: 'crush', fam: 0.7, aff: 0.8, romance: { [a]: 0.8, [b]: 0.7 }, asked: {} });
  g.sim.doc.proposals.push({ id: 'r_test_confess', kind: 'rel', char: a, other: b, act: 'confess', trait: '', reason: `${g.sim.name(a)}想向${g.sim.name(b)}告白。要讓牠鼓起勇氣嗎？`, at: g.clock.now(), status: 'open' });
  g.statusOf.value = null;
  g.sim.onChange?.();
}, ids);
await page.locator('nav button', { hasText: '日常' }).click();
await page.waitForTimeout(600);
check('relationship decision shows', (await page.locator('.proposal.rel-prop').count()) === 1);
await page.screenshot({ path: path.join(out, 'p6-decide.png') });
await page.locator('.proposal.rel-prop button', { hasText: '讓牠告白' }).click();
await page.waitForTimeout(300);
const st = await G(([a, b]) => window.OCS.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`].state, ids);
check('accepting a mutual confession → dating', st === 'dating', st);
check('journal tells it', /告白|交往/.test(await page.locator('.journal').textContent()));

// romance switch in settings
await page.locator('.daily .btn.wide', { hasText: '設定' }).click();
await page.waitForTimeout(400);
check('romance setting present', (await page.locator('.field', { hasText: '戀愛關係' }).count()) === 1);
await page.locator('.field', { hasText: '戀愛關係' }).locator('button', { hasText: '只當朋友' }).click();
check('romance setting reaches the sim', await G(() => window.OCS.sim.romanceOn() === false));
await page.locator('.field', { hasText: '戀愛關係' }).locator('button', { hasText: '開' }).click();
await G(() => window.OCS.back?.());

// offline: a 30-hour gap is caught up with social life, not just needs
const before = await G(() => window.OCS.sim.doc.journal.length);
await G(() => { const g = window.OCS; g.sim.catchUp(30); g.sim.onChange?.(); });
const after = await G(() => ({ n: window.OCS.sim.doc.journal.length, away: window.OCS.sim.doc.journal.filter((j) => j.note?.includes('你不在的時候')).length }));
check('offline catch-up writes "while you were away"', after.away >= 1 && after.n > before, JSON.stringify(after));
check('state stays finite after catch-up', await G(() => !/NaN|Infinity/.test(JSON.stringify(window.OCS.sim.doc))));

// persistence
await G(async () => { const g = window.OCS; g.stage.actors.forEach((a) => a.persist()); await g.store.write(g.doc); });
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
const kept = await G(([a, b]) => { const r = window.OCS.sim.doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`]; return { nick: r?.nick?.[a], ids: r?.ids, state: r?.state }; }, ids);
check('relationship persists across reload', kept.nick === '小糰子' && kept.ids?.includes('childhood'), JSON.stringify(kept));

for (const [n, p, info] of ok) console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${info ? '  (' + info + ')' : ''}`);
console.log('errors:', JSON.stringify(errors));
await browser.close();
process.exit(ok.every((x) => x[1]) && !errors.length ? 0 : 1);
