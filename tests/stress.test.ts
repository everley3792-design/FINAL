/**
 * P10 long-run stress: 90 game days of island life with a "player" who does
 * everything every day — claims every finished quest (and then tries again),
 * collects wages (twice), buys, sells, runs the stall and hands out gifts.
 *
 * Every money call is checked for atomicity (the balance moves by exactly the
 * amount asked, or not at all) and, at the end and every 10 days, the whole
 * document must stay sane: no NaN anywhere, needs in range, coins never
 * negative, no receipt twice, every list bounded, and a save small enough to
 * write in one go.
 */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { demoCharacters } from '../src/sim/character';
import { newLifeDoc } from '../src/sim/life';
import { Sim } from '../src/sim/sim';
import { newDoc, type SaveDoc } from '../src/core/save';
import { buy, sell, shopToday, transact, bagOf, value, type TxResult } from '../src/econ/econ';
import { board, claim } from '../src/econ/quests';
import { listItem, tickStall, stall, MAX_LISTINGS, fair } from '../src/econ/workshop';
import { festivalOn } from '../src/econ/festivals';
import { giftable } from '../src/econ/gifts';
import { see, track, tally } from '../src/econ/tally';
import { ITEMS } from '../src/sim/items';

const HOUR = 3_600_000;
function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** every number anywhere in the document is finite */
function nonFinite(v: unknown, path = '$', out: string[] = []): string[] {
  if (typeof v === 'number' && !Number.isFinite(v)) out.push(path);
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) nonFinite(x, `${path}.${k}`, out);
  return out;
}

function run(days: number, seed: number) {
  const rand = mulberry(seed);
  const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
  let fake = new Date(2026, 4, 11, 6).getTime();
  const clock = new GameClock(defaultClock(fake), () => fake);
  const recs = demoCharacters(fake);
  const save: SaveDoc = newDoc(fake);
  save.characters = recs;
  const doc = (save.life = newLifeDoc(clock.now()));
  const sim = new Sim(clock, () => [], () => recs);
  sim.rand = rand;
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  doc.chars[recs[0].id].job = 'barista';
  doc.chars[recs[1].id].job = 'florist';

  const stats = { tx: 0, ok: 0, refused: 0, broken: [] as string[], doublePaid: 0, claims: 0, wages: 0, sales: 0, festClaims: [] as string[], festBoard: [] as string[], msPerDay: 0, checks: [] as string[] };
  /** a money call must move the balance by exactly what it asked for, or not at all */
  const atomic = (label: string, want: number, f: () => TxResult) => {
    const c0 = save.ledger.coins, r0 = save.ledger.receipts.length, bag0 = JSON.stringify(bagOf(save));
    const r = f();
    stats.tx++;
    if (r.ok) {
      stats.ok++;
      if (want !== Number.MIN_SAFE_INTEGER && save.ledger.coins - c0 !== want) stats.broken.push(`${label}: ${save.ledger.coins - c0} ≠ ${want}`);
    } else {
      stats.refused++;
      if (save.ledger.coins !== c0 || JSON.stringify(bagOf(save)) !== bag0 || (save.ledger.receipts.length !== r0 && r.reason !== 'duplicate')) stats.broken.push(`${label}: refused (${r.reason}) but changed the save`);
    }
    if (save.ledger.coins < 0) stats.broken.push(`${label}: coins went negative`);
    return r;
  };
  sim.onWork = (id, job, day) => {
    const pay = () => atomic('wage', 80, () => transact(save, `job:${id}:${day}`, 'wage', { coins: 80 }, clock.now(), day));
    if (pay().ok) stats.wages++;
    if (pay().ok) stats.doublePaid++;
  };

  const t0 = performance.now();
  let lastDay = clock.dayIndex();
  for (let h = 0; h < days * 24; h += 2) {
    fake += 2 * HOUR;
    const gap = (clock.now() - doc.lastTick) / HOUR;
    doc.lastTick = clock.now();
    sim.catchUp(gap, true);
    const day = clock.dayIndex(), now = clock.now(), date = clock.date(), hour = date.getHours();
    const fest = festivalOn(date);
    if (fest && see(doc, 'festday:' + fest.id + ':' + date.getFullYear(), now)) { track(doc, day, 'fest:' + fest.id); see(doc, 'fest:' + fest.id, now); }
    // the stall sells while the island lives
    for (const l of tickStall(save, now, day, rand)) { stats.sales++; void l; }
    if (hour === 20) {
      // the player's evening: claim everything finished, then try again (must be refused)
      const b = board(save, day, date, clock.season());
      for (const q of b.fest) if (!stats.festBoard.includes(q.key)) stats.festBoard.push(q.key);
      for (const q of [...b.daily, ...b.weekly, ...b.fest, ...b.ach].filter((x) => x.done && !x.claimed)) {
        const r = atomic('claim ' + q.key, q.def.coins, () => claim(save, q.key, now, day, date, clock.season()));
        if (r.ok) { stats.claims++; if (q.key.startsWith('f')) stats.festClaims.push(q.key); }
        if (claim(save, q.key, now, day, date, clock.season()).ok) stats.doublePaid++;
      }
      // shop: something on offer today, when there's money for it
      const offers = shopToday(day, fest?.id).filter((o) => o.price <= save.ledger.coins - 50 && !(o.good.once && (bagOf(save)[o.good.id] ?? 0) > 0));
      if (offers.length) { const o = offers[Math.floor(rand() * offers.length)]; atomic('buy ' + o.good.id, -o.price, () => buy(save, o.good.id, 1, day, now, fest?.id)); }
      // a purchase that can't be afforded is refused without side effects
      atomic('buy too much', 0, () => buy(save, shopToday(day, fest?.id)[0].good.id, 999, day, now, fest?.id));
      // sell one of whatever there's most of (keeping one)
      const bag = Object.entries(bagOf(save)).filter(([k, n]) => n > 1 && value(k) > 0).sort((a, b) => b[1] - a[1]);
      if (bag.length) { const [id] = bag[0]; atomic('sell ' + id, value(id), () => sell(save, id, 1, day, now)); }
      // put something on the stall every few days
      const things = Object.entries(bagOf(save)).filter(([k, n]) => n > 0 && value(k) > 0 && ITEMS.some((i) => i.id === k));
      if (day % 3 === 0 && things.length && stall(save).list.length < MAX_LISTINGS) { const [id] = things[0]; atomic('list ' + id, Number.MIN_SAFE_INTEGER, () => listItem(save, id, fair(save, id), now, day)); }
      // a gift to someone
      const gifts = Object.entries(bagOf(save)).filter(([k, n]) => n > 0 && giftable(k));
      if (gifts.length) {
        const [id] = gifts[Math.floor(rand() * gifts.length)], who = recs[Math.floor(rand() * recs.length)].id;
        atomic('gift ' + id, 0, () => transact(save, `gift:${who}:${now}:${id}`, 'gift', { items: { [id]: -1 }, also: () => track(doc, day, 'gift') }, now, day));
      }
    }
    if (day !== lastDay && day % 10 === 0) stats.checks.push(...sane(save).map((s) => `day ${day}: ${s}`));
    lastDay = day;
  }
  stats.msPerDay = (performance.now() - t0) / days;
  spy.mockRestore();
  return { save, doc, sim, recs, stats };
}

/** what must hold for any document at any time */
function sane(save: SaveDoc): string[] {
  const bad: string[] = [];
  const doc = save.life!;
  const nf = nonFinite(save);
  if (nf.length) bad.push('non-finite numbers at ' + nf.slice(0, 5).join(', '));
  if (save.ledger.coins < 0) bad.push('negative coins');
  if (new Set(save.ledger.receipts).size !== save.ledger.receipts.length) bad.push('a receipt twice');
  if (save.ledger.receipts.length > 5000) bad.push('receipts unbounded');
  if (save.ledger.log.length > 200) bad.push('ledger log unbounded');
  if (doc.journal.length > 400) bad.push('journal unbounded');
  for (const [id, c] of Object.entries(doc.chars)) {
    for (const [n, v] of Object.entries(c.needs)) if (v < 0 || v > 1) bad.push(`${id}.${n} = ${v}`);
    if (c.moodlets.length > 12) bad.push(`${id} moodlets unbounded`);
    if (c.memories.length > 80) bad.push(`${id} memories unbounded (${c.memories.length})`);
  }
  for (const [n, v] of Object.entries(bagOf(save))) if (v < 0 || !Number.isInteger(v)) bad.push(`bag ${n} = ${v}`);
  if (Object.keys(doc.quests?.claimed ?? {}).length > 400) bad.push('claimed map unbounded');
  if (stall(save).list.length > MAX_LISTINGS) bad.push('stall over capacity');
  return bad;
}

describe('90 days on the island with a busy player', () => {
  const { save, doc, recs, stats } = run(90, 2026);

  it('every money call was atomic and nothing was ever paid twice', () => {
    expect(stats.broken).toEqual([]);
    expect(stats.doublePaid).toBe(0);
    expect(stats.tx).toBeGreaterThan(400);
    expect(stats.refused).toBeGreaterThan(80);
    expect(stats.claims).toBeGreaterThan(60);
    expect(stats.wages).toBeGreaterThan(40);
  });

  it('the document stayed sane every 10 days and at the end', () => {
    expect(stats.checks).toEqual([]);
    expect(sane(save)).toEqual([]);
  });

  it('the save stays small enough to write in one go', () => {
    const bytes = new TextEncoder().encode(JSON.stringify(save)).length;
    expect(bytes).toBeLessThan(900_000);
  });

  it('life went on: summer festival claimed once, relationships, skills, collection, stall sales', () => {
    expect(stats.festBoard).toEqual(['f2026:summer']);
    expect(stats.festClaims.length).toBeLessThanOrEqual(1);
    const t = tally(doc);
    expect(t.all['fest:summer']).toBe(1);
    expect(Object.keys(doc.rels).length).toBeGreaterThan(0);
    expect(recs.every((r) => Object.values(doc.chars[r.id].skills ?? {}).some((x) => x > 0))).toBe(true);
    expect(Object.keys(doc.stuff!.dex).length).toBeGreaterThanOrEqual(8);
    expect(stats.sales).toBeGreaterThan(0);
  });

  it('a simulated day costs only milliseconds', () => {
    console.log('stress', JSON.stringify({ ...stats, broken: stats.broken.length, checks: stats.checks.length, msPerDay: +stats.msPerDay.toFixed(1), coins: save.ledger.coins, receipts: save.ledger.receipts.length, bytes: JSON.stringify(save).length, dex: Object.keys(doc.stuff!.dex).length }));
    expect(stats.msPerDay).toBeLessThan(150);
  });

  it('an old achievement can not be paid again even after its receipt ages out', () => {
    const key = Object.keys(doc.quests!.claimed).find((k) => k.startsWith('a:'))!;
    expect(key).toBeTruthy();
    const day = 9999, date = new Date(2026, 11, 1);
    save.ledger.receipts.push(...Array.from({ length: 6000 }, (_, i) => `noise:${i}`));
    save.ledger.receipts.splice(0, save.ledger.receipts.length - 5000);
    expect(save.ledger.receipts.includes('q:' + key)).toBe(false);
    const c0 = save.ledger.coins;
    expect(claim(save, key, Date.now(), day, date, 'winter').ok).toBe(false);
    expect(save.ledger.coins).toBe(c0);
  });
});
