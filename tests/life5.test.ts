/**
 * V3 acceptance: two months of island life with the new content switched on.
 * Bugs are watched and logged (never kept), the kitchen cooks a varied menu,
 * new crops and crafts turn up, and the new life moments really happen —
 * driven by the house, goals, the bag and the collection, not forced.
 */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { demoCharacters, type CharacterRecord } from '../src/sim/character';
import { newLifeDoc, type LifeDoc } from '../src/sim/life';
import { Sim } from '../src/sim/sim';
import { ITEM, ITEMS, RECIPES, stuff } from '../src/sim/items';
import { decoOf, place } from '../src/world/decor';
import { ROOMS } from '../src/world/rooms';
import { applyDecoSpots } from '../src/world/spots';
import { MOMENTS } from '../src/content/moments';
import { tally } from '../src/econ/tally';
import { CRAFTS } from '../src/econ/goods';

const HOUR = 3_600_000;
const T0 = new Date(2026, 4, 11, 6).getTime();
function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function run(seed: number, days: number) {
  const rand = mulberry(seed);
  const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
  let fake = T0;
  const clock = new GameClock(defaultClock(fake), () => fake);
  const recs: CharacterRecord[] = demoCharacters(fake);
  const doc: LifeDoc = newLifeDoc(clock.now());
  const sim = new Sim(clock, () => [], () => recs);
  sim.rand = rand;
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  const st = decoOf(doc);
  st.own.push('piano', 'hammock', 'telescope', 'garland', 'teaset', 'rug_fluffy');
  place(doc, 'f0', 'piano', 0); place(doc, 'f1', 'hammock', 0); place(doc, 'f2', 'telescope', 0);
  place(doc, 'w1', 'garland', 0); place(doc, 't0', 'teaset', 0); place(doc, 'rug', 'rug_fluffy', 0);
  applyDecoSpots(ROOMS.cottage, st.set);
  // the journal keeps the last 400 lines; collect everything written over the run
  const lines: string[] = [];
  let seen = 0;
  for (let h = 0; h < days * 24; h += 3) {
    fake += 3 * HOUR;
    const gap = (clock.now() - doc.lastTick) / HOUR;
    doc.lastTick = clock.now();
    sim.catchUp(gap, true);
    for (const e of doc.journal) if (e.t > seen) lines.push(e.text);
    if (doc.journal.length) seen = doc.journal[doc.journal.length - 1].t;
  }
  spy.mockRestore();
  return { doc, recs, lines };
}

describe('V3: two months of life with the new content', () => {
  const { doc, lines } = run(11, 60);
  const s = stuff(doc);
  const fired = new Set(doc.journal.map((j) => j.ev).filter((e): e is string => !!e));
  const moments = MOMENTS.filter((e) => fired.has(e.id));
  if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.V3_STATS) {
    const t = tally(doc);
    console.log(JSON.stringify({
      moments: moments.length, byFam: moments.reduce((o, e) => ((o[e.id.split(':')[0]] = (o[e.id.split(':')[0]] ?? 0) + 1), o), {} as Record<string, number>),
      ids: moments.map((e) => e.id),
      bugs: ITEMS.filter((i) => i.kind === 'bug' && s.dex[i.id]).map((i) => `${i.id}×${s.dex[i.id].n}`),
      dishes: RECIPES.filter((r) => t.all['dish:' + r.id]).map((r) => `${r.id}×${t.all['dish:' + r.id]}`),
      crops: Object.keys(s.dex).filter((k) => ITEM.get(k)?.kind === 'crop'),
      crafts: CRAFTS.filter((c) => t.seen['craft:' + c.id]).map((c) => c.id),
      dex: Object.keys(s.dex).length,
      acts: Object.fromEntries(['bugs', 'fr_bugs', 'bc_fish', 'garden', 'cook', 'craft', 'read', 'fr_hike', 'bench'].map((a) => [a, Object.values(doc.chars).reduce((n, c) => n + (c.counters['a:' + a] ?? 0), 0)])),
      allActs: Object.values(doc.chars).reduce((n, c) => n + Object.entries(c.counters).filter(([k]) => k.startsWith('a:')).reduce((m, [, v]) => m + v, 0), 0),
    }, null, 1));
  }

  it('bugs are watched and logged, never kept in the bag', () => {
    const bugs = ITEMS.filter((i) => i.kind === 'bug' && s.dex[i.id]);
    expect(bugs.length).toBeGreaterThanOrEqual(4);
    for (const b of bugs) expect(s.bag[b.id] ?? 0, b.id).toBe(0);
    expect(lines.some((t) => /看到了.+(放牠走|圖鑑)/.test(t))).toBe(true);
  });

  it('the kitchen cooks a varied menu', () => {
    const t = tally(doc);
    const dishes = RECIPES.filter((r) => (t.all['dish:' + r.id] ?? 0) > 0);
    const n = RECIPES.reduce((m, r) => m + (t.all['dish:' + r.id] ?? 0), 0);
    expect(n).toBeGreaterThanOrEqual(6);
    expect(dishes.length).toBeGreaterThanOrEqual(8);
    // no single dish is more than half of everything cooked
    for (const r of dishes) expect(t.all['dish:' + r.id] ?? 0, r.id).toBeLessThanOrEqual(Math.max(3, n * 0.5));
  });

  it('new crops grow in their season', () => {
    const fresh = ['potato', 'peas', 'corn', 'eggplant', 'watermelon', 'spinach', 'lavender'].filter((id) => s.dex[id]);
    expect(fresh.length).toBeGreaterThanOrEqual(2);
  });

  it('the new life moments happen on their own, from many families', () => {
    expect(moments.length).toBeGreaterThanOrEqual(20);
    const fams = new Set(moments.map((e) => e.id.split(':')[0]));
    expect(fams.size).toBeGreaterThanOrEqual(5);
    // the furniture in the house shows up in the story
    expect(moments.some((e) => e.when?.deco)).toBe(true);
    for (const j of doc.journal) expect(j.text).not.toMatch(/\{[a-z]+\}/);
  });

  it('every new craft is reachable from what the island gives', () => {
    for (const c of CRAFTS) for (const id of Object.keys(c.needs)) expect(ITEM.has(id), `${c.id}: ${id}`).toBe(true);
  });
});
