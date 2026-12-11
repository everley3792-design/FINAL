/** P9 in the living world: jobs, skills, crafting, gifts and wishes driven by the sim. */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock, dayOf } from '../src/core/clock';
import { demoCharacters, type CharacterRecord } from '../src/sim/character';
import { newCharLife, newLifeDoc, type LifeDoc } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';
import { scoreAll, prefsFromLikes, type Agent } from '../src/sim/brain';
import { ACTION, type WorldView } from '../src/sim/actions';
import { Sim } from '../src/sim/sim';
import { gain, stuff } from '../src/sim/items';
import { JOBS } from '../src/econ/jobs';
import { tally } from '../src/econ/tally';
import { level, SKILLS } from '../src/econ/skills';
import { giftable, pickWish, taste } from '../src/econ/gifts';
import { GOODS } from '../src/econ/goods';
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

const D = dayOf(new Date(2026, 4, 12).getTime());
function agent(id: string, seed: number, doc: LifeDoc): Agent {
  const r = mulberry(seed);
  const sl = Object.fromEntries(['lively', 'social', 'expr', 'pace', 'indep', 'friendly'].map((k) => [k, Math.round(r() * 100)]));
  const life = (doc.chars[id] = newCharLife(derivePersonality(id, sl, []), D));
  return { id, name: id, life, x: 500, y: 1500, place: 'out', approachable: true, prefs: {} };
}

describe('jobs', () => {
  it('the work action is only for the one holding the job, on shift, once a day', () => {
    for (const j of JOBS) {
      const doc = newLifeDoc(0);
      const a = agent('w', 3, doc);
      const day = j.days[0];
      const w: WorldView = { hour: j.hours[0] + 1, weather: 'clear', season: 'spring', night: false, dow: day, day: D };
      const has = () => scoreAll(a, [a], w, doc, []).some((c) => c.act.id === 'job_' + j.id);
      expect(has(), `${j.id}: nobody holds it`).toBe(false);
      a.life.job = j.id;
      expect(has(), `${j.id}: on shift`).toBe(true);
      expect(scoreAll(a, [a], { ...w, hour: j.hours[1] + 1 }, doc, []).some((c) => c.act.id === 'job_' + j.id), `${j.id}: after hours`).toBe(false);
      const off = [0, 1, 2, 3, 4, 5, 6].find((x) => !j.days.includes(x))!;
      expect(scoreAll(a, [a], { ...w, dow: off }, doc, []).some((c) => c.act.id === 'job_' + j.id), `${j.id}: day off`).toBe(false);
      a.life.workedDay = D;
      expect(has(), `${j.id}: already worked today`).toBe(false);
      expect(ACTION.get('job_' + j.id)).toBeTruthy();
    }
  });
  it('characters with a job actually go to work (top choices on shift)', () => {
    for (const j of JOBS) {
      let top = 0;
      for (let i = 0; i < 60; i++) {
        const doc = newLifeDoc(0);
        const a = agent('w' + i, i * 7 + 1, doc);
        a.life.job = j.id;
        const w: WorldView = { hour: j.hours[0] + 1, weather: 'clear', season: 'spring', night: false, dow: j.days[1], day: D };
        if (scoreAll(a, [a], w, doc, [], mulberry(i)).slice(0, 3).some((c) => c.act.id === 'job_' + j.id)) top++;
      }
      expect(top, j.id).toBeGreaterThanOrEqual(36);
    }
  });
});

function world(days: number, seed: number, jobs = true) {
  const rand = mulberry(seed);
  const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
  let fake = new Date(2026, 4, 11, 6).getTime(); // a Monday morning
  const clock = new GameClock(defaultClock(fake), () => fake);
  const recs: CharacterRecord[] = demoCharacters(fake);
  const doc = newLifeDoc(clock.now());
  const sim = new Sim(clock, () => [], () => recs);
  sim.rand = rand;
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  if (jobs) { doc.chars[recs[0].id].job = 'barista'; doc.chars[recs[1].id].job = 'ranger'; }
  const paid: string[] = [];
  sim.onWork = (id, job, day) => paid.push(`${id}:${job}:${day}`);
  for (let h = 0; h < days * 24; h += 3) {
    fake += 3 * HOUR;
    const gap = (clock.now() - doc.lastTick) / HOUR;
    doc.lastTick = clock.now();
    sim.catchUp(gap, true);
  }
  spy.mockRestore();
  return { doc, sim, recs, paid };
}

describe('a week of island life with the economy on', () => {
  const { doc, recs, paid } = world(7, 11);
  it('shifts are worked and paid at most once per character per day', () => {
    expect(paid.length).toBeGreaterThanOrEqual(3);
    expect(new Set(paid).size).toBe(paid.length);
    const perDay = new Map<string, number>();
    for (const p of paid) { const k = p.split(':').slice(0, 1).concat(p.split(':')[2]).join(':'); perDay.set(k, (perDay.get(k) ?? 0) + 1); }
    for (const n of perDay.values()) expect(n).toBe(1);
  });
  it('the tally counts what happened (actions, tags, visits, finds) for quests', () => {
    const t = tally(doc);
    expect(Object.keys(t.all).filter((k) => k.startsWith('act:')).length).toBeGreaterThan(10);
    expect(t.all.visit ?? 0).toBeGreaterThan(0);
    expect(t.all.find ?? 0).toBeGreaterThan(0);
    expect(t.all.work ?? 0).toBe(paid.length);
  });
  it('characters gain skill experience from what they do', () => {
    for (const r of recs) {
      const sk = doc.chars[r.id].skills ?? {};
      expect(Object.values(sk).reduce((a, b) => a + (b ?? 0), 0), r.name).toBeGreaterThan(0);
    }
    const levels = recs.flatMap((r) => SKILLS.map((s) => level(doc.chars[r.id].skills?.[s.id] ?? 0)));
    expect(Math.max(...levels)).toBeGreaterThanOrEqual(1);
  });
  it('wishes come and go: everyone wishes for something they like', () => {
    const wished = recs.filter((r) => doc.journal.some((e) => e.who[0] === r.id && e.text.includes('好想要')));
    expect(wished.length).toBeGreaterThanOrEqual(2);
    for (const r of recs) {
      const w = doc.chars[r.id].wish;
      if (w) expect(taste(r, doc.chars[r.id], w.item), `${r.name} wishes for ${w.item}`).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('crafting', () => {
  it('materials in the bag make crafting tempting; doing it turns them into a craft', () => {
    const { doc, sim, recs } = world(0, 2, false);
    const r = recs[0], c = doc.chars[r.id];
    const a: Agent = { id: r.id, name: r.name, life: c, x: 0, y: 0, place: 'home', approachable: true, prefs: prefsFromLikes(r.persona.likes, r.persona.dislikes) };
    const w: WorldView = { hour: 14, weather: 'clear', season: 'spring', night: false, dow: 2, day: D };
    expect(scoreAll(a, [a], w, doc, []).some((x) => x.act.id === 'craft')).toBe(false);
    gain(doc, 'sea_glass', 'x', 0, 3);
    expect(scoreAll(a, [a], w, doc, []).some((x) => x.act.id === 'craft')).toBe(true);
    const out = sim.things(r.id, r.name, c, ACTION.get('craft')!, Date.now(), w, () => 0.1);
    expect(out?.text).toContain('風鈴');
    expect(stuff(doc).bag.windchime).toBe(1);
    expect(stuff(doc).bag.sea_glass ?? 0).toBe(0);
    expect(tally(doc).all.craft).toBe(1);
  });
});

describe('gift tastes', () => {
  it('are deterministic, differ between characters, and each one has loves and dislikes', () => {
    const recs = demoCharacters();
    const doc = newLifeDoc(0);
    const all = [...GOODS.map((g) => g.id), ...ITEMS.map((i) => i.id)].filter(giftable);
    const lifes = recs.map((r, i) => (doc.chars[r.id] = newCharLife(derivePersonality(r.id, { ...r.persona.sliders, lively: 30 + i * 20 }, r.persona.traits), D)));
    let differ = 0;
    for (const it of all) {
      const t = recs.map((r, i) => taste(r, lifes[i], it));
      expect(recs.map((r, i) => taste(r, lifes[i], it))).toEqual(t);
      if (new Set(t).size > 1) differ++;
    }
    expect(differ / all.length).toBeGreaterThan(0.4);
    recs.forEach((r, i) => {
      const ts = all.map((it) => taste(r, lifes[i], it));
      expect(ts.filter((t) => t === 2).length, r.name).toBeGreaterThanOrEqual(3);
      expect(ts.filter((t) => t <= -1).length, r.name).toBeGreaterThanOrEqual(3);
      const w = pickWish(r, lifes[i], mulberry(i));
      expect(w).toBeTruthy();
      expect(taste(r, lifes[i], w!)).toBeGreaterThanOrEqual(1);
    });
  });
  it('free-text likes matter: a sweet-tooth likes cake more than an old boot', () => {
    const [r] = demoCharacters();
    const c = newCharLife(derivePersonality(r.id, {}, []), D);
    expect(taste({ ...r, persona: { ...r.persona, likes: ['甜點'] } }, c, 'cake')).toBeGreaterThan(taste(r, c, 'old_boot'));
  });
});
