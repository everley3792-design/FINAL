/**
 * Personality model (original — no MBTI names).
 *
 *  dims    20 continuous dimensions, 0..1
 *  traits  discrete tags in four groups (社交／脾氣／起居／做事) + special,
 *          some mutually exclusive, max 10
 *  quirks  small habits that map directly onto animation / behaviour params
 *
 * Traits are TENDENCIES: they reweight the Utility AI, need curves and
 * reactions — they never hard-code behaviour.
 */
import { hash01 } from '../core/clock';

export const DIMS = [
  ['outgoing', '外向', '喜歡熱鬧、從人群中得到能量', '安靜自處時最自在'],
  ['initiative', '主動', '常常先開口、先邀約', '習慣等別人來找'],
  ['sensitive', '敏感', '容易察覺細微的情緒與變化', '不太被小事影響'],
  ['steady', '穩定', '情緒起伏小、遇事從容', '心情像天氣一樣多變'],
  ['curious', '好奇', '看到新東西就想研究', '喜歡熟悉的事物'],
  ['adventurous', '冒險', '喜歡去沒去過的地方', '偏好安全的路線'],
  ['creative', '創意', '腦中常冒出奇妙點子', '務實、照步驟來'],
  ['responsible', '責任', '答應的事一定做到', '隨興、走一步算一步'],
  ['empathy', '同理', '很會照顧別人的心情', '比較專注在自己'],
  ['competitive', '好勝', '什麼都想比一比', '不在意輸贏'],
  ['confident', '自信', '相信自己做得到', '常常懷疑自己'],
  ['expressive', '表達', '情緒都寫在臉上', '把心事藏起來'],
  ['confront', '直面', '有衝突就當面說清楚', '傾向迴避衝突'],
  ['independent', '獨立', '一個人也能過得很好', '希望有人陪'],
  ['clingy', '依賴', '喜歡黏著重要的人', '保持舒服的距離'],
  ['humor', '幽默', '愛開玩笑、會逗大家笑', '說話認真'],
  ['romantic', '浪漫', '重視儀式感與心動', '覺得平淡就是幸福'],
  ['meticulous', '講究', '細節都要剛剛好', '差不多就好'],
  ['impulsive', '衝動', '想到就去做', '三思而後行'],
  ['patient', '耐心', '願意慢慢等、慢慢來', '容易不耐煩'],
] as const;

export type Dim = (typeof DIMS)[number][0];
export type Dims = Record<Dim, number>;

export type TraitGroup = 'social' | 'temper' | 'routine' | 'work' | 'special';

export interface TraitDef {
  id: string;
  name: string;
  group: TraitGroup;
  desc: string;
  /** mutually exclusive with */
  not?: string;
  /** multiplicative need-decay modifiers */
  decay?: Partial<Record<string, number>>;
  /** action tag weight modifiers (Utility AI) */
  likes?: Partial<Record<string, number>>;
  /** nudges applied to derived dims */
  dims?: Partial<Dims>;
}

export const TRAITS: TraitDef[] = [
  // 社交
  { id: 'chatty', name: '話癆', group: 'social', not: 'shy', desc: '停不下來地分享每一件小事', likes: { social: 1.6 }, decay: { social: 1.3 } },
  { id: 'shy', name: '社恐', group: 'social', not: 'chatty', desc: '人多就想躲起來，熟了才敢說話', likes: { social: 0.6, solo: 1.4 }, decay: { social: 0.7, solitude: 1.4 } },
  { id: 'clingy', name: '黏人', group: 'social', not: 'loner', desc: '總想待在喜歡的人旁邊', likes: { social: 1.4, together: 1.6 }, dims: { clingy: 0.25 } },
  { id: 'loner', name: '獨立', group: 'social', not: 'clingy', desc: '享受一個人的時間', likes: { solo: 1.5 }, decay: { social: 0.6 }, dims: { independent: 0.25 } },
  { id: 'jester', name: '搞笑擔當', group: 'social', desc: '有他在的地方就有笑聲', likes: { play: 1.4 }, dims: { humor: 0.3 } },
  { id: 'tsundere', name: '傲嬌', group: 'social', desc: '嘴上說不要，心裡很開心', dims: { expressive: -0.2 } },
  { id: 'aloof', name: '冷淡', group: 'social', desc: '話不多，反應淡淡的', likes: { social: 0.75 }, dims: { expressive: -0.25 } },
  { id: 'caring', name: '愛操心', group: 'social', desc: '總在擔心別人有沒有吃飽睡好', likes: { care: 1.8 }, dims: { empathy: 0.25 } },
  { id: 'showoff', name: '愛顯擺', group: 'social', desc: '學會新東西一定要給大家看', likes: { perform: 1.5 } },
  { id: 'gossip', name: '八卦', group: 'social', desc: '什麼消息都想知道', likes: { social: 1.3 }, dims: { curious: 0.15 } },
  { id: 'generous', name: '大方', group: 'social', not: 'possessive', desc: '好東西都想分享', likes: { share: 1.6 } },
  { id: 'possessive', name: '護食', group: 'social', not: 'generous', desc: '自己的東西誰都別想碰', likes: { share: 0.4 } },
  // 脾氣
  { id: 'gentle', name: '溫柔', group: 'temper', desc: '說話輕輕的，對誰都好', dims: { empathy: 0.2, confront: -0.15 } },
  { id: 'hothead', name: '暴脾氣', group: 'temper', desc: '一點就著，來得快去得也快', dims: { steady: -0.3, confront: 0.25 } },
  { id: 'sunny', name: '樂天派', group: 'temper', desc: '天塌下來也能笑著過', dims: { steady: 0.2 } },
  { id: 'fragile', name: '玻璃心', group: 'temper', desc: '一句話就能難過很久', dims: { sensitive: 0.3, steady: -0.2 } },
  { id: 'sharp', name: '毒舌', group: 'temper', desc: '說話一針見血', dims: { confront: 0.2, humor: 0.1 } },
  { id: 'sulky', name: '愛生悶氣', group: 'temper', desc: '不開心不說，只是默默不理人', dims: { expressive: -0.2, confront: -0.25 } },
  { id: 'peacemaker', name: '和事佬', group: 'temper', desc: '看不得大家吵架', likes: { care: 1.3 } },
  { id: 'jealous', name: '愛吃醋', group: 'temper', desc: '重要的人被搶走會不開心', dims: { clingy: 0.15 } },
  { id: 'timid', name: '膽小', group: 'temper', desc: '打雷、黑暗、陌生地方都好可怕', likes: { explore: 0.6 }, dims: { adventurous: -0.3 } },
  { id: 'hasty', name: '急性子', group: 'temper', desc: '什麼都想立刻完成', dims: { patient: -0.3, impulsive: 0.2 } },
  { id: 'grumbler', name: '愛抱怨', group: 'temper', desc: '嘴上碎碎念，手上還是會做' },
  { id: 'bossy', name: '霸道', group: 'temper', not: 'meek', desc: '喜歡決定大家要做什麼', dims: { initiative: 0.25, confident: 0.2 } },
  { id: 'meek', name: '軟弱', group: 'temper', not: 'bossy', desc: '很難拒絕別人', dims: { confident: -0.25 } },
  // 起居
  { id: 'earlybird', name: '早起鳥', group: 'routine', not: 'nightowl', desc: '太陽一出來就醒了' },
  { id: 'nightowl', name: '夜貓子', group: 'routine', not: 'earlybird', desc: '越晚越有精神' },
  { id: 'neat', name: '潔癖', group: 'routine', not: 'messy', desc: '髒一點點都受不了', decay: { hygiene: 1.5 }, likes: { tidy: 1.7 } },
  { id: 'messy', name: '邋遢', group: 'routine', not: 'neat', desc: '亂中有序（自己覺得）', decay: { hygiene: 0.7 }, likes: { tidy: 0.5 } },
  { id: 'homebody', name: '宅', group: 'routine', not: 'outdoorsy', desc: '家裡最舒服', likes: { home: 1.5, explore: 0.6 } },
  { id: 'outdoorsy', name: '愛出門', group: 'routine', not: 'homebody', desc: '一直待在家會悶壞', likes: { explore: 1.5, nature: 1.3, home: 0.7 } },
  { id: 'couch', name: '沙發土豆', group: 'routine', desc: '能坐著絕不站著', likes: { rest: 1.5 }, decay: { energy: 1.2 } },
  { id: 'healthy', name: '養生', group: 'routine', desc: '早睡早起多喝水', likes: { exercise: 1.4 } },
  { id: 'sleepy', name: '貪睡', group: 'routine', desc: '哪裡都能睡著', decay: { energy: 1.35 }, likes: { rest: 1.4 } },
  // 做事
  { id: 'chef', name: '大廚', group: 'work', not: 'kitchendisaster', desc: '做菜是療癒', likes: { cook: 1.8 } },
  { id: 'kitchendisaster', name: '廚房殺手', group: 'work', not: 'chef', desc: '進廚房一定會冒煙', likes: { cook: 0.6 } },
  { id: 'workaholic', name: '工作狂', group: 'work', not: 'procrastinator', desc: '停下來會不安', likes: { work: 1.7, rest: 0.7 } },
  { id: 'procrastinator', name: '拖延症', group: 'work', not: 'workaholic', desc: '明天再說', likes: { work: 0.6, rest: 1.2 } },
  { id: 'curious', name: '好奇寶寶', group: 'work', desc: '什麼都要摸摸看', likes: { explore: 1.5 }, decay: { curiosity: 1.4 }, dims: { curious: 0.3 } },
  { id: 'scatterbrain', name: '丟三落四', group: 'work', desc: '常常忘記自己要做什麼', dims: { meticulous: -0.3 } },
  // 特殊
  { id: 'dreamer', name: '愛做夢', group: 'special', desc: '常常看著天空發呆想像', likes: { gaze: 1.6 }, dims: { creative: 0.2, romantic: 0.15 } },
  { id: 'rainlover', name: '雨天控', group: 'special', desc: '下雨天特別開心', likes: { rain: 2 } },
  { id: 'collector', name: '收集癖', group: 'special', desc: '喜歡收集奇怪的小東西', likes: { forage: 1.6 } },
  { id: 'greenthumb', name: '綠手指', group: 'special', desc: '植物在他身邊長得特別好', likes: { garden: 1.8, nature: 1.3 } },
  { id: 'stargazer', name: '追星星', group: 'special', desc: '晴朗的夜晚一定要看星星', likes: { stars: 2 } },
  { id: 'foodie', name: '吃貨', group: 'special', desc: '最大的樂趣就是吃', decay: { hunger: 1.25 }, likes: { eat: 1.5 } },
  { id: 'touchshy', name: '怕被突然碰', group: 'special', desc: '被摸之前要先打招呼' },
];

export const TRAIT = new Map(TRAITS.map((t) => [t.id, t]));
export const MAX_TRAITS = 10;

/** Enforce exclusivity and the 10-trait cap (first wins). */
export function normTraits(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const t = TRAIT.get(id);
    if (!t || out.includes(id)) continue;
    if (t.not && out.includes(t.not)) continue;
    out.push(id);
    if (out.length >= MAX_TRAITS) break;
  }
  return out;
}

// ------------------------------------------------------------ quirks

export interface Quirks {
  walk: 'bouncy' | 'steady' | 'shuffle' | 'prance';
  idle: 'tailflick' | 'earflick' | 'sway' | 'stargaze';
  sleep: 'curl' | 'sprawl' | 'loaf';
  eatSpeed: number; // 0.6..1.6
  voice: 'soft' | 'normal' | 'loud';
  greet: 'wave' | 'hop' | 'nod';
}

export const QUIRK_OPTS = {
  walk: [['bouncy', '蹦蹦跳跳'], ['steady', '穩穩地走'], ['shuffle', '拖著腳步'], ['prance', '踮腳小碎步']],
  idle: [['tailflick', '甩尾巴'], ['earflick', '抖耳朵'], ['sway', '左右搖晃'], ['stargaze', '抬頭發呆']],
  sleep: [['curl', '捲成一團'], ['sprawl', '大字型'], ['loaf', '貓貓吐司']],
  voice: [['soft', '小小聲'], ['normal', '普通'], ['loud', '大嗓門']],
  greet: [['wave', '揮手'], ['hop', '跳一下'], ['nod', '點點頭']],
} as const;

/** Quirk → animation parameters consumed by the rig. */
export function gaitParams(q: Quirks) {
  switch (q.walk) {
    case 'bouncy': return { bob: 1.8, stride: 0.9, swing: 1.1 };
    case 'shuffle': return { bob: 0.4, stride: 0.7, swing: 0.55 };
    case 'prance': return { bob: 1.3, stride: 0.75, swing: 0.8 };
    default: return { bob: 1, stride: 1, swing: 1 };
  }
}

// ------------------------------------------------------------ personality

export interface Personality {
  dims: Dims;
  traits: string[];
  quirks: Quirks;
  /** traits the player locked (growth will never propose removing/changing) */
  locked: string[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Map v3 traits (dreamer, gentle, curious, sleepy...) onto the new table. */
const LEGACY_TRAIT: Record<string, string> = {
  dreamer: 'dreamer', gentle: 'gentle', curious: 'curious', sleepy: 'sleepy', shy: 'shy', lively: 'jester',
  tidy: 'neat', lazy: 'couch', foodie: 'foodie', nightowl: 'nightowl', early: 'earlybird',
};

/**
 * Derive a full personality from v3 sliders (lively, social, expr, pace,
 * indep, friendly, 0..100) + traits, deterministically seeded by id so the
 * same character always gets the same nuances.
 */
export function derivePersonality(id: string, sliders: Record<string, number>, legacyTraits: string[]): Personality {
  const s = (k: string) => (sliders[k] ?? 50) / 100;
  const j = (k: string) => (hash01(hashStr(id + k)) - 0.5) * 0.24; // ±0.12 nuance
  const lively = s('lively'), social = s('social'), expr = s('expr'), pace = s('pace'), indep = s('indep'), friendly = s('friendly');
  const d: Dims = {
    outgoing: social * 0.7 + lively * 0.3,
    initiative: social * 0.5 + lively * 0.5,
    sensitive: 0.5 + (expr - 0.5) * 0.4,
    steady: 0.55 - (lively - 0.5) * 0.3,
    curious: 0.5 + (lively - 0.5) * 0.5,
    adventurous: lively * 0.6 + indep * 0.4,
    creative: 0.5 + (expr - 0.5) * 0.4,
    responsible: 0.5 + (0.5 - pace) * 0.3,
    empathy: friendly,
    competitive: lively * 0.5 + (1 - friendly) * 0.3 + 0.1,
    confident: 0.4 + indep * 0.3 + social * 0.2,
    expressive: expr,
    confront: 0.5 + (indep - friendly) * 0.4,
    independent: indep,
    clingy: (1 - indep) * 0.6 + friendly * 0.3,
    humor: 0.3 + lively * 0.4 + expr * 0.2,
    romantic: 0.5 + (expr - 0.5) * 0.3,
    meticulous: 0.5 + (0.5 - pace) * 0.4,
    impulsive: pace * 0.5 + lively * 0.4,
    patient: 1 - pace * 0.7,
  };
  for (const k of Object.keys(d) as Dim[]) d[k] = clamp01(d[k] + j(k));
  const traits = normTraits(legacyTraits.map((t) => LEGACY_TRAIT[t] ?? t));
  applyTraitDims(d, traits);
  return { dims: d, traits, quirks: deriveQuirks(id, d, traits), locked: [] };
}

export function applyTraitDims(d: Dims, traits: string[]) {
  for (const t of traits) for (const [k, v] of Object.entries(TRAIT.get(t)?.dims ?? {})) d[k as Dim] = clamp01(d[k as Dim] + (v as number));
}

export function deriveQuirks(id: string, d: Dims, traits: string[]): Quirks {
  const r = (k: string) => hash01(hashStr(id + 'q' + k));
  return {
    walk: d.impulsive > 0.62 ? 'bouncy' : traits.includes('couch') || traits.includes('sleepy') ? 'shuffle' : d.meticulous > 0.62 ? 'prance' : 'steady',
    idle: traits.includes('dreamer') ? 'stargaze' : (['tailflick', 'earflick', 'sway'] as const)[Math.floor(r('i') * 3)],
    sleep: traits.includes('sleepy') ? 'curl' : (['curl', 'sprawl', 'loaf'] as const)[Math.floor(r('s') * 3)],
    eatSpeed: traits.includes('foodie') ? 1.5 : 0.8 + r('e') * 0.5,
    voice: d.outgoing > 0.68 ? 'loud' : d.outgoing < 0.38 ? 'soft' : 'normal',
    greet: d.impulsive > 0.6 ? 'hop' : d.expressive < 0.4 ? 'nod' : 'wave',
  };
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}

// ------------------------------------------------------------ archetype

/**
 * 16 original archetypes from four axes:
 *  energy  = outgoing+impulsive   (星 / 月)
 *  mind    = curious+creative     (探 / 守)
 *  heart   = empathy+sensitive    (暖 / 凜)
 *  order   = responsible+meticulous (織 / 漫)
 */
const ARCHE: Record<string, [string, string]> = {
  '1111': ['花火領航員', '點子多、行動快，還會把大家照顧好'],
  '1110': ['流星冒險家', '想到就出發，一路交朋友'],
  '1101': ['晴空發明家', '熱情又講究，把怪點子做成真'],
  '1100': ['風箏追夢人', '自由奔放，跟著好奇心飛'],
  '1011': ['向日葵管家', '開朗可靠，是大家的依靠'],
  '1010': ['陽光開心果', '走到哪裡都帶著笑聲'],
  '1001': ['燈塔隊長', '有主見、有效率，帶大家往前'],
  '1000': ['旋風行動派', '直來直往，先做再說'],
  '0111': ['月光手作家', '安靜細膩，把溫柔藏在作品裡'],
  '0110': ['雲朵詩人', '常常望著遠方，心裡住著一個宇宙'],
  '0101': ['星圖研究員', '沉著好奇，喜歡把事情弄明白'],
  '0100': ['森林漫遊者', '獨自散步也能發現一整個世界'],
  '0011': ['暖爐守護者', '默默把身邊的人照顧周到'],
  '0010': ['毛毯療癒師', '慢慢的、軟軟的，讓人安心'],
  '0001': ['鐘錶工匠', '一絲不苟，按自己的節奏前進'],
  '0000': ['小石頭哲學家', '淡定隨和，世界吵鬧也不影響他'],
};

export function archetype(d: Dims): { name: string; desc: string; key: string } {
  const b = (v: number) => (v >= 0.5 ? '1' : '0');
  const key = b((d.outgoing + d.impulsive) / 2) + b((d.curious + d.creative) / 2) + b((d.empathy + d.sensitive) / 2) + b((d.responsible + d.meticulous) / 2);
  const [name, desc] = ARCHE[key];
  return { name, desc, key };
}
