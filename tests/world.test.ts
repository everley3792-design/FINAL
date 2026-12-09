import { describe, expect, it } from 'vitest';
import { persp, randomSpot, walkable, X, Y } from '../src/world/space';
import { SPOTS, SPOT } from '../src/world/spots';
import { ACTIONS, ACTION, indoor, placeOf } from '../src/sim/actions';
import { scoreAll, type Agent } from '../src/sim/brain';
import { newCharLife, newLifeDoc, NEEDS } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';

const agent = (id: string, place: 'out' | 'home', x: number, y: number, needs: Record<string, number> = {}): Agent => {
  const life = newCharLife(derivePersonality(id, {}, []), 0);
  for (const n of NEEDS) life.needs[n] = 0.8;
  Object.assign(life.needs, needs);
  return { id, name: id, life, x, y, place, approachable: true, prefs: {} };
};
const day = { hour: 13, weather: 'clear', season: 'spring', night: false };

describe('world space', () => {
  it('perspective: further back is smaller, in both places', () => {
    expect(persp(Y(0.6))).toBeLessThan(persp(Y(1.0)));
    expect(persp(1150, 'home')).toBeLessThan(persp(1700, 'home'));
  });
  it('island and room are separate walkable areas', () => {
    expect(walkable(X(0.5), Y(0.85), 'out')).toBe(true);
    expect(walkable(X(0.5), Y(1.25), 'out')).toBe(false); // the sea
    expect(walkable(500, 1500, 'home')).toBe(true);
    expect(walkable(500, 800, 'home')).toBe(false); // the back wall
    expect(walkable(500, 1000, 'out')).toBe(false); // above the island: hills / sky
  });
  it('random spots stay in their place', () => {
    let s = 1;
    const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 40; i++) {
      const o = randomSpot('out', rand), h = randomSpot('home', rand);
      expect(walkable(o.x, o.y, 'out')).toBe(true);
      expect(walkable(h.x, h.y, 'home')).toBe(true);
    }
  });
  it('every spot slot is inside its own place', () => {
    for (const sp of SPOTS) for (const u of sp.use) expect([sp.id, walkable(u.x, u.y, sp.place)]).toEqual([sp.id, true]);
  });
});

describe('indoor actions', () => {
  it('home actions happen at furniture inside', () => {
    expect(placeOf(ACTION.get('eat_home')!)).toBe('home');
    expect(placeOf(ACTION.get('sleep_home')!)).toBe('home');
    expect(ACTION.get('sleep_home')!.body).toBe('sleep');
    expect(placeOf(ACTION.get('picnic')!)).toBe('out');
    expect(placeOf(ACTION.get('daydream')!)).toBeNull();
    for (const a of ACTIONS) if (a.at !== 'here' && a.at !== 'partner' && a.at !== 'wander') expect(SPOT.has(a.at)).toBe(true);
    expect(ACTIONS.filter(indoor).length).toBeGreaterThanOrEqual(5);
  });
  it('social partners must be in the same place', () => {
    const doc = newLifeDoc(0);
    const me = agent('a', 'out', X(0.5), Y(0.85), { social: 0.02 });
    const inside = agent('b', 'home', 500, 1450);
    const outside = agent('c', 'out', X(0.6), Y(0.86));
    const ch = scoreAll(me, [me, inside, outside], day, doc, [], () => 0.5).filter((c) => c.partner);
    expect(ch.length).toBeGreaterThan(0);
    expect(ch.every((c) => c.partner === 'c')).toBe(true);
  });
  it('the door counts as distance: indoor food is less attractive from far outside', () => {
    const doc = newLifeDoc(0);
    const near = agent('a', 'home', 500, 1450, { hunger: 0.1 });
    const far = agent('a', 'out', X(1.5), Y(1.0), { hunger: 0.1 });
    const s = (g: Agent) => scoreAll(g, [g], day, doc, [], () => 0.5).find((c) => c.act.id === 'eat_home')!.score;
    expect(s(near)).toBeGreaterThan(s(far));
  });
});
