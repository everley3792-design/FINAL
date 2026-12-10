// P5 end-to-end: the game against a mock Android shell (window.OCNative).
// Covers the permission flow, pet pack export, event ingestion (validated, applied once),
// back button, native backup export and haptics; then hands the real pack to the
// Kotlin validator (RealPackTest) when the Android project is present.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = process.env.SHOT_DIR || path.join(root, 'shots');
fs.mkdirSync(out, { recursive: true });
const ok = [];
const check = (name, cond) => { ok.push([name, !!cond]); };

const browser = await chromium.launch();
const errors = [];

// --- 1. plain browser: no native UI
{
  const page = await browser.newPage({ viewport: { width: 412, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
  await page.waitForFunction(() => window.OCS?.ready);
  check('browser: native unavailable', await page.evaluate(() => window.OCS.nativeState.value.available === false));
  await page.close();
}

// --- 2. with a mock shell
const page = await browser.newPage({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true });
page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => {
  const log = (window.__native = { calls: [], overlay: false, running: false, events: '[]', packs: [] });
  window.OCNative = {
    version: () => JSON.stringify({ app: '4.0.0-p5', api: 1, sdk: 34 }),
    canOverlay: () => log.overlay,
    requestOverlay: () => { log.calls.push('requestOverlay'); },
    startPets: (j) => { log.calls.push('startPets'); log.packs.push(j); log.running = true; return 'ok'; },
    stopPets: () => { log.calls.push('stopPets'); log.running = false; },
    petsRunning: () => log.running,
    drainEvents: () => { const e = log.events; log.events = '[]'; log.calls.push('drain'); return e; },
    saveFile: (n, m, b) => { log.calls.push('saveFile'); log.saved = { n, m, b }; },
    vibrate: (ms) => { log.calls.push('vibrate:' + ms); },
  };
});
await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.ready);
check('native detected', await page.evaluate(() => window.OCS.nativeState.value.available === true));
check('events drained on boot', await page.evaluate(() => window.__native.calls.includes('drain')));

// settings → desktop pets section
await page.evaluate(() => window.OCS.updateSettings({}));
await page.locator('.tabbar button, nav button').filter({ hasText: '日常' }).first().click().catch(() => {});
await page.locator('button', { hasText: '設定' }).first().click();
await page.waitForTimeout(400);
check('desktop pets section shown', await page.locator('.field', { hasText: '桌面寵物' }).count() === 1);
await page.screenshot({ path: path.join(out, 'p5-settings.png') });

// back closes the sheet, then reports nothing left
check('back closes sheet', await page.evaluate(() => window.OCS.back()) === true);
await page.waitForTimeout(300);
check('back with nothing open → false', await page.evaluate(() => window.OCS.back()) === false);

// permission missing → asks for it, does not start
const ids = await page.evaluate(() => window.OCS.roster.value.slice(0, 2).map((c) => c.id));
const msg1 = await page.evaluate((ids) => window.OCS.startDesktopPets(ids, 'm'), ids);
check('no permission → request + message', /允許/.test(msg1 ?? '') && await page.evaluate(() => window.__native.calls.includes('requestOverlay') && !window.__native.calls.includes('startPets')));

// permission granted → pack sent
await page.evaluate(() => { window.__native.overlay = true; });
const t0 = Date.now();
const msg2 = await page.evaluate((ids) => window.OCS.startDesktopPets(ids, 'l'), ids);
const bakeMs = Date.now() - t0;
check('start succeeds', msg2 === null);
const pack = await page.evaluate(() => window.__native.packs.at(-1));
const pj = JSON.parse(pack);
check('pack has both pets, size l', pj.v === 1 && pj.size === 'l' && pj.pets.length === 2 && pj.pets[0].id === ids[0]);
check('pack images are webp', pj.pets.every((p) => p.img.startsWith('data:image/webp;base64,')));
check('pack under 6 MB', pack.length < 6 * 1024 * 1024);
check('running state reflected', await page.evaluate(() => window.OCS.nativeState.value.running));
check('choice persisted', await page.evaluate(() => JSON.stringify(window.OCS.doc.desktopPets)) === JSON.stringify({ ids, size: 'l' }));
// sheet dimensions vs table
const dims = await page.evaluate(async (p) => {
  const img = new Image(); img.src = p.img; await img.decode();
  const rows = Math.max(...Object.values(p.anims).map((a) => a.row)) + 1;
  return { w: img.width, h: img.height, needW: p.cols * p.cell[0], needH: rows * p.cell[1] };
}, pj.pets[0]);
check('sheet matches table', dims.w >= dims.needW && dims.h >= dims.needH);
// opaque pixels exist in every animation's first frame (nothing baked empty)
const empties = await page.evaluate(async (p) => {
  const img = new Image(); img.src = p.img; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const bad = [];
  for (const [k, a] of Object.entries(p.anims)) {
    const d = g.getImageData(0, a.row * p.cell[1], p.cell[0], p.cell[1]).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 12) n++;
    if (n < 2000) bad.push(k + ':' + n);
  }
  return bad;
}, pj.pets[0]);
check('every animation has art', empties.length === 0);
fs.writeFileSync(path.join(out, 'p5-pack.json'), pack);
fs.writeFileSync(path.join(out, 'p5-atlas.webp'), Buffer.from(pj.pets[0].img.split(',')[1], 'base64'));

// desktop events → sim, applied once, garbage ignored
const before = await page.evaluate((id) => ({ petted: window.OCS.doc.life.chars[id].counters.petted ?? 0, journal: window.OCS.doc.life.journal.length }), ids[0]);
await page.evaluate((ids) => {
  window.__native.events = JSON.stringify([
    { kind: 'pet', id: ids[0], n: 6, t: Date.now() - 60000 },
    { kind: 'pet', id: ids[0], n: 4, t: Date.now() - 30000 },
    { kind: 'toss', id: ids[1], n: 5, t: Date.now() },
    { kind: 'pet', id: 'nobody', n: 50, t: Date.now() },
    { kind: 'rm -rf', id: ids[0], n: 1, t: Date.now() },
  ]);
  window.OCS.ingestPetEvents();
}, ids);
const after = await page.evaluate((id) => ({ petted: window.OCS.doc.life.chars[id].counters.petted ?? 0, journal: window.OCS.doc.life.journal.length, last: window.OCS.doc.life.journal.slice(-2).map((j) => j.text) }), ids[0]);
check('pets applied (merged 6+4)', after.petted - before.petted === 10);
check('one journal line per pet + kind', after.journal - before.journal === 2 && after.last.some((t) => t.includes('桌面')));
check('moodlet from desktop', await page.evaluate((id) => window.OCS.doc.life.chars[id].moodlets.some((m) => m.text.includes('桌面')), ids[0]));
await page.evaluate(() => window.OCS.ingestPetEvents());
check('drained events not applied twice', await page.evaluate((id) => window.OCS.doc.life.chars[id].counters.petted ?? 0, ids[0]) === after.petted);

// stop
await page.evaluate(() => window.OCS.stopDesktopPets());
check('stop', await page.evaluate(() => window.__native.calls.includes('stopPets') && !window.OCS.nativeState.value.running));

// haptics go through the shell
await page.evaluate(() => window.OCS.haptic(12));
check('haptic → native vibrate', await page.evaluate(() => window.__native.calls.includes('vibrate:12')));

// backup export → system save dialog with the JSON
await page.locator('.tabbar button, nav button').filter({ hasText: '日常' }).first().click().catch(() => {});
await page.locator('button', { hasText: '設定' }).first().click();
await page.locator('button', { hasText: '匯出備份' }).click();
await page.waitForFunction(() => window.__native.saved, null, { timeout: 5000 }).catch(() => {});
const saved = await page.evaluate(() => window.__native.saved);
let backupOk = false;
try { backupOk = /^ocshimeji-backup-\d{8}\.json$/.test(saved.n) && JSON.parse(Buffer.from(saved.b, 'base64').toString('utf8')).format === 'ocs4-backup'; } catch { /* */ }
check('backup export → native saveFile', backupOk);

check('no page errors', errors.length === 0);
await browser.close();

// --- 3. the same pack through the Kotlin validator
const android = path.join(root, 'android');
if (process.env.ANDROID_HOME && fs.existsSync(path.join(android, 'gradlew')) && !process.env.SKIP_GRADLE) {
  try {
    execFileSync(path.join(android, 'gradlew'), ['-q', '--no-daemon', '--console=plain', 'testDebugUnitTest', '--tests', 'app.ocshimeji.RealPackTest', '--rerun-tasks'], {
      cwd: android, env: { ...process.env, OCS_PACK: path.join(out, 'p5-pack.json') }, stdio: 'pipe', timeout: 900_000,
    });
    const xml = fs.readFileSync(path.join(android, 'app/build/test-results/testDebugUnitTest/TEST-app.ocshimeji.RealPackTest.xml'), 'utf8');
    check('Kotlin validator accepts the game pack', /tests="1" skipped="0" failures="0" errors="0"/.test(xml));
  } catch (e) {
    check('Kotlin validator accepts the game pack', false);
    console.log(String(e.stdout ?? e).slice(-2000));
  }
} else console.log('(skipped Kotlin contract: set ANDROID_HOME)');

for (const [n, v] of ok) console.log(v ? 'PASS' : 'FAIL', '', n);
console.log(`bake ${bakeMs} ms; pack ${(pack.length / 1024).toFixed(0)} KB`);
console.log(`${ok.filter((x) => x[1]).length}/${ok.length} passed`);
if (errors.length) console.log('errors:', errors);
process.exit(ok.every((x) => x[1]) ? 0 : 1);
