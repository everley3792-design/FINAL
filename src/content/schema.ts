/**
 * Event content schema (P7). Every event is data: who can take part, when it
 * can happen, how it reads in the journal (narration + onomatopoeia + a short
 * observer's comment are required: they are the voice of the game), what it
 * changes, and what may follow. Built-in packs and player-made events share
 * this schema and the same validator.
 */
import type { Body, Face } from '../render/rig';
import type { Emotion, Need, RelState } from '../sim/life';

export type EventCategory = 'daily' | 'special' | 'interaction' | 'mood';
export const CATEGORY_ZH: Record<EventCategory, string> = { daily: '日常', special: '特殊劇情', interaction: '互動', mood: '心情小卡' };

export interface EventWhen {
  /** game hours, [from, to) — wraps over midnight when from > to */
  hours?: [number, number];
  weather?: string[];
  season?: string[];
  /** where the main character is */
  /** a place id: 'out' = the island, 'home' = the house, plaza, beach, cafe… or 'outdoors' = anywhere outside */
  place?: string[];
  /** main character has any of these traits */
  traits?: string[];
  /** …and none of these */
  notTraits?: string[];
  /** main character's current emotion */
  emo?: Emotion[];
  /** need ranges for the main character, e.g. { hunger: [0, 0.3] } */
  needs?: Partial<Record<Need, [number, number]>>;
  /** counters (habits) at least this high, e.g. { garden: 5 } */
  counters?: Record<string, number>;
  /** pair events: relationship state between the two */
  rel?: RelState[];
  /** pair events: minimum shared affection / familiarity */
  aff?: number;
  fam?: number;
  /** these events must have happened before (to this character, any time) */
  prereq?: string[];
  /** only on these festival days (newyear, spring, summer, moon, harvest, winter) */
  fest?: string[];
  /** only for this character id (player-made habits) */
  who?: string;
  // ---- V3: the home, the mind, the bag and the collection
  /** any of these decoration pieces stands in the house */
  deco?: string[];
  /** the house's main style is one of these (cozy, natural, retro, cute, elegant) */
  style?: string[];
  /** the house is at least this comfortable + pretty (comfort★ + beauty★, 0–10) */
  homeStars?: number;
  /** the main character is working on one of these life goals */
  goal?: string[];
  /** …or has already reached one of these */
  goalDone?: string[];
  /** the household bag holds any of these items or goods */
  has?: string[];
  /** the collection log already has any of these */
  dex?: string[];
  /** the collection log has at least this many entries */
  dexN?: number;
  /** skill levels at least this, e.g. { cook: 3 } */
  skill?: Record<string, number>;
  /** the main character is wishing for a piece of furniture */
  wish?: boolean;
}

export interface EventEffect {
  needs?: Partial<Record<Need, number>>;
  /** same, for the partner */
  needsB?: Partial<Record<Need, number>>;
  moodlet?: { id: string; text: string; emo: Emotion; v: number; hours: number };
  moodletB?: { id: string; text: string; emo: Emotion; v: number; hours: number };
  /** pair: change of shared affection / familiarity */
  aff?: number;
  fam?: number;
  /** remembered by a; `both` = also by b, with the names swapped (only for symmetric moments) */
  memory?: { text: string; importance: number; emo: Emotion; both?: boolean };
  counter?: string;
}

export interface EventStep { who: 'a' | 'b'; body?: Body; face?: Face; emote?: string; line?: string; dur?: number }

export interface EventDef {
  id: string;
  category: EventCategory;
  /** 1 = alone, 2 = with a partner */
  cast: 1 | 2;
  when?: EventWhen;
  /** relative frequency among eligible events (1 = normal) */
  weight: number;
  /** game hours before the same character can have it again */
  cooldown: number;
  /** at most once per character, ever */
  once?: boolean;
  /** journal narration; {a} {b} = names */
  text: string;
  /** onomatopoeia (required) */
  sfx: string;
  /** short observer's comment (required), e.g. 對著鏡子做了個鬼臉 */
  note: string;
  /** game minutes it took (shown in the timeline) */
  dur?: number;
  /** a star in the journal (名場面 candidate) */
  star?: boolean;
  /** what the character visibly does if on screen */
  steps?: EventStep[];
  effect?: EventEffect;
  /** chained events: id, after N game hours, with probability */
  followups?: { id: string; hours: number; chance: number }[];
  /** player-made */
  custom?: boolean;
}

// ------------------------------------------------------------ validation

const NEED_SET = new Set(['hunger', 'energy', 'fun', 'social', 'solitude', 'comfort', 'hygiene', 'curiosity']);
const EMO_SET = new Set(['happy', 'content', 'excited', 'inspired', 'bored', 'lonely', 'tired', 'hungry', 'sad', 'grumpy', 'embarrassed', 'sick', 'scared']);
const REL_SET = new Set(['stranger', 'acquaint', 'friend', 'close', 'crush', 'dating', 'engaged', 'married', 'ex', 'divorced', 'tense', 'rival', 'cut']);
const CAT_SET = new Set(['daily', 'special', 'interaction', 'mood']);
const SKILL_SET = new Set(['cook', 'garden', 'fish', 'craft', 'music', 'know', 'social']);
const ID_RE = /^[a-z0-9_:-]{2,48}$/;
const PH_RE = /\{([a-z]+)\}/g;

export interface Problem { id: string; msg: string }

const isNum = (v: unknown, lo = -Infinity, hi = Infinity): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
const isStr = (v: unknown, max: number, min = 1): v is string => typeof v === 'string' && v.trim().length >= min && v.length <= max;

/** Validate one event; `known` = ids that followups/prereqs may point to. */
export function check(e: any, known?: Set<string>): string[] {
  const out: string[] = [];
  if (!e || typeof e !== 'object') return ['不是物件'];
  if (!isStr(e.id, 48) || !ID_RE.test(e.id)) out.push('id 只能用小寫英數與 _ : -（2–48 字）');
  if (!CAT_SET.has(e.category)) out.push('category 必須是 daily / special / interaction / mood');
  if (e.cast !== 1 && e.cast !== 2) out.push('cast 必須是 1 或 2');
  if (!isNum(e.weight, 0.01, 20)) out.push('weight 必須在 0.01–20');
  if (!isNum(e.cooldown, 0, 24 * 365)) out.push('cooldown 必須在 0–8760 小時');
  if (!isStr(e.text, 140)) out.push('text 必填（140 字內）');
  if (!isStr(e.sfx, 24)) out.push('sfx（擬聲詞）必填（24 字內）');
  if (!isStr(e.note, 40)) out.push('note（短評）必填（40 字內）');
  for (const f of ['text', 'note'] as const) {
    if (typeof e[f] !== 'string') continue;
    for (const m of e[f].matchAll(PH_RE)) {
      if (m[1] !== 'a' && m[1] !== 'b') out.push(`${f} 只能用 {a} {b}`);
      else if (m[1] === 'b' && e.cast !== 2) out.push(`${f} 用了 {b}，但 cast 不是 2`);
    }
    if (/[<>]/.test(e[f])) out.push(`${f} 不能含 < >`);
  }
  if (e.dur !== undefined && !isNum(e.dur, 0, 24 * 60)) out.push('dur 必須在 0–1440 分鐘');
  const w = e.when;
  if (w !== undefined) {
    if (typeof w !== 'object' || !w) out.push('when 必須是物件');
    else {
      if (w.hours !== undefined && !(Array.isArray(w.hours) && w.hours.length === 2 && w.hours.every((h: unknown) => isNum(h, 0, 24)))) out.push('when.hours 必須是 [0–24, 0–24]');
      for (const k of ['weather', 'season', 'place', 'traits', 'notTraits', 'prereq', 'fest', 'deco', 'style', 'goal', 'goalDone', 'has', 'dex'] as const) if (w[k] !== undefined && !(Array.isArray(w[k]) && w[k].every((x: unknown) => isStr(x, 48)))) out.push(`when.${k} 必須是字串陣列`);
      if (w.emo !== undefined && !(Array.isArray(w.emo) && w.emo.every((x: string) => EMO_SET.has(x)))) out.push('when.emo 有不認得的情緒');
      if (w.rel !== undefined && !(Array.isArray(w.rel) && w.rel.every((x: string) => REL_SET.has(x)))) out.push('when.rel 有不認得的關係');
      if (w.rel !== undefined && e.cast !== 2) out.push('when.rel 只用於 cast 2');
      if (w.needs !== undefined) for (const [k, v] of Object.entries(w.needs ?? {})) if (!NEED_SET.has(k) || !(Array.isArray(v) && v.length === 2 && v.every((x) => isNum(x, 0, 1)))) out.push(`when.needs.${k} 不正確`);
      if (w.counters !== undefined) for (const [k, v] of Object.entries(w.counters ?? {})) if (!isStr(k, 32) || !isNum(v, 0, 1e6)) out.push(`when.counters.${k} 不正確`);
      for (const k of ['aff', 'fam'] as const) if (w[k] !== undefined && !isNum(w[k], -1, 1)) out.push(`when.${k} 必須在 -1–1`);
      if (w.homeStars !== undefined && !isNum(w.homeStars, 0, 10)) out.push('when.homeStars 必須在 0–10');
      if (w.dexN !== undefined && !isNum(w.dexN, 0, 1000)) out.push('when.dexN 必須在 0–1000');
      if (w.skill !== undefined) for (const [k, v] of Object.entries(w.skill ?? {})) if (!SKILL_SET.has(k) || !isNum(v, 0, 10)) out.push(`when.skill.${k} 不正確`);
      if (w.wish !== undefined && typeof w.wish !== 'boolean') out.push('when.wish 必須是 true / false');
      if (known && w.prereq) for (const p of w.prereq) if (!known.has(p)) out.push(`when.prereq 指向不存在的事件 ${p}`);
    }
  }
  const f = e.effect;
  if (f !== undefined) {
    if (typeof f !== 'object' || !f) out.push('effect 必須是物件');
    else {
      for (const k of ['needs', 'needsB'] as const) if (f[k] !== undefined) for (const [n, v] of Object.entries(f[k] ?? {})) if (!NEED_SET.has(n) || !isNum(v, -1, 1)) out.push(`effect.${k}.${n} 不正確`);
      if ((f.needsB || f.moodletB || f.aff || f.fam) && e.cast !== 2) out.push('effect 的 B／aff／fam 只用於 cast 2');
      for (const k of ['moodlet', 'moodletB'] as const) {
        const m = f[k];
        if (m === undefined) continue;
        if (!isStr(m.id, 32) || !isStr(m.text, 30) || !EMO_SET.has(m.emo) || !isNum(m.v, -1, 1) || !isNum(m.hours, 0.1, 168)) out.push(`effect.${k} 不正確`);
      }
      for (const k of ['aff', 'fam'] as const) if (f[k] !== undefined && !isNum(f[k], -0.5, 0.5)) out.push(`effect.${k} 必須在 -0.5–0.5`);
      if (f.memory !== undefined && !(isStr(f.memory.text, 60) && isNum(f.memory.importance, 0, 1) && EMO_SET.has(f.memory.emo))) out.push('effect.memory 不正確');
      if (f.counter !== undefined && !isStr(f.counter, 32)) out.push('effect.counter 不正確');
    }
  }
  if (e.category === 'mood' && !f?.moodlet) out.push('心情小卡必須有 effect.moodlet');
  if (e.followups !== undefined) {
    if (!Array.isArray(e.followups)) out.push('followups 必須是陣列');
    else for (const x of e.followups) {
      if (!x || !isStr(x.id, 48) || !isNum(x.hours, 0, 24 * 30) || !isNum(x.chance, 0, 1)) out.push('followups 項目不正確');
      else if (known && !known.has(x.id)) out.push(`followups 指向不存在的事件 ${x.id}`);
    }
  }
  if (e.steps !== undefined && !(Array.isArray(e.steps) && e.steps.length <= 8 && e.steps.every((s: any) => s && (s.who === 'a' || (s.who === 'b' && e.cast === 2)) && (s.line === undefined || isStr(s.line, 40)) && (s.emote === undefined || isStr(s.emote, 8))))) out.push('steps 不正確');
  return out;
}

/** Validate a whole pack: every event, plus duplicate ids. */
export function checkPack(list: unknown[], extraKnown: Iterable<string> = []): Problem[] {
  const problems: Problem[] = [];
  const ids = new Set<string>(extraKnown);
  const seen = new Set<string>();
  for (const e of list as any[]) {
    const id = typeof e?.id === 'string' ? e.id : '?';
    if (seen.has(id)) problems.push({ id, msg: 'id 重複' });
    seen.add(id);
    ids.add(id);
  }
  for (const e of list as any[]) for (const msg of check(e, ids)) problems.push({ id: typeof e?.id === 'string' ? e.id : '?', msg });
  return problems;
}
