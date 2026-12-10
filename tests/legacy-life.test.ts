import { describe, expect, it } from 'vitest';
import { applyLegacyLife, legacyItems } from '../src/core/legacyLife';
import { demoCharacters } from '../src/sim/character';
import { newCharLife, newLifeDoc, relKey, type CharLife } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';

const ls = {
  'ocs.v1': {
    community: {
      pairs: {
        a: { ids: ['mochi', 'yuzu'], score: 60, count: 30, last: 5, tension: 0 },
        b: { ids: ['mochi', 'sora'], score: -24, count: 6, last: 6, tension: 8 },
        c: { ids: ['mochi', 'ghost'], score: 99, count: 99 },
        d: { ids: ['yuzu', 'yuzu'], score: 10, count: 1 },
      },
      memories: [{ ids: ['mochi', 'yuzu'], t: 10, type: 'picnic', title: '第一次野餐', text: '下了小雨' }, { ids: ['ghost'], title: 'x' }],
    },
  },
  'ocs.items.v1': {
    items: [
      { id: 'i1', name: '草莓蛋糕', emoji: '🍰', cat: 'food', qty: 3, tags: ['甜'] },
      { id: 'i2', name: '苦瓜', emoji: '🥒', cat: 'weird', qty: 0 },
      { id: 'i1', name: 'dup' },
      { id: 'i3', name: '圖', img: 'javascript:alert(1)', qty: 9999 },
    ],
    mem: { mochi: { i1: { n: 4, love: 3, no: 0 }, i2: { n: 3, love: 0, no: 2 } }, ghost: { i1: { love: 5 } } },
  },
  'ocs.eco.v1': { bond: { yuzu: 240, ghost: 50 } },
};

describe('legacy life import', () => {
  it('maps relationships, shared memories, item likes and the bond', () => {
    const chars = demoCharacters(0);
    const life = newLifeDoc(0);
    const ensure = (id: string): CharLife | null => {
      const r = chars.find((c) => c.id === id);
      if (!r) return null;
      return (life.chars[id] ??= newCharLife(derivePersonality(id, r.persona.sliders, r.persona.traits), 0));
    };
    const r = applyLegacyLife(life, chars, ensure, ls);
    expect(r.rels).toBe(2); // unknown ids and self-pairs are skipped
    const good = life.rels[relKey('mochi', 'yuzu')], bad = life.rels[relKey('mochi', 'sora')];
    expect(good.aff).toBeCloseTo(0.6);
    expect(good.fam).toBeGreaterThan(0.5);
    expect(good.chats).toBe(30);
    expect(bad.aff).toBeLessThan(-0.8);
    expect(life.chars.mochi.memories[0].text).toBe('第一次野餐：下了小雨');
    expect(life.chars.yuzu.memories[0].with).toEqual(['mochi']);
    const mochi = chars.find((c) => c.id === 'mochi')!;
    expect(mochi.persona.likes).toContain('草莓蛋糕');
    expect(mochi.persona.dislikes).toContain('苦瓜');
    expect(life.chars.yuzu.counters.bondXp).toBe(240);
    // running again changes nothing that grew since
    life.rels[relKey('mochi', 'yuzu')].chats = 50;
    applyLegacyLife(life, chars, ensure, ls);
    expect(life.rels[relKey('mochi', 'yuzu')].chats).toBe(50);
  });

  it('normalises items: no duplicates, safe images, clamped counts', () => {
    const { items, inventory } = legacyItems(ls);
    expect(items.map((i) => i.id)).toEqual(['i1', 'i2', 'i3']);
    expect(items[1].cat).toBe('custom');
    expect(items[2].img).toBeUndefined();
    expect(inventory).toEqual({ 'legacy:i1': 3, 'legacy:i3': 999 });
    expect(legacyItems({}).items).toEqual([]);
  });
});
