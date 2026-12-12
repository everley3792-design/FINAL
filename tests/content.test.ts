/**
 * P7 acceptance: every single piece of content can actually happen. For each
 * event we build the world its `when` asks for (hour, weather, season, place,
 * traits, mood, needs, habits, relationship, story so far), check that it is
 * eligible, fire it, and check what it leaves behind.
 */
import { describe, expect, it } from 'vitest';
import { BUILTIN, checkCustom, EventBook } from '../src/content/index';
import { DAILY } from '../src/content/daily';
import { INTERACTIONS } from '../src/content/interactions';
import { MOODS } from '../src/content/moods';
import { SPECIAL } from '../src/content/special';
import { checkPack, type EventDef } from '../src/content/schema';
import { eligible, evState, fire, tryEvent, type EventCtx } from '../src/sim/events';
import { derivePersonality } from '../src/sim/personality';
import { emotion, newCharLife, newLifeDoc, NEEDS, relKey, type JournalEntry, type LifeDoc } from '../src/sim/life';
import type { Place } from '../src/world/locations';
import { MOMENTS } from '../src/content/moments';
import { DECO, DECO_BY, decoOf, homeScore, slotsOf, type SlotId } from '../src/world/decor';
import { ITEMS, stuff } from '../src/sim/items';
import { GOAL, mindOf } from '../src/sim/mind';
import { GOOD } from '../src/econ/goods';
import { xpFor } from '../src/econ/skills';

/** Furnish the house the way a V3 event asks: its piece first, then a room in its style (or a full cosy one). */
function furnish(doc: LifeDoc, w: NonNullable<EventDef['when']>) {
  const d = decoOf(doc);
  d.set = {};
  const put = (id: string) => {
    const def = DECO_BY.get(id)!;
    const slot = slotsOf(def.kind).find((s) => !d.set[s]);
    if (!slot) return;
    if (!d.own.includes(id)) d.own.push(id);
    d.set[slot as SlotId] = id;
  };
  if (w.deco) put(w.deco[0]);
  if (w.style || w.homeStars !== undefined) {
    const style = w.style?.[0] ?? 'cozy';
    for (const def of [...DECO].filter((x) => x.style === style).sort((a, b) => b.comfort + b.beauty - (a.comfort + a.beauty))) put(def.id);
  }
}

const HOUR = 3_600_000;
const NOW = 400 * HOUR;

function stageFor(ev: EventDef) {
  const w = ev.when ?? {};
  const doc: LifeDoc = newLifeDoc(0);
  for (const id of ['a', 'b']) {
    const c = (doc.chars[id] = newCharLife(derivePersonality(id, {}, []), 0));
    c.pers.traits = [];
    for (const n of NEEDS) c.needs[n] = 0.6;
  }
  const a = doc.chars.a;
  if (w.traits?.length) a.pers.traits = [w.traits[0]];
  if (w.needs) for (const [n, [lo, hi]] of Object.entries(w.needs) as [keyof typeof a.needs, [number, number]][]) a.needs[n] = (lo + hi) / 2;
  if (w.emo?.length) {
    const e = w.emo[0];
    if (e === 'sick') a.ill = { kind: 'cold', since: 0 } as any;
    else a.moodlets.push({ id: 'force', text: 'x', emo: e, v: 0.6, until: NOW + 10 * HOUR });
  }
  if (w.counters) for (const [k, v] of Object.entries(w.counters)) a.counters[k] = v;
  if (w.prereq) for (const p of w.prereq) evState(doc).last[`a|${p}`] = 0;
  // V3: the house, the mind, the bag and the collection
  if (w.deco || w.style || w.homeStars !== undefined) furnish(doc, w);
  if (w.goal) mindOf(a).goal = { id: w.goal[0], day: 0, base: 0, target: 5, moved: 0, lastV: 0 };
  if (w.goalDone) mindOf(a).done = [{ id: w.goalDone[0], day: 0 }];
  if (w.wish) mindOf(a).want = { id: 'piano', day: 0 };
  if (w.has) stuff(doc).bag[w.has[0]] = 1;
  if (w.dex) stuff(doc).dex[w.dex[0]] = { t: 0, by: 'a', n: 1 };
  if (w.dexN) for (const it of ITEMS.slice(0, w.dexN)) stuff(doc).dex[it.id] = { t: 0, by: 'a', n: 1 };
  if (w.skill) a.skills = Object.fromEntries(Object.entries(w.skill).map(([k, v]) => [k, xpFor(v)]));
  if (ev.cast === 2) doc.rels[relKey('a', 'b')] = {
    fam: Math.max(0.5, (w.fam ?? 0) + 0.05), aff: Math.max(0.5, (w.aff ?? 0) + 0.05), last: 0, chats: 5, state: w.rel?.[0] ?? 'friend',
  };
  const log: JournalEntry[] = [];
  const ctx: EventCtx = {
    doc, now: NOW, hour: w.hours ? w.hours[0] : 12, weather: w.weather?.[0] ?? 'clear', season: w.season?.[0] ?? 'spring', fest: w.fest?.[0] ?? null,
    rand: () => 0.01, name: (id) => (id === 'a' ? '阿布' : '小橘'), journal: (e) => log.push(e),
    placeOf: () => (w.place?.[0] ?? 'out') as Place, free: () => true,
  };
  return { doc, ctx, log, b: ev.cast === 2 ? 'b' : undefined };
}

describe('content packs', () => {
  it('V3: 150+ life moments, spread over the house, goals, the garden, nature and the collection', () => {
    expect(MOMENTS.length).toBeGreaterThanOrEqual(150);
    const fam = (p: string) => MOMENTS.filter((e) => e.id.startsWith(p)).length;
    expect(fam('h:') + fam('hh:')).toBeGreaterThanOrEqual(60);
    expect(fam('g:')).toBeGreaterThanOrEqual(24);
    expect(fam('f:')).toBeGreaterThanOrEqual(16);
    expect(fam('b:') + fam('n:')).toBeGreaterThanOrEqual(28);
    expect(fam('c:')).toBeGreaterThanOrEqual(12);
    // every furniture moment names a piece that exists, every goal one a goal that exists
    for (const e of MOMENTS) for (const d of e.when?.deco ?? []) expect(DECO_BY.has(d), `${e.id}: ${d}`).toBe(true);
    for (const e of MOMENTS) {
      for (const id of e.when?.has ?? []) expect(ITEMS.some((i) => i.id === id) || GOOD.has(id), `${e.id}: ${id}`).toBe(true);
      for (const id of e.when?.dex ?? []) expect(ITEMS.some((i) => i.id === id), `${e.id}: ${id}`).toBe(true);
      for (const id of [...(e.when?.goal ?? []), ...(e.when?.goalDone ?? [])]) expect(GOAL.has(id), `${e.id}: ${id}`).toBe(true);
    }
  });

  it('reach the content targets (互動 200／日常 100／特殊 100／心情 100)', () => {
    expect(DAILY.length).toBe(100);
    expect(INTERACTIONS.length).toBeGreaterThanOrEqual(200);
    expect(MOODS.length).toBeGreaterThanOrEqual(100);
    expect(SPECIAL.length).toBeGreaterThanOrEqual(100);
  });

  it('all validate, with unique ids', () => {
    expect(checkPack(BUILTIN)).toEqual([]);
  });

  it('are not renamed copies: every narration and comment is distinct', () => {
    const text = new Map<string, string>();
    for (const e of BUILTIN) {
      if (e.category === 'mood') continue;
      expect(text.get(e.text), `${e.id} repeats ${text.get(e.text)}`).toBeUndefined();
      text.set(e.text, e.id);
    }
    const moods = new Set(MOODS.map((m) => m.effect!.moodlet!.text));
    expect(moods.size).toBe(MOODS.length);
  });
});

describe('every event can trigger', () => {
  for (const ev of BUILTIN) {
    it(ev.id, () => {
      const { doc, ctx, log, b } = stageFor(ev);
      expect(eligible(ev, ctx, 'a', b), 'eligible in its own world').toBe(true);
      const before = JSON.stringify(doc.chars.a.moodlets);
      fire(ev, ctx, 'a', b);
      expect(evState(doc).last[`a|${ev.id}`]).toBe(NOW);
      if (ev.category === 'mood') {
        expect(log).toHaveLength(0);
        expect(JSON.stringify(doc.chars.a.moodlets)).not.toBe(before);
      } else {
        expect(log).toHaveLength(1);
        const e = log[0];
        expect(e.ev).toBe(ev.id);
        expect(e.sfx).toBeTruthy();
        expect(e.cmt).toBeTruthy();
        for (const s of [e.text, e.cmt!]) expect(s, `${ev.id} left a placeholder`).not.toMatch(/\{[a-z]+\}/);
        if (b) expect(e.text).toContain('小橘');
      }
      for (const c of Object.values(doc.chars)) {
        for (const m of c.moodlets) expect(m.text).not.toMatch(/\{[a-z]+\}/);
        for (const m of c.memories) expect(m.text).not.toMatch(/\{[a-z]+\}/);
      }
      // not again right away
      expect(eligible(ev, ctx, 'a', b)).toBe(false);
    });
  }
});

describe('conditions really gate', () => {
  it('hours, weather, place, traits and relationship each exclude', () => {
    let n = 0;
    for (const ev of BUILTIN) {
      const w = ev.when;
      if (!w) continue;
      const probe = (mut: (ctx: EventCtx, doc: LifeDoc) => void) => {
        const { ctx, doc, b } = stageFor(ev);
        mut(ctx, doc);
        expect(eligible(ev, ctx, 'a', b), ev.id).toBe(false);
        n++;
      };
      if (w.hours && !(w.hours[0] === 0 && w.hours[1] === 24)) probe((c) => (c.hour = (w.hours![1] + 0.5) % 24 === w.hours![0] ? 99 : (w.hours![1] + 0.5) % 24));
      if (w.weather && !w.weather.includes('fog')) probe((c) => (c.weather = 'fog'));
      if (w.place?.length === 1) probe((c) => (c.placeOf = () => (w.place![0] === 'home' ? 'out' : 'home')));
      if (w.traits) probe((_c, d) => (d.chars.a.pers.traits = []));
      if (w.fest) { probe((c) => (c.fest = null)); probe((c) => (c.fest = w.fest![0] === 'summer' ? 'winter' : 'summer')); }
      if (w.rel && !w.rel.includes('cut')) probe((_c, d) => (d.rels[relKey('a', 'b')].state = 'cut'));
      if (w.prereq) probe((_c, d) => (evState(d).last = {}));
      if (w.deco || w.style || w.homeStars) probe((_c, d) => (decoOf(d).set = {}));
      if (w.goal) probe((_c, d) => (mindOf(d.chars.a).goal = undefined));
      if (w.goalDone) probe((_c, d) => (mindOf(d.chars.a).done = []));
      if (w.wish) probe((_c, d) => (mindOf(d.chars.a).want = undefined));
      if (w.has) probe((_c, d) => (stuff(d).bag = {}));
      if (w.dex || w.dexN) probe((_c, d) => (stuff(d).dex = {}));
      if (w.skill) probe((_c, d) => (d.chars.a.skills = {}));
    }
    expect(n).toBeGreaterThan(200);
  });

  it('V3 conditions: the house, goals, wishes, the bag, the log and skills each exclude', () => {
    const uses = (k: keyof NonNullable<EventDef['when']>) => MOMENTS.filter((e) => e.when?.[k] !== undefined).length;
    for (const k of ['deco', 'style', 'homeStars', 'goal', 'goalDone', 'wish', 'has', 'dex', 'dexN', 'skill'] as const) expect(uses(k), k).toBeGreaterThan(0);
    // the wrong style does not count, and a half-done room is not five stars
    const cozy = MOMENTS.find((e) => e.id === 'h:style_cozy')!;
    const { ctx, doc } = stageFor(cozy);
    expect(homeScore(doc).main).toBe('cozy');
    furnish(doc, { style: ['retro'] });
    expect(eligible(cozy, ctx, 'a')).toBe(false);
    const proud = MOMENTS.find((e) => e.id === 'h:proud')!;
    const p = stageFor(proud);
    expect(eligible(proud, p.ctx, 'a')).toBe(true);
    decoOf(p.doc).set = { w0: 'pic_landscape', t0: 'vase_daisy' };
    expect(eligible(proud, p.ctx, 'a')).toBe(false);
    // a skill one level short is not enough
    const sc = MOMENTS.find((e) => e.id === 'f:scarecrow')!;
    const q = stageFor(sc);
    q.doc.chars.a.skills = { garden: xpFor(3) };
    expect(eligible(sc, q.ctx, 'a')).toBe(false);
  });

  it('nobody gets an event while not free', () => {
    const { ctx } = stageFor(DAILY[0]);
    ctx.free = () => false;
    expect(tryEvent(ctx, 'a', BUILTIN, new EventBook().byId, ['b'])).toBeNull();
  });
});

describe('story chains', () => {
  it('a found bird is cared for, then flies away', () => {
    const book = new EventBook();
    const first = book.byId.get('s:bird_found')!;
    const { doc, ctx } = stageFor(first);
    ctx.hour = 10; ctx.season = 'spring';
    fire(first, ctx, 'a');
    expect(evState(doc).queue.map((q) => q.id)).toContain('s:bird_care');
    const seen: string[] = [];
    for (let h = 1; h < 120 && !seen.includes('s:bird_fly'); h++) {
      ctx.now = NOW + h * HOUR;
      ctx.hour = 10;
      const q = evState(doc).queue.find((x) => x.char === 'a' && x.at <= ctx.now);
      if (!q) continue;
      const ev = tryEvent(ctx, 'a', [], book.byId, ['b']);
      if (ev) seen.push(ev.id);
    }
    expect(seen).toEqual(['s:bird_care', 's:bird_fly']);
    expect(doc.chars.a.memories.some((m) => m.text.includes('小鳥'))).toBe(true);
  });

  it('chapters never happen out of order', () => {
    const fly = new EventBook().byId.get('s:bird_fly')!;
    const { ctx, doc } = stageFor(fly);
    evState(doc).last = {};
    expect(eligible(fly, ctx, 'a')).toBe(false);
  });
});

describe('player events', () => {
  const mine = (id: string, extra: Partial<EventDef> = {}): EventDef => ({ id, category: 'daily', cast: 1, weight: 1, cooldown: 12, text: '{a}在窗邊數雨滴。', sfx: '滴答', note: '數到第一百滴就睡著了', ...extra });

  it('accepts a good pack and lets it fire', () => {
    expect(checkCustom([mine('u:rain')])).toEqual([]);
    const book = new EventBook();
    book.setCustom([mine('u:rain', { when: { who: 'a' } })]);
    const ev = book.byId.get('u:rain')!;
    expect(ev.custom).toBe(true);
    const { ctx } = stageFor(ev);
    expect(eligible(ev, ctx, 'a')).toBe(true);
    expect(eligible(ev, ctx, 'b')).toBe(false);
  });

  it('rejects duplicates, built-in ids, bad placeholders and markup', () => {
    expect(checkCustom([mine('u:x'), mine('u:x')]).some((p) => p.msg.includes('重複'))).toBe(true);
    expect(checkCustom([mine('d:stretch')]).some((p) => p.msg.includes('內建'))).toBe(true);
    expect(checkCustom([mine('u:y', { text: '{a}和{b}' })]).length).toBeGreaterThan(0);
    expect(checkCustom([mine('u:z', { note: '<img src=x>' })]).length).toBeGreaterThan(0);
    expect(checkCustom([mine('u:w', { sfx: '' })]).length).toBeGreaterThan(0);
    expect(checkCustom({ not: 'a list' }).length).toBeGreaterThan(0);
    expect(checkCustom([mine('u:f', { followups: [{ id: 'u:nowhere', hours: 1, chance: 1 }] })]).length).toBeGreaterThan(0);
  });
});

describe('mood cards change how a character feels', () => {
  it('a strong card sets the emotion', () => {
    const strong = MOODS.find((m) => Math.abs(m.effect!.moodlet!.v) >= 0.25);
    if (!strong) return;
    const { doc, ctx } = stageFor(strong);
    doc.chars.a.moodlets = [];
    fire(strong, ctx, 'a');
    expect(emotion(doc.chars.a)).toBe(strong.effect!.moodlet!.emo);
  });
});

describe('one-line mode and JSON import', async () => {
  const { quickEvent, importCustom, exportCustom } = await import('../src/content/custom');
  it('a sentence becomes a valid, triggerable event', () => {
    const ev = quickEvent({ text: '在窗邊數雨滴', sfx: '滴', freq: 'often', who: 'a' }, []);
    expect(ev.text).toBe('{a}在窗邊數雨滴');
    expect(checkCustom([ev])).toEqual([]);
    const { ctx } = stageFor(ev);
    expect(eligible(ev, ctx, 'a')).toBe(true);
    expect(quickEvent({ text: 'x', sfx: '', freq: 'rarely' }, ['u:1']).id).toBe('u:2');
  });
  it('import is all-or-nothing and round-trips through export', () => {
    const one = quickEvent({ text: '{a}哼歌', sfx: '♪', freq: 'sometimes' }, []);
    const base = [one];
    const bad = importCustom(JSON.stringify([{ ...one, id: 'u:9' }, { ...one, id: 'u:1' }]), base);
    expect(bad.ok).toBe(false);
    expect(base).toHaveLength(1);
    expect(importCustom('{oops', base).ok).toBe(false);
    const good = importCustom(JSON.stringify([{ ...one, id: 'u:9', followups: [{ id: 'u:1', hours: 2, chance: 1 }] }]), base);
    expect(good.ok && good.list.map((e) => e.id)).toEqual(['u:1', 'u:9']);
    const again = importCustom(exportCustom(good.ok ? good.list : []), []);
    expect(again.ok && again.list.length).toBe(2);
  });
});
