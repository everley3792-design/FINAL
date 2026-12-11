/**
 * 5.0 mind: goals, daily plans, tastes, boredom, reasons — and the behaviour
 * they produce over a month (variety, town life offline, goals that finish).
 */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, dayOf, defaultClock } from '../src/core/clock';
import { demoCharacters } from '../src/sim/character';
import { newCharLife, newLifeDoc, rel, type CharLife, type LifeDoc } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';
import { Sim } from '../src/sim/sim';
import { ACTION, ACTIONS, type WorldView } from '../src/sim/actions';
import { adherence, drive, experience, explain, GOAL, GOALS, goalProgress, makePlan, mindDaily, mindOf, newGoal, replanIfRewound, SLOTS, type GoalCtx } from '../src/sim/mind';
import { isOpen } from '../src/world/locations';
import { SPOT } from '../src/world/spots';

const HOUR = 3_600_000;
function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const W = (o: Partial<WorldView> = {}): WorldView => ({ hour: 15, weather: 'clear', season: 'spring', night: false, dow: 3, day: 100, ...o });
function life(sliders: Record<string, number> = {}, traits: string[] = [], id = 'x'): CharLife {
  const c = newCharLife(derivePersonality(id, sliders, []), 100);
  c.pers.traits = traits;
  return c;
}
function ctx(c: CharLife, others: string[] = [], doc: LifeDoc = newLifeDoc(0), prefs: Record<string, number> = {}): GoalCtx {
  doc.chars.x = c;
  for (const o of others) doc.chars[o] ??= life({}, [], o);
  return { c, doc, self: 'x', others, prefs };
}

describe('goals (心願)', () => {
  it('every goal has a name, narration and a way to make progress', () => {
    expect(GOALS.length).toBeGreaterThanOrEqual(20);
    for (const g of GOALS) {
      expect(g.name && g.icon && g.start && g.done, g.id).toBeTruthy();
      expect(!!(g.keys?.length || g.measure), g.id).toBe(true);
      // something in the action table moves it (or it is about people)
      const moved = ACTIONS.some((a) => g.acts?.includes(a.id) || g.tags?.some((t) => a.tags.includes(t))) || g.social;
      expect(moved, g.id).toBe(true);
    }
  });

  it('personality decides which goals a character takes up', () => {
    const count = (c: CharLife, ids: string[]) => {
      let n = 0;
      for (let s = 1; s <= 300; s++) { const g = newGoal(ctx(structuredClone(c), ['y']), 100, mulberry(s)); if (g && ids.includes(g.id)) n++; }
      return n;
    };
    // a patient homebody vs a restless adventurer
    const calm = life({ pace: 10, lively: 15, social: 30 }, ['gardener', 'homebody']);
    calm.pers.dims.patient = 0.95; calm.pers.dims.adventurous = 0.05; calm.pers.dims.impulsive = 0.05;
    const wild = life({ pace: 90, lively: 95, social: 70 }, ['adventurous']);
    wild.pers.dims.patient = 0.05; wild.pers.dims.adventurous = 0.95; wild.pers.dims.impulsive = 0.95;
    expect(count(calm, ['gardener', 'angler', 'forestfriend'])).toBeGreaterThan(count(wild, ['gardener', 'angler', 'forestfriend']));
    expect(count(wild, ['explorer', 'beachkid', 'player', 'athlete'])).toBeGreaterThan(count(calm, ['explorer', 'beachkid', 'player', 'athlete']));
  });

  it('a goal advances with the right actions and finishes exactly once', () => {
    const c = life();
    const x = ctx(c);
    const m = mindOf(c);
    m.goal = { id: 'chef', day: 100, base: 0, target: 6, moved: 100, lastV: 0 };
    const cook = ACTION.get('cook')!;
    let done = 0;
    for (let i = 0; i < 8; i++) {
      c.counters['a:cook'] = (c.counters['a:cook'] ?? 0) + 1; // the sim counts before experience()
      const o = experience(x, cook, W(), undefined, mulberry(i + 1));
      if (o.goalDone) { done++; expect(o.goalDone.def.id).toBe('chef'); expect(i).toBe(5); }
    }
    expect(done).toBe(1);
    expect(m.goal).toBeUndefined();
    expect(m.done?.map((d) => d.id)).toEqual(['chef']);
  });

  it('a goal never counts what happened before it was taken up', () => {
    const c = life();
    c.counters['a:cook'] = 40;
    const x = ctx(c);
    const g = newGoal(x, 100, () => 0)!;
    if (g.id === 'chef') expect(goalProgress(g, x)).toBe(0);
    mindOf(c).goal = { id: 'chef', day: 100, base: 40, target: 6, moved: 100, lastV: 0 };
    expect(goalProgress(mindOf(c).goal!, x)).toBe(0);
  });

  it('the best-friend goal is about one person and finishes when they become close', () => {
    const c = life({ social: 80, friendly: 90 });
    const doc = newLifeDoc(0);
    const x = ctx(c, ['y'], doc);
    rel(doc, 'x', 'y').aff = 0.3;
    const def = GOAL.get('bestie')!;
    const who = def.pickWho!(x, () => 0);
    expect(who).toBe('y');
    const g = { id: 'bestie', day: 100, base: 0, target: 1, moved: 100, lastV: 0, who };
    expect(goalProgress(g, x)).toBeCloseTo(0.5, 1);
    rel(doc, 'x', 'y').state = 'close';
    expect(goalProgress(g, x)).toBe(1);
  });

  it('a stalled goal is let go after a while, and a new one forms', () => {
    const c = life();
    const x = ctx(c, ['y']);
    mindOf(c).goal = { id: 'angler', day: 100, base: 0, target: 8, moved: 100, lastV: 0 };
    const notes = mindDaily(x, 'X', W({ day: 140 }), () => 'Y', mulberry(3));
    expect(notes.some((n) => n.kind === 'goal-drop')).toBe(true);
    // a day of rest before the next
    expect(mindOf(c).goal).toBeUndefined();
    const next = mindDaily(x, 'X', W({ day: 141 }), () => 'Y', mulberry(4));
    expect(next.some((n) => n.kind === 'goal-new')).toBe(true);
    expect(mindOf(c).goal).toBeDefined();
  });
});

describe('daily plans (今天的打算)', () => {
  it('2–3 items in time slots where they can actually happen', () => {
    for (let s = 1; s <= 60; s++) {
      const c = life({}, [], 'p' + s);
      const x = ctx(c, ['y']);
      mindOf(c).goal = newGoal(x, 100, mulberry(s)) ?? undefined;
      const items = makePlan(x, W(), () => 'Y', mulberry(s + 99));
      expect(items.length).toBeLessThanOrEqual(3);
      const froms = items.map((i) => i.from);
      expect(new Set(froms).size, 'one thing per slot').toBe(froms.length);
      for (const it of items) {
        expect(SLOTS.some((sl) => sl[0] === it.from && sl[1] === it.to)).toBe(true);
        if (it.k === 'act') {
          const a = ACTION.get(it.v)!;
          const sp = a.at !== 'wander' && a.at !== 'here' && a.at !== 'partner' ? SPOT.get(a.at) : null;
          if (sp) expect(isOpen(sp.place, (it.from + it.to) / 2), `${a.id} open at ${it.from}`).toBe(true);
        }
      }
    }
  });

  it('a plan pulls inside its time window only, and the punctilious keep to it harder', () => {
    const c = life();
    const m = mindOf(c);
    m.plan = { day: 100, items: [{ k: 'act', v: 'bc_fish', label: '釣魚', from: 14, to: 17, why: 'goal' }] };
    const fish = ACTION.get('bc_fish')!;
    c.counters['a:bc_fish'] = 3; // not "new"
    const inside = drive(c, fish, W({ hour: 15 }));
    const before = drive(c, fish, W({ hour: 9 }));
    const otherDay = drive(c, fish, W({ hour: 15, day: 101 }));
    expect(inside).toBeGreaterThan(before * 1.5);
    expect(before).toBeCloseTo(otherDay, 5);
    const tidy = { ...c.pers.dims, meticulous: 0.95, responsible: 0.9, impulsive: 0.05 };
    const loose = { ...c.pers.dims, meticulous: 0.05, responsible: 0.1, impulsive: 0.95 };
    expect(adherence(tidy)).toBeGreaterThan(adherence(loose) + 0.5);
  });

  it('doing it ticks it off, and the day after it is looked back on', () => {
    const c = life();
    const x = ctx(c, ['y']);
    mindOf(c).plan = { day: 100, items: [
      { k: 'act', v: 'bc_fish', label: '在碼頭釣魚', from: 8, to: 11, why: 'goal' },
      { k: 'tag', v: 'books', label: '看書', from: 14, to: 17, why: 'fun' },
    ] };
    const o1 = experience(x, ACTION.get('bc_fish')!, W({ hour: 9 }), undefined, mulberry(1));
    const o2 = experience(x, ACTION.get('lb_read')!, W({ hour: 15 }), undefined, mulberry(2));
    expect(o1.planDone?.v).toBe('bc_fish');
    expect(o2.planDone?.v).toBe('books');
    const notes = mindDaily(x, 'X', W({ day: 101 }), () => 'Y', mulberry(5));
    expect(notes.find((n) => n.kind === 'plan')?.text).toContain('全都做到了');
    expect(mindOf(c).plan?.day).toBe(101);
  });

  it('a plan drawn up late at night is drawn up again if the clock is turned back', () => {
    const c = life({}, [], 'late');
    const x = ctx(c, ['y']);
    mindDaily(x, 'X', W({ hour: 23 }), () => 'Y', mulberry(3), 23);
    expect(mindOf(c).plan?.items).toEqual([]);
    expect(replanIfRewound(x, W({ hour: 22.5 }), () => 'Y', mulberry(4)), 'not rewound far enough').toBe(false);
    expect(replanIfRewound(x, W({ hour: 9 }), () => 'Y', mulberry(4))).toBe(true);
    expect(mindOf(c).plan!.items.length).toBeGreaterThanOrEqual(2);
    expect(mindOf(c).plan!.at).toBe(9);
    expect(replanIfRewound(x, W({ hour: 10 }), () => 'Y', mulberry(4)), 'only once').toBe(false);
  });
});

describe('tastes, boredom and novelty', () => {
  it('doing the same fun thing over and over gets boring, and the boredom fades with days', () => {
    const c = life();
    const x = ctx(c);
    const a = ACTION.get('bc_castle')!;
    c.counters['a:bc_castle'] = 1;
    mindOf(c);
    const fresh = drive(c, a, W());
    for (let i = 0; i < 6; i++) experience(x, a, W(), undefined, () => 0.5);
    const tired = drive(c, a, W());
    expect(tired).toBeLessThan(fresh * 0.5);
    for (let d = 1; d <= 5; d++) mindDaily(x, 'X', W({ day: 100 + d }), () => 'Y', mulberry(d));
    expect(drive(c, a, W({ day: 105 }))).toBeGreaterThan(tired * 1.5);
  });

  it('basic needs never get boring', () => {
    const c = life();
    const x = ctx(c);
    const eat = ACTION.get('eat_home')!;
    c.counters['a:eat_home'] = 1;
    mindOf(c);
    const a = drive(c, eat, W());
    for (let i = 0; i < 10; i++) experience(x, eat, W(), undefined, () => 0.5);
    expect(drive(c, eat, W()) / a).toBeGreaterThan(0.9);
  });

  it('tastes grow from how things felt, within bounds', () => {
    const c = life({}, ['stargazer']);
    const x = ctx(c);
    const a = ACTION.get('stargaze')!;
    for (let i = 0; i < 40; i++) experience(x, a, W({ hour: 22, night: true }), undefined, () => 0.9);
    const t = mindOf(c).taste!.stargaze;
    expect(t).toBeGreaterThan(0.15);
    expect(t).toBeLessThanOrEqual(0.5);
    const d = life({}, [], 'd');
    const y = ctx(d);
    for (let i = 0; i < 40; i++) experience(y, a, W({ hour: 22, night: true, weather: 'rain' }), undefined, () => 0.05);
    expect(mindOf(d).taste!.stargaze).toBeLessThan(0);
  });

  it('the curious are drawn to what they have never tried', () => {
    const cur = life(); cur.pers.dims.curious = 0.95; mindOf(cur);
    const dull = life(); dull.pers.dims.curious = 0.05; mindOf(dull);
    const a = ACTION.get('lb_globe')!;
    expect(drive(cur, a, W())).toBeGreaterThan(drive(dull, a, W()));
    cur.counters['a:lb_globe'] = 1;
    expect(drive(cur, a, W())).toBeLessThan(1.05);
  });

  it('a character with no mind yet scores exactly as before', () => {
    const c = life();
    expect(c.mind).toBeUndefined();
    for (const a of ACTIONS) expect(drive(c, a, W())).toBe(1);
  });
});

describe('reasons (想法)', () => {
  it('says why, most important first', () => {
    const c = life();
    c.needs.hunger = 0.05;
    const doc = newLifeDoc(0);
    doc.chars.x = c;
    expect(explain('x', c, ACTION.get('eat_home')!, W(), doc, undefined, () => 'Y')[0]).toBe('肚子餓了');
    const m = mindOf(c);
    m.plan = { day: 100, items: [{ k: 'act', v: 'bc_fish', label: '去碼頭釣魚', from: 14, to: 17, why: 'goal' }] };
    m.goal = { id: 'angler', day: 100, base: 0, target: 8, moved: 100, lastV: 0 };
    const why = explain('x', c, ACTION.get('bc_fish')!, W(), doc, undefined, () => 'Y');
    expect(why).toContain('今天本來就打算去碼頭釣魚');
    expect(why).toContain('為了心願「釣魚高手」');
    doc.chars.y = life({}, [], 'y');
    doc.chars.y.ill = { kind: 'cold', since: 0, severity: 0.5 };
    expect(explain('x', c, ACTION.get('care')!, W(), doc, 'y', () => '小雲')[0]).toBe('小雲看起來不太好');
  });
});

describe('a month of island life', () => {
  function month(seed: number) {
    const rand = mulberry(seed);
    const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
    let fake = new Date(2026, 4, 11, 6).getTime();
    const clock = new GameClock(defaultClock(fake), () => fake);
    const recs = demoCharacters(fake);
    const doc = newLifeDoc(clock.now());
    const sim = new Sim(clock, () => [], () => recs);
    sim.rand = rand;
    sim.attach(doc);
    for (const r of recs) sim.ensure(r);
    const acts = new Map<string, Map<string, number>>();
    type Did = (id: string, name: string, c: unknown, act: { id: string }, ...rest: unknown[]) => void;
    const host = sim as unknown as { did: Did };
    const orig = host.did.bind(sim);
    host.did = (id, name, c, act, ...rest) => {
      const m = acts.get(id) ?? new Map<string, number>();
      m.set(act.id, (m.get(act.id) ?? 0) + 1);
      acts.set(id, m);
      return orig(id, name, c, act, ...rest);
    };
    for (let h = 0; h < 30 * 24; h += 2) { fake += 2 * HOUR; sim.catchUp(2, true); }
    spy.mockRestore();
    return { doc, acts, recs };
  }

  it('characters live varied lives: many kinds of activity, none taking over, town life offline', () => {
    for (const seed of [7, 11]) {
      const { acts } = month(seed);
      const town = new Set<string>();
      for (const [id, m] of acts) {
        const tot = [...m.values()].reduce((a, b) => a + b, 0);
        const max = Math.max(...m.values());
        expect(m.size, `${id} distinct`).toBeGreaterThanOrEqual(25);
        expect(max / tot, `${id} top share`).toBeLessThanOrEqual(0.2);
        for (const k of m.keys()) if (ACTION.get(k)?.tags.includes('town')) town.add(k);
      }
      expect(town.size, 'town actions while away').toBeGreaterThanOrEqual(30);
    }
  });

  it('goals finish and get replaced; plans are made, kept and missed', () => {
    const { doc, recs } = month(23);
    const finished = recs.flatMap((r) => doc.chars[r.id].mind?.done ?? []);
    expect(finished.length).toBeGreaterThanOrEqual(3);
    expect(recs.every((r) => doc.chars[r.id].mind?.goal || (doc.chars[r.id].mind?.rest ?? 0) > 0)).toBe(true);
    const lines = doc.journal.map((j) => j.text);
    expect(lines.some((t) => t.includes('全都做到了'))).toBe(true);
    expect(lines.some((t) => t.includes('沒做成') || t.includes('沒做到'))).toBe(true);
    // every goal finished inside the journal's window (it is capped) was written down once
    const since = dayOf(doc.journal[0].t);
    const inWindow = finished.filter((d) => d.day > since).length;
    const written = doc.journal.filter((j) => j.cmt?.startsWith('心願')).length;
    expect(written).toBeGreaterThanOrEqual(inWindow);
    expect(written).toBeLessThanOrEqual(finished.length);
  });
});
