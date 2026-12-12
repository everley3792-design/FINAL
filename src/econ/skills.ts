/**
 * Skills (P9): seven things a character gets better at by doing them.
 * Experience comes from the actions they choose (or are asked) to do; every
 * level makes the matching actions a little more rewarding, and each skill
 * has its own concrete perk (rarer fish, bigger harvests, dearer dishes…).
 */
import type { CharLife } from '../sim/life';

export type SkillId = 'cook' | 'garden' | 'fish' | 'craft' | 'music' | 'know' | 'social';

export interface SkillDef { id: SkillId; name: string; icon: string; perk: string }
export const SKILLS: SkillDef[] = [
  { id: 'cook', name: '料理', icon: '🍳', perk: '料理賣得更好，偶爾多做一份' },
  { id: 'garden', name: '園藝', icon: '🌱', perk: '收成時比較常多長一個' },
  { id: 'fish', name: '釣魚', icon: '🎣', perk: '稀有的魚比較願意上鉤' },
  { id: 'craft', name: '手作', icon: '🧵', perk: '手作品更精緻、更值錢' },
  { id: 'music', name: '音樂', icon: '🎵', perk: '表演讓自己和旁人更開心' },
  { id: 'know', name: '知識', icon: '📚', perk: '探險時更容易發現東西' },
  { id: 'social', name: '社交', icon: '💬', perk: '送禮和聊天更容易打動人' },
];
export const SKILL = new Map(SKILLS.map((s) => [s.id, s]));
export const MAX_LV = 10;

/** experience needed to reach level l */
export const xpFor = (l: number) => 6 * l * l;
export function level(xp: number) {
  let l = 0;
  while (l < MAX_LV && xp >= xpFor(l + 1)) l++;
  return l;
}
export const lv = (c: CharLife | undefined, s: SkillId) => level(c?.skills?.[s] ?? 0);

/** action id / tag → skill experience */
const BY_ACT: Record<string, [SkillId, number][]> = {
  cook: [['cook', 3]], cf_barista: [['cook', 1]], st_bread: [['cook', 1]],
  garden: [['garden', 3]], pz_flowers: [['garden', 1]], st_florist: [['garden', 1]],
  bc_fish: [['fish', 3]], bc_tidepool: [['fish', 1]], pond: [['fish', 1]],
  craft: [['craft', 3]], bc_castle: [['craft', 1]], st_tailor: [['craft', 1]],
  hum: [['music', 2]], pz_stage: [['music', 3]], cf_piano: [['music', 3]],
  deco_piano: [['music', 3]], deco_record: [['music', 1]], deco_radio: [['music', 1]], deco_paint: [['craft', 2]], deco_sew: [['craft', 3]],
  deco_write: [['know', 2]], deco_globe: [['know', 2]], deco_chess: [['know', 2]], deco_scope: [['know', 1]],
  read: [['know', 2]], lb_read: [['know', 2]], lb_study: [['know', 3]], lb_browse: [['know', 1]], lb_globe: [['know', 1]], explore: [['know', 1]],
  bugs: [['know', 1]], fr_bugs: [['know', 1]], sketch: [['craft', 1]], lb_show: [['craft', 1]],
};
export function xpOf(actionId: string, tags: string[], social: boolean): [SkillId, number][] {
  const out = [...(BY_ACT[actionId] ?? [])];
  if (actionId.startsWith('job_')) return out;
  if (social) out.push(['social', 1]);
  if (tags.includes('books') && !out.some(([s]) => s === 'know')) out.push(['know', 1]);
  if (tags.includes('perform') && !out.some(([s]) => s === 'music')) out.push(['music', 1]);
  return out;
}

/** Add experience; returns the skills that levelled up (with the new level). */
export function learn(c: CharLife, gains: [SkillId, number][]): [SkillId, number][] {
  const sk = (c.skills ??= {});
  const up: [SkillId, number][] = [];
  for (const [s, n] of gains) {
    const before = level(sk[s] ?? 0);
    sk[s] = (sk[s] ?? 0) + n;
    const after = level(sk[s]);
    if (after > before) up.push([s, after]);
  }
  return up;
}

/** Positive need gains of an action grow 3% per level of its skill. */
export function gainMul(c: CharLife, actionId: string, tags: string[], social = false): number {
  const s = BY_ACT[actionId]?.[0]?.[0] ?? (social ? 'social' : tags.includes('perform') ? 'music' : tags.includes('books') ? 'know' : null);
  return s ? 1 + 0.03 * lv(c, s) : 1;
}

export const bestSkill = (c: CharLife | undefined) => SKILLS.reduce((m, s) => Math.max(m, lv(c, s.id)), 0);
