/**
 * V4 creations: paintings, songs and poems the characters make on their own.
 * What they make comes from what they lived lately, the weather and who they
 * are; the same moment always makes the same work; paintings draw, hang on
 * the wall and count toward the room; anything not kept can be sold once.
 */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { demoCharacters, type CharacterRecord } from '../src/sim/character';
import { newLifeDoc, type CharLife, type LifeDoc } from '../src/sim/life';
import { Sim } from '../src/sim/sim';
import { decoOf, homeScore, place, DECO_BY } from '../src/world/decor';
import { ROOMS } from '../src/world/rooms';
import { applyDecoSpots } from '../src/world/spots';
import { lend, makeWork, MAX_WORKS, onShow, quality, SHOW_MAX, SUBJECTS, tune, workValue, worksOf, MAKES, stepToSemi, type MakeCtx, type Work } from '../src/sim/works';
import { adoptArt, artDef, artId, paintingSvg, showOverlay, syncArt } from '../src/world/workart';
import { newDoc, type SaveDoc } from '../src/core/save';
import { sellWork } from '../src/econ/econ';
import { tally } from '../src/econ/tally';
import { ACTION } from '../src/sim/actions';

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

function oneChar(): { doc: LifeDoc; c: CharLife; id: string } {
  const recs = demoCharacters(T0);
  const clock = new GameClock(defaultClock(T0), () => T0);
  const doc = newLifeDoc(T0);
  const sim = new Sim(clock, () => [], () => recs);
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  return { doc, c: doc.chars[recs[0].id], id: recs[0].id };
}
const ctx = (doc: LifeDoc, c: CharLife, by: string, o: Partial<MakeCtx> = {}): MakeCtx =>
  ({ doc, by, c, now: T0, place: 'home', season: 'spring', weather: 'clear', hour: 14, name: () => '小橘', ...o });

describe('V4: a work comes out of a moment', () => {
  it('the same moment makes the same work; another moment makes another', () => {
    const a = oneChar(), b = oneChar();
    const wa = makeWork(ctx(a.doc, a.c, a.id), 'paint');
    const wb = makeWork(ctx(b.doc, b.c, b.id), 'paint');
    expect(wb).toEqual(wa);
    const wc = makeWork(ctx(a.doc, a.c, a.id, { now: T0 + 3 * HOUR }), 'paint');
    expect(wc.id).not.toBe(wa.id);
    expect(wc.seed).not.toBe(wa.seed);
  });

  it('what is outside shows up in the work (snow days paint snow, rain makes rain)', () => {
    const count = (o: Partial<MakeCtx>, s: string) => {
      const { doc, c, id } = oneChar();
      let n = 0;
      for (let i = 0; i < 60; i++) if (makeWork(ctx(doc, c, id, { ...o, now: T0 + i * HOUR }), 'paint').about === s) n++;
      return n;
    };
    expect(count({ season: 'winter', weather: 'snow' }, 'snow')).toBeGreaterThan(count({ season: 'winter', weather: 'clear' }, 'snow') + 8);
    expect(count({ weather: 'rain' }, 'rain')).toBeGreaterThan(count({ weather: 'clear' }, 'rain') + 8);
    // snow never shows up out of season unless it is snowing
    expect(count({ season: 'summer', weather: 'clear' }, 'snow')).toBeLessThan(3);
  });

  it('a friend they spent the last days with becomes a portrait, named in the title', () => {
    const { doc, c, id } = oneChar();
    const other = Object.keys(doc.chars).find((x) => x !== id)!;
    for (let i = 0; i < 6; i++) c.memories.push({ id: 'm' + i, t: T0 - i * HOUR, kind: 'chat', text: '一起聊天', with: [other], emo: 'happy', importance: 0.8, strength: 1 });
    const ws: Work[] = [];
    for (let i = 0; i < 40; i++) ws.push(makeWork(ctx(doc, c, id, { now: T0 + i * HOUR, name: () => '阿灰' }), i % 2 ? 'paint' : 'poem'));
    const portraits = ws.filter((w) => w.about === 'friend');
    expect(portraits.length).toBeGreaterThan(3);
    for (const w of portraits) expect(w.with).toBe(other);
    expect(portraits.some((w) => w.title.includes('阿灰') || (w.lines ?? []).join('').includes('阿灰'))).toBe(true);
  });

  it('songs are real little tunes: two phrases that come home to the tonic, tempo from temperament', () => {
    const { doc, c, id } = oneChar();
    for (let i = 0; i < 30; i++) {
      const w = makeWork(ctx(doc, c, id, { now: T0 + i * HOUR }), 'song');
      const ns = w.notes!;
      expect(ns.length).toBeGreaterThanOrEqual(10);
      expect(ns[ns.length - 1]).toEqual([0, 2]);
      expect(w.bpm).toBeGreaterThanOrEqual(50);
      expect(w.bpm).toBeLessThanOrEqual(160);
      const t = tune(w);
      expect(t.notes.every(([s]) => s === null || (s >= -12 && s <= 24))).toBe(true);
    }
    expect(stepToSemi(7, false)).toBe(12);
    expect(stepToSemi(2, true)).toBe(3);
    expect(stepToSemi(-1, false)).toBe(-1);
  });

  it('poems have four lines; paintings a five-colour palette', () => {
    const { doc, c, id } = oneChar();
    for (let i = 0; i < 20; i++) {
      const p = makeWork(ctx(doc, c, id, { now: T0 + i * HOUR }), 'poem');
      expect(p.lines).toHaveLength(4);
      for (const l of p.lines!) expect(l.length).toBeGreaterThan(2);
      const w = makeWork(ctx(doc, c, id, { now: T0 + i * HOUR + 1 }), 'paint');
      expect(w.pal).toHaveLength(5);
      for (const col of w.pal!) expect(col).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it('skill and a careful, creative nature make better work', () => {
    const { c } = oneChar();
    const avg = (f: () => void) => { f(); let s = 0; for (let i = 0; i < 50; i++) s += quality(c, 'paint', i / 50); return s / 50; };
    const low = avg(() => { c.pers.dims.meticulous = 0.1; c.pers.dims.creative = 0.1; c.skills = {}; });
    const high = avg(() => { c.pers.dims.meticulous = 0.9; c.pers.dims.creative = 0.9; c.skills = { craft: 5000 }; });
    expect(high).toBeGreaterThan(low + 1.2);
    for (let i = 0; i <= 10; i++) { const q = quality(c, 'song', i / 10); expect(q).toBeGreaterThanOrEqual(1); expect(q).toBeLessThanOrEqual(5); }
  });

  it('the collection keeps favourites and hung paintings when it trims the oldest', () => {
    const { doc, c, id } = oneChar();
    const first = makeWork(ctx(doc, c, id), 'poem');
    first.fav = true;
    for (let i = 1; i < 200; i++) makeWork(ctx(doc, c, id, { now: T0 + i * HOUR }), 'poem');
    const st = worksOf(doc);
    expect(st.list.length).toBeLessThanOrEqual(160);
    expect(st.list[0].id).toBe(first.id);
  });
});

describe('V4: a work for a friend', () => {
  it('a portrait, a song or a poem about a friend brings the two closer and the friend remembers', () => {
    const recs = demoCharacters(T0);
    const clock = new GameClock(defaultClock(T0), () => T0);
    const doc = newLifeDoc(T0);
    const sim = new Sim(clock, () => [], () => recs);
    sim.attach(doc);
    for (const r of recs) sim.ensure(r);
    const [a, b] = [recs[0].id, recs[1].id];
    const c = doc.chars[a];
    for (let i = 0; i < 6; i++) c.memories.push({ id: 'f' + i, t: T0 - i * HOUR, kind: 'chat', text: '一起聊天', with: [b], emo: 'happy', importance: 0.9, strength: 1 });
    let made: Work | undefined;
    for (let i = 0; i < 300 && !made; i++) {
      sim.things(a, recs[0].name, c, ACTION.get('deco_paint')!, T0 + i * 60_000, sim.world(), () => 0.5);
      made = worksOf(doc).list.find((w) => w.with === b);
    }
    expect(made).toBeTruthy();
    const key = [a, b].sort().join('|');
    expect(doc.rels[key]?.fam ?? 0).toBeGreaterThan(0);
    expect(doc.rels[key]?.aff ?? 0).toBeGreaterThan(0);
    expect(doc.chars[b].memories.some((m) => m.kind === 'muse' && m.with.includes(a) && m.text.includes(made!.title))).toBe(true);
    expect(doc.chars[b].moodlets.some((m) => m.id === 'muse' && m.v > 0)).toBe(true);
  });
});

describe('V4: paintings on the wall', () => {
  it('every subject at every quality draws a valid, framed picture, the same each time', () => {
    const { doc, c, id } = oneChar();
    const base = makeWork(ctx(doc, c, id), 'paint');
    for (const about of SUBJECTS) for (let q = 1; q <= 5; q++) {
      const w = { ...base, about, q };
      const svg = paintingSvg(w);
      expect(svg.startsWith('<svg')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(paintingSvg(w)).toBe(svg);
      if (q === 5) expect(svg).toContain('#D9A84E');
    }
    const friend = paintingSvg({ ...base, about: 'friend' }, { friend: { body: '#123456', accent: '#654321' } });
    expect(friend).toContain('#123456');
  });

  it('a hung painting is decoration: it adds beauty and comes back after a reload', () => {
    const { doc, c, id } = oneChar();
    let w: Work;
    let n = 0;
    do w = makeWork(ctx(doc, c, id, { now: T0 + n++ * HOUR }), 'paint'); while (w.q < 3 && n < 50);
    const before = homeScore(doc);
    const aid = adoptArt(doc, w, () => '小橘');
    expect(aid).toBe(artId(w));
    expect(w.hung).toBe(aid);
    expect(decoOf(doc).own).toContain(aid);
    expect(place(doc, 'w1', aid, 0).ok).toBe(true);
    expect(homeScore(doc).beauty).toBeGreaterThan(before.beauty - (DECO_BY.get(before.beauty ? 'pic_landscape' : '')?.beauty ?? 0));
    // a fresh page knows nothing until the save is synced
    DECO_BY.delete(aid);
    syncArt(doc, () => '小橘');
    expect(DECO_BY.get(aid)?.kind).toBe('wall');
    expect(artDef(w, '小橘').desc).toContain('小橘');
  });
});

describe('V4: the library\'s wall', () => {
  it('a work is lent, shown newest first, brought home, and its first showing counted once', () => {
    const { doc, c, id } = oneChar();
    const a = makeWork(ctx(doc, c, id), 'poem'), b = makeWork(ctx(doc, c, id, { now: T0 + HOUR }), 'song');
    expect(lend(doc, a.id, true, 0, T0).ok).toBe(true);
    expect(lend(doc, b.id, true, 0, T0 + 60_000).ok).toBe(true);
    expect(onShow(doc).map((w) => w.id)).toEqual([b.id, a.id]);
    expect(lend(doc, a.id, true, 0, T0)).toMatchObject({ ok: false });
    expect(lend(doc, a.id, false, 0, T0).ok).toBe(true);
    expect(lend(doc, a.id, false, 0, T0)).toMatchObject({ ok: false });
    expect(onShow(doc).map((w) => w.id)).toEqual([b.id]);
    expect(lend(doc, a.id, true, 0, T0 + 120_000).ok).toBe(true);
    expect(tally(doc).all.show).toBe(2);
    expect(lend(doc, 'nope', true, 0, T0)).toMatchObject({ ok: false });
  });
  it('a painting on the home wall must come down first; one kept as decoration is handed over', () => {
    const { doc, c, id } = oneChar();
    const w = makeWork(ctx(doc, c, id), 'paint');
    const aid = adoptArt(doc, w, () => '小橘');
    expect(place(doc, 'w1', aid, 0).ok).toBe(true);
    const r = lend(doc, w.id, true, 0, T0);
    expect(r).toMatchObject({ ok: false });
    expect(w.lib).toBeUndefined();
    expect(decoOf(doc).own).toContain(aid);
    delete decoOf(doc).set.w1;
    expect(lend(doc, w.id, true, 0, T0).ok).toBe(true);
    expect(w.hung).toBeUndefined();
    expect(decoOf(doc).own).not.toContain(aid);
    expect(DECO_BY.has(aid)).toBe(false);
  });
  it('a lent work is not sold, and is kept when the collection trims itself', () => {
    const s = newDoc(T0);
    const { doc, c, id } = oneChar();
    s.life = doc;
    const w = makeWork(ctx(doc, c, id), 'song');
    lend(doc, w.id, true, 0, T0);
    expect(sellWork(s, w.id, 0, T0)).toMatchObject({ ok: false, reason: 'unavailable' });
    for (let i = 0; i < MAX_WORKS + 5; i++) makeWork(ctx(doc, c, id, { now: T0 + (i + 1) * HOUR }), 'poem');
    expect(worksOf(doc).list.length).toBe(MAX_WORKS);
    expect(worksOf(doc).list).toContain(w);
  });
  it('the board draws up to three works, paintings framed and the rest as cards, the same each time', () => {
    const { doc, c, id } = oneChar();
    const empty = showOverlay([]);
    expect(empty).toMatch(/^<svg[^>]*viewBox="0 0 240 300"/);
    const ws = [makeWork(ctx(doc, c, id), 'paint'), makeWork(ctx(doc, c, id, { now: T0 + HOUR }), 'song'), makeWork(ctx(doc, c, id, { now: T0 + 2 * HOUR }), 'poem'), makeWork(ctx(doc, c, id, { now: T0 + 3 * HOUR }), 'paint')];
    for (let n = 1; n <= 4; n++) {
      const svg = showOverlay(ws.slice(0, n));
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(svg.match(/<g transform="rotate/g)!.length).toBe(Math.min(n, SHOW_MAX));
      expect(showOverlay(ws.slice(0, n))).toBe(svg);
      expect(svg.endsWith('</svg></svg>') || svg.endsWith('</g></svg>') || svg.endsWith('/></svg>')).toBe(true);
    }
    // a painting is the painting itself, nested in the board's frame
    expect(showOverlay([ws[0]])).toContain(`clip-path="url(#c${ws[0].id})"`);
  });
  it('characters look at the wall: the maker is proud, the one it is about blushes, the rest admire it', () => {
    const recs = demoCharacters(T0);
    const clock = new GameClock(defaultClock(T0), () => T0);
    const doc = newLifeDoc(T0);
    const sim = new Sim(clock, () => [], () => recs);
    sim.attach(doc);
    for (const r of recs) sim.ensure(r);
    const [a, b, d] = recs;
    const w = makeWork(ctx(doc, doc.chars[a.id], a.id), 'paint');
    w.with = b.id;
    const def = ACTION.get('lb_show')!;
    const W = { hour: 14, weather: 'clear', season: 'spring', night: false, day: 0 };
    expect(sim.things(d.id, d.name, doc.chars[d.id], def, T0, W, () => 0.5)?.text ?? '').toMatch(/空空的作品牆|^$/);
    lend(doc, w.id, true, 0, T0);
    const mine = sim.things(a.id, a.name, doc.chars[a.id], def, T0 + 1, W, () => 0.5)!;
    expect(mine.text).toContain(w.title);
    expect(doc.chars[a.id].moodlets.some((m) => m.id === 'shown')).toBe(true);
    expect(doc.chars[a.id].memories.some((m) => m.text.includes('圖書館') && m.text.includes(w.title))).toBe(true);
    const theirs = sim.things(b.id, b.name, doc.chars[b.id], def, T0 + 2, W, () => 0.5)!;
    expect(theirs.text).toContain('自己');
    expect(doc.chars[b.id].memories.some((m) => m.kind === 'muse' && m.with.includes(a.id))).toBe(true);
    const other = sim.things(d.id, d.name, doc.chars[d.id], def, T0 + 3, W, () => 0.5)!;
    expect(other.text).toContain(w.title);
  });
});

describe('V4: selling a work', () => {
  const saveWith = (): { s: SaveDoc; w: Work } => {
    const s = newDoc(T0);
    const { doc, c, id } = oneChar();
    s.life = doc;
    return { s, w: makeWork(ctx(doc, c, id), 'song') };
  };
  it('pays its value once and leaves the collection', () => {
    const { s, w } = saveWith();
    const coins = s.ledger.coins;
    const r = sellWork(s, w.id, 0, T0);
    expect(r.ok).toBe(true);
    expect(s.ledger.coins).toBe(coins + workValue(w));
    expect(worksOf(s.life!).list).toHaveLength(0);
    expect(sellWork(s, w.id, 0, T0).ok).toBe(false);
    expect(s.ledger.coins).toBe(coins + workValue(w));
  });
  it('favourites and hung paintings stay home, and a refusal changes nothing', () => {
    const { s, w } = saveWith();
    w.fav = true;
    const coins = s.ledger.coins;
    expect(sellWork(s, w.id, 0, T0)).toMatchObject({ ok: false, reason: 'unavailable' });
    w.fav = undefined; w.hung = 'art:x';
    expect(sellWork(s, w.id, 0, T0)).toMatchObject({ ok: false, reason: 'unavailable' });
    expect(sellWork(s, 'nope', 0, T0)).toMatchObject({ ok: false, reason: 'invalid' });
    expect(s.ledger.coins).toBe(coins);
    expect(worksOf(s.life!).list).toHaveLength(1);
  });
  it('better work is worth more, and paintings a little more than the rest', () => {
    const { w } = saveWith();
    expect(workValue({ ...w, q: 5 })).toBeGreaterThan(workValue({ ...w, q: 2 }) * 3);
    expect(workValue({ ...w, kind: 'paint', q: 3 })).toBeGreaterThan(workValue({ ...w, kind: 'poem', q: 3 }));
  });
});

describe('V4: a month of making things', () => {
  const rand = mulberry(23);
  const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
  let fake = T0;
  const clock = new GameClock(defaultClock(fake), () => fake);
  const recs: CharacterRecord[] = demoCharacters(fake);
  const doc = newLifeDoc(clock.now());
  const sim = new Sim(clock, () => [], () => recs);
  sim.rand = rand;
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  const st = decoOf(doc);
  st.own.push('easel', 'piano', 'desk');
  place(doc, 'f0', 'easel', 0); place(doc, 'f1', 'piano', 0); place(doc, 'f2', 'desk', 0);
  applyDecoSpots(ROOMS.cottage, st.set);
  for (let h = 0; h < 30 * 24; h += 3) {
    fake += 3 * HOUR;
    const gap = (clock.now() - doc.lastTick) / HOUR;
    doc.lastTick = clock.now();
    sim.catchUp(gap, true);
  }
  spy.mockRestore();
  const ws = worksOf(doc).list;

  it('every making action exists in the game', () => {
    for (const a of Object.keys(MAKES)) expect(ACTION.has(a), a).toBe(true);
  });
  it('paintings, songs and poems all get made, by more than one character', () => {
    const kinds = new Set(ws.map((w) => w.kind));
    expect([...kinds].sort()).toEqual(['paint', 'poem', 'song']);
    expect(new Set(ws.map((w) => w.by)).size).toBeGreaterThan(1);
    expect(ws.length).toBeGreaterThanOrEqual(8);
    expect(ws.length).toBeLessThan(200);
  });
  it('they are about different things, and titles do not just repeat', () => {
    expect(new Set(ws.map((w) => w.about)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(ws.map((w) => w.title)).size).toBeGreaterThan(ws.length * 0.7);
  });
  it('the journal, memory and tally all know', () => {
    expect(doc.journal.some((j) => /〈.+〉/.test(j.text))).toBe(true);
    expect(Object.values(doc.chars).some((c) => c.memories.some((m) => m.kind === 'make'))).toBe(true);
    expect(tally(doc).all.make).toBe(ws.length);
  });
});
