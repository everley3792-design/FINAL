/** V2 home decoration: catalogue, buying, placing, the room's look, opinions, wishes, and furniture in daily life. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { newDoc, type SaveDoc } from '../src/core/save';
import { demoCharacters, type CharacterRecord } from '../src/sim/character';
import { newLifeDoc, type LifeDoc } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';
import { ACTION, type WorldView } from '../src/sim/actions';
import { DECO_ACTS } from '../src/sim/decoacts';
import { scoreAll, type Agent } from '../src/sim/brain';
import { newCharLife, NEEDS } from '../src/sim/life';
import { drive, explain } from '../src/sim/mind';
import { Sim } from '../src/sim/sim';
import { buyDeco } from '../src/econ/econ';
import {
  arrange, clear, DECO, DECO_BY, decoOf, decoTheme, freeSlot, homeScore, inUse, KIND_ZH, kindOfSlot, opinion, owned, place, placed,
  reaction, roomLook, SLOTS, slotsOf, STARTER, STYLES, styleTaste, wantFor, type DecoKind,
} from '../src/world/decor';
import { ROOMS } from '../src/world/rooms';
import { applyDecoSpots, SPOT, usableDeco } from '../src/world/spots';
import { ROOM_FLOOR, OBSTACLES, walkable } from '../src/world/space';
import { HOUSE } from '../src/world/houses';

const HOUR = 3_600_000;
const T0 = new Date(2026, 4, 11, 6).getTime();
function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const fresh = (coins = 10_000): SaveDoc => { const s = newDoc(T0); s.life = newLifeDoc(T0); s.ledger.coins = coins; return s; };
const dims = (seed: number) => { const r = mulberry(seed); return derivePersonality('p' + seed, Object.fromEntries(['lively', 'social', 'expr', 'pace', 'indep', 'friendly'].map((k) => [k, Math.round(r() * 100)])), []).dims; };
const PIECES = DECO.filter((d) => d.kind === 'wall' || d.kind === 'floor' || d.kind === 'table');

afterEach(() => { for (const s of SPOT.values()) if (s.id.startsWith('deco.')) s.use.length = 0; });

describe('catalogue', () => {
  it('has 40+ pieces with unique ids and names, art for every piece and a theme for every finish', () => {
    expect(DECO.length).toBeGreaterThanOrEqual(40);
    expect(new Set(DECO.map((d) => d.id)).size).toBe(DECO.length);
    expect(new Set(DECO.map((d) => d.name)).size).toBe(DECO.length);
    for (const d of DECO) {
      expect(d.desc.length, d.id).toBeGreaterThan(4);
      expect(d.price, d.id).toBeGreaterThan(0);
      expect(STYLES).toContain(d.style);
      expect(KIND_ZH[d.kind], d.id).toBeTruthy();
      if (PIECES.includes(d)) expect(d.art, d.id).toMatch(/^<svg viewBox="[-\d. ]+"/);
      else expect(d.theme && Object.keys(d.theme).length, d.id).toBeGreaterThan(0);
    }
  });
  it('every kind and every style is on offer, and each slot has several choices', () => {
    for (const k of ['wallpaper', 'flooring', 'rug', 'curtain', 'bedding', 'wall', 'floor', 'table'] as DecoKind[]) expect(DECO.filter((d) => d.kind === k).length, k).toBeGreaterThanOrEqual(4);
    for (const s of STYLES) expect(DECO.filter((d) => d.style === s).length, s).toBeGreaterThanOrEqual(6);
  });
  it('usable pieces bring a real, distinct action of their own (not renamed copies)', () => {
    const usable = DECO.filter((d) => d.act);
    expect(usable.length).toBeGreaterThanOrEqual(18);
    expect(new Set(usable.map((d) => d.act)).size).toBe(usable.length);
    for (const d of usable) {
      const a = ACTION.get(d.act!);
      expect(a, d.id).toBeTruthy();
      if (d.kind !== 'table') { expect(a!.at, d.id).toBe(`deco.${d.id}`); expect(d.use, d.id).toBeTruthy(); }
      else expect(a!.at, d.id).toBe('table');
    }
    expect(new Set(DECO_ACTS.map((a) => a.label)).size).toBe(DECO_ACTS.length);
    expect(new Set(DECO_ACTS.flatMap((a) => a.narr)).size).toBe(DECO_ACTS.flatMap((a) => a.narr).length);
  });
});

describe('buying and placing', () => {
  it('buying is atomic: coins go, the piece is owned once; refusals change nothing', () => {
    const s = fresh(500);
    expect(buyDeco(s, 'piano', 1, T0).ok).toBe(false); // 600 > 500
    expect(s.ledger.coins).toBe(500);
    expect(owned(s.life!, 'piano')).toBe(false);
    expect(buyDeco(s, 'record', 1, T0).ok).toBe(true);
    expect(s.ledger.coins).toBe(500 - DECO_BY.get('record')!.price);
    const again = buyDeco(s, 'record', 1, T0 + 1);
    expect(again.ok).toBe(false);
    expect(again.ok === false && again.reason).toBe('owned');
    expect(s.ledger.coins).toBe(500 - DECO_BY.get('record')!.price);
    expect(decoOf(s.life!).own.filter((x) => x === 'record').length).toBe(1);
    const bad = buyDeco(s, 'no_such_thing', 1, T0);
    expect(bad.ok === false && bad.reason).toBe('invalid');
  });
  it('starts with the starter pieces in place', () => {
    const d = newLifeDoc(T0);
    expect(decoOf(d).set).toEqual(STARTER);
    for (const id of Object.values(STARTER)) expect(owned(d, id!)).toBe(true);
  });
  it('a piece goes only where its kind fits, moves rather than copies, and clears back out', () => {
    const s = fresh();
    const d = s.life!;
    for (const id of ['piano', 'armchair', 'mirror', 'wp_night', 'radio']) expect(buyDeco(s, id, 1, T0).ok).toBe(true);
    expect(place(d, 'w0', 'piano', 1).ok).toBe(false);
    expect(place(d, 'f0', 'easel', 1).ok).toBe(false); // not owned
    expect(place(d, 'f0', 'piano', 1).ok).toBe(true);
    expect(place(d, 'f2', 'piano', 2).ok).toBe(true);
    expect(decoOf(d).set.f0).toBeUndefined();
    expect(decoOf(d).set.f2).toBe('piano');
    expect(decoOf(d).at.piano).toBe(2);
    const r = place(d, 'w0', 'mirror', 2);
    expect(r.replaced).toBe('pic_landscape');
    expect(owned(d, 'pic_landscape')).toBe(true);
    expect(clear(d, 'f2')).toBe('piano');
    expect(placed(d).map((x) => x.id)).not.toContain('piano');
    expect(owned(d, 'piano')).toBe(true);
    for (const s0 of SLOTS) expect(slotsOf(kindOfSlot(s0))).toContain(s0);
  });
  it('freeSlot: a finish always has its slot; pieces take the first empty one', () => {
    const d = newLifeDoc(T0);
    expect(freeSlot(d, 'wp_mint')).toBe('wallpaper');
    expect(freeSlot(d, 'pic_cat')).toBe('w1');
    expect(freeSlot(d, 'piano')).toBe('f0');
    decoOf(d).set.f0 = 'x'; decoOf(d).set.f1 = 'y'; decoOf(d).set.f2 = 'z';
    expect(freeSlot(d, 'piano')).toBeNull();
    expect(freeSlot(d, 'candles')).toBeNull(); // the table holds the vase
  });
  it('a piece\'s action exists only while it is in the room', () => {
    const s = fresh();
    const d = s.life!;
    buyDeco(s, 'piano', 1, T0);
    expect(inUse(d).has('piano')).toBe(false);
    place(d, 'f0', 'piano', 1);
    expect(inUse(d).has('piano')).toBe(true);
    applyDecoSpots(ROOMS.cottage, decoOf(d).set);
    expect(usableDeco(d).has('piano')).toBe(true);
    clear(d, 'f0');
    expect(usableDeco(d).has('piano')).toBe(false);
  });
});

describe('the room', () => {
  it('finishes recolour the theme and change the patterns; empty slots keep the house look', () => {
    const base = HOUSE.get('cottage')!.theme;
    expect(decoTheme(base, null)).toEqual(base);
    const t = decoTheme(base, { wallpaper: 'wp_night', rug: 'rug_persian', bedding: 'bed_berry', curtain: 'cur_wine', flooring: 'fl_checker' });
    expect(t.wall).toEqual(DECO_BY.get('wp_night')!.theme!.wall);
    expect(t.rug).toEqual(DECO_BY.get('rug_persian')!.theme!.rug);
    expect(t.quilt).toEqual(DECO_BY.get('bed_berry')!.theme!.quilt);
    expect(t.curtain).toBe('#8E3A48');
    expect(t.floor).toEqual(DECO_BY.get('fl_checker')!.theme!.floor);
    expect(roomLook({ wallpaper: 'wp_night', flooring: 'fl_checker', rug: 'rug_persian' })).toEqual({ wall: 'stars', floor: 'checker', rug: 'medallion' });
    expect(roomLook(null)).toEqual({ wall: 'dots', floor: 'planks', rug: 'ring' });
  });
  it('in every house, every usable piece in every slot can be reached on the floor', () => {
    for (const [kind, layout] of Object.entries(ROOMS)) {
      OBSTACLES.length = 0;
      for (const o of layout.obstacles) OBSTACLES.push({ ...o, place: 'home' });
      for (const d of DECO.filter((x) => x.kind === 'floor')) for (const slot of slotsOf('floor')) {
        const [p] = arrange(layout, { [slot]: d.id });
        expect(p, `${kind}/${slot}/${d.id}`).toBeTruthy();
        expect(p.w, `${kind}/${slot}/${d.id}`).toBeGreaterThan(36); // slim pieces (a floor lantern) stay slim
        const [x0, , x1] = [Math.min(...ROOM_FLOOR.map((q) => q[0])), 0, Math.max(...ROOM_FLOOR.map((q) => q[0]))];
        expect(p.x - p.w / 2, `${kind}/${slot}/${d.id} left edge`).toBeGreaterThan(x0 - 40);
        expect(p.x + p.w / 2, `${kind}/${slot}/${d.id} right edge`).toBeLessThan(x1 + 40);
        if (p.use) expect(walkable(p.use.x, p.use.y, 'home'), `${kind}/${slot}/${d.id} use point ${p.use.x},${p.use.y}`).toBe(true);
      }
      for (const d of DECO.filter((x) => x.kind === 'wall')) for (const slot of slotsOf('wall')) {
        const [p] = arrange(layout, { [slot]: d.id });
        expect(p.y, `${kind}/${slot}/${d.id}`).toBeLessThan(1130); // on the wall, above the floor line
        if (p.use) expect(walkable(p.use.x, p.use.y, 'home'), `${kind}/${slot}/${d.id} use`).toBe(true);
      }
    }
    OBSTACLES.length = 0;
  });
});

describe('how it feels', () => {
  it('more and better-matched pieces score higher; a matched style earns a bonus', () => {
    const s = fresh(100_000);
    const d = s.life!;
    const base = homeScore(d);
    expect(base.comfortLv + base.beautyLv).toBeLessThanOrEqual(2);
    for (const x of DECO) buyDeco(s, x.id, 1, T0);
    const cozy = DECO.filter((x) => x.style === 'cozy');
    const pick = (kind: DecoKind) => cozy.find((x) => x.kind === kind)?.id;
    for (const slot of SLOTS) {
      const k = kindOfSlot(slot);
      const used = new Set(Object.values(decoOf(d).set));
      const id = cozy.find((x) => x.kind === k && !used.has(x.id))?.id ?? pick(k);
      if (id) place(d, slot, id, 1);
    }
    const full = homeScore(d);
    expect(full.main).toBe('cozy');
    expect(full.mainN).toBeGreaterThanOrEqual(5);
    expect(full.comfortLv).toBeGreaterThanOrEqual(3);
    expect(full.beautyLv).toBeGreaterThan(base.beautyLv);
    expect(full.comfort).toBeGreaterThan(base.comfort);
  });
  it('different personalities like different styles, and say so differently', () => {
    const tastes = Array.from({ length: 12 }, (_, i) => styleTaste(dims(i * 13 + 5)));
    const favs = new Set(tastes.map((t) => STYLES.reduce((a, b) => (t[a] >= t[b] ? a : b))));
    expect(favs.size).toBeGreaterThanOrEqual(3);
    for (const t of tastes) { const vs = Object.values(t); expect(Math.max(...vs)).toBeGreaterThan(0); expect(Math.min(...vs)).toBeLessThan(0); }
    const piano = DECO_BY.get('piano')!;
    const vs = Array.from({ length: 12 }, (_, i) => opinion(dims(i * 13 + 5), {}, piano));
    expect(Math.max(...vs) - Math.min(...vs)).toBeGreaterThan(0.3);
    const happy = reaction('小米', piano, 0.8, 0.1), sad = reaction('小米', piano, -0.7, 0.1);
    expect(happy.mood).toBe(1);
    expect(sad.mood).toBe(-1);
    expect(happy.text).not.toBe(sad.text);
    expect(happy.text).toContain('小米');
  });
  it('wishes are for pieces the character likes, and goals steer them', () => {
    const d = dims(42);
    const r = mulberry(1);
    for (let i = 0; i < 40; i++) {
      const w = wantFor(d, {}, undefined, () => false, r);
      if (w) expect(opinion(d, {}, DECO_BY.get(w)!), w).toBeGreaterThan(0.15);
    }
    const music = (goal?: string) => Array.from({ length: 200 }, () => wantFor(d, {}, goal, () => false, r)).filter((w) => w === 'piano' || w === 'record' || w === 'radio').length;
    expect(music('musician')).toBeGreaterThan(music(undefined) * 2);
    expect(wantFor(d, {}, undefined, () => true, r)).toBeNull(); // has everything
  });
});

describe('furniture in daily life', () => {
  const agent = (id: string, seed: number): Agent => {
    const life = newCharLife(derivePersonality(id, Object.fromEntries(['lively', 'social', 'expr', 'pace', 'indep', 'friendly'].map((k) => [k, (seed * 37) % 100])), []), 0);
    for (const n of NEEDS) life.needs[n] = 0.5;
    life.mind = { bore: {} } as any;
    return { id, name: id, life, x: 500, y: 1500, place: 'home', approachable: true, prefs: {} };
  };
  it('a newly arrived piece pulls people to try it, and they say why', () => {
    const w: WorldView = { hour: 14, weather: 'clear', season: 'spring', night: false, day: 10, deco: new Set(['piano']), decoNew: new Set(['piano']) };
    const a = agent('a', 3);
    const def = ACTION.get('deco_piano')!;
    expect(drive(a.life, def, w)).toBeGreaterThan(drive(a.life, def, { ...w, decoNew: new Set() }));
    const why = explain('a', a.life, def, w, newLifeDoc(0), undefined, (x) => x);
    expect(why).toContain('家裡新來了直立鋼琴');
  });
  it('with the right weather and hour, each piece\'s action gets chosen by someone (可觸發)', () => {
    const doc = newLifeDoc(0);
    for (const act of DECO_ACTS) {
      const piece = DECO.find((d) => d.act === act.id)!;
      let w: WorldView | null = null;
      for (const season of ['winter', 'spring']) for (const weather of ['clear', 'rain']) for (const hour of [21, 15, 10, 20]) {
        const v: WorldView = { hour, weather, season, night: hour >= 19, day: 10, deco: new Set([piece.id]) };
        if (!w && (!act.when || act.when(v))) w = v;
      }
      expect(w, act.id).not.toBeNull();
      expect(act.when!({ ...w!, deco: new Set() }), `${act.id} without the piece`).toBe(false);
      if (piece.kind !== 'table') { const [p] = arrange(ROOMS.cottage, { f0: piece.id, w1: piece.id }); SPOT.get(act.at)!.use.splice(0, 9, { x: p.use!.x, y: p.use!.y, face: p.use!.face }); }
      let picked = 0;
      for (let i = 0; i < 40 && !picked; i++) {
        const a = agent('a' + i, i + 1);
        for (const [n, g] of Object.entries(act.gain)) if ((g ?? 0) > 0) (a.life.needs as any)[n] = 0.15;
        if (scoreAll(a, [a], w!, doc, [], mulberry(i)).slice(0, 3).some((c) => c.act.id === act.id)) picked++;
      }
      expect(picked, act.id).toBeGreaterThan(0);
    }
  });
  it('a month at home with furniture: pieces get used, wishes appear and come true', () => {
    const rand = mulberry(7);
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
    st.own.push('armchair', 'record', 'aquarium', 'easel', 'rug_fluffy', 'stove');
    place(doc, 'f0', 'armchair', 0); place(doc, 'f1', 'record', 0); place(doc, 'f2', 'aquarium', 0); place(doc, 'rug', 'rug_fluffy', 0);
    applyDecoSpots(ROOMS.cottage, st.set);
    let wishedDay = -1;
    for (let h = 0; h < 30 * 24; h += 3) {
      fake += 3 * HOUR;
      const gap = (clock.now() - doc.lastTick) / HOUR;
      doc.lastTick = clock.now();
      sim.catchUp(gap, true);
      // halfway through, someone's wish is bought
      if (h === 15 * 24) {
        const who = recs.find((r) => doc.chars[r.id].mind?.want);
        if (who) {
          const id = doc.chars[who.id].mind!.want!.id;
          st.own.push(id);
          const slot = freeSlot(doc, id) ?? (DECO_BY.get(id)!.kind === 'floor' ? 'f2' : DECO_BY.get(id)!.kind === 'wall' ? 'w1' : 't0');
          place(doc, slot, id, clock.dayIndex());
          applyDecoSpots(ROOMS.cottage, st.set);
          sim.decoPlaced(id);
          expect(doc.chars[who.id].mind!.want).toBeUndefined();
          wishedDay = clock.dayIndex();
        }
      }
    }
    spy.mockRestore();
    const used = (id: string) => recs.reduce((s, r) => s + (doc.chars[r.id].counters['a:' + id] ?? 0), 0);
    const total = DECO_ACTS.reduce((s, a) => s + used(a.id), 0);
    expect(total).toBeGreaterThanOrEqual(8);
    expect(['deco_armchair', 'deco_record', 'deco_tank'].filter((id) => used(id) > 0).length).toBeGreaterThanOrEqual(2);
    expect(used('deco_paint') + used('deco_stove')).toBe(0); // owned but never put out
    expect(doc.journal.some((e) => e.text.includes('要是家裡有'))).toBe(true);
    expect(wishedDay).toBeGreaterThan(0);
    expect(doc.journal.some((e) => e.text.includes('終於來了'))).toBe(true);
  });
});
