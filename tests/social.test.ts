import { describe, expect, it } from 'vitest';
import { derivePersonality } from '../src/sim/personality';
import { newCharLife, newLifeDoc, type JournalEntry, type LifeDoc } from '../src/sim/life';
import {
  chemistry, dailySocial, evaluate, fight, grow, invite, keepPlan, makeUp, relLabel, relOf, resolveRel,
  romanceAllowed, setIdentity, stateOf, chatBeat, witnessJealousy, avoids, type SocialCtx,
} from '../src/sim/social';

const DAY = 86_400_000;


function world(chars: Record<string, string[]>, rand = () => 0.5) {
  const doc: LifeDoc = newLifeDoc(0);
  for (const [id, traits] of Object.entries(chars)) doc.chars[id] = newCharLife(derivePersonality(id, {}, traits), 0);
  const log: JournalEntry[] = [];
  const ctx: SocialCtx = { doc, now: 10 * DAY, rand, name: (id) => id.toUpperCase(), journal: (e) => log.push(e), romance: true, witnesses: () => [] };
  return { doc, ctx, log };
}

describe('chemistry', () => {
  it('is symmetric and bounded', () => {
    const { doc } = world({ a: ['hothead', 'showoff'], b: ['meek', 'gentle'], c: ['hothead', 'bossy'] });
    for (const [x, y] of [['a', 'b'], ['a', 'c'], ['b', 'c']]) {
      const p = chemistry(doc.chars[x], doc.chars[y]), q = chemistry(doc.chars[y], doc.chars[x]);
      expect(p.v).toBeCloseTo(q.v, 6);
      expect(Math.abs(p.v)).toBeLessThanOrEqual(1);
      expect(p.label).toBeTruthy();
    }
  });
});

describe('relationship states', () => {
  it('strangers → acquaintances → friends through good time together', () => {
    const { doc, ctx } = world({ a: ['sunny'], b: ['chatty'] });
    expect(stateOf(relOf(doc, 'a', 'b'))).toBe('stranger');
    for (let i = 0; i < 40; i++) { grow(ctx, 'a', 'b', 'chat'); ctx.now += 3 * 3_600_000; }
    const r = relOf(doc, 'a', 'b');
    expect(['friend', 'close', 'crush']).toContain(stateOf(r));
    expect(r.hist?.some((h) => h.s === 'acquaint')).toBe(true);
    expect(r.fam).toBeLessThan(1);
  });

  it('family never turns romantic', () => {
    const { doc, ctx } = world({ a: ['caring'], b: ['caring'] });
    setIdentity(doc, 'a', 'b', ['sibling']);
    const r = relOf(doc, 'a', 'b');
    expect(romanceAllowed(ctx, r)).toBe(false);
    for (let i = 0; i < 80; i++) { grow(ctx, 'a', 'b', 'share'); ctx.now += 3_600_000; }
    expect(Object.values(r.romance ?? {}).every((v) => v === 0)).toBe(true);
    expect(doc.proposals.some((p) => p.act === 'confess')).toBe(false);
    expect(relLabel(r)).toMatch(/兄弟姊妹|手足|親/);
  });

  it('the global switch turns romance off', () => {
    const { doc, ctx } = world({ a: [], b: [] });
    ctx.romance = false;
    expect(romanceAllowed(ctx, relOf(doc, 'a', 'b'))).toBe(false);
  });

  it('a confession is a proposal; accepting with mutual feelings starts dating', () => {
    const { doc, ctx } = world({ a: ['sunny'], b: ['gentle'] }, () => 0.1);
    const r = relOf(doc, 'a', 'b');
    Object.assign(r, { state: 'crush', fam: 0.6, aff: 0.7, romance: { a: 0.7, b: 0.6 }, trust: { a: 0.5, b: 0.5 }, met: 1, since: ctx.now });
    evaluate(ctx, 'a', 'b');
    const p = doc.proposals.find((x) => x.kind === 'rel' && x.act === 'confess');
    expect(p).toBeTruthy();
    resolveRel(ctx, p!, 'accept');
    expect(stateOf(r)).toBe('dating');
  });

  it('"never" survives a save round-trip', () => {
    const { doc, ctx } = world({ a: [], b: [] }, () => 0.1);
    const r = relOf(doc, 'a', 'b');
    Object.assign(r, { state: 'crush', fam: 0.6, aff: 0.7, romance: { a: 0.7, b: 0.6 }, met: 1, since: ctx.now });
    evaluate(ctx, 'a', 'b');
    const p = doc.proposals.splice(0)[0];
    resolveRel(ctx, p, 'never');
    const back: LifeDoc = JSON.parse(JSON.stringify(doc));
    ctx.doc = back;
    ctx.now += 30 * DAY;
    evaluate(ctx, 'a', 'b');
    expect(back.proposals.some((x) => x.act === 'confess')).toBe(false);
  });
});

describe('fights, cutting ties and the way back', () => {
  it('fights go cold, makeup clears them', () => {
    const { doc, ctx, log } = world({ a: ['hothead'], b: ['sulky'] });
    fight(ctx, 'a', 'b');
    const r = relOf(doc, 'a', 'b');
    expect(r.fight).toBeTruthy();
    ctx.now += DAY;
    dailySocial(ctx, ['a', 'b']);
    expect(r.fight?.cold).toBe(true);
    expect(makeUp(ctx, 'a', 'b')).toBe(true);
    expect(r.fight).toBeUndefined();
    expect(log.some((e) => /冷戰/.test(e.text))).toBe(true);
  });

  it('repeated cold fights propose cutting ties; a cut pair reconciles in time', () => {
    const { doc, ctx } = world({ a: ['hothead'], b: ['sharp'], m: ['peacemaker'] }, () => 0.05);
    const r = relOf(doc, 'a', 'b');
    r.state = 'tense';
    for (let i = 0; i < 4; i++) fight(ctx, 'a', 'b');
    r.aff = -0.6;
    r.fight!.cold = true;
    evaluate(ctx, 'a', 'b');
    const p = doc.proposals.find((x) => x.act === 'cut');
    expect(p).toBeTruthy();
    resolveRel(ctx, p!, 'accept');
    expect(stateOf(r)).toBe('cut');
    expect(grow(ctx, 'a', 'b', 'chat')).toBeUndefined();
    expect(stateOf(r)).toBe('cut');
    ctx.now += 4 * DAY;
    dailySocial(ctx, ['a', 'b', 'm']);
    expect(stateOf(r)).not.toBe('cut');
  });
});

describe('secrets and gossip', () => {
  it('a leaked secret reaches its owner and starts a fight with the leaker', () => {
    // a = owner, g = gossip who knows it, b = listener; owner later hears it from b
    const { doc, ctx, log } = world({ a: [], g: ['gossip', 'chatty'], b: ['gossip', 'chatty'] }, () => 0.01);
    doc.chars.a.secrets = [{ id: 's1', text: '怕黑', known: ['g'], t: 0 }];
    doc.chars.g.secrets = []; doc.chars.b.secrets = [];
    for (const [x, y] of [['g', 'b'], ['b', 'a'], ['a', 'g']]) Object.assign(relOf(doc, x, y), { state: 'acquaint', fam: 0.3, aff: 0.2, met: 1 });
    expect(chatBeat(ctx, 'g', 'b')).toBe('leak');
    expect(doc.chars.a.secrets[0].known).toContain('b');
    expect(chatBeat(ctx, 'b', 'a')).toBe('gossip');
    const r = relOf(doc, 'a', 'g');
    expect(r.fight?.by).toBe('a');
    expect(log.some((e) => /祕密被/.test(e.text))).toBe(true);
  });
});

describe('invitations', () => {
  it('a kept plan grows the bond; a missed one stings the host', () => {
    const { doc, ctx } = world({ a: [], b: [] }, () => 0);
    Object.assign(relOf(doc, 'a', 'b'), { state: 'friend', fam: 0.4, aff: 0.5, met: 1 });
    expect(invite(ctx, 'a', ['b'])).toBe(true);
    const plan = doc.plans![0];
    const before = relOf(doc, 'a', 'b').aff;
    ctx.now = plan.at;
    keepPlan(ctx, plan, ['a', 'b']);
    expect(plan.status).toBe('done');
    expect(relOf(doc, 'a', 'b').aff).toBeGreaterThan(before);
    invite(ctx, 'a', ['b']);
    const p2 = doc.plans!.find((x) => x.status === 'set')!;
    keepPlan(ctx, p2, ['a']);
    expect(p2.status).toBe('missed');
    expect(doc.chars.a.moodlets.some((m) => m.id === 'stood_up')).toBe(true);
  });
});

describe('jealousy and keeping apart', () => {
  it('a jealous sweetheart who sees a lovely chat sulks (once a day), a calm one does not', () => {
    const { doc, ctx, log } = world({ x: ['jealous'], y: ['gentle'], a: [], b: [] });
    Object.assign(relOf(doc, 'x', 'a'), { state: 'dating', fam: 0.7, aff: 0.8, met: 1 });
    Object.assign(relOf(doc, 'y', 'b'), { state: 'dating', fam: 0.7, aff: 0.8, met: 1 });
    expect(witnessJealousy(ctx, 'a', 'b', ['x', 'y'])).toEqual(['x']);
    expect(doc.chars.x.moodlets.some((m) => m.id === 'jealous')).toBe(true);
    expect(relOf(doc, 'x', 'a').conflict).toBeGreaterThan(0);
    expect(relOf(doc, 'x', 'b').aff).toBeLessThan(0);
    expect(log.some((e) => /嘴巴嘟得老高/.test(e.text))).toBe(true);
    expect(witnessJealousy(ctx, 'a', 'b', ['x'])).toEqual([]);
  });
  it('family time is no reason for jealousy', () => {
    const { doc, ctx } = world({ x: ['jealous'], a: [], b: [] });
    Object.assign(relOf(doc, 'x', 'a'), { state: 'dating', fam: 0.7, aff: 0.8, met: 1 });
    setIdentity(doc, 'a', 'b', ['sibling']);
    expect(witnessJealousy(ctx, 'a', 'b', ['x'])).toEqual([]);
  });
  it('cut ties and cold wars mean keeping apart', () => {
    const { doc, ctx } = world({ a: [], b: [] });
    expect(avoids(doc, 'a', 'b')).toBe(false);
    fight(ctx, 'a', 'b');
    expect(avoids(doc, 'a', 'b')).toBe(false);
    relOf(doc, 'a', 'b').fight!.cold = true;
    expect(avoids(doc, 'a', 'b')).toBe(true);
  });
});
