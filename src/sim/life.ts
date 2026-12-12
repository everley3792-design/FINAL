/**
 * Life state for every character: needs, moodlets, memories, illness,
 * behaviour counters (for growth), plus world-level journal, relationships
 * (basic — P6 adds the state machine) and growth proposals.
 *
 * Everything here is pure data + pure functions of (state, game time), so it
 * is unit-testable and can run identically in the app and, later, in the
 * Android overlay service.
 */
import type { Personality } from './personality';
import { TRAIT } from './personality';

export const NEEDS = ['hunger', 'energy', 'fun', 'social', 'solitude', 'comfort', 'hygiene', 'curiosity'] as const;
export type Need = (typeof NEEDS)[number];
export type Needs = Record<Need, number>; // 1 = fully satisfied

export const NEED_ZH: Record<Need, string> = {
  hunger: '飽足', energy: '精力', fun: '娛樂', social: '社交', solitude: '獨處', comfort: '舒適', hygiene: '清潔', curiosity: '好奇心',
};

export type Emotion = 'happy' | 'content' | 'excited' | 'inspired' | 'bored' | 'lonely' | 'tired' | 'hungry' | 'sad' | 'grumpy' | 'embarrassed' | 'sick' | 'scared';
export const EMO: Record<Emotion, [string, string]> = {
  happy: ['開心', '😊'], content: ['平靜', '🙂'], excited: ['興奮', '🤩'], inspired: ['靈感滿滿', '💡'], bored: ['無聊', '😑'],
  lonely: ['寂寞', '🥺'], tired: ['睏睏', '😪'], hungry: ['肚子餓', '🍙'], sad: ['難過', '😢'], grumpy: ['不高興', '😤'],
  embarrassed: ['害羞', '😳'], sick: ['不舒服', '🤧'], scared: ['害怕', '😨'],
};

export interface Moodlet { id: string; text: string; emo: Emotion; v: number; until: number; src?: string }

export interface Memory {
  id: string;
  t: number; // game time
  kind: string;
  text: string;
  with: string[];
  place?: string;
  emo: Emotion;
  importance: number; // 0..1
  strength: number; // decays; < .05 → forgotten unless pinned
  pinned?: boolean;
}

export interface Illness { kind: 'cold' | 'tummy'; since: number; severity: number }

export interface ActState {
  id: string;
  phase: 'go' | 'do';
  spot: string;
  x: number;
  y: number;
  endAt: number; // game ms
  startAt: number;
  partner?: string;
  by: 'ai' | 'player';
}

export interface CharLife {
  pers: Personality;
  needs: Needs;
  moodlets: Moodlet[];
  memories: Memory[];
  counters: Record<string, number>;
  ill?: Illness;
  act?: ActState;
  lastDay: number;
  /** traits the player declined or asked never to propose again */
  noPropose: string[];
  secrets?: Secret[];
  /** P9: skill experience */
  skills?: Partial<Record<import('../econ/skills').SkillId, number>>;
  /** P9: part-time job id */
  job?: string;
  /** P9: last day a shift was worked */
  workedDay?: number;
  /** P9: what they wish for right now */
  wish?: { item: string; since: number; n: number };
  /** P9: gift reactions the player has discovered (item → -2..2) */
  likesFound?: Record<string, number>;
  /** 5.0: goals, today's plan, learned tastes, boredom, latest reasons */
  mind?: import('./mind').Mind;
}

export interface JournalEntry {
  t: number;
  who: string[];
  text: string;
  sfx?: string;
  note?: string;
  dur?: number; // game minutes
  star?: boolean;
  /** short observer's comment (events) */
  cmt?: string;
  /** event id that produced it */
  ev?: string;
  /** the player marked it a 名場面 */
  fav?: boolean;
}

/** Relationship states (a directed graph of allowed transitions lives in social.ts). */
export type RelState =
  | 'stranger' | 'acquaint' | 'friend' | 'close'
  | 'crush' | 'dating' | 'engaged' | 'married' | 'ex' | 'divorced'
  | 'tense' | 'rival' | 'cut';

/** Fixed labels the player sets; they shape a relationship but never change on their own. */
export type Identity = 'sibling' | 'parent' | 'cousin' | 'childhood' | 'classmate' | 'colleague' | 'mentor' | 'neighbor' | 'soulmate' | 'contract';

export type RelAct = 'confess' | 'propose' | 'wed' | 'breakup' | 'divorce' | 'cut';

/**
 * One pair. `fam`/`aff` are shared (familiarity, warmth); `trust` and
 * `romance` are DIRECTED — keyed by who feels it — so a crush can be one-sided.
 * Every field past `chats` is optional so older saves load unchanged.
 */
export interface Rel {
  fam: number;
  aff: number;
  last: number;
  chats: number;
  state?: RelState;
  since?: number;
  met?: number;
  trust?: Record<string, number>;
  romance?: Record<string, number>;
  /** accumulated friction 0..1, decays */
  conflict?: number;
  ids?: Identity[];
  /** what `id` calls the other */
  nick?: Record<string, string>;
  /** an unresolved fight; turns into a cold war after a while */
  fight?: { t: number; cold: boolean; by?: string };
  fights?: number;
  /** player: never let these two become romantic */
  noRomance?: boolean;
  /** last time each major act was put to the player (cool-down / never) */
  asked?: Partial<Record<RelAct, number>>;
  hist?: { t: number; s: RelState; why: string }[];
}

export interface Secret { id: string; text: string; known: string[]; t: number; about?: string }

export interface Rumor {
  id: string;
  kind: 'secret' | 'couple' | 'fight' | 'breakup';
  about: string[];
  text: string;
  known: string[];
  /** who first let it out (secrets) */
  src?: string;
  t: number;
}

export interface Plan { id: string; from: string; to: string[]; act: string; at: number; status: 'set' | 'done' | 'missed'; circle?: string }

export interface Circle { id: string; name: string; members: string[]; since: number }

export interface Proposal {
  id: string;
  char: string;
  trait: string;
  reason: string;
  at: number;
  status: 'open' | 'later';
  /** 'rel' = a major relationship step the player decides on */
  kind?: 'trait' | 'rel';
  other?: string;
  act?: RelAct;
}

export interface LifeDoc {
  lastTick: number;
  chars: Record<string, CharLife>;
  rels: Record<string, Rel>;
  journal: JournalEntry[];
  proposals: Proposal[];
  rumors?: Rumor[];
  plans?: Plan[];
  circles?: Circle[];
  /** event engine: when each event last happened to whom, follow-ups waiting */
  ev?: { last: Record<string, number>; queue: { id: string; char: string; other?: string; at: number }[] };
  /** player-made events (validated on the way in) */
  custom?: import('../content/schema').EventDef[];
  /** P8: household bag, collection log (圖鑑) and garden plots */
  stuff?: import('./items').Stuff;
  /** P8: furniture state (開／關, dirt, broken) by role */
  /** P9: progress counters for quests and achievements */
  tally?: import('../econ/tally').Tally;
  /** P9: the workshop stall */
  stall?: import('../econ/workshop').Stall;
  /** P9: photo album entries (images live in the asset store) */
  album?: { id: string; t: number; place: string; who: string[]; cap?: string; fav?: boolean; auto?: string }[];
  /** P9: claimed quests and today's draw */
  quests?: import('../econ/quests').QuestState;
  furn?: Record<import('../world/furniture').FurnKey, import('../world/furniture').FurnState>;
  /** V2: decoration — owned pieces, what stands in each slot */
  deco?: import('../world/decor').DecoState;
  /** V4: paintings, songs and poems the characters made */
  works?: import('./works').WorksState;
  /** V4: the mailbox */
  mail?: import('./mail').MailState;
}

export const newLifeDoc = (now: number): LifeDoc => ({ lastTick: now, chars: {}, rels: {}, journal: [], proposals: [] });

export function newCharLife(pers: Personality, day: number): CharLife {
  const needs = Object.fromEntries(NEEDS.map((n) => [n, 0.7 + Math.random() * 0.2])) as Needs;
  return { pers, needs, moodlets: [], memories: [], counters: {}, lastDay: day, noPropose: [] };
}

export const relKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export function rel(doc: LifeDoc, a: string, b: string): Rel {
  return (doc.rels[relKey(a, b)] ??= { fam: 0, aff: 0, last: 0, chats: 0 });
}

// ------------------------------------------------------------ needs

/** Base decay per game hour (fraction of the bar). */
const DECAY: Record<Need, number> = {
  hunger: 0.065, energy: 0.05, fun: 0.07, social: 0.05, solitude: 0, comfort: 0.035, hygiene: 0.03, curiosity: 0.05,
};

export function decayRate(c: CharLife, n: Need): number {
  const d = c.pers.dims;
  let r = DECAY[n];
  if (n === 'social') r *= 0.5 + d.outgoing;
  if (n === 'curiosity') r *= 0.5 + d.curious;
  if (n === 'fun') r *= 0.7 + (1 - d.patient) * 0.5;
  for (const t of c.pers.traits) r *= TRAIT.get(t)?.decay?.[n] ?? 1;
  if (c.ill && n === 'energy') r *= 1.6;
  return r;
}

/**
 * Advance needs by `hours` of game time. `crowd` = other characters nearby,
 * which drains solitude for introverts and refills it when alone.
 */
export function tickNeeds(c: CharLife, hours: number, crowd: number, asleep: boolean) {
  for (const n of NEEDS) {
    if (n === 'solitude') {
      const introvert = 1 - c.pers.dims.outgoing;
      const delta = crowd > 0 ? -0.05 * crowd * introvert : 0.08;
      c.needs.solitude = clamp(c.needs.solitude + delta * hours);
      continue;
    }
    let r = decayRate(c, n);
    if (asleep && (n === 'energy')) continue; // sleep action restores energy
    if (asleep) r *= 0.4;
    c.needs[n] = clamp(c.needs[n] - r * hours);
  }
}

/** 0 = fine, 1 = desperate. Steep near empty. */
export const urgency = (v: number) => Math.pow(1 - clamp(v), 2.2);

// ------------------------------------------------------------ mood

export function addMoodlet(c: CharLife, m: Omit<Moodlet, 'until'> & { hours: number }, now: number) {
  const until = now + m.hours * 3_600_000;
  const i = c.moodlets.findIndex((x) => x.id === m.id);
  const ml: Moodlet = { id: m.id, text: m.text, emo: m.emo, v: m.v, until, src: m.src };
  if (i >= 0) c.moodlets[i] = ml;
  else c.moodlets.push(ml);
  if (c.moodlets.length > 12) c.moodlets.splice(0, c.moodlets.length - 12);
}

export function pruneMoodlets(c: CharLife, now: number) {
  c.moodlets = c.moodlets.filter((m) => m.until > now);
}

/** Overall mood −1..1 from needs (weighted) + moodlets, scaled by temperament. */
export function moodValue(c: CharLife): number {
  const n = c.needs;
  const base = (n.hunger * 1.2 + n.energy * 1.1 + n.fun + n.social * 0.8 + n.solitude * 0.5 + n.comfort * 0.8 + n.hygiene * 0.6 + n.curiosity * 0.5) / 6.5;
  const sens = 0.7 + c.pers.dims.sensitive * 0.6 - c.pers.dims.steady * 0.3;
  const ml = c.moodlets.reduce((a, m) => a + m.v, 0) * sens;
  return Math.max(-1, Math.min(1, (base - 0.5) * 1.6 + ml - (c.ill ? 0.25 : 0)));
}

/** Dominant emotion: strongest moodlet, else most urgent need, else mood. */
export function emotion(c: CharLife): Emotion {
  if (c.ill) return 'sick';
  const strong = [...c.moodlets].sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
  if (strong && Math.abs(strong.v) >= 0.25) return strong.emo;
  const low = NEEDS.map((k) => [k, c.needs[k]] as const).sort((a, b) => a[1] - b[1])[0];
  if (low[1] < 0.22) return low[0] === 'hunger' ? 'hungry' : low[0] === 'energy' ? 'tired' : low[0] === 'social' ? 'lonely' : low[0] === 'fun' ? 'bored' : 'grumpy';
  const m = moodValue(c);
  return m > 0.55 ? 'happy' : m > 0.05 ? 'content' : m > -0.35 ? 'bored' : 'sad';
}

// ------------------------------------------------------------ memory

let memSeq = 0;
export function remember(c: CharLife, m: Omit<Memory, 'id' | 'strength'>) {
  // repeated similar memories reinforce instead of duplicating
  const same = c.memories.find((x) => x.kind === m.kind && x.text === m.text && m.t - x.t < 86_400_000);
  if (same) { same.strength = Math.min(1.5, same.strength + 0.3); same.t = m.t; return same; }
  const mem: Memory = { ...m, id: `m${m.t.toString(36)}${(memSeq++).toString(36)}`, strength: 0.6 + m.importance * 0.6 };
  c.memories.unshift(mem);
  if (c.memories.length > 160) {
    // forget the weakest unpinned one
    let wi = -1, ws = Infinity;
    c.memories.forEach((x, i) => { if (!x.pinned && x.strength < ws) { ws = x.strength; wi = i; } });
    if (wi >= 0) c.memories.splice(wi, 1);
  }
  return mem;
}

/** Daily fade: unimportant memories weaken; pinned/important ones persist. */
export function fadeMemories(c: CharLife, days: number) {
  for (const m of c.memories) if (!m.pinned) m.strength -= days * 0.08 * (1 - m.importance);
  c.memories = c.memories.filter((m) => m.pinned || m.strength > 0.05);
}

// ------------------------------------------------------------ illness

/** Once per game day: may catch something, or recover. Gentle by design. */
export function dailyHealth(c: CharLife, rainedOn: boolean, rand = Math.random): 'caught' | 'recovered' | null {
  if (c.ill) {
    c.ill.severity -= 0.35 + c.needs.energy * 0.3;
    if (c.ill.severity <= 0) { c.ill = undefined; return 'recovered'; }
    return null;
  }
  let p = 0.015;
  if (c.needs.hygiene < 0.3) p += 0.05;
  if (c.needs.energy < 0.25) p += 0.05;
  if (rainedOn && !c.pers.traits.includes('rainlover')) p += 0.06;
  if (c.pers.traits.includes('healthy')) p *= 0.5;
  if (rand() < p) {
    c.ill = { kind: c.needs.hunger < 0.2 ? 'tummy' : 'cold', since: Date.now(), severity: 0.8 + rand() * 0.6 };
    return 'caught';
  }
  return null;
}

// ------------------------------------------------------------ growth

/** Behaviour → trait suggestions. The player always decides. */
export const GROWTH: { tag: string; n: number; trait: string; reason: (name: string) => string }[] = [
  { tag: 'garden', n: 18, trait: 'greenthumb', reason: (x) => `${x}最近常常照顧花圃，植物好像特別喜歡他。` },
  { tag: 'stars', n: 10, trait: 'stargazer', reason: (x) => `${x}這陣子每個晴朗的夜晚都去看星星。` },
  { tag: 'night', n: 16, trait: 'nightowl', reason: (x) => `${x}經常在深夜還醒著活動。` },
  { tag: 'social', n: 40, trait: 'chatty', reason: (x) => `${x}越來越愛找大家聊天了。` },
  { tag: 'rest', n: 36, trait: 'couch', reason: (x) => `${x}找到了好多舒服的地方窩著。` },
  { tag: 'explore', n: 28, trait: 'curious', reason: (x) => `${x}把小島的角落都探索了一遍，還想看更多。` },
  { tag: 'tidy', n: 20, trait: 'neat', reason: (x) => `${x}開始習慣把家裡整理得乾乾淨淨。` },
  { tag: 'gaze', n: 24, trait: 'dreamer', reason: (x) => `${x}常常望著海和天空發呆。` },
  { tag: 'rain', n: 10, trait: 'rainlover', reason: (x) => `${x}好像越來越喜歡下雨天了。` },
  { tag: 'care', n: 12, trait: 'caring', reason: (x) => `${x}總是第一個去關心生病或難過的夥伴。` },
];

export function growthCheck(id: string, name: string, c: CharLife, open: Proposal[], now: number): Proposal | null {
  if (open.some((p) => p.char === id)) return null;
  for (const g of GROWTH) {
    if ((c.counters[g.tag] ?? 0) < g.n) continue;
    const t = TRAIT.get(g.trait)!;
    if (c.pers.traits.includes(g.trait) || c.noPropose.includes(g.trait)) continue;
    if (t.not && (c.pers.traits.includes(t.not) || c.pers.locked.includes(t.not))) continue;
    if (c.pers.traits.length >= 10) continue;
    return { id: `g_${id}_${g.trait}`, char: id, trait: g.trait, reason: g.reason(name), at: now, status: 'open' };
  }
  return null;
}

export const clamp = (v: number) => Math.max(0, Math.min(1, v));
