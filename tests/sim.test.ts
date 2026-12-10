import { describe, expect, it } from 'vitest';
import { archetype, derivePersonality, normTraits, gaitParams } from '../src/sim/personality';
import { addMoodlet, dailyHealth, emotion, growthCheck, moodValue, newCharLife, newLifeDoc, NEEDS, remember, fadeMemories, tickNeeds, urgency } from '../src/sim/life';
import { inBedTime, pick, prefsFromLikes, scoreAll, type Agent } from '../src/sim/brain';
import type { WorldView } from '../src/sim/actions';
import { SPOT } from '../src/world/spots';
import { compatibility } from '../src/sim/sim';

const pers = (id = 'a', traits: string[] = [], sl: Record<string, number> = {}) => derivePersonality(id, sl, traits);
const agent = (id: string, traits: string[] = [], needs: Partial<Record<string, number>> = {}): Agent => {
  const life = newCharLife(pers(id, traits), 0);
  for (const n of NEEDS) life.needs[n] = 0.8;
  Object.assign(life.needs, needs);
  return { id, name: id, life, x: 0, y: 0, place: 'out' as const, approachable: true, prefs: {} };
};
const day: WorldView = { hour: 13, weather: 'clear', season: 'spring', night: false };
const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };

describe('personality', () => {
  it('is deterministic per id and maps legacy traits', () => {
    const a = pers('mochi', ['dreamer', 'sleepy'], { lively: 80 });
    const b = pers('mochi', ['dreamer', 'sleepy'], { lively: 80 });
    expect(a).toEqual(b);
    expect(a.traits).toEqual(['dreamer', 'sleepy']);
    expect(Object.keys(a.dims)).toHaveLength(20);
    for (const v of Object.values(a.dims)) expect(v).toBeGreaterThanOrEqual(0), expect(v).toBeLessThanOrEqual(1);
  });
  it('enforces exclusive traits and the cap', () => {
    expect(normTraits(['chatty', 'shy', 'neat', 'messy'])).toEqual(['chatty', 'neat']);
    expect(normTraits(['chatty', 'neat', 'gentle', 'sunny', 'dreamer', 'foodie', 'curious', 'chef', 'healthy', 'jester', 'caring'])).toHaveLength(10);
  });
  it('archetype + gait are total', () => {
    expect(archetype(pers().dims).name).toBeTruthy();
    expect(gaitParams(pers('x', ['sleepy']).quirks).bob).toBeLessThan(1);
  });
});

describe('life', () => {
  it('needs decay with game time, faster for foodies', () => {
    const a = newCharLife(pers('a'), 0), f = newCharLife(pers('f', ['foodie']), 0);
    a.needs.hunger = f.needs.hunger = 1;
    tickNeeds(a, 4, 0, false);
    tickNeeds(f, 4, 0, false);
    expect(a.needs.hunger).toBeLessThan(1);
    expect(f.needs.hunger).toBeLessThan(a.needs.hunger);
  });
  it('urgency is steep near empty', () => {
    expect(urgency(0.9)).toBeLessThan(0.01);
    expect(urgency(0.1)).toBeGreaterThan(0.7);
  });
  it('moodlets drive emotion and mood', () => {
    const c = newCharLife(pers('a'), 0);
    for (const n of NEEDS) c.needs[n] = 0.8;
    const base = moodValue(c);
    addMoodlet(c, { id: 'argue', text: 'x', emo: 'grumpy', v: -0.4, hours: 2 }, 0);
    expect(emotion(c)).toBe('grumpy');
    expect(moodValue(c)).toBeLessThan(base);
  });
  it('memories reinforce instead of duplicating, and fade', () => {
    const c = newCharLife(pers('a'), 0);
    remember(c, { t: 0, kind: 'x', text: 'hi', with: [], emo: 'happy', importance: 0 });
    remember(c, { t: 1000, kind: 'x', text: 'hi', with: [], emo: 'happy', importance: 0 });
    expect(c.memories).toHaveLength(1);
    fadeMemories(c, 30);
    expect(c.memories).toHaveLength(0);
  });
  it('illness is caught under bad conditions and recovers', () => {
    const c = newCharLife(pers('a'), 0);
    c.needs.hygiene = 0.1; c.needs.energy = 0.1;
    expect(dailyHealth(c, true, () => 0.05)).toBe('caught');
    expect(c.ill).toBeTruthy();
    c.needs.energy = 1;
    let r = null; for (let i = 0; i < 5 && r !== 'recovered'; i++) r = dailyHealth(c, false, () => 0.5);
    expect(r).toBe('recovered');
  });
  it('growth proposes once and respects declines', () => {
    const c = newCharLife(pers('a'), 0);
    c.counters.garden = 30;
    const p = growthCheck('a', 'A', c, [], 0);
    expect(p?.trait).toBe('greenthumb');
    expect(growthCheck('a', 'A', c, [p!], 0)).toBeNull();
    c.noPropose.push('greenthumb');
    expect(growthCheck('a', 'A', c, [], 0)).toBeNull();
  });
});

describe('utility AI', () => {
  it('a hungry character goes for food', () => {
    const a = agent('a', [], { hunger: 0.05 });
    const top = scoreAll(a, [a], day, newLifeDoc(0), [], () => 0.5)[0];
    expect(top.act.tags).toContain('eat');
  });
  it('bedtime means going home to sleep (except night owls)', () => {
    const night: WorldView = { hour: 0, weather: 'clear', season: 'spring', night: true };
    expect(scoreAll(agent('a'), [], night, newLifeDoc(0), [], () => 0.5)[0].act.id).toBe('sleep_home');
    expect(inBedTime(0, ['nightowl'])).toBe(false);
  });
  it('a lonely extrovert seeks company; a quarrel is followed by making up', () => {
    const a = agent('a', ['chatty'], { social: 0.05 }), b = agent('b');
    const doc = newLifeDoc(0);
    expect(scoreAll(a, [a, b], day, doc, [], () => 0.5)[0].partner).toBe('b');
    expect(scoreAll(a, [a, b], day, doc, [], () => 0.5).some((c) => c.act.id === 'makeup')).toBe(false);
    // making up follows an actual unresolved fight (the relationship's state), not just a memory of one
    remember(a.life, { t: 0, kind: 'argue', text: 'x', with: ['b'], emo: 'grumpy', importance: 0.6 });
    doc.rels['a|b'] = { fam: 0.3, aff: -0.1, last: 0, chats: 2, fight: { t: 0, cold: true, by: 'b' } };
    expect(scoreAll(a, [a, b], day, doc, [], () => 0.5).some((c) => c.act.id === 'makeup')).toBe(true);
  });
  it('spots where someone you are not speaking to hangs out lose their appeal', () => {
    const a = agent('a', [], { comfort: 0.1 }), b = agent('b');
    const doc = newLifeDoc(0);
    const bench = (xs: Agent[]) => scoreAll(a, xs, day, doc, [], () => 0.5).find((c) => c.act.id === 'bench')!.score;
    const spot = SPOT.get('bench')!.use[0];
    Object.assign(b, { x: spot.x, y: spot.y, approachable: false });
    const calm = bench([a, b]);
    doc.rels['a|b'] = { fam: 0.3, aff: -0.5, last: 0, chats: 3, state: 'cut' };
    expect(bench([a, b])).toBeLessThan(calm * 0.5);
  });
  it('recently repeated actions are penalised; pick is among top three', () => {
    const a = agent('a', [], { hunger: 0.05 });
    const doc = newLifeDoc(0);
    const s1 = scoreAll(a, [a], day, doc, [], () => 0.5);
    const s2 = scoreAll(a, [a], day, doc, [s1[0].act.id], () => 0.5);
    expect(s2.find((c) => c.act.id === s1[0].act.id)!.score).toBeLessThan(s1[0].score);
    const p = pick(s1, seq([0.99]));
    expect(s1.slice(0, 3)).toContain(p);
  });
  it('free-text likes become preferences', () => {
    expect(prefsFromLikes(['看星星', '午睡'], ['下雨'])).toMatchObject({ stars: 1.35, rest: 1.35, rain: 0.6 });
  });
  it('compatibility is symmetric and bounded', () => {
    const a = agent('a').life, b = agent('b', ['hothead']).life;
    expect(compatibility(a, b)).toBeCloseTo(compatibility(b, a));
    expect(compatibility(a, a)).toBeLessThanOrEqual(1);
  });
});
