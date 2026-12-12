// V4 end-to-end: creations and the mailbox in the real app. Characters'
// paintings, songs and poems show in 日常 → 作品; a song plays, a painting
// goes up on the wall (and stays there after a reload), favourites are kept,
// anything else sells once; a work lent to the town library hangs on its
// board and the librarian writes the next morning. A gift brings a thank-you letter with the next
// morning's post: the 📮 chip shows it, the letter opens, its attachment is
// claimed once and a reply cheers the writer up.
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
await G(() => { const g = window.OCS; g.setHour(14); g.setWeather('clear'); g.setPaused(true); g.doc.ledger.coins = 3000; g.coins.value = 3000; });

// ---- creations: the same moments the sim uses, until one of each kind is made
const made = await G(() => {
  const g = window.OCS, s = g.sim;
  const ids = g.doc.characters.map((c) => c.id);
  const w = s.world();
  const t0 = g.clock.now();
  const lines = [];
  for (let i = 0; i < 200 && new Set(g.works().map((x) => x.kind)).size < 3; i++) {
    const id = ids[i % ids.length];
    for (const k of ['deco_paint', 'deco_piano', 'deco_write']) {
      const r = s.things(id, g.whoName(id), s.life(id), { id: k, tags: [], at: 'here' }, t0 + i * 60_000 + k.length, w, Math.random);
      if (r) lines.push(r.text);
    }
  }
  s.onChange?.();
  return { kinds: [...new Set(g.works().map((x) => x.kind))].sort(), n: g.works().length, lines: lines.slice(0, 3) };
});
check('characters make paintings, songs and poems', made.kinds.join() === 'paint,poem,song', JSON.stringify(made));
check('…each told in a line with its title', made.lines.every((l) => /〈.+〉/.test(l)), made.lines.join(' / '));

await page.click('.nav-btn:has-text("日常")');
await page.locator('.daily-seg button', { hasText: '作品' }).click();
await page.waitForSelector('.wk-grid .wk-card');
check('the 作品 tab shows every work', (await page.locator('.wk-card').count()) === made.n, String(await page.locator('.wk-card').count()));
const pic = await page.locator('.wk-card.paint img.wk-pic').first().getAttribute('src');
check('a painting is drawn (its own SVG)', /^data:image\/svg\+xml/.test(pic ?? '') && decodeURIComponent(pic).includes('<svg'));
check('a poem shows its four lines', (await page.locator('.wk-card.poem .wk-poem span').first().count()) === 1 && (await page.locator('.wk-card.poem').first().locator('.wk-poem span').count()) === 4);
check('a song shows its notes', (await page.locator('.wk-card.song .wk-staff ellipse').first().count()) === 1);
await page.screenshot({ path: path.join(out, 'v4-works.png') });

// play a song
await G(() => { window.OCS.sound.played.length = 0; });
await page.locator('.wk-card.song .wk-song').first().click();
await page.waitForTimeout(200);
check('a song plays on the music box', await G(() => window.OCS.sound.played.includes('melody')), JSON.stringify(await G(() => window.OCS.sound.played)));
check('…and its notes light up while it plays', (await page.locator('.wk-staff.playing').count()) === 1);

// filters
await page.locator('.wk-filter .pill', { hasText: '詩' }).click();
check('the filter shows one kind', (await page.locator('.wk-card').count()) === (await G(() => window.OCS.works().filter((w) => w.kind === 'poem').length)) && (await page.locator('.wk-card.paint').count()) === 0);
await page.locator('.wk-filter .pill', { hasText: '全部' }).click();

// hang a painting
const paintId = await G(() => window.OCS.works().filter((w) => w.kind === 'paint').slice(-1)[0].id);
const paintCard = page.locator('.wk-card.paint').first();
const title = (await paintCard.locator('.wk-meta b').innerText()).trim();
await paintCard.locator('button', { hasText: '掛上牆' }).click();
await page.waitForTimeout(400);
const hung = await G((pid) => { const g = window.OCS; const d = g.deco(); const id = 'art:' + pid; return { own: d.own.includes(id), slot: Object.entries(d.set).find(([, v]) => v === id)?.[0] ?? null }; }, paintId);
check('掛上牆 puts the painting on a wall', hung.own && /^w[01]$/.test(hung.slot ?? ''), JSON.stringify(hung));
check('…the card now says it hangs there and can not be sold or lent', (await paintCard.locator('.q-tag').innerText()) === '掛在牆上' && (await paintCard.locator('button', { hasText: '賣' }).count()) === 0 && (await paintCard.locator('button', { hasText: '展出' }).count()) === 0);

// favourites stay home
const songCard = page.locator('.wk-card.song').first();
await songCard.locator('.wk-fav').click();
check('a favourite is marked and has no sell button', (await songCard.locator('.wk-fav.on').count()) === 1 && (await songCard.locator('button', { hasText: '賣' }).count()) === 0);
await songCard.locator('.wk-fav').click();

// sell a poem: confirm, paid once
const poem = await G(() => { const w = window.OCS.works().filter((x) => x.kind === 'poem').slice(-1)[0]; return { id: w.id, title: w.title }; });
const coins0 = await G(() => window.OCS.coins.value);
const n0 = await G(() => window.OCS.works().length);
await page.locator('.wk-card.poem').first().locator('button', { hasText: '賣' }).click();
check('selling asks first', (await page.locator('.wk-confirm').count()) === 1);
await page.locator('.wk-confirm button', { hasText: '留著' }).click();
check('…留著 changes nothing', (await G(() => window.OCS.works().length)) === n0 && (await G(() => window.OCS.coins.value)) === coins0);
await page.locator('.wk-card.poem').first().locator('button', { hasText: '賣' }).click();
await page.locator('.wk-confirm button', { hasText: '賣掉' }).click();
await page.waitForTimeout(300);
const sold = await G(() => ({ coins: window.OCS.coins.value, n: window.OCS.works().length }));
check('…賣掉 pays and the work leaves the collection', sold.coins > coins0 && sold.n === n0 - 1, JSON.stringify({ coins0, ...sold }));
check('…and pays only once', await G((id) => !window.OCS.sellWork(id), poem.id) && (await G(() => window.OCS.coins.value)) === sold.coins);

// ---- lend a song to the library's wall
const lendCard = page.locator('.wk-card.song').first();
const lendTitle = (await lendCard.locator('.wk-meta b').innerText()).trim();
const lendId = await G(() => window.OCS.works().filter((w) => w.kind === 'song').slice(-1)[0].id);
await lendCard.locator('button', { hasText: '展出' }).click();
await page.waitForTimeout(300);
check('📚 展出 lends a work to the library (no longer for sale)', await G((id) => !!window.OCS.works().find((w) => w.id === id)?.lib, lendId) && (await lendCard.locator('.wk-lib').count()) === 1 && (await lendCard.locator('button', { hasText: '賣' }).count()) === 0);
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
await page.waitForTimeout(300);
await G(() => { const g = window.OCS; g.stage.setCamMode('overview'); g.stage.setView('library'); });
await page.waitForFunction(() => window.OCS.stage.planes.library.items.some((i) => i.label === 'show'), null, { timeout: 15000 }).catch(() => {});
await page.waitForTimeout(1200);
const board = await G(() => { const g = window.OCS; const it = g.stage.planes.library.items.find((i) => i.label === 'show'); return { item: !!it, kids: it?.children.length ?? 0, cards: (g.stage.showSvg().match(/<g transform="rotate/g) ?? []).length, view: g.stage.viewPlace }; });
check('the library\'s board shows what was lent', board.item && board.kids > 0 && board.cards === 1 && board.view === 'library', JSON.stringify(board));
await page.screenshot({ path: path.join(out, 'v4-library.png') });
check('…and it can come home again', await G((id) => window.OCS.lendWork(id, false) && !window.OCS.works().find((w) => w.id === id).lib && window.OCS.lendWork(id, true), lendId));

// ---- the painting in the 佈置 dock and after a reload
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
await page.waitForTimeout(400);
await G(() => window.OCS.goInside(false));
await page.waitForTimeout(800);
await page.click('.cam-bar button[aria-label="佈置小屋"]');
await page.waitForSelector('.decor-dock');
await page.locator('.dd-slot', { hasText: '牆上・一' }).click();
check('the painting is offered for the walls in the 佈置 dock', (await page.locator('.dd-item', { hasText: title }).count()) === 1, title);
await page.screenshot({ path: path.join(out, 'v4-wall.png') });
await page.click('.decor-dock button:has-text("完成")');

// ---- the mailbox: a gift today, a thank-you letter tomorrow morning
const pal = await G(() => window.OCS.doc.characters[0]);
await G(([id]) => { const g = window.OCS; g.doc.life.stuff.bag.bouquet = 2; g.give(id, 'bouquet'); }, [pal.id]);
const queued = await G(() => window.OCS.sim.doc.mail?.pending?.length ?? 0);
const liked = await G((id) => window.OCS.sim.life(id).likesFound?.bouquet ?? null, pal.id);
check('a liked gift queues a thank-you letter (a shrug does not)', liked >= 1 ? queued === 1 : queued === 0, JSON.stringify({ liked, queued }));
if (liked < 1) await G(([id]) => window.OCS.sim.doc.mail.pending.push({ kind: 'thanks', from: id, item: 'bouquet', love: 2, t: Date.now() }), [pal.id]);
const unread0 = await G(() => window.OCS.mailUnread.value);
await G(() => { const g = window.OCS; const x = g.clock.date(); x.setDate(x.getDate() + 1); x.setHours(8, 0, 0, 0); g.clock.s.anchorGame = x.getTime(); g.clock.s.anchorReal = Date.now(); g.setPaused(false); g.touchClock?.(); });
await page.waitForFunction((n) => window.OCS.mailUnread.value > n, unread0, { timeout: 15000 }).catch(() => {});
const unread1 = await G(() => window.OCS.mailUnread.value);
check('the morning post arrives and the 📮 chip counts it', unread1 > unread0 && (await page.locator('.mail-chip .badge').innerText()) === String(unread1), `${unread0} → ${unread1}`);
await G(() => window.OCS.setPaused(true));
await page.click('.mail-chip');
await page.waitForSelector('.ml-list .ml-row');
check('the box lists the letter, unread', (await page.locator('.ml-row.new', { hasText: '謝卡' }).count()) >= 1);
await page.locator('.ml-row', { hasText: '謝卡' }).first().click();
await page.waitForSelector('.ml-paper');
const paper = await page.locator('.ml-paper').innerText();
check('the letter is in the writer\'s own words and signed', paper.includes('小花束') && paper.includes(pal.name), paper.slice(0, 120));
check('…opening it marks it read', (await G(() => window.OCS.mailUnread.value)) === unread1 - 1);
check('the librarian wrote about the lent song', await G((t) => window.OCS.letters().some((l) => l.kind === 'library' && l.title.includes(t)), lendTitle), lendTitle);
await page.screenshot({ path: path.join(out, 'v4-letter.png') });
if (await page.locator('.ml-gift button', { hasText: '收下' }).count()) {
  const bag0 = await G(() => JSON.stringify(window.OCS.doc.life.stuff.bag));
  await page.locator('.ml-gift button', { hasText: '收下' }).click();
  await page.waitForTimeout(200);
  const lid = await G(() => window.OCS.letters().find((l) => l.kind === 'thanks').id);
  check('an attachment is claimed into the bag', (await page.locator('.ml-gift .q-tag').innerText()) === '已收下' && (await G(() => JSON.stringify(window.OCS.doc.life.stuff.bag))) !== bag0);
  check('…only once', !(await G((id) => window.OCS.claimLetter(id), lid)));
} else check('a liked (not loved) gift is thanked without an attachment', (await page.locator('.ml-gift').count()) === 0);
await page.locator('.ml-choices button').first().click();
await page.waitForTimeout(200);
check('a reply is sent once and the writer is glad', (await page.locator('.ml-reply .hint').innerText()).includes('你回了') && await G((id) => window.OCS.sim.life(id).moodlets.some((m) => m.id === 'reply'), pal.id));
await page.click('.ml-back');
check('back to the box', (await page.locator('.ml-list').count()) === 1);
await G(() => window.dispatchEvent(new Event('ocs:back', { cancelable: true })));
// a closing sheet stays in the DOM for its close animation, which runs long on a busy machine
await page.waitForSelector('.ml-list', { state: 'detached', timeout: 3000 }).catch(() => {});
check('the back button closes the mailbox', (await page.locator('.ml-list').count()) === 0);

// ---- everything survives a reload
await G(() => window.OCS.flushNow?.());
await page.waitForTimeout(600);
await page.reload();
await page.waitForFunction(() => window.OCS?.ready);
const after = await G((pid) => { const g = window.OCS; const id = 'art:' + pid; return { hung: Object.values(g.deco().set).includes(id), works: g.works().length, letters: g.letters().length, replied: g.letters().some((l) => l.replied !== undefined), lent: g.works().some((w) => w.lib) }; }, paintId);
check('after a reload the painting still hangs, the song is still lent, works and letters are kept', after.hung && after.lent && after.works === sold.n && after.letters >= 1 && after.replied, JSON.stringify(after));
await G(() => window.OCS.goInside(false));
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(out, 'v4-room.png') });

check('no page errors', errors.length === 0, errors.join(' | '));
for (const [n, c, i] of ok) console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? `  (${i})` : ''}`);
const bad = ok.filter((x) => !x[1]).length;
console.log(`${ok.length - bad}/${ok.length} passed`);
await browser.close();
process.exit(bad ? 1 : 0);
