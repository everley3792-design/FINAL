import { describe, expect, it } from 'vitest';
import { newDoc, migrate, type SaveDoc } from '../src/core/save';
import { dayOf } from '../src/core/clock';
import { newLifeDoc, type CharLife } from '../src/sim/life';
import { gain, ITEMS, RECIPES, sight, stuff } from '../src/sim/items';
import { DECO, decoOf, slotsOf } from '../src/world/decor';
import { LOC_IDS } from '../src/world/locations';
import { buy, count, life, sell, shopToday, transact, value } from '../src/econ/econ';
import { CRAFTS, GOOD, GOODS } from '../src/econ/goods';
import { ACHIEVEMENTS, ALL_QUESTS, board, claim, DAILY, FEST_QUESTS, measure, refresh, WEEKLY, type QuestDef } from '../src/econ/quests';
import { see, tally, track, weekOf } from '../src/econ/tally';
import { FESTS, festivalOn, festYear, nextFestival } from '../src/econ/festivals';
import { fair, listItem, stall, tickStall, unlist } from '../src/econ/workshop';
import { level, learn, xpFor } from '../src/econ/skills';

const T0 = new Date(2026, 4, 12, 10, 0).getTime(); // a plain Tuesday in May (no festival)
const DAY0 = dayOf(T0);
const fresh = (): SaveDoc => { const s = newDoc(T0); s.life = newLifeDoc(T0); return s; };
const seq = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const coins = (s: SaveDoc) => s.ledger.coins;

describe('transact (one atomic path for money and things)', () => {
  it('applies coins, items, receipt and the caller flag together', () => {
    const s = fresh();
    let flag = false;
    const r = transact(s, 'test:1', '測試', { coins: 50, items: { scallop: 2 }, also: () => { flag = true; } }, T0, DAY0);
    expect(r.ok).toBe(true);
    expect(coins(s)).toBe(150);
    expect(count(s, 'scallop')).toBe(2);
    expect(s.ledger.receipts).toContain('test:1');
    expect(flag).toBe(true);
    expect(stuff(life(s)).dex.scallop).toBeTruthy();
  });
  it('refuses a duplicate receipt and changes nothing', () => {
    const s = fresh();
    transact(s, 'x', '一次', { coins: 10 }, T0, DAY0);
    const before = JSON.stringify(s);
    const r = transact(s, 'x', '兩次', { coins: 10, also: () => { throw new Error('must not run'); } }, T0, DAY0);
    expect(r).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(JSON.stringify(s)).toBe(before);
  });
  it('refuses when coins or items are short — with the reason — and changes nothing', () => {
    const s = fresh();
    const before = JSON.stringify(s);
    const a = transact(s, 'a', '太貴', { coins: -101 }, T0, DAY0);
    expect(a.ok).toBe(false);
    if (!a.ok) { expect(a.reason).toBe('insufficient'); expect(a.msg).toContain('還差 1'); }
    const b = transact(s, 'b', '沒有', { items: { pearl: -1 } }, T0, DAY0);
    expect(b.ok).toBe(false);
    if (!b.ok) { expect(b.reason).toBe('missing'); expect(b.msg).toContain('珍珠'); }
    const c = transact(s, 'c', '亂來', { items: { nope: 1 } }, T0, DAY0);
    expect(c.ok).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('shop', () => {
  it('daily picks are stable for a day, change between days, and are 30% off', () => {
    const a = shopToday(DAY0), b = shopToday(DAY0), c = shopToday(DAY0 + 1);
    const f = (o: typeof a) => o.filter((x) => x.featured).map((x) => x.good.id).join();
    expect(f(a)).toBe(f(b));
    expect(a.filter((x) => x.featured)).toHaveLength(3);
    for (const o of a.filter((x) => x.featured)) expect(o.price).toBe(Math.round(o.good.price * 0.7));
    expect([...Array(10)].some((_, i) => f(shopToday(DAY0 + i)) !== f(c))).toBe(true);
  });
  it('buy takes the price and gives the item; tools only once; festival goods only on the day', () => {
    const s = fresh();
    s.ledger.coins = 1000;
    const o = shopToday(DAY0).find((x) => x.good.id === 'bouquet')!;
    expect(buy(s, 'bouquet', 2, DAY0, T0).ok).toBe(true);
    expect(coins(s)).toBe(1000 - o.price * 2);
    expect(count(s, 'bouquet')).toBe(2);
    expect(buy(s, 'rod', 1, DAY0, T0 + 1).ok).toBe(true);
    const again = buy(s, 'rod', 1, DAY0, T0 + 2);
    expect(again).toMatchObject({ ok: false, reason: 'owned' });
    expect(buy(s, 'mooncake', 1, DAY0, T0 + 3)).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(buy(s, 'mooncake', 1, DAY0, T0 + 3, 'moon').ok).toBe(true);
    const poor = fresh();
    const r = buy(poor, 'musicbox', 1, DAY0, T0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.msg).toMatch(/金幣不夠/);
  });
  it('sell pays by rarity; tools and crafts-in-progress follow their own rules', () => {
    const s = fresh();
    gain(life(s), 'sardine', 'x', T0, 3);
    gain(life(s), 'pearl', 'x', T0);
    expect(value('sardine')).toBeLessThan(value('pearl'));
    expect(sell(s, 'sardine', 3, DAY0, T0).ok).toBe(true);
    expect(coins(s)).toBe(100 + value('sardine') * 3);
    expect(count(s, 'sardine')).toBe(0);
    expect(sell(s, 'sardine', 1, DAY0, T0 + 1)).toMatchObject({ ok: false, reason: 'missing' });
    expect(value('rod')).toBe(0);
    for (const c of CRAFTS) expect(value(c.id), c.id).toBeGreaterThan(Object.entries(c.needs).reduce((t, [k, n]) => t + value(k) * n, 0));
    for (const r of RECIPES.filter((x) => Object.keys(x.needs).length)) expect(value(r.id), r.id).toBeGreaterThan(Object.entries(r.needs).reduce((t, [k, n]) => t + value(k) * n, 0));
  });
});

describe('tally (game-clock days, legacy B5)', () => {
  it('today/this week reset on a new day/week — and on going back after a manual clock change', () => {
    const l = newLifeDoc(T0);
    track(l, DAY0, 'find', 2);
    expect(tally(l, DAY0).d.find).toBe(2);
    track(l, DAY0 + 1, 'find');
    expect(tally(l, DAY0 + 1).d.find).toBe(1);
    expect(tally(l).all.find).toBe(3);
    tally(l, DAY0 - 3); // the player moved the clock back
    expect(tally(l).d.find ?? 0).toBe(0);
    expect(tally(l).all.find).toBe(3);
    expect(weekOf(DAY0 + 7)).toBe(weekOf(DAY0) + 1);
  });
});

// ------------------------------------------------------------------ quests

/** Make a quest's goal true in this save. */
function satisfy(s: SaveDoc, q: QuestDef, day: number) {
  const l = life(s);
  const m = q.metric;
  if (!m.startsWith('$')) return track(l, day, m, q.n);
  if (m === '$dex') return ITEMS.slice(0, q.n).forEach((i) => gain(l, i.id, 'x', T0));
  if (m.startsWith('$has:')) return gain(l, m.slice(5), 'x', T0);
  if (m === '$dishes') return RECIPES.forEach((r) => gain(l, r.id, 'x', T0));
  if (m === '$places') return LOC_IDS.forEach((p) => see(l, 'place:' + p, T0));
  if (m === '$friends') { for (let i = 0; i < q.n; i++) l.rels[`a${i}|b${i}`] = { fam: 0.5, aff: 0.5, last: 0, chats: 9, state: 'friend' }; return; }
  if (m.startsWith('$seen:')) return void see(l, m.slice(6), T0);
  if (m === '$coins') { s.ledger.coins = q.n; return; }
  if (m === '$tools') { GOODS.filter((g) => g.once).forEach((g) => (stuff(l).bag[g.id] = 1)); return; }
  if (m === '$crafts') return CRAFTS.forEach((c) => see(l, 'craft:' + c.id, T0));
  if (m === '$skill') { l.chars.x = { skills: { cook: xpFor(q.n) } } as unknown as CharLife; return; }
  if (m === '$fests') return FESTS.slice(0, q.n).forEach((f) => see(l, 'fest:' + f.id, T0));
  if (m === '$bugs') return ITEMS.filter((i) => i.kind === 'bug').forEach((i) => sight(l, i.id, 'x', T0));
  if (m === '$home') {
    // a full room in one style
    const d = decoOf(l);
    const rank = (x: (typeof DECO)[number]) => (x.style === 'cozy' ? 10 : 0) + x.comfort + x.beauty;
    for (const def of [...DECO].sort((a, b) => rank(b) - rank(a))) { const slot = slotsOf(def.kind).find((k) => !d.set[k]); if (slot) { d.own.push(def.id); d.set[slot] = def.id; } }
    return;
  }
  if (m === '$gallery') { const d = decoOf(l); d.own.push('art:w1', 'art:w2'); d.set.w0 = 'art:w1'; d.set.w1 = 'art:w2'; return; }
  throw new Error('unknown metric ' + m);
}

/** A day on which this quest is offered, and its instance key there. */
function offer(s: SaveDoc, q: QuestDef): { day: number; date: Date; key: string } {
  if (q.kind === 'festival') {
    const f = FESTS.find((x) => x.id === q.fest)!;
    const [m, d] = f.days[0];
    const date = new Date(2026, m - 1, d, 20, 0);
    return { day: dayOf(date.getTime()), date, key: `f${festYear(f, date)}:${q.id}` };
  }
  const date = new Date(T0);
  const qs = (life(s).quests ??= { claimed: {} });
  if (q.kind === 'daily') { qs.day = DAY0; qs.daily = [q.id]; return { day: DAY0, date, key: `d${DAY0}:${q.id}` }; }
  if (q.kind === 'weekly') { qs.day = DAY0; qs.daily = []; qs.week = weekOf(DAY0); qs.weekly = [q.id]; return { day: DAY0, date, key: `w${weekOf(DAY0)}:${q.id}` }; }
  return { day: DAY0, date, key: `a:${q.id}` };
}

describe('quests: one claim path, every quest, no double payout (B3)', () => {
  it('every quest can be completed and claimed exactly once', () => {
    expect(ALL_QUESTS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ALL_QUESTS.map((q) => q.kind + q.id)).size).toBe(ALL_QUESTS.length);
    for (const q of ALL_QUESTS) {
      const s = fresh();
      const { day, date, key } = offer(s, q);
      const pre = claim(s, key, T0, day, date, 'spring');
      expect(pre.ok, `${key} claimable before done`).toBe(false);
      satisfy(s, q, day);
      expect(measure(s, q, day), key).toBeGreaterThanOrEqual(q.n);
      const c0 = coins(s), items0 = Object.fromEntries(Object.keys(q.items ?? {}).map((k) => [k, count(s, k)]));
      const r = claim(s, key, T0, day, date, 'spring');
      expect(r.ok, `${key}: ${!r.ok ? r.msg : ''}`).toBe(true);
      expect(coins(s)).toBe(c0 + q.coins);
      for (const [k, n] of Object.entries(q.items ?? {})) expect(count(s, k), `${key} item ${k}`).toBe(items0[k] + n);
      expect(s.ledger.receipts).toContain('q:' + key);
      expect(life(s).quests!.claimed[key]).toBeTruthy();
      const again = claim(s, key, T0 + 1, day, date, 'spring');
      expect(again).toMatchObject({ ok: false, reason: 'duplicate' });
      expect(coins(s)).toBe(c0 + q.coins);
    }
  });

  it('a half-written claim heals itself and still never pays twice', () => {
    const q = ACHIEVEMENTS.find((x) => x.id === 'fish30')!;
    for (const lose of ['flag', 'receipt'] as const) {
      const s = fresh();
      const { day, date, key } = offer(s, q);
      satisfy(s, q, day);
      expect(claim(s, key, T0, day, date, 'spring').ok).toBe(true);
      const paid = coins(s);
      if (lose === 'flag') delete life(s).quests!.claimed[key];
      else s.ledger.receipts = s.ledger.receipts.filter((r) => r !== 'q:' + key);
      expect(claim(s, key, T0 + 5, day, date, 'spring')).toMatchObject({ ok: false, reason: 'duplicate' });
      expect(coins(s)).toBe(paid);
      expect(life(s).quests!.claimed[key]).toBeTruthy();
      expect(s.ledger.receipts).toContain('q:' + key);
    }
  });

  it('survives a reload (save → load → claim again) without paying twice', () => {
    const q = DAILY[0];
    const s = fresh();
    const { day, date, key } = offer(s, q);
    satisfy(s, q, day);
    expect(claim(s, key, T0, day, date, 'spring').ok).toBe(true);
    const loaded = migrate(JSON.parse(JSON.stringify(s)));
    expect(claim(loaded, key, T0 + 9, day, date, 'spring')).toMatchObject({ ok: false, reason: 'duplicate' });
    expect(coins(loaded)).toBe(coins(s));
  });

  it("yesterday's and last week's quests can't be claimed after the clock moves — forwards or back", () => {
    const s = fresh();
    const b = board(s, DAY0, new Date(T0), 'spring');
    expect(b.daily).toHaveLength(3);
    expect(b.weekly).toHaveLength(2);
    const d = b.daily[0];
    satisfy(s, d.def, DAY0);
    // tomorrow
    const t1 = new Date(T0 + 86_400_000);
    expect(claim(s, d.key, t1.getTime(), DAY0 + 1, t1, 'spring')).toMatchObject({ ok: false, reason: 'unavailable' });
    // back to today: the draw is the same, today's progress is gone (a different day bucket)
    const again = board(s, DAY0, new Date(T0), 'spring');
    expect(again.daily.map((q) => q.key)).toEqual(b.daily.map((q) => q.key));
    // last week's weekly
    const w = b.weekly[0];
    const t8 = new Date(T0 + 8 * 86_400_000);
    expect(claim(s, w.key, t8.getTime(), DAY0 + 8, t8, 'spring')).toMatchObject({ ok: false, reason: 'unavailable' });
  });

  it("today's draw stays put during the day even if things change; jobs and crafts only when possible", () => {
    const s = fresh();
    refresh(s, DAY0, 'spring');
    const first = [...life(s).quests!.daily!];
    life(s).chars.x = { job: 'barista' } as unknown as CharLife;
    refresh(s, DAY0, 'spring');
    expect(life(s).quests!.daily).toEqual(first);
    for (let d = 0; d < 200; d++) {
      const x = fresh();
      refresh(x, DAY0 + d, 'spring');
      expect(life(x).quests!.daily).not.toContain('work1');
      expect(life(x).quests!.daily).not.toContain('craft1');
      expect(new Set(life(x).quests!.daily).size).toBe(3);
    }
  });

  it('festival quests appear only on the festival, one per year', () => {
    const s = fresh();
    expect(board(s, DAY0, new Date(T0), 'spring').fest).toHaveLength(0);
    for (const f of FESTS) {
      for (const [m, d] of f.days) {
        const date = new Date(2027, m - 1, d, 12);
        expect(festivalOn(date)?.id).toBe(f.id);
        const fb = board(fresh(), dayOf(date.getTime()), date, 'winter');
        expect(fb.fest.map((q) => q.def.fest)).toEqual([f.id]);
      }
    }
    expect(FEST_QUESTS.map((q) => q.fest).sort()).toEqual(FESTS.map((f) => f.id).sort());
    // new year's eve and new year's day are the same festival instance
    const nye = new Date(2026, 11, 31), nyd = new Date(2027, 0, 1);
    expect(festYear(festivalOn(nye)!, nye)).toBe(festYear(festivalOn(nyd)!, nyd));
    expect(nextFestival(new Date(2026, 6, 19)).fest.id).toBe('summer');
    expect(nextFestival(new Date(2026, 6, 19)).days).toBe(1);
  });

  it('quest goals are all things the game actually counts', () => {
    const counted = new Set(['find', 'find:fish', 'cook', 'social', 'visit', 'buy', 'sell', 'gift', 'gift:love', 'photo', 'work', 'craft', 'harvest', 'wish', 'ws_sold', 'night', 'quest', 'earn', 'spend', 'make', 'make:song', 'make:poem', 'masterpiece', 'show']);
    for (const q of [...DAILY, ...WEEKLY, ...FEST_QUESTS, ...ACHIEVEMENTS]) {
      const m = q.metric;
      const ok = m.startsWith('$') || counted.has(m) || /^(act|tag|visit):[a-z_]+$/.test(m);
      expect(ok, `${q.id}: ${m}`).toBe(true);
    }
    for (const q of ALL_QUESTS) for (const k of Object.keys(q.items ?? {})) expect(GOOD.has(k) || ITEMS.some((i) => i.id === k), k).toBe(true);
  });
});

describe('workshop stall', () => {
  it('listing takes the item out; a sale pays once and removes it; unlisting gives it back', () => {
    const s = fresh();
    gain(life(s), 'conch', 'x', T0, 2);
    expect(listItem(s, 'conch', fair(s, 'conch'), T0, DAY0).ok).toBe(true);
    expect(count(s, 'conch')).toBe(1);
    expect(listItem(s, 'conch', 99999, T0, DAY0)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(listItem(s, 'conch', 1, T0, DAY0).ok).toBe(true);
    expect(count(s, 'conch')).toBe(0);
    const L = stall(s).list;
    expect(L).toHaveLength(2);
    expect(unlist(s, L[0].id, T0, DAY0).ok).toBe(true);
    expect(count(s, 'conch')).toBe(1);
    // the cheap one sells within two days, and is paid exactly once
    stall(s).at = T0;
    const sold = tickStall(s, T0 + 48 * 3_600_000, DAY0 + 2, () => 0);
    expect(sold.map((x) => x.price)).toEqual([1]);
    expect(coins(s)).toBe(101);
    expect(stall(s).list).toHaveLength(0);
    expect(tickStall(s, T0 + 96 * 3_600_000, DAY0 + 4, () => 0)).toEqual([]);
    expect(coins(s)).toBe(101);
    // a stale copy of the same listing (e.g. restored from an old backup) can't be paid again
    stall(s).list.push({ id: sold[0].id, item: 'conch', price: 1, at: T0 });
    stall(s).at = T0;
    expect(tickStall(s, T0 + 48 * 3_600_000, DAY0 + 2, () => 0)).toEqual([]);
    expect(coins(s)).toBe(101);
    expect(stall(s).list).toHaveLength(0);
  });
});

describe('skills', () => {
  it('levels follow the curve, up to 10, and report level-ups', () => {
    expect(level(0)).toBe(0);
    expect(level(xpFor(1))).toBe(1);
    expect(level(xpFor(10) + 999)).toBe(10);
    const c = { skills: {} } as unknown as CharLife;
    expect(learn(c, [['fish', 6]])).toEqual([['fish', 1]]);
    expect(learn(c, [['fish', 1]])).toEqual([]);
  });
});

describe('a month of play does not mint money from nothing', () => {
  it('claimed + earned − spent always equals the coin balance change', () => {
    const s = fresh();
    const rand = seq(7);
    let day = DAY0;
    for (let i = 0; i < 30; i++, day++) {
      const date = new Date(T0 + i * 86_400_000);
      for (const m of ['find', 'find:fish', 'cook', 'social', 'visit', 'tag:nature', 'tag:play', 'tag:rest', 'act:garden', 'act:bc_shells', 'tag:books', 'visit:cafe', 'tag:stars'])
        track(life(s), day, m, Math.floor(rand() * 4));
      gain(life(s), 'sardine', 'x', date.getTime(), 2);
      sell(s, 'sardine', 2, day, date.getTime());
      buy(s, 'onigiri', 1, day, date.getTime() + 1);
      const b = board(s, day, date, 'spring');
      for (const q of [...b.daily, ...b.weekly, ...b.ach]) if (q.done && !q.claimed) claim(s, q.key, date.getTime() + 2, day, date, 'spring');
      for (const q of [...b.daily, ...b.weekly, ...b.ach]) claim(s, q.key, date.getTime() + 3, day, date, 'spring'); // spam
    }
    const t = tally(life(s));
    expect(coins(s)).toBe(100 + (t.all.earn ?? 0) - (t.all.spend ?? 0));
    const qs = s.ledger.receipts.filter((r) => r.startsWith('q:'));
    expect(new Set(qs).size).toBe(qs.length);
  });
});
