/**
 * P6 acceptance: a 7-day multi-character run, headless and seeded, must
 * produce a readable story — relationships change, small social beats
 * happen, and nothing ends up NaN. The run is written to docs/samples.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { GameClock, defaultClock } from '../src/core/clock';
import { demoCharacters, normPersona, type CharacterRecord } from '../src/sim/character';
import { newLifeDoc, type LifeDoc } from '../src/sim/life';
import { Sim } from '../src/sim/sim';
import { relLabel, stateOf, STATE_ZH, nameFor } from '../src/sim/social';

const HOUR = 3_600_000;

function mulberry(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EXTRA: [string, string, string[], Record<string, number>][] = [
  ['pip', 'Pip 小栗', ['chatty', 'gossip', 'jester'], { lively: 85, social: 90, expr: 80 }],
  ['ember', 'Ember 焰', ['hothead', 'showoff', 'tsundere'], { lively: 75, friendly: 35, expr: 85 }],
  ['moss', 'Moss 苔苔', ['peacemaker', 'caring', 'gentle'], { friendly: 95, social: 60, pace: 40 }],
];

function roster(now: number): CharacterRecord[] {
  const base = demoCharacters(now);
  for (const [id, name, traits, sl] of EXTRA) {
    base.push({ ...structuredClone(base[0]), id, name, sub: '', kind: 'custom', persona: normPersona({ species: '貓咪', bio: '', likes: [], dislikes: [], pers: { sl, traits } }) });
  }
  return base;
}

function run(seed: number, days = 7) {
  const rand = mulberry(seed);
  const spy = vi.spyOn(Math, 'random').mockImplementation(rand);
  let fake = new Date(2026, 3, 1, 12).getTime(); // local noon
  const clock = new GameClock(defaultClock(fake), () => fake);
  const recs = roster(fake);
  const doc: LifeDoc = newLifeDoc(clock.now());
  const sim = new Sim(clock, () => [], () => recs);
  sim.rand = rand;
  sim.attach(doc);
  const decisions: string[] = [];
  for (let h = 0; h < days * 24; h += 6) {
    fake += 6 * HOUR;
    const gap = (clock.now() - doc.lastTick) / HOUR;
    doc.lastTick = clock.now();
    sim.catchUp(gap);
    // the player's policy: say yes to love and to making peace, refuse to let friends cut ties
    for (const p of [...doc.proposals]) {
      if (p.kind !== 'rel') { sim.resolveProposal(p.id, rand() < 0.5 ? 'accept' : 'decline'); continue; }
      const choice = p.act === 'cut' || p.act === 'divorce' ? 'decline' : p.act === 'breakup' ? (rand() < 0.5 ? 'accept' : 'decline') : 'accept';
      decisions.push(`${sim.name(p.char)} → ${sim.name(p.other!)}：${p.act}（${choice === 'accept' ? '同意' : '勸阻'}）`);
      sim.resolveProposal(p.id, choice);
    }
  }
  spy.mockRestore();
  return { doc, sim, recs, decisions };
}

let R: ReturnType<typeof run>;
beforeAll(() => { R = run(20261210); });

describe('P6 seven-day story', () => {
  it('stays numerically sane', () => {
    const bad = JSON.stringify(R.doc).match(/NaN|Infinity|null/g);
    expect(bad).toBeNull();
    for (const r of Object.values(R.doc.rels)) {
      expect(r.aff).toBeGreaterThanOrEqual(-1); expect(r.aff).toBeLessThanOrEqual(1);
      expect(r.fam).toBeGreaterThanOrEqual(0); expect(r.fam).toBeLessThanOrEqual(1);
    }
  });

  it('relationships move beyond strangers', () => {
    // A week of six lives is chaotic: one new action anywhere shifts every
    // later draw, and a single seed's count of friendships swings between 0
    // and 4 (over 40 seeds the mean is about 2.7, with or without V4's
    // creations). So the property is measured over twelve weeks: on average
    // two or more real bonds a week, and at most one week without any.
    const weeks = [R, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((s) => run(s))];
    const bonds = weeks.map((x) => Object.values(x.doc.rels).map(stateOf).filter((s) => s !== 'stranger' && s !== 'acquaint').length);
    const moves = weeks.map((x) => Object.values(x.doc.rels).reduce((n, r) => n + (r.hist?.length ?? 0), 0));
    expect(bonds.filter((n) => n === 0).length, bonds.join()).toBeLessThanOrEqual(1);
    expect(bonds.reduce((a, b) => a + b, 0) / bonds.length, bonds.join()).toBeGreaterThanOrEqual(2);
    expect(moves.reduce((a, b) => a + b, 0) / moves.length, moves.join()).toBeGreaterThanOrEqual(5);
    // nobody stays a stranger to everyone
    for (const x of weeks) for (const r of x.recs) expect(Object.entries(x.doc.rels).some(([k, v]) => k.includes(r.id) && stateOf(v) !== 'stranger'), r.name).toBe(true);
  });

  it('a variety of social beats happen', () => {
    const text = R.doc.journal.map((j) => j.text).join('\n');
    const kinds = {
      fight: /吵架/.test(text),
      plan: (R.doc.plans ?? []).length > 0 || /按照約定|約會中|等了好久/.test(text),
      nick: Object.values(R.doc.rels).some((r) => r.nick && Object.keys(r.nick).length),
      secret: Object.values(R.doc.chars).some((c) => c.secrets?.some((s) => s.known.length)),
      gossip: /聽說|傳聞|八卦/.test(text) || (R.doc.rumors ?? []).length > 0,
    };
    const hit = Object.values(kinds).filter(Boolean).length;
    expect(hit, JSON.stringify(kinds)).toBeGreaterThanOrEqual(4);
    expect(R.doc.journal.length).toBeGreaterThan(40);
  });

  it('is deterministic for a seed', () => {
    const again = run(20261210);
    expect(again.doc.journal.map((j) => j.text)).toEqual(R.doc.journal.map((j) => j.text));
  });
});

afterAll(() => {
  if (!R) return;
  const { doc, sim, recs, decisions } = R;
  const two = (m: Record<string, number> | undefined, a: string, b: string) => `${(m?.[a] ?? 0).toFixed(2)}/${(m?.[b] ?? 0).toFixed(2)}`;
  const pad = (n: number) => String(n).padStart(2, '0');
  const fmt = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const out: string[] = ['# P6 樣本：六隻貓的七天', '', '由 `tests/story.test.ts` 以固定種子無頭模擬產生（每 6 小時補算一次，玩家策略：成全戀愛、勸阻絕交與離婚）。', ''];
  let day = '';
  for (const j of doc.journal) {
    const d = fmt(j.t).split(' ')[0];
    if (d !== day) { day = d; out.push('', `## ${d}`, ''); }
    out.push(`- ${fmt(j.t).split(' ')[1]}　${j.star ? '★ ' : ''}${j.text}${j.sfx ? `（${j.sfx}）` : ''}`);
  }
  out.push('', '## 玩家的決定', '', ...decisions.map((d) => `- ${d}`));
  out.push('', '## 七天後的關係', '', '| 兩人 | 狀態 | 熟悉 | 好感 | 信任 | 心動 | 暱稱 |', '|---|---|---|---|---|---|---|');
  for (let i = 0; i < recs.length; i++) for (let k = i + 1; k < recs.length; k++) {
    const a = recs[i].id, b = recs[k].id;
    const r = doc.rels[a < b ? `${a}|${b}` : `${b}|${a}`];
    if (!r) continue;
    const nick = [nameFor(sim.social(), a, b), nameFor(sim.social(), b, a)].filter((n, x) => n !== sim.name(x ? a : b));
    out.push(`| ${sim.name(a)} × ${sim.name(b)} | ${relLabel(r)}（${STATE_ZH[stateOf(r)]}） | ${r.fam.toFixed(2)} | ${r.aff.toFixed(2)} | ${two(r.trust, a, b)} | ${two(r.romance, a, b)} | ${nick.join('／') || '—'} |`);
  }
  out.push('', `傳聞 ${doc.rumors?.length ?? 0} 則；祕密被知道 ${Object.values(doc.chars).reduce((n, c) => n + (c.secrets ?? []).filter((x) => x.known.length).length, 0)} 個。`);
  if (doc.circles?.length) out.push('', '## 社交圈', '', ...doc.circles.map((c) => `- 「${c.name}」：${c.members.map((m) => sim.name(m)).join('、')}`));
  mkdirSync('docs/samples', { recursive: true });
  writeFileSync('docs/samples/p6-story.md', out.join('\n') + '\n');
});
