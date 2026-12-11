import { describe, expect, it } from 'vitest';
import { age, apply, defOf, FURN, FURN_KEYS, furn, isDirty, options, stateText, tidyUp, wear } from '../src/world/furniture';
import { ROOMS } from '../src/world/rooms';
import { scoreAll, type Agent } from '../src/sim/brain';
import type { WorldView } from '../src/sim/actions';
import { newCharLife, newLifeDoc, NEEDS } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';

const never = () => 0.99, always = () => 0;
const agent = (needs: Record<string, number>): Agent => {
  const life = newCharLife(derivePersonality('a', {}, []), 0);
  for (const n of NEEDS) life.needs[n] = 0.85;
  Object.assign(life.needs, needs);
  return { id: 'a', name: 'a', life, x: 500, y: 1400, place: 'home', approachable: true, prefs: {} };
};
const day: WorldView = { hour: 14, weather: 'clear', season: 'spring', night: false };

describe('furniture database', () => {
  it('describes every piece in every house, with slots that exist there', () => {
    for (const [kind, room] of Object.entries(ROOMS)) for (const [f] of room.furniture) {
      const d = FURN[f];
      expect(d, `${kind}:${f}`).toBeDefined();
      expect(d.footprint[0] > 0 && d.footprint[1] > 0).toBe(true);
      if (d.slot) expect(room.spots[d.slot]?.length, `${kind}:${f} slot ${d.slot}`).toBeGreaterThan(0);
    }
  });
  it('footprints of standing pieces do not overlap in any house', () => {
    for (const [kind, room] of Object.entries(ROOMS)) {
      const boxes = room.furniture.filter(([f]) => !FURN[f].flat).map(([f, x, y, w]) => ({ f, l: x - (w * FURN[f].footprint[0]) / 2, r: x + (w * FURN[f].footprint[0]) / 2, t: y - w * FURN[f].footprint[1], b: y }));
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const hit = a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
        expect(hit, `${kind}: ${a.f} overlaps ${b.f}`).toBe(false);
      }
    }
  });
  it('use makes things dirty (faster for the messy, slower for the neat) and sometimes breaks them', () => {
    const doc = newLifeDoc(0);
    let n = 0;
    while (!isDirty(furn(doc, 'tub'))) { wear(doc, 'tub', [], never); n++; }
    expect(n).toBe(4);
    const messy = newLifeDoc(0); let m = 0;
    while (!isDirty(furn(messy, 'tub'))) { wear(messy, 'tub', ['messy'], never); m++; }
    const neat = newLifeDoc(0); let k = 0;
    while (!isDirty(furn(neat, 'tub'))) { wear(neat, 'tub', ['neat'], never); k++; }
    expect(m).toBeLessThan(n);
    expect(k).toBeGreaterThan(n);
    expect(wear(doc, 'tub', [], always)).toBe('broken');
    expect(furn(doc, 'tub').broken).toBe(true);
    expect(wear(doc, 'shelf', [], always)).toBeNull(); // shelves never break
  });
  it('plants dry out over game hours', () => {
    const doc = newLifeDoc(0);
    age(doc, 12);
    expect(isDirty(furn(doc, 'plant'))).toBe(false);
    age(doc, 20);
    expect(isDirty(furn(doc, 'plant'))).toBe(true);
    expect(stateText(doc, 'plant')).toContain('缺水');
    expect(options(doc, 'plant').map((o) => o.act)).toEqual(['water']);
  });
  it('開／關, 打掃, 修理 from the menu', () => {
    const doc = newLifeDoc(0);
    expect(furn(doc, 'lamp').on).toBe(true);
    expect(options(doc, 'lamp')[0].label).toBe('關燈');
    apply(doc, 'lamp', 'toggle');
    expect(stateText(doc, 'lamp')).toBe('關著');
    furn(doc, 'lamp').broken = true;
    expect(options(doc, 'lamp').map((o) => o.act)).toEqual(['fix']);
    apply(doc, 'lamp', 'toggle'); // can't switch a broken lamp
    expect(furn(doc, 'lamp').on).toBe(false);
    apply(doc, 'lamp', 'fix');
    expect(options(doc, 'lamp')[0].label).toBe('開燈');
    furn(doc, 'table').dirt = 1;
    expect(options(doc, 'table').map((o) => o.act)).toEqual(['clean']);
    apply(doc, 'table', 'clean');
    expect(furn(doc, 'table').dirt).toBe(0);
    expect(FURN_KEYS.every((k) => defOf(k))).toBe(true);
  });
  it('tidying fixes, then cleans the dirtiest, then waters the plant', () => {
    const doc = newLifeDoc(0);
    furn(doc, 'tub').broken = true;
    furn(doc, 'kitchen').dirt = 1.2;
    furn(doc, 'table').dirt = 0.6;
    furn(doc, 'plant').dirt = 0.4;
    expect(tidyUp(doc, ['neat'], always)).toEqual({ k: 'tub', act: 'fix' });
    expect(tidyUp(doc, [], always)).toEqual({ k: 'kitchen', act: 'clean' });
    expect(tidyUp(doc, [], always)).toEqual({ k: 'table', act: 'clean' });
    expect(tidyUp(doc, [], always)).toEqual({ k: 'plant', act: 'water' });
    expect(tidyUp(doc, [], always)).toBeNull();
  });
});

describe('furniture state steers the characters', () => {
  const score = (doc: ReturnType<typeof newLifeDoc>, id: string, needs: Record<string, number>) =>
    scoreAll(agent(needs), [], day, doc, [], () => 0.5).find((c) => c.act.id === id)?.score ?? 0;
  it('a broken tub cannot be used; a dirty one is less inviting', () => {
    const doc = newLifeDoc(0);
    const clean = score(doc, 'bath', { hygiene: 0.1 });
    furn(doc, 'tub').dirt = 1;
    expect(score(doc, 'bath', { hygiene: 0.1 })).toBeLessThan(clean);
    furn(doc, 'tub').broken = true;
    expect(score(doc, 'bath', { hygiene: 0.1 })).toBe(0);
  });
  it('a broken stove stops cooking', () => {
    const doc = newLifeDoc(0);
    expect(score(doc, 'cook', { fun: 0.2 })).toBeGreaterThan(0);
    furn(doc, 'kitchen').broken = true;
    expect(score(doc, 'cook', { fun: 0.2 })).toBe(0);
  });
  it('mess makes tidying more tempting', () => {
    const doc = newLifeDoc(0);
    const calm = score(doc, 'tidy', { comfort: 0.3 });
    furn(doc, 'table').dirt = 1; furn(doc, 'kitchen').dirt = 1;
    expect(score(doc, 'tidy', { comfort: 0.3 })).toBeGreaterThan(calm * 1.5);
  });
});
