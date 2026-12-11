// Performance & stability budget for the built single-file game.
// Usage: npm run build && npm run perf   (optional: --shots to save screenshots, --cpu=4 to throttle the CPU)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // preinstalled globally or as devDependency
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const url = 'file://' + path.join(root, 'dist/index.html') + '?quick';
const shots = process.argv.includes('--shots');
const outDir = process.env.SHOT_DIR || path.join(root, 'shots');
(await import('node:fs')).mkdirSync(outDir, { recursive: true });

const cpu = Number((process.argv.find((a) => a.startsWith('--cpu=')) ?? '--cpu=1').slice(6)) || 1;
// plan §acceptance: under 4× CPU throttling the home screen keeps long frames < 2%
// (median of three 300-frame windows; DOM size and idle mutations use the worst window)
const BUDGET = { longFramePct: cpu > 1 ? 2 : 5, domNodes: 800, idleMutationsPerFrame: 0.2 };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
const t0 = Date.now();
await page.goto(url);
await page.waitForFunction(() => window.OCS && document.querySelector('.bottom-nav'));
// steady state: measure once the world is built and characters are spawned
await page.waitForFunction(() => window.OCS.ready, null, { timeout: 30000 });
const bootMs = Date.now() - t0;
await page.waitForTimeout(1500);
if (cpu > 1) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.waitForTimeout(1500);
}

// three windows of 300 frames, judged on the median: on a shared machine a
// single window of the same build swings from 0.3% to 6% (measured), which
// makes one sample a coin toss rather than a measurement
const windowStats = () => page.evaluate(() => new Promise((res) => {
  let muts = 0, frames = 0, long = 0, last = performance.now(), worst = 0;
  const mo = new MutationObserver((l) => { muts += l.length; });
  mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  const f = (t) => {
    frames++; const d = t - last; if (d > 34) long++; worst = Math.max(worst, d); last = t;
    if (frames < 300) requestAnimationFrame(f);
    else { mo.disconnect(); res({ frames, long, worst: Math.round(worst), muts, nodes: document.querySelectorAll('*').length }); }
  };
  requestAnimationFrame(f);
}));
const windows = [];
for (let i = 0; i < 3; i++) windows.push(await windowStats());
const byLong = [...windows].sort((a, b) => a.long - b.long);
const stats = { ...byLong[1], worst: Math.max(...windows.map((w) => w.worst)), muts: Math.max(...windows.map((w) => w.muts)), nodes: Math.max(...windows.map((w) => w.nodes)) };
stats.windowsLongPct = windows.map((w) => +((w.long / w.frames) * 100).toFixed(1));
const longPct = (stats.long / stats.frames) * 100;
const mutPerFrame = stats.muts / stats.frames;

if (shots) {
  await page.screenshot({ path: path.join(outDir, 'shot-home.png') });
  for (const [h, name] of [[6, 'dawn'], [18.6, 'dusk'], [22, 'night']]) {
    await page.evaluate((h) => window.OCS.setHour(h), h);
    await page.waitForTimeout(1600);
    await page.screenshot({ path: path.join(outDir, `shot-${name}.png`) });
  }
  await page.evaluate(() => { window.OCS.setHour(14); window.OCS.setWeather('rain'); });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: path.join(outDir, 'shot-rain.png') });
  await page.click('.clock-chip');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(outDir, 'shot-clock.png') });
}

const result = {
  cpu,
  bootMs,
  ...stats,
  longFramePct: +longPct.toFixed(1),
  idleMutationsPerFrame: +mutPerFrame.toFixed(2),
  errors,
};
console.log(JSON.stringify(result, null, 1));
const fail = [];
if (longPct > BUDGET.longFramePct) fail.push(`long frames ${longPct.toFixed(1)}% > ${BUDGET.longFramePct}%`);
if (stats.nodes > BUDGET.domNodes) fail.push(`DOM nodes ${stats.nodes} > ${BUDGET.domNodes}`);
if (mutPerFrame > BUDGET.idleMutationsPerFrame) fail.push(`idle DOM mutations ${mutPerFrame.toFixed(2)}/frame`);
if (errors.length) fail.push(`${errors.length} console errors`);
await browser.close();
if (fail.length) { console.error('BUDGET FAIL:\n- ' + fail.join('\n- ')); process.exit(1); }
console.log('BUDGET OK');
