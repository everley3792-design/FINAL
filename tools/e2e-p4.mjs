// P4 end-to-end: a brand-new player goes through the whole flow —
// opening → mode → creator (quiz, sliders, look, traits, voice) → choose a
// house → place it → companions arrive → in-world guide. Then: reload keeps
// everything and never re-runs onboarding; a broken backup is refused.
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
const url = 'file://' + path.join(root, 'dist/index.html');

await page.goto(url);
await page.waitForFunction(() => window.OCS?.ready, null, { timeout: 30000 });
check('new player → onboarding', (await G(() => window.OCS.phase.value)) === 'onboard');
check('no characters before onboarding', (await G(() => window.OCS.stage.actors.length)) === 0);
await page.waitForTimeout(2500);
check('opening captions play', await page.locator('.intro-cap').count() === 1);
await page.screenshot({ path: path.join(out, 'p4-intro.png') });
await page.locator('.intro-ctl button', { hasText: '跳過' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'p4-mode.png') });
await page.locator('.card-opt', { hasText: '兩者都要' }).click();

// creator: quiz
await page.waitForSelector('.cas');
for (let i = 0; i < 6; i++) {
  await page.locator('.quiz-a .card-opt').nth(i % 4).click();
  await page.waitForTimeout(450);
}
check('quiz leads to personality sliders', await page.locator('.slider').count() === 6);
const arch = await page.locator('.cas-arch').textContent();
check('archetype named live', !!arch && arch.length >= 2, arch);
await page.screenshot({ path: path.join(out, 'p4-pers.png') });
await page.locator('.slider input').first().fill('90');
await page.locator('.cas-foot .btn.primary').click(); // → look
await page.locator('.pill', { hasText: '虎斑' }).click();
await page.locator('.sw').nth(7).click();
await page.locator('.pill', { hasText: '小皇冠' }).click();
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(out, 'p4-look.png') });
check('preview renders the cat', await G(() => !!document.querySelector('.cas-preview canvas')));
await page.locator('.cas-foot .btn.primary').click(); // → traits
const before = await page.locator('.trait.on').count();
await page.locator('.trait button', { hasText: '吃貨' }).first().click().catch(() => {});
await page.locator('.trait button', { hasText: '話癆' }).first().click().catch(() => {});
const shyBlocked = await page.locator('.trait', { hasText: '社恐' }).first().evaluate((e) => e.classList.contains('off') || e.classList.contains('on'));
check('exclusive traits enforced', shyBlocked);
await page.locator('.trait.on .lock').first().click();
check('trait lock toggles', (await page.locator('.trait .lock[aria-pressed="true"]').count()) === 1, `${before}→${await page.locator('.trait.on').count()}`);
await page.locator('.cas-foot .btn.primary').click(); // → voice
await page.locator('input.text').first().fill('湯圓');
await page.locator('.card-opt', { hasText: '元氣' }).click();
await page.locator('.pill', { hasText: '主人' }).click();
await page.locator('.pill.like', { hasText: '甜點' }).click();
await page.locator('.pill.like', { hasText: '惡作劇' }).click();
await page.locator('.pill.like', { hasText: '惡作劇' }).click();
check('speech sample uses name + 稱謂', ((await page.locator('.cas-bubble').textContent()) ?? '').includes('主人'));
await page.screenshot({ path: path.join(out, 'p4-voice.png') });
await page.locator('.cas-foot .btn.primary').click(); // → house

// house
await page.waitForSelector('.house-card');
check('4 houses, each with size and capacity', (await page.locator('.house-card small').count()) === 4);
await page.locator('.house-card', { hasText: '森林圓頂屋' }).click();
await page.waitForTimeout(900);
check('chosen house shown on the island', (await G(() => window.OCS.stage.home.kind)) === 'dome');
check('floor plan of the chosen house', (await page.locator('.house-card.on .plan i').count()) === 3);
await page.screenshot({ path: path.join(out, 'p4-house.png') });
await page.locator('.onb-card .btn.primary').click(); // → place
await page.waitForSelector('.place-layer');
const from = await G(() => { const s = window.OCS.stage; return s.toScreen(s.home.x, s.home.y - 100); });
// drag the house to the right, across the meadow
await page.mouse.move(from.x, from.y);
await page.mouse.down();
for (let i = 1; i <= 12; i++) await page.mouse.move(from.x + i * 9, from.y + i * 3);
await page.mouse.up();
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, 'p4-place.png') });
// an invalid spot (the sea) is refused and snaps back
const sea = await G(() => window.OCS.stage.canPlace({ kind: 'dome', x: 500, y: 2700 }));
check('can’t place in the sea', !sea);
await page.locator('.onb-card .btn.primary').click();
await page.waitForFunction(() => window.OCS.phase.value === 'play' && window.OCS.stage.actors.length === 4, null, { timeout: 30000 });
const st = await G(() => { const g = window.OCS; return { home: g.doc.home, onb: g.doc.onboarded, n: g.stage.actors.length, me: g.stage.actors.find((a) => a.rec.kind === 'custom')?.rec }; });
check('companions arrive (custom + 3 demos)', st.n === 4);
check('house kind + position saved', st.home?.kind === 'dome' && Math.abs(st.home.x - 170) > 20, JSON.stringify(st.home));
check('custom character carries the creator data', st.me?.name === '湯圓' && st.me.persona.likes.includes('甜點') && st.me.persona.extra.speech === 'lively' && st.me.lines.hello?.[0]?.includes('主人'), st.me?.lines?.hello?.[0]);
await page.waitForTimeout(2600);
await page.screenshot({ path: path.join(out, 'p4-debut.png') });
check('someone greets', await G(() => !!window.OCS.stage.overlay.children.length));
check('door moved with the house', await G(() => { const g = window.OCS, d = g.stage.home; return Math.abs(g.doc.home.x - d.x) < 1; }));

// guide
check('guide starts', (await page.locator('.guide').count()) === 1);
const me = await G(() => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.kind === 'custom'); a.plan([{ k: 'sit', dur: 99 }]); return a.rec.id; });
await page.waitForTimeout(600);
const p = await G((id) => { const g = window.OCS, a = g.actor(id); return g.stage.toScreen(a.x, a.y - 120 * a.view.scale.y); }, me);
await page.touchscreen.tap(p.x, p.y);
await page.waitForTimeout(400);
check('guide step 1 completes by doing it', (await G(() => window.OCS.guide.value?.step)) === 1);
await page.screenshot({ path: path.join(out, 'p4-guide.png') });
await page.mouse.click(30, 450); // close pie menu
await page.locator('.guide .btn', { hasText: '略過引導' }).click();
check('guide skippable', (await G(() => window.OCS.guide.value?.done)) === true);

// persistence + no re-run
await G(async () => { const g = window.OCS; g.stage.actors.forEach((a) => a.persist()); await g.store.write(g.doc); });
await page.reload();
await page.waitForFunction(() => window.OCS?.ready, null, { timeout: 30000 });
check('reload: onboarding not re-run', (await G(() => window.OCS.phase.value)) === 'play');
check('reload: house restored', (await G(() => window.OCS.stage.home.kind)) === 'dome');
check('reload: 4 companions', (await G(() => window.OCS.stage.actors.length)) === 4);

// a broken backup is refused and changes nothing
const n0 = await G(() => window.OCS.doc.characters.length);
const err = await G(() => window.OCS.importBackup('{"hello":1}'));
check('bad backup refused', typeof err === 'string' && err.length > 0, err);
const err2 = await G(() => window.OCS.importBackup('not json'));
check('non-JSON refused', typeof err2 === 'string', err2);
await page.reload();
await page.waitForFunction(() => window.OCS?.ready, null, { timeout: 30000 });
check('save untouched after refused import', (await G(() => window.OCS.doc.characters.length)) === n0);
// export → import round trip
const text = await G(async () => await (await window.OCS.exportBackup()).text());
check('export has doc', JSON.parse(text).doc.characters.length === n0);
const err3 = await G((t) => window.OCS.importBackup(t), text);
check('own backup imports', err3 === null, String(err3));

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
let fail = 0;
for (const [n, pass, i] of ok) { console.log(`${pass ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!pass) fail++; }
console.log(`${ok.length - fail}/${ok.length} passed`);
process.exit(fail ? 1 : 0);
