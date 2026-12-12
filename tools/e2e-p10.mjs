// P10 end-to-end: sound (unlocks on the first touch, follows the place, the
// sliders work and persist, effects fire), light/dark themes (every panel
// readable: a contrast scan of all visible text), quality modes (critters and
// fireworks scale with the budget, saver turns them off), ambient critters,
// and a soak: minutes of fast-forwarded life with views switching, checking
// that nothing leaks (DOM, Pixi display objects, JS heap) and no errors appear.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = process.env.SHOT_DIR || path.join(root, 'shots');
(await import('node:fs')).mkdirSync(out, { recursive: true });
const SOAK = +(process.env.SOAK_SECS || 120);
const browser = await chromium.launch({ args: ['--js-flags=--expose-gc', '--autoplay-policy=user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ok = [];
const check = (name, cond, info = '') => ok.push([name, !!cond, info]);
const G = (fn, arg) => page.evaluate(fn, arg);
const url = 'file://' + path.join(root, 'dist/index.html') + '?quick';
const at = (month, day, hour) => G(([m, d, h]) => { const g = window.OCS; const x = g.clock.date(); x.setMonth(m - 1, d); x.setHours(h, 0, 0, 0); g.clock.s.anchorGame = x.getTime(); g.clock.s.anchorReal = Date.now(); g.setWeather('clear'); g.touchClock?.(); }, [month, day, hour]);

await page.goto(url);
await page.waitForFunction(() => window.OCS?.ready);
await G(() => window.OCS.updateSettings({ quality: 'quality' }));

// ---- sound: silent until the first touch, then the island is audible
check('audio waits for a user gesture (autoplay rules)', ['none', 'suspended'].includes(await G(() => window.OCS.sound.state)));
await at(6, 10, 10);
// the first touch lands on the active nav tab: any element unlocks, and a tap
// on the island could arm a character's pie menu over the nav bar
await page.click('.nav-btn.on');
await page.waitForFunction(() => window.OCS.sound.state === 'running', null, { timeout: 5000 }).catch(() => {});
await page.waitForTimeout(2500);
const lvl = await G(() => ({ s: window.OCS.sound.state, l: window.OCS.sound.level(), m: window.OCS.sound.current }));
check('the first touch starts the sound and the island is audible', lvl.s === 'running' && lvl.l > 0.0005 && lvl.m.birds > 0 && lvl.m.waves > 0, JSON.stringify({ s: lvl.s, l: +lvl.l.toFixed(4), birds: lvl.m.birds, waves: lvl.m.waves }));
await G(() => { window.OCS.stage.setCamMode('free'); window.OCS.stage.setView('beach'); });
await page.waitForTimeout(1600);
check('the beach brings in big waves and gulls', await G(() => { const m = window.OCS.sound.current; return m.waves > 0.8 && m.gulls > 0; }));
await G(() => window.OCS.stage.setView('cafe'));
await page.waitForTimeout(1600);
check('the café murmurs and clinks', await G(() => { const m = window.OCS.sound.current; return m.murmur > 0.5 && m.clinks > 0 && m.birds === 0; }));
await G(() => { window.OCS.stage.setView('out'); window.OCS.sound.played.length = 0; });
await page.waitForTimeout(800);

// effects follow what happens
await page.click('.nav-btn:has-text("世界")');
await page.click('.daily-seg button:has-text("商店")');
await page.waitForSelector('.goods .good');
await page.locator('.good', { hasText: '小魚乾' }).locator('button').click();
await page.locator('.good', { hasText: '音樂盒' }).locator('button').click();
const played = await G(() => [...window.OCS.sound.played]);
check('buttons tap, buying chimes coins, a refusal sounds a warning', played.includes('tap') && played.includes('spend') && played.includes('warn'), played.join(','));
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));

// the sliders: master 0 silences (and suspends) everything, persists over a reload
const openSettings = async () => {
  await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
  await page.click('.nav-btn:has-text("日常")');
  await page.click('.daily-seg button:has-text("今天")').catch(() => {});
  await page.click('button.wide:has-text("設定")');
  return page.waitForSelector('.field.sound', { timeout: 4000 }).then(() => true).catch(() => false);
};
const hasSliders = await openSettings();
check('settings has the three volume sliders', hasSliders && (await page.locator('.field.sound input[type=range]').count()) === 3);
if (hasSliders) {
  await page.screenshot({ path: path.join(out, 'p10-sound.png') });
  await page.locator('.field.sound input[aria-label="主音量"]').evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(700);
  const mute = await G(() => ({ st: window.OCS.sound.state, l: window.OCS.sound.level(), saved: window.OCS.doc.settings.sound?.master }));
  check('master volume 0 mutes and suspends audio, and is saved', mute.saved === 0 && mute.st === 'suspended' && mute.l === 0, JSON.stringify(mute));
}
await G(() => window.OCS.flushNow?.());
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
check('…and is still 0 after a reload', (await G(() => window.OCS.doc.settings.sound?.master)) === 0);
await G(() => window.OCS.updateSettings({ sound: { master: 0.8, sfx: 0.8, amb: 0.6 } }));

// ---- themes: every panel readable in light and dark (contrast scan of visible text)
const contrastScan = () => G(() => {
  const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a >= 0.6) return c; } return null; };
  const bad = [];
  let n = 0;
  for (const el of document.querySelectorAll('.sheet *, .pal-chip, .pal-chip *, .clock-chip, .clock-chip *, .bottom-nav *, .cam-bar *, .toast')) {
    if (![...el.childNodes].some((x) => x.nodeType === 3 && x.textContent.trim())) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || r.bottom < 0 || r.top > innerHeight) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity < 0.5) continue;
    const fg = parse(cs.color), bg = bgOf(el);
    if (!fg || !bg) continue;
    n++;
    const a = lum(fg), b = lum(bg), cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const big = parseFloat(cs.fontSize) >= 18 || (parseFloat(cs.fontSize) >= 14 && +cs.fontWeight >= 700);
    if (cr < (big ? 3 : 4.5) && !el.closest('[disabled]')) bad.push(`${el.className || el.tagName}「${el.textContent.trim().slice(0, 8)}」${cr.toFixed(2)}`);
  }
  return { n, bad: [...new Set(bad)] };
});
// wait until the open sheet has finished sliding in (or the closing one is gone):
// a fixed delay scans half a sheet when the machine is busy
const settled = () => page.waitForFunction(() => {
  const s = document.querySelector('.sheet-root.in .sheet');
  const y = s ? Math.round(s.getBoundingClientRect().top) : -1;
  const done = y === window.__sheetY && !document.querySelector('.sheet-root:not(.in)');
  window.__sheetY = y;
  return done;
}, null, { polling: 120, timeout: 5000 }).catch(() => {});
const panels = [['夥伴', 'pals'], ['世界', 'world'], ['創作', 'create'], ['日常', 'daily']];
for (const theme of ['light', 'dark']) {
  await G((t) => window.OCS.updateSettings({ theme: t }), theme);
  const all = { n: 0, bad: [] };
  for (const [label, key] of panels) {
    await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
    await page.click(`.nav-btn:has-text("${label}")`);
    await page.waitForTimeout(200);
    await settled();
    const r = await contrastScan();
    all.n += r.n; all.bad.push(...r.bad.map((b) => `${key}: ${b}`)); all.per = `${all.per ?? ''}${key} ${r.n} `;
    await page.screenshot({ path: path.join(out, `p10-${theme}-${key}.png`) });
  }
  await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
  await settled();
  const home = await contrastScan();
  all.n += home.n; all.bad.push(...home.bad.map((b) => `home: ${b}`));
  check(`${theme} theme: all visible text meets WCAG contrast (${all.n} checked)`, all.n > 60 && all.bad.length === 0, all.bad.length ? all.bad.slice(0, 6).join(' | ') : `${all.per}home ${home.n}`);
}
check('the theme is applied to the document and the status bar color', await G(() => document.documentElement.dataset.theme === 'dark' && document.querySelector('meta[name=theme-color]')?.getAttribute('content') === '#1E2530'));
await G(() => window.OCS.updateSettings({ theme: 'light' }));
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));

// ---- critters: butterflies by day, fireflies at night, leaves in autumn — scaled by quality, none in saver
const critters = () => G(() => window.OCS.stage.critters.kinds());
await G(() => { const g = window.OCS; g.stage.setView('out'); g.stage.setCamMode('free'); });
await at(6, 10, 11);
await page.waitForTimeout(1200);
const day = await critters();
check('a summer day on the island has butterflies', (day.butterfly ?? 0) >= 3, JSON.stringify(day));
await page.screenshot({ path: path.join(out, 'p10-butterflies.png') });
await at(6, 10, 22);
await page.waitForTimeout(2500);
const night = await critters();
check('a summer night has fireflies (and no butterflies)', (night.firefly ?? 0) >= 8 && !night.butterfly, JSON.stringify(night));
await page.screenshot({ path: path.join(out, 'p10-fireflies.png') });
await at(10, 20, 14);
await page.waitForTimeout(1200);
const autumn = await critters();
check('autumn has falling leaves', (autumn.leaf ?? 0) >= 6, JSON.stringify(autumn));
await page.screenshot({ path: path.join(out, 'p10-autumn.png') });
await G(() => window.OCS.updateSettings({ quality: 'balanced' }));
await page.waitForTimeout(600);
const bal = await critters();
check('balanced quality halves the critters', (bal.leaf ?? 0) > 0 && (bal.leaf ?? 0) < (autumn.leaf ?? 0), JSON.stringify(bal));
await G(() => window.OCS.updateSettings({ quality: 'saver' }));
await page.waitForTimeout(600);
check('saver mode turns them off', (await G(() => window.OCS.stage.critters.count)) === 0);
// fireworks scale with the budget too
const peak = async () => { let m = 0; for (let i = 0; i < 24; i++) { await page.waitForTimeout(250); m = Math.max(m, await G(() => window.OCS.stage.sparks)); } return m; };
await at(7, 20, 21);
await G(() => window.OCS.stage.setView('plaza'));
// one burst's spark count is set by the budget; the sky itself is random, so
// peaks are only checked for "fireworks are happening at all"
const burst = () => G(() => { const s = window.OCS.stage, fw = s.fireworks, a = fw.active; fw.burst(200, 200, 0xffffff, false, s.budget.particles); return fw.active - a; });
const saverSparks = await peak();
const saverBurst = await burst();
await G(() => window.OCS.updateSettings({ quality: 'quality' }));
await page.waitForTimeout(300);
const fullSparks = await peak();
const fullBurst = await burst();
check('fireworks go up in both modes', saverSparks > 0 && fullSparks > 0, `peaks ${saverSparks} / ${fullSparks}`);
check('fireworks are lighter in saver mode', saverBurst > 0 && saverBurst < fullBurst, `a burst is ${saverBurst} sparks vs ${fullBurst}`);
await G(() => window.OCS.updateSettings({ reducedMotion: 'on' }));
// nothing new goes up; whatever was already in the air burns out
let left = -1;
for (let i = 0; i < 40 && left !== 0; i++) { await page.waitForTimeout(250); left = await G(() => window.OCS.stage.sparks + window.OCS.stage.critters.count); }
const lateLaunch = await G(async () => { await new Promise((r) => setTimeout(r, 3000)); return window.OCS.stage.sparks; });
check('reduced motion: no fireworks, no critters', left === 0 && lateLaunch === 0, `left ${left}, after 3 s ${lateLaunch}`);
await G(() => window.OCS.updateSettings({ reducedMotion: 'off' }));

// ---- soak: fast-forwarded life, views switching, panels opening — nothing may grow without bound
const census = () => G(() => {
  window.gc?.();
  let pixi = 0;
  const walk = (c) => { pixi++; for (const ch of c.children ?? []) walk(ch); };
  walk(window.OCS.stage.app.stage);
  return { dom: document.getElementsByTagName('*').length, pixi, heap: performance.memory?.usedJSHeapSize ?? 0, journal: window.OCS.sim.doc.journal.length };
});
await G(() => { const g = window.OCS; g.setSpeed(60); g.stage.setCamMode('follow'); });
const views = ['out', 'home', 'plaza', 'street', 'beach', 'forest', 'cafe', 'library'];
// the town places are built the first time they are looked at (once, then kept): visit each before the
// baseline, so what is measured is growth over the soak, not that one-time construction
for (const v of views) {
  await G((v) => { const g = window.OCS; g.stage.setCamMode('free'); g.stage.setView(v); }, v);
  await page.waitForFunction((v) => window.OCS.stage.viewPlace === v, v, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
}
const c0 = await census();
const t0 = Date.now();
let i = 0, maxDom = 0;
while (Date.now() - t0 < SOAK * 1000) {
  await G((v) => { const g = window.OCS; g.stage.setCamMode('free'); g.stage.setView(v); }, views[i % views.length]);
  if (i % 3 === 0) { await page.click(`.nav-btn:has-text("${panels[i % 4][0]}")`).catch(() => {}); await page.waitForTimeout(300); await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true }))); }
  if (i % 5 === 0) await G(() => window.OCS.photo());
  await page.waitForTimeout(2500);
  maxDom = Math.max(maxDom, (await census()).dom);
  i++;
}
await G(() => { const g = window.OCS; g.setSpeed(1); g.stage.setView('out'); g.stage.setCamMode('follow'); });
await page.waitForTimeout(1500);
const c1 = await census();
const days = await G(() => window.OCS.clock.dayIndex());
check(`soak ${SOAK}s (${i} view switches, ~${Math.round((SOAK * 60) / 3600)} game hours): DOM stays under 800`, maxDom < 800, `max ${maxDom}`);
check('…Pixi display objects do not accumulate', c1.pixi <= c0.pixi * 1.25 + 200, `${c0.pixi} → ${c1.pixi}`);
check('…JS heap does not run away', !c0.heap || c1.heap < c0.heap * 1.6 + 25e6, `${(c0.heap / 1e6).toFixed(1)} → ${(c1.heap / 1e6).toFixed(1)} MB`);
check('…the journal stays bounded', c1.journal <= 400, String(c1.journal));
void days;

check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
for (const [n, pass, info] of ok) console.log(`${pass ? 'PASS' : 'FAIL'}  ${n}${info ? `  (${info})` : ''}`);
console.log(errors.length ? 'page errors: ' + errors.join(' | ') : 'no page errors');
await browser.close();
process.exit(ok.every(([, p]) => p) ? 0 : 1);
