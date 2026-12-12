// Visual restoration + house interior + camera modes, end-to-end.
//  - the v3 cat art is used (LegacyCatRig), the island is the v3 layout
//  - camera: follow / free / overview / auto; dragging switches to free
//  - tapping the cottage walks the controlled character inside and the
//    follow camera goes in with them; indoor actions run at the furniture
//  - the 屋內/戶外 button switches views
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
await page.goto('file://' + path.join(root, 'dist/index.html') + '?quick');
await page.waitForFunction(() => window.OCS?.stage?.actors?.length === 3, null, { timeout: 30000 });
const ok = [];
const check = (name, cond, info = '') => ok.push([name, !!cond, info]);
const G = (fn, arg) => page.evaluate(fn, arg);

await G(() => { const g = window.OCS; g.setHour(10); g.setWeather('clear'); g.setSpeed(1); });
check('legacy cat art rig', await G(() => window.OCS.stage.actors.every((a) => 'tailPivot' in a.rig)));

// camera modes
await G(() => window.OCS.setCamMode('follow'));
await page.waitForTimeout(1200);
const zf = await G(() => window.OCS.stage.cam.z);
await G(() => window.OCS.setCamMode('overview'));
await page.waitForTimeout(1500);
const zo = await G(() => window.OCS.stage.cam.z);
check('overview zooms out', zo < zf * 0.8, `${zf.toFixed(2)} → ${zo.toFixed(2)}`);
await page.screenshot({ path: path.join(out, 'view-overview.png') });
await page.mouse.move(200, 400);
await page.mouse.down();
for (let i = 1; i <= 8; i++) await page.mouse.move(200 - i * 15, 400 - i * 4);
await page.mouse.up();
check('drag → free camera', (await G(() => window.OCS.stage.cam.mode)) === 'free');
await G(() => window.OCS.setCamMode('auto'));
await page.waitForTimeout(800);
check('auto camera picks someone', !!(await G(() => window.OCS.stage.cam.autoId)));

// control one character, then tap the cottage
const id = await G(() => { const g = window.OCS, a = g.stage.actors[0]; g.setControlled(a.rec.id); g.setCamMode('follow'); return a.rec.id; });
await G(() => window.OCS.setCamMode('overview'));
await page.waitForTimeout(1500);
const hs = await G(() => { const s = window.OCS.stage, r = s.house.rect; return s.toScreen(r.x + r.w / 2, r.y + r.h / 2); });
await page.mouse.click(hs.x, hs.y);
await G(() => window.OCS.setCamMode('follow'));
// characters spend time in town (V1): walking home from the library takes ~33 s
await page.waitForFunction((i) => window.OCS.actor(i).place === 'home', id, { timeout: 45000 }).catch(() => {});
await page.waitForTimeout(1200);
check('house tap → character walks inside', (await G((i) => window.OCS.actor(i).place, id)) === 'home');
check('follow camera goes inside', (await G(() => window.OCS.stage.viewPlace)) === 'home');
await page.screenshot({ path: path.join(out, 'view-inside-follow.png') });

// indoor actions are visible at the furniture
await G(() => { const g = window.OCS, as = g.stage.actors; as.forEach((a, i) => g.doAction(a.rec.id, ['eat_home', 'bath', 'tidy'][i])); });
await page.waitForFunction(() => window.OCS.stage.actors.filter((a) => a.place === 'home' && ['eat', 'sit', 'busy'].includes(a.body)).length >= 3, null, { timeout: 45000 }).catch(() => {});
const bodies = await G(() => window.OCS.stage.actors.map((a) => `${a.place}:${a.body}`));
check('indoor actions at the furniture', bodies.filter((b) => b.startsWith('home:') && !b.endsWith('walk') && !b.endsWith('idle')).length >= 3, bodies.join(','));
await G(() => window.OCS.setCamMode('overview'));
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(out, 'view-inside.png') });

// bedtime: sleep in the bed
await G(() => { const g = window.OCS; g.setHour(23.2); g.doAction(g.stage.actors[2].rec.id, 'sleep_home'); });
await page.waitForFunction(() => window.OCS.stage.actors[2].body === 'sleep', null, { timeout: 20000 }).catch(() => {});
check('sleeps in the bed', await G(() => { const a = window.OCS.stage.actors[2]; return a.place === 'home' && a.body === 'sleep' && Math.abs(a.y - 1222) < 40; }), await G(() => { const a = window.OCS.stage.actors[2]; return `${a.place} ${a.body} ${Math.round(a.x)},${Math.round(a.y)}`; }));
await page.screenshot({ path: path.join(out, 'view-inside-night.png') });

// another house kind: new furniture, and the sleeper goes to the new bed
await G(() => window.OCS.moveHome({ ...window.OCS.stage.home, kind: 'dome' }));
await page.waitForTimeout(600);
await G(() => { const g = window.OCS; g.doAction(g.stage.actors[2].rec.id, 'sleep_home'); });
await page.waitForFunction(() => { const a = window.OCS.stage.actors[2]; return a.body === 'sleep' && a.place === 'home'; }, null, { timeout: 20000 }).catch(() => {});
check('dome house: sleeps in the dome bed', await G(() => { const a = window.OCS.stage.actors[2]; return a.body === 'sleep' && (Math.hypot(a.x - 233, a.y - 1220) < 60 || Math.hypot(a.x - 367, a.y - 1223) < 60); }), await G(() => { const a = window.OCS.stage.actors[2]; return `${a.place} ${a.body} ${Math.round(a.x)},${Math.round(a.y)}`; }));
await page.screenshot({ path: path.join(out, 'view-inside-dome.png') });

// door button: back outside
await page.locator('.cam-bar .round-btn').nth(1).click();
await page.waitForTimeout(1200);
check('戶外 button → island view', (await G(() => window.OCS.stage.viewPlace)) === 'out');
await page.screenshot({ path: path.join(out, 'view-night-out.png') });
await page.locator('.cam-bar .round-btn').first().click();
await page.waitForTimeout(300);
check('camera menu has 4 modes', (await page.locator('.cam-pop button').count()) === 4);

check('no page errors', errors.length === 0, errors.join(' | '));
await browser.close();
let fail = 0;
for (const [n, p, i] of ok) { console.log(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`); if (!p) fail++; }
console.log(`${ok.length - fail}/${ok.length} passed`);
process.exit(fail ? 1 : 0);
