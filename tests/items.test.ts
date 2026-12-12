import { describe, expect, it } from 'vitest';
import type { WorldView } from '../src/sim/actions';
import { ACTION } from '../src/sim/actions';
import { canMake, cook, CROPS, eatDish, gain, growth, has, ITEMS, LOOT, progress, rainOn, RECIPES, roll, sight, stageOf, stuff, tend } from '../src/sim/items';
import { CRAFTS, GOOD } from '../src/econ/goods';
import { newLifeDoc } from '../src/sim/life';

const H = 3_600_000;
const seq = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const WORLDS: WorldView[] = [];
for (const season of ['spring', 'summer', 'autumn', 'winter']) for (const weather of ['clear', 'rain', 'cloudy', 'snow']) for (const hour of [6, 9, 14, 18, 21, 23])
  WORLDS.push({ hour, weather, season, night: hour < 6 || hour >= 19 });

describe('items', () => {
  it('every item has a way to be had: a loot table, a garden crop or a recipe', () => {
    for (const i of ITEMS) {
      const fromLoot = Object.values(LOOT).some((t) => t.drops.some((d) => d.id === i.id));
      const fromGarden = CROPS.some((c) => c.id === i.id || c.rare?.id === i.id);
      const fromKitchen = RECIPES.some((r) => r.id === i.id);
      expect(fromLoot || fromGarden || fromKitchen, i.id).toBe(true);
    }
    for (const id of Object.keys(LOOT)) expect(ACTION.has(id), `loot for unknown action ${id}`).toBe(true);
    for (const r of RECIPES) for (const id of Object.keys(r.needs)) expect(ITEMS.some((i) => i.id === id), `${r.id} needs ${id}`).toBe(true);
  });
  it('every loot drop really drops in some world (rare ones included)', () => {
    const rand = seq(3);
    const seen = new Set<string>();
    for (const act of Object.keys(LOOT)) for (let i = 0; i < 6000; i++) {
      const g = roll(act, WORLDS[i % WORLDS.length], rand);
      if (g) seen.add(g);
    }
    for (const t of Object.values(LOOT)) for (const d of t.drops) expect(seen.has(d.id), d.id).toBe(true);
  });
  it('conditions shape the catch: squid at night, tuna on summer mornings, no eel on a dry day', () => {
    const rand = seq(9);
    const catches = (w: WorldView) => { const n: Record<string, number> = {}; for (let i = 0; i < 3000; i++) { const g = roll('bc_fish', w, rand); if (g) n[g] = (n[g] ?? 0) + 1; } return n; };
    const day = catches({ hour: 14, weather: 'clear', season: 'spring', night: false });
    const night = catches({ hour: 22, weather: 'rain', season: 'spring', night: true });
    const summer = catches({ hour: 7, weather: 'clear', season: 'summer', night: false });
    expect(day.squid ?? 0).toBe(0);
    expect(night.squid).toBeGreaterThan(50);
    expect(night.eel).toBeGreaterThan(20);
    expect(day.eel ?? 0).toBe(0);
    expect(summer.tuna).toBeGreaterThan(10);
    expect(day.tuna ?? 0).toBe(0);
  });
  it('the bag and the collection log', () => {
    const doc = newLifeDoc(0);
    expect(gain(doc, 'sardine', 'a', 5)).toBe(true);
    expect(gain(doc, 'sardine', 'b', 9, 2)).toBe(false);
    expect(stuff(doc).bag.sardine).toBe(3);
    expect(stuff(doc).dex.sardine).toEqual({ t: 5, by: 'a', n: 3 });
    expect(progress(doc).found).toBe(1);
    expect(progress(doc).by.fish[0]).toBe(1);
  });
});

describe('garden', () => {
  const spring: WorldView = { hour: 10, weather: 'clear', season: 'spring', night: false };
  it('plants what the season allows, grows over game time, then is harvested', () => {
    const doc = newLifeDoc(0);
    const rand = seq(5);
    const r = tend(doc, 'a', 0, spring, rand);
    expect(r.kind).toBe('plant');
    const p = stuff(doc).garden.find((x) => x.crop)!;
    expect(CROPS.find((c) => c.id === p.crop)!.seasons).toContain('spring');
    const hours = CROPS.find((c) => c.id === p.crop)!.hours;
    expect(stageOf(p, 0)).toBe(0);
    // keep it watered every half day until ripe
    let t = 0;
    while (growth(p, t) < 1) { t += 12 * H; for (const q of stuff(doc).garden) if (q.crop) q.watered = t; }
    expect(t / H).toBeGreaterThanOrEqual(hours);
    expect(t / H).toBeLessThan(hours + 13);
    expect(stageOf(p, t)).toBe(4);
    const h = tend(doc, 'a', t, spring, rand);
    expect(h.kind).toBe('harvest');
    expect(has(doc, h.crop!, h.n)).toBe(true);
  });
  it('a dry plot grows at half speed; rain waters it', () => {
    const doc = newLifeDoc(0);
    stuff(doc).garden[0] = { crop: 'pumpkin', planted: 0, watered: 0 }; // 72 h when cared for
    expect(growth(stuff(doc).garden[0], 96 * H)).toBeCloseTo((96 - 36) / 72); // 72 h left dry count half
    rainOn(doc, 30 * H);
    expect(growth(stuff(doc).garden[0], 96 * H)).toBe(1);
  });
  it('winter only grows the hardy crops (cabbage, spinach)', () => {
    const doc = newLifeDoc(0);
    const rand = seq(2);
    for (let i = 0; i < 4; i++) tend(doc, 'a', 0, { ...spring, season: 'winter' }, rand);
    expect(stuff(doc).garden.every((p) => p.crop === 'cabbage' || p.crop === 'spinach')).toBe(true);
    for (const c of CROPS) expect(c.seasons.includes('winter'), c.id).toBe(c.id === 'cabbage' || c.id === 'spinach');
  });
});

describe('kitchen', () => {
  it('cooks the finest dish the bag allows and uses up its ingredients', () => {
    const doc = newLifeDoc(0);
    expect(cook(doc, 'a', 0).id).toBe('cookies');
    gain(doc, 'sardine', 'a', 0, 2);
    expect(canMake(doc, RECIPES.find((r) => r.id === 'grilled_fish')!)).toBe(true);
    expect(cook(doc, 'a', 0).id).toBe('grilled_fish');
    expect(has(doc, 'sardine')).toBe(false);
    gain(doc, 'bream', 'a', 0); gain(doc, 'tomato', 'a', 0, 2); gain(doc, 'chanterelle', 'a', 0);
    expect(cook(doc, 'a', 0).id).toBe('feast');
    // eating takes the most filling dish first
    expect(eatDish(doc)!.id).toBe('feast');
    expect(eatDish(doc)!.id).toBe('grilled_fish');
    expect(eatDish(doc)!.id).toBe('cookies');
    expect(eatDish(doc)).toBeNull();
  });
  it('every recipe can be cooked from things the world gives', () => {
    for (const r of RECIPES) {
      const doc = newLifeDoc(0);
      for (const [id, n] of Object.entries(r.needs)) gain(doc, id, 'a', 0, n);
      expect(cook(doc, 'a', 0).id, r.id).toBe(r.id);
    }
  });
});

describe('V3: more to grow, cook, make and find', () => {
  it('a varied kitchen: with a full larder the cook rotates dishes instead of making the same one', () => {
    const doc = newLifeDoc(0);
    for (const r of RECIPES) for (const [id, n] of Object.entries(r.needs)) gain(doc, id, 'a', 0, n * 20);
    const rand = seq(5);
    const made: string[] = [];
    for (let i = 0; i < 30; i++) made.push(cook(doc, 'a', i, rand).id);
    expect(new Set(made).size).toBeGreaterThanOrEqual(10);
    // never the same dish three times in a row
    for (let i = 2; i < made.length; i++) expect(made[i] === made[i - 1] && made[i] === made[i - 2], made.join()).toBe(false);
    // finer dishes are still likelier than plain ones
    const fine = made.filter((id) => RECIPES.find((r) => r.id === id)!.hunger >= 0.6).length;
    const plain = made.filter((id) => RECIPES.find((r) => r.id === id)!.hunger < 0.4).length;
    expect(fine).toBeGreaterThan(plain);
  });
  it('each rare variant comes up only on a crop that was watered, and its name reaches the harvest', () => {
    for (const c of CROPS.filter((x) => x.rare)) {
      let got = 0, dry = 0;
      for (let k = 0; k < 400; k++) {
        const w = { hour: 12, weather: 'clear', season: c.seasons[0], night: false } as WorldView;
        const doc = newLifeDoc(0);
        stuff(doc).garden = [{ crop: c.id, planted: 0, watered: 1000 * H - H }, { crop: c.id, planted: 0, watered: 0 }, {}, {}];
        const rand = seq(k + 1);
        const r = tend(doc, 'a', 1000 * H, w, rand);
        if (r.rare) { expect(r.rare).toBe(c.rare!.id); expect(has(doc, c.rare!.id)).toBe(true); got++; }
        const r2 = tend(doc, 'a', 1000 * H, w, rand);
        if (r2.kind === 'harvest' && r2.rare) dry++;
      }
      expect(got, c.id).toBeGreaterThan(400 * c.rare!.chance * 0.5);
      expect(dry, c.id).toBe(0);
    }
  });
  it('bugs are seen and written down, never kept', () => {
    const doc = newLifeDoc(0);
    expect(sight(doc, 'ladybug', 'a', 5)).toBe(true);
    expect(sight(doc, 'ladybug', 'b', 6)).toBe(false);
    expect(stuff(doc).dex.ladybug).toMatchObject({ by: 'a', n: 2 });
    expect(has(doc, 'ladybug')).toBe(false);
    const night = { hour: 22, weather: 'clear', season: 'summer', night: true } as WorldView;
    const noon = { hour: 12, weather: 'clear', season: 'summer', night: false } as WorldView;
    const rand = seq(4);
    const n = (act: string, w: WorldView) => { const o: Record<string, number> = {}; for (let i = 0; i < 2000; i++) { const g = roll(act, w, rand); if (g) o[g] = (o[g] ?? 0) + 1; } return o; };
    expect(n('fr_bugs', night).firefly).toBeGreaterThan(100);
    expect(n('fr_bugs', noon).firefly ?? 0).toBe(0);
    expect(n('bugs', noon).cicada).toBeGreaterThan(100);
    expect(n('bugs', { ...noon, weather: 'rain' }).snail).toBeGreaterThan(100);
    expect(ACTION.get('bugs')!.when!({ ...noon, season: 'winter' })).toBe(false);
  });
  it('every craft can be made from things the world gives, and every new find is used somewhere', () => {
    expect(CRAFTS.length).toBeGreaterThanOrEqual(16);
    for (const c of CRAFTS) {
      expect(GOOD.get(c.id)?.kind, c.id).toBe('craft');
      expect(GOOD.get(c.id)!.tags!.length, c.id).toBeGreaterThan(0);
      for (const id of Object.keys(c.needs)) expect(ITEMS.some((i) => i.id === id) || RECIPES.some((r) => r.id === id), `${c.id} needs ${id}`).toBe(true);
    }
    const used = new Set([...RECIPES, ...CRAFTS].flatMap((r) => Object.keys(r.needs)));
    for (const id of ['pinecone', 'wild_herb', 'honeycomb', 'driftwood', 'maple_leaf', 'cherry_petal', 'snow_crystal', 'meteorite', 'potato', 'peas', 'corn', 'eggplant', 'watermelon', 'sweet_potato', 'spinach', 'lavender'])
      expect(used.has(id), id).toBe(true);
  });
});
