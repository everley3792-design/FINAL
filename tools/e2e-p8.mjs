// P8 end-to-end: the town. Characters walk between places through real gates
// (island → plaza → street → café), the follow camera goes with them, the
// world sheet lists every place with who is there, and each place renders.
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
await G(() => { const g = window.OCS; g.setHour(11); g.setWeather('clear'); });
const id = await G(() => window.OCS.stage.actors[0].rec.id);

// ---- travel: send the first character to the café, follow camera on them
await G((id) => {
  const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id);
  a.speedMul = 5;
  g.setControlled(id, false);
  g.stage.setCamMode('follow', id);
  g.sim.held.add(id); // no AI plans while we watch the trip
  g.sim.goTo(a, 'cafe');
}, id);
const seen = new Set();
const views = new Set();
for (let i = 0; i < 120; i++) {
  await page.waitForTimeout(250);
  const s = await G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id); return { p: a.place, v: g.stage.viewPlace }; }, id);
  seen.add(s.p); views.add(s.v);
  if (s.p === 'cafe' && s.v === 'cafe') break;
}
check('a character walks island → plaza → street → café through the gates', ['plaza', 'street', 'cafe'].every((p) => seen.has(p)), [...seen].join('>'));
check('the follow camera goes with them into the café', views.has('cafe') && views.has('street'), [...views].join('>'));
await page.waitForTimeout(1200);
await page.screenshot({ path: path.join(out, 'p8-cafe-arrive.png') });
const inCafe = await G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id); return { x: Math.round(a.x), y: Math.round(a.y), w: a.x > 95 && a.x < 1505 && a.y > 1130 && a.y < 1730 }; }, id);
check('they stand on the café floor', inCafe.w, JSON.stringify(inCafe));

// ---- and back home (four hops, ends inside the house)
await G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id); g.sim.goTo(a, 'home'); }, id);
let back = '';
for (let i = 0; i < 160 && back !== 'home'; i++) {
  await page.waitForTimeout(250);
  back = await G((id) => window.OCS.stage.actors.find((x) => x.rec.id === id).place, id);
}
check('and can find the way back home', back === 'home', back);
await G((id) => { const g = window.OCS; g.sim.held.delete(id); g.stage.actors.find((x) => x.rec.id === id).speedMul = 1; }, id);

// ---- a town interaction: asked for cake, they walk to the café and eat it there
const asked = await G((id) => { const g = window.OCS; g.setHour(14); const a = g.stage.actors.find((x) => x.rec.id === id); a.speedMul = 5; return g.sim.doAction(id, 'cf_cake'); }, id);
let doing = null;
for (let i = 0; i < 160; i++) {
  await page.waitForTimeout(250);
  doing = await G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id), l = g.sim.life(id); return { p: a.place, act: l.act?.id, ph: l.act?.phase, body: a.body }; }, id);
  if (doing.p === 'cafe' && doing.body === 'eat') break;
}
check('a café interaction walks there and happens (挑一塊蛋糕)', asked && doing.p === 'cafe' && doing.body === 'eat', JSON.stringify(doing));
await page.screenshot({ path: path.join(out, 'p8-cake.png') });
await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 1; g.setHour(11); }, id);

// ---- fishing at the pier: a catch lands in the bag and the 圖鑑
const actor = (id) => G((id) => { const g = window.OCS, a = g.stage.actors.find((x) => x.rec.id === id), l = g.sim.life(id); return { p: a.place, act: l.act?.id ?? null, body: a.body }; }, id);
const waitDone = async (id, act, max = 240) => { let started = false; for (let i = 0; i < max; i++) { await page.waitForTimeout(250); const s = await actor(id); if (s.act === act) started = true; else if (started) return true; } return false; };
let fish = [];
for (let tries = 0; tries < 3 && !fish.length; tries++) {
  await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 5; g.sim.doAction(id, 'bc_fish'); }, id);
  await waitDone(id, 'bc_fish');
  fish = await G(() => Object.keys(window.OCS.sim.doc.stuff?.dex ?? {}).filter((k) => ['sardine', 'mackerel', 'bream', 'flounder', 'pufferfish', 'sunfish', 'old_boot', 'squid', 'eel', 'tuna'].includes(k)));
}
check('fishing at the pier brings home a catch (bag + 圖鑑)', fish.length > 0, fish.join(','));
check('the catch is written in the journal', await G(() => window.OCS.sim.doc.journal.some((j) => /釣到了/.test(j.text))));

// ---- garden: ask someone to tend it → a plot is planted; ripe plots are harvested
await G((id) => { const g = window.OCS; g.sim.doAction(id, 'garden'); }, id);
await waitDone(id, 'garden', 320);
const planted = await G(() => window.OCS.sim.doc.stuff.garden.filter((p) => p.crop).length);
check('tending the garden plants a plot', planted >= 1, `planted=${planted}`);
await G(() => { const s = window.OCS.sim.doc.stuff, now = window.OCS.clock.now(); for (const p of s.garden) if (p.crop) { p.planted = now - 200 * 3600e3; p.watered = now; } });
await G((id) => window.OCS.sim.doAction(id, 'garden'), id);
await waitDone(id, 'garden', 320);
check('a ripe plot is harvested into the bag', await G(() => window.OCS.sim.doc.journal.some((j) => /收成了/.test(j.text))));

// ---- kitchen: with two sardines in the bag, cooking makes 鹽烤魚
await G(() => { const s = window.OCS.sim.doc.stuff; for (const k of Object.keys(s.bag)) delete s.bag[k]; s.bag.sardine = 2; });
await G((id) => window.OCS.sim.doAction(id, 'cook'), id);
await waitDone(id, 'cook', 320);
check('cooking turns ingredients into a dish', await G(() => window.OCS.sim.doc.stuff.bag.grilled_fish >= 1 && !window.OCS.sim.doc.stuff.bag.sardine), await G((id) => JSON.stringify({ bag: window.OCS.sim.doc.stuff.bag, act: window.OCS.sim.life(id).act?.id, place: window.OCS.stage.actors.find((x) => x.rec.id === id).place }), id));
await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 1; }, id);

// ---- furniture: states are drawn, long-press opens the piece's menu, tidying fixes things
await G(() => { const g = window.OCS; g.setHour(20); g.stage.setCamMode('free'); g.stage.setView('home'); });
await page.waitForTimeout(1800);
await G(() => {
  const g = window.OCS, f = (g.sim.doc.furn ??= {});
  const set = (k, v) => (f[k] = { on: k === 'lamp', dirt: 0, broken: false, ...v });
  set('table', { dirt: 1.2 }); set('kitchen', { dirt: 1.2 }); set('tub', { broken: true }); set('plant', { dirt: 1.2 }); set('lamp', { on: false }); set('shelf', { on: false });
  g.stage.paintFurn(g.sim.doc);
  g.stage.setCamMode('overview');
});
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(out, 'p8-furniture.png') });
const looks = await G(() => { const p = window.OCS.stage.interior.parts; const st = (k) => p[k]?.[0]?.item.getChildByLabel('state'); return { table: st('table')?.children[0]?.bounds?.width > 0, tub: st('tub')?.children.length === 2, plant: p.plant?.[0]?.item.scale.y < 1, lamp: p.lamp?.[0]?.item.tint !== 0xffffff }; });
check('furniture state is drawn (dishes, broken badge, drooping plant, dark lamp)', looks.table && looks.tub && looks.plant && looks.lamp, JSON.stringify(looks));
const tp = await G(() => { const b = window.OCS.stage.interior.parts.table[0].item.getBounds(); return { x: b.x + b.width / 2, y: b.y + b.height * 0.6 }; });
await page.mouse.move(tp.x, tp.y);
await page.mouse.down();
await page.waitForTimeout(800);
await page.mouse.up();
await page.waitForSelector('.furn-menu', { timeout: 2000 }).catch(() => {});
const menu = await page.$eval('.furn-menu', (e) => e.textContent).catch(() => '');
check('long-press on the table opens its menu with its state', /餐桌/.test(menu) && /碗盤/.test(menu), menu);
// hold everyone for this one: someone finishing dinner at the table would dirty it again mid-check
await G(() => { const g = window.OCS; for (const a of g.stage.actors) g.sim.held.add(a.rec.id); });
const clicked = await page.click('.furn-menu button[data-act="clean"]', { timeout: 4000 }).then(() => true).catch((e) => String(e).split('\n')[0]);
await page.waitForTimeout(300);
const tableDirt = await G(() => window.OCS.sim.doc.furn.table.dirt);
await G(() => { const g = window.OCS; for (const a of g.stage.actors) g.sim.held.delete(a.rec.id); });
check('打掃 from the menu cleans it', clicked === true && tableDirt === 0, JSON.stringify({ clicked, tableDirt }));
await page.screenshot({ path: path.join(out, 'p8-furniture-menu.png') });
await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 5; g.sim.doAction(id, 'tidy'); }, id);
await waitDone(id, 'tidy', 320);
// tidyUp fixes the broken tub (40–80%) or else sees to the dirtiest piece — the kitchen or the drooping plant
check('a character tidying up fixes or cleans what needs it', await G(() => { const f = window.OCS.sim.doc.furn; return !f.tub.broken || f.kitchen.dirt < 0.25 || f.plant.dirt < 0.25; }), await G(() => JSON.stringify(window.OCS.sim.doc.furn)));
check('bath is off the menu while the tub is broken', await G((id) => { const f = window.OCS.sim.doc.furn; return !f.tub.broken || !window.OCS.sim.choices(id).some((c) => c.act.id === 'bath'); }, id));
await G((id) => { const g = window.OCS; g.stage.actors.find((x) => x.rec.id === id).speedMul = 1; g.setHour(11); g.stage.setView('out'); }, id);
await page.waitForTimeout(800);

// ---- world sheet
await page.click('button.nav-btn:has-text("世界")');
await page.waitForSelector('.world-row');
const rows = await page.$$eval('.world-row', (els) => els.map((e) => e.dataset.place));
check('the world sheet lists island, house and the six town places', rows.length === 8 && ['plaza', 'street', 'beach', 'forest', 'cafe', 'library'].every((p) => rows.includes(p)), rows.join(','));
await page.screenshot({ path: path.join(out, 'p8-world.png') });
await page.click('.world-row[data-place="beach"] button:has-text("去看看")');
await page.waitForTimeout(2500);
check('去看看 switches the camera to that place', (await G(() => window.OCS.stage.viewPlace)) === 'beach');
check('the camera bar names the place and offers the way back', (await page.textContent('.place-tag')) === '海灘');
await page.screenshot({ path: path.join(out, 'p8-beach.png') });

// ---- 帶…過去: pick a character and send them to the forest
await page.click('button.nav-btn:has-text("世界")');
await page.waitForSelector('.world-row');
await page.click('.world-row[data-place="forest"] button.btn.mini:not(.ghost)');
await G(() => { for (const a of window.OCS.stage.actors) a.speedMul = 5; });
let f = '';
for (let i = 0; i < 120 && f !== 'forest'; i++) {
  await page.waitForTimeout(250);
  f = await G((id) => window.OCS.stage.actors.find((x) => x.rec.id === id).place, id);
}
check('帶…過去 walks the chosen character to the forest', f === 'forest', f);

// ---- 圖鑑 and 菜園・廚房 tabs
await page.click('button.nav-btn:has-text("世界")');
await page.click('.daily-seg button:has-text("圖鑑")');
await page.waitForSelector('.dex-grid');
const got = await page.$$eval('.dex-cell.got', (e) => e.length);
check('the 圖鑑 shows what has been found', got >= 2, `found=${got}`);
await page.click('.dex-cell.got');
check('tapping an entry tells its story', /第一次發現/.test(await page.textContent('.dex-card')));
await page.screenshot({ path: path.join(out, 'p8-dex.png') });
await page.click('.daily-seg button:has-text("菜園")');
await page.waitForSelector('.plots');
check('the garden and recipes are shown', (await page.$$eval('.plot', (e) => e.length)) === 4 && (await page.$$eval('.recipes li', (e) => e.length)) >= 8);
await page.screenshot({ path: path.join(out, 'p8-kitchen.png') });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// ---- every place has its art and gates; closed hours are honoured
for (const p of ['plaza', 'street', 'forest', 'library']) {
  await G((p) => { const g = window.OCS; g.stage.setCamMode('free'); g.stage.setView(p); }, p);
  await page.waitForTimeout(2200);
  const n = await G((p) => window.OCS.stage.planes[p].root.children.length, p);
  check(`${p} is built (${n} layers)`, n >= 2);
  await page.screenshot({ path: path.join(out, `p8-${p}.png`) });
}
await G(() => window.OCS.setHour(23));
await page.click('button.nav-btn:has-text("世界")');
await page.waitForSelector('.world-row');
const closed = await page.$eval('.world-row[data-place="cafe"]', (e) => e.classList.contains('closed'));
check('the café shows as closed at 23:00', closed);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
let fail = 0;
for (const [n, p, info] of ok) { console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${info ? '  — ' + info : ''}`); if (!p) fail++; }
console.log(`\n${ok.length - fail}/${ok.length} passed`);
process.exit(fail ? 1 : 0);
