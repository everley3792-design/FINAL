/**
 * V4 mailbox: letters are written from what really happened, in the writer's
 * own voice; the post comes once a morning; attachments and replies work once;
 * a month of life brings a varied, unhurried box.
 */
import { describe, expect, it, vi } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { demoCharacters, type CharacterRecord } from '../src/sim/character';
import { newLifeDoc, type LifeDoc } from '../src/sim/life';
import { Sim } from '../src/sim/sim';
import { awayLetter, mailDaily, mailOf, MAX_LETTERS, queueThanks, reply, unread, voiceOf, type MailCtx } from '../src/sim/mail';
import { lend, makeWork } from '../src/sim/works';
import { ITEM } from '../src/sim/items';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const T0 = new Date(2026, 4, 11, 7).getTime();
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

function world(at = T0) {
  const recs: CharacterRecord[] = demoCharacters(at - 3 * DAY);
  const clock = new GameClock(defaultClock(at), () => at);
  const doc = newLifeDoc(at);
  const sim = new Sim(clock, () => [], () => recs);
  sim.attach(doc);
  for (const r of recs) sim.ensure(r);
  return { doc, recs, sim };
}
const ctx = (doc: LifeDoc, recs: CharacterRecord[], o: Partial<MailCtx> = {}): MailCtx => {
  const now = o.now ?? T0;
  return { doc, today: Math.floor(now / DAY), now, date: new Date(now), season: 'spring', records: recs, name: (id) => recs.find((r) => r.id === id)?.name ?? '?', festTomorrow: null, ...o };
};
const clean = (s: string) => !/undefined|NaN|\{you\}|\{name\}|null/.test(s);

describe('V4: whose voice', () => {
  it('a chosen speech style and 稱謂 win; the demo cats get one from who they are', () => {
    const { doc, recs } = world();
    const snoozy = recs.find((r) => r.name.includes('暖眠'))!;
    expect(voiceOf(snoozy, doc.chars[snoozy.id]).style).toBe('sleepy');
    const r = { ...recs[0], persona: { ...recs[0].persona, extra: { speech: 'tsun', callMe: '主人' } } } as CharacterRecord;
    expect(voiceOf(r, doc.chars[recs[0].id])).toEqual({ style: 'tsun', you: '主人' });
  });
});

describe('V4: the morning post', () => {
  it('comes once a day', () => {
    const { doc, recs } = world();
    mailDaily(ctx(doc, recs));
    expect(mailDaily(ctx(doc, recs))).toEqual([]);
  });

  it('a liked gift brings a thank-you letter; a loved one a little gift back; a shrug brings nothing', () => {
    const { doc, recs } = world();
    queueThanks(doc, recs[0].id, 'bouquet', 2, T0);
    queueThanks(doc, recs[1].id, 'bouquet', 1, T0);
    queueThanks(doc, recs[2].id, 'bouquet', 0, T0);
    const ls = mailDaily(ctx(doc, recs)).filter((l) => l.kind === 'thanks');
    expect(ls.map((l) => l.from).sort()).toEqual([recs[0].id, recs[1].id].sort());
    const loved = ls.find((l) => l.from === recs[0].id)!;
    expect(loved.body.join('')).toContain('小花束');
    expect(Object.keys(loved.gift?.items ?? {}).every((k) => ITEM.has(k))).toBe(true);
    expect(ls.find((l) => l.from === recs[1].id)!.gift).toBeUndefined();
    expect(mailOf(doc).pending).toHaveLength(0);
  });

  it('a note tells what the writer really lived and is working toward', () => {
    const { doc, recs } = world();
    for (const r of recs) doc.chars[r.id].memories.push({ id: 'x' + r.id, t: T0 - 5 * HOUR, kind: 'find', text: '在沙灘撿到會發光的貝殼', with: [], emo: 'excited', importance: 0.8, strength: 1 });
    let found = null;
    for (let d = 0; d < 20 && !found; d++) found = mailDaily(ctx(doc, recs, { now: T0 + d * DAY, today: Math.floor((T0 + d * DAY) / DAY) })).find((l) => l.kind === 'note' && l.body.join('').includes('會發光的貝殼'));
    expect(found).toBeTruthy();
    expect(found!.replies!.length).toBeGreaterThanOrEqual(2);
    expect(found!.sign).toContain(recs.find((r) => r.id === found!.from)!.name);
  });

  it('the town writes when the season turns (once) and the day before a festival', () => {
    const { doc, recs } = world();
    const s1 = mailDaily(ctx(doc, recs, { season: 'summer' }));
    expect(s1.some((l) => l.kind === 'season' && l.title.includes('夏天'))).toBe(true);
    const later = T0 + DAY;
    const s2 = mailDaily(ctx(doc, recs, { season: 'summer', now: later, today: Math.floor(later / DAY), festTomorrow: { id: 'tanabata', name: '七夕', icon: '🎋', desc: '把願望寫在竹籤上。' } }));
    expect(s2.some((l) => l.kind === 'season')).toBe(false);
    const inv = s2.find((l) => l.kind === 'invite')!;
    expect(inv.title).toContain('七夕');
    expect(inv.gift?.coins).toBeGreaterThan(0);
  });

  it('someone made something lovely: fan mail with a tip comes for it', () => {
    const { doc, recs } = world();
    const c = doc.chars[recs[0].id];
    const w = makeWork({ doc, by: recs[0].id, c, now: T0 - 2 * HOUR, place: 'home', season: 'spring', weather: 'clear', hour: 14, name: () => '?' }, 'song');
    w.q = 5;
    // fan mail is likely, not certain, on any one morning — within a few mornings it comes
    let fan = null;
    for (let d = 0; d < 6 && !fan; d++) fan = mailDaily(ctx(doc, recs, { now: T0 + d * 60_000, today: Math.floor(T0 / DAY) + d })).find((l) => l.kind === 'fan');
    expect(fan).toBeTruthy();
    expect(fan!.body.join('')).toContain(w.title);
    expect(fan!.gift!.coins).toBe(20 + 5 * 15);
  });
  it('the librarian writes the morning after a work goes up on the wall, once per work', () => {
    const { doc, recs } = world();
    const w = makeWork({ doc, by: recs[0].id, c: doc.chars[recs[0].id], now: T0 - 5 * HOUR, place: 'home', season: 'spring', weather: 'clear', hour: 14, name: () => '?' }, 'poem');
    w.q = 1; // no fan mail in the way
    lend(doc, w.id, true, 0, T0 - 2 * HOUR);
    const got = mailDaily(ctx(doc, recs)).find((l) => l.kind === 'library');
    expect(got).toBeTruthy();
    expect(got!.title).toContain(w.title);
    expect(got!.body.join('')).toContain(recs[0].name);
    expect(clean([got!.title, ...got!.body, got!.sign].join('|'))).toBe(true);
    // taken home and lent again: no second letter
    lend(doc, w.id, false, 0, T0 + HOUR);
    lend(doc, w.id, true, 0, T0 + 2 * HOUR);
    expect(mailDaily(ctx(doc, recs, { now: T0 + DAY, today: Math.floor(T0 / DAY) + 1 })).some((l) => l.kind === 'library')).toBe(false);
  });
  it('an ordinary work gets no fan mail; a good one now and then', () => {
    const tries = (q: number) => {
      let n = 0;
      for (let k = 0; k < 40; k++) {
        const { doc, recs } = world();
        const w = makeWork({ doc, by: recs[0].id, c: doc.chars[recs[0].id], now: T0 - 2 * HOUR - k * 60_000, place: 'home', season: 'spring', weather: 'clear', hour: 14, name: () => '?' }, 'paint');
        w.q = q;
        if (mailDaily(ctx(doc, recs, { now: T0 + k * 60_000, today: Math.floor(T0 / DAY) + k })).some((l) => l.kind === 'fan')) n++;
      }
      return n;
    };
    expect(tries(2)).toBe(0);
    const good = tries(3), great = tries(5);
    expect(good).toBeGreaterThan(0);
    expect(great).toBeGreaterThan(good);
  });

  it('a long time away brings a letter from the one who missed you most; a short one does not', () => {
    const { doc, recs } = world();
    expect(awayLetter(doc, ctx(doc, recs), 3, [])).toBeNull();
    const l = awayLetter(doc, ctx(doc, recs), 50, ['小橘在海邊釣到了大魚。', '大家一起吃了晚餐。'])!;
    expect(l.kind).toBe('away');
    expect(l.body.join('')).toContain('2天');
    expect(l.body.join('')).toContain('釣到了大魚');
    expect(recs.some((r) => r.id === l.from)).toBe(true);
  });

  it('anniversaries: day 7, 30, 100 — once each', () => {
    const { doc, recs } = world();
    const born = T0 - 7 * DAY;
    const rs = recs.map((r) => ({ ...r, createdAt: born }));
    const a = mailDaily(ctx(doc, rs)).filter((l) => l.kind === 'anniv');
    expect(a).toHaveLength(rs.length);
    expect(a[0].title).toContain('7');
    expect(a[0].gift?.coins).toBeGreaterThan(0);
    mailOf(doc).day = -1;
    expect(mailDaily(ctx(doc, rs)).filter((l) => l.kind === 'anniv')).toHaveLength(0);
  });
});

describe('V4: replying and keeping', () => {
  it('a reply goes once, cheers the writer up and is remembered', () => {
    const { doc, recs } = world();
    queueThanks(doc, recs[0].id, 'bouquet', 2, T0);
    const l = mailDaily(ctx(doc, recs)).find((x) => x.kind === 'thanks')!;
    const c = doc.chars[recs[0].id];
    expect(reply(doc, l.id, 9, T0)).toBe(false);
    expect(reply(doc, l.id, 0, T0, '主人')).toBe(true);
    expect(c.moodlets.some((m) => m.id === 'reply' && m.v > 0)).toBe(true);
    expect(c.memories.some((m) => m.kind === 'letter' && m.text.includes('主人'))).toBe(true);
    expect(reply(doc, l.id, 1, T0)).toBe(false);
    expect(l.read).toBe(true);
  });

  it('the box stays bounded and never drops an unclaimed gift for an old read letter', () => {
    const { doc, recs } = world();
    const m = mailOf(doc);
    for (let d = 0; d < 200; d++) {
      queueThanks(doc, recs[d % 3].id, 'bouquet', 2, T0);
      mailDaily(ctx(doc, recs, { now: T0 + d * DAY, today: Math.floor(T0 / DAY) + d }));
      for (const l of m.box.slice(0, -3)) l.read = true;
    }
    expect(m.box.length).toBeLessThanOrEqual(MAX_LETTERS);
    expect(m.box.filter((l) => l.gift && !l.claimed).length).toBeGreaterThan(5);
    expect(unread(doc)).toBeLessThanOrEqual(m.box.length);
  });
});

describe('V4: a month of mail', () => {
  const run = (seed: number) => {
    const rand = mulberry(seed);
    const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
    let fake = T0;
    const clock = new GameClock(defaultClock(fake), () => fake);
    const recs: CharacterRecord[] = demoCharacters(fake - 20 * DAY);
    const doc = newLifeDoc(clock.now());
    const sim = new Sim(clock, () => [], () => recs);
    sim.rand = rand;
    sim.attach(doc);
    for (const r of recs) sim.ensure(r);
    for (let h = 0; h < 30 * 24; h += 3) {
      fake += 3 * HOUR;
      const gap = (clock.now() - doc.lastTick) / HOUR;
      doc.lastTick = clock.now();
      sim.catchUp(gap, true);
    }
    spy.mockRestore();
    return mailOf(doc).box;
  };
  const box = run(5);

  it('letters come, of several kinds, without flooding the box', () => {
    expect(box.length).toBeGreaterThanOrEqual(8);
    expect(box.length).toBeLessThanOrEqual(60);
    expect(new Set(box.map((l) => l.kind)).size).toBeGreaterThanOrEqual(3);
    expect(new Set(box.filter((l) => l.from).map((l) => l.from)).size).toBeGreaterThan(1);
  });
  it('every letter reads clean', () => {
    for (const l of box) {
      expect(clean([l.title, ...l.body, l.sign].join('|')), JSON.stringify(l)).toBe(true);
      expect(l.body.length).toBeGreaterThanOrEqual(2);
    }
  });
  it('the same life writes the same letters', () => {
    expect(run(5).map((l) => l.body.join(''))).toEqual(box.map((l) => l.body.join('')));
  });
});
