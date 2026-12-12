/**
 * The mind (5.0.0): what a character wants beyond this very moment.
 *
 * The utility brain answers "what is best right now". The mind adds three
 * longer horizons and the reasons behind a choice:
 *
 *   心願  a life goal picked from who they are (learn five dishes, catch eight
 *         fish, become someone's best friend…). Actions that move it forward
 *         are more tempting; finishing it is an event in their life.
 *   打算  2–3 things they mean to do today, with a rough time of day. How
 *         faithfully they stick to it depends on personality.
 *   口味  every finished action leaves a little "liked it / not really",
 *         so each character slowly grows their own tastes; doing the same
 *         thing again and again gets boring (and something never tried is
 *         tempting for the curious).
 *   想法  the reasons behind the latest decision, in words.
 *
 * Pure data and functions: the sim calls `drive` while scoring, `experience`
 * after each action and `mindDaily` once a day.
 */
import type { ActionDef, WorldView } from './actions';
import { ACTIONS, ACTION } from './actions';
import { type CharLife, type LifeDoc, type Need, NEEDS, rel, urgency } from './life';
import { TRAIT } from './personality';
import { stateOf } from './social';
import { SPOT } from '../world/spots';
import { isOpen } from '../world/locations';
import { DECO, STYLE_ZH, styleTaste } from '../world/decor';

// ------------------------------------------------------------------ types

export interface Goal {
  id: string;
  /** day it was taken up */
  day: number;
  /** progress measure when it started (counter-based goals) */
  base: number;
  /** per-place snapshot (explorer) */
  snap?: Record<string, number>;
  /** the other character a social goal is about */
  who?: string;
  target: number;
  /** last day the measure moved, and its value then (to notice a stalled goal) */
  moved: number;
  lastV: number;
}

export type PlanKind = 'act' | 'tag' | 'meet';
export interface PlanItem {
  k: PlanKind;
  /** action id, tag, or the other character's id */
  v: string;
  label: string;
  /** game hours [from, to) */
  from: number;
  to: number;
  /** why it is on the list (goal / taste / friend / chore) */
  why: 'goal' | 'taste' | 'friend' | 'chore' | 'fun';
  done?: boolean;
}

export interface Thought { act: string; with?: string; why: string[]; t: number }

export interface Mind {
  goal?: Goal;
  /** V2: a piece of decoration they wish the house had */
  want?: { id: string; day: number };
  /** finished goals, latest last (bounded) */
  done?: { id: string; day: number; who?: string }[];
  /** today's plan; `at` is the hour it was drawn up */
  plan?: { day: number; at?: number; items: PlanItem[] };
  /** learned liking per action id, −0.5…0.5 */
  taste?: Record<string, number>;
  /** satiety per action id / leisure tag; decays day by day */
  bore?: Record<string, number>;
  thought?: Thought;
  /** day a goal was last given up or finished (a short pause before the next) */
  rest?: number;
}

export const mindOf = (c: CharLife): Mind => (c.mind ??= {});

/** Fill a goal's narration: {a} the character, {b} the other one. */
export const fillGoal = (t: string, a: string, b = '') => t.split('{a}').join(a).split('{b}').join(b);

// ------------------------------------------------------------------ goals

type Dims = CharLife['pers']['dims'];
export interface GoalCtx { c: CharLife; doc: LifeDoc; self: string; others: string[]; prefs: Record<string, number> }

export interface GoalDef {
  id: string;
  name: string;
  icon: string;
  /** what one step of progress is, e.g. 「次料理」 */
  unit: string;
  /** progress = Σ counters[keys] − base */
  keys?: string[];
  target: number | ((x: GoalCtx) => number);
  /** custom measure (social goals); returns the current value */
  measure?: (x: GoalCtx, g: Goal) => number;
  acts?: string[];
  tags?: string[];
  /** boosts social actions with `who` */
  social?: boolean;
  pickWho?: (x: GoalCtx, rand: () => number) => string | undefined;
  /** how much this character would take it up (0 = never) */
  want: (d: Dims, x: GoalCtx) => number;
  /** narration when it is done: {a} the character, {b} the other one */
  done: string;
  /** narration when it is taken up */
  start: string;
}

const sum = (c: CharLife, keys: string[]) => keys.reduce((s, k) => s + (c.counters[k] ?? 0), 0);
const traitLike = (c: CharLife, tags: string[]) => {
  let m = 1;
  for (const t of c.pers.traits) for (const tag of tags) m *= TRAIT.get(t)?.likes?.[tag] ?? 1;
  return m;
};
const fond = (x: GoalCtx, tags: string[]) => traitLike(x.c, tags) * tags.reduce((m, t) => m * (x.prefs[t] ?? 1), 1);
const TOWN = ['plaza', 'street', 'beach', 'forest', 'cafe', 'library'] as const;
const FRIENDLY = new Set(['friend', 'close', 'crush', 'dating', 'engaged', 'married']);
const CLOSE = new Set(['close', 'crush', 'dating', 'engaged', 'married']);

export const GOALS: GoalDef[] = [
  { id: 'chef', name: '小廚師', icon: '🍳', unit: '次料理', keys: ['a:cook'], target: 6, acts: ['cook'],
    want: (d, x) => (0.5 + d.creative * 0.6 + d.meticulous * 0.4) * fond(x, ['eat']), start: '{a}想學會好好做菜，目標是下廚六次。', done: '{a}已經能端出一桌像樣的菜了！' },
  { id: 'gardener', name: '綠手指', icon: '🌱', unit: '次園藝', keys: ['a:garden'], target: 10, acts: ['garden'],
    want: (d, x) => (0.5 + d.patient * 0.7 + d.responsible * 0.3) * fond(x, ['garden', 'nature']), start: '{a}決定要把菜園照顧得好好的。', done: '{a}的菜園長得生氣勃勃，大家都說那是綠手指的功勞。' },
  { id: 'angler', name: '釣魚高手', icon: '🎣', unit: '次釣魚', keys: ['a:bc_fish'], target: 8, acts: ['bc_fish'],
    want: (d, x) => (0.4 + d.patient * 0.8 + d.independent * 0.3) * fond(x, ['fish', 'solo']), start: '{a}迷上了釣魚，想在碼頭多練習。', done: '{a}現在甩竿的姿勢有模有樣，是碼頭的常客了。' },
  { id: 'bookworm', name: '書蟲', icon: '📚', unit: '次看書', keys: ['a:read', 'a:lb_read', 'a:lb_browse', 'a:lb_borrow'], target: 10, acts: ['read', 'lb_read', 'lb_browse', 'lb_borrow'], tags: ['books'],
    want: (d, x) => (0.4 + d.curious * 0.6 + (1 - d.outgoing) * 0.4) * fond(x, ['solo', 'books']), start: '{a}給自己訂了個讀書計畫。', done: '{a}讀完了一整疊書，腦袋裡裝滿了故事。' },
  { id: 'scholar', name: '小學者', icon: '🧭', unit: '次用功', keys: ['a:lb_study', 'a:lb_maps', 'a:lb_globe'], target: 6, acts: ['lb_study', 'lb_maps', 'lb_globe'],
    want: (d, x) => (0.3 + d.curious * 0.8 + d.meticulous * 0.3) * fond(x, ['work', 'travel']), start: '{a}想把島外的世界弄清楚，常往圖書館跑。', done: '{a}已經能說出好多遠方國家的事了。' },
  { id: 'musician', name: '小小音樂家', icon: '🎵', unit: '次表演', keys: ['perform'], target: 8, tags: ['perform'],
    want: (d, x) => (0.3 + d.expressive * 0.7 + d.creative * 0.4) * fond(x, ['perform', 'music']), start: '{a}想讓大家聽聽自己的歌。', done: '{a}的歌聲在島上傳開了，有人會跟著哼。' },
  { id: 'artisan', name: '手作人', icon: '🧶', unit: '次手作', keys: ['craft'], target: 6, tags: ['craft'],
    want: (d, x) => (0.4 + d.creative * 0.7 + d.patient * 0.3) * fond(x, ['craft', 'create']), start: '{a}想親手做出一件滿意的作品。', done: '{a}的手越來越巧，做出來的東西都捨不得送人。' },
  { id: 'stargazer', name: '觀星人', icon: '🌌', unit: '次看星星', keys: ['stars'], target: 6, tags: ['stars'],
    want: (d, x) => (0.3 + d.romantic * 0.6 + d.curious * 0.3) * fond(x, ['stars', 'gaze']), start: '{a}想認得天上所有的星座。', done: '{a}現在一抬頭就能指出好幾個星座。' },
  { id: 'explorer', name: '探險家', icon: '🗺️', unit: '個地方', target: 6, tags: ['town', 'explore'],
    measure: (x, g) => TOWN.filter((p) => (x.c.counters[p] ?? 0) > (g.snap?.[p] ?? 0)).length,
    want: (d, x) => (0.4 + d.adventurous * 0.8 + d.curious * 0.4) * fond(x, ['explore']), start: '{a}決定要把島上和鎮上每個角落都走一遍。', done: '{a}走遍了廣場、商店街、海灘、森林、咖啡館和圖書館！' },
  { id: 'naturalist', name: '自然觀察家', icon: '🍃', unit: '次親近自然', keys: ['nature'], target: 15, tags: ['nature'],
    want: (d, x) => (0.5 + d.curious * 0.4 + d.patient * 0.3) * fond(x, ['nature']), start: '{a}想多去認識花草、蟲子和小動物。', done: '{a}已經認得好多植物和小動物了。' },
  { id: 'collector', name: '收集家', icon: '🐚', unit: '次撿拾', keys: ['collect'], target: 10, tags: ['collect'],
    want: (d, x) => (0.4 + d.meticulous * 0.5 + d.curious * 0.4) * fond(x, ['collect']), start: '{a}開始收集漂亮的小東西。', done: '{a}的收藏盒已經裝得滿滿的了。' },
  { id: 'athlete', name: '活力滿滿', icon: '🏃', unit: '次運動', keys: ['exercise'], target: 8, tags: ['exercise'],
    want: (d, x) => (0.4 + d.competitive * 0.5 + d.impulsive * 0.3) * fond(x, ['exercise', 'play']), start: '{a}想讓自己更有精神，決定要常常活動筋骨。', done: '{a}跑起來比以前快多了，整個人精神奕奕。' },
  { id: 'foodie', name: '美食家', icon: '🍰', unit: '次外食', keys: ['a:cf_order', 'a:cf_cake', 'a:cf_brunch', 'a:st_bread', 'a:st_grocer', 'a:st_bench', 'a:fr_log'], target: 8,
    acts: ['cf_order', 'cf_cake', 'cf_brunch', 'st_bread', 'st_grocer', 'st_bench'],
    want: (d, x) => (0.4 + d.curious * 0.3 + d.impulsive * 0.3) * fond(x, ['eat', 'sweet']), start: '{a}想吃遍鎮上所有好吃的。', done: '{a}已經能告訴大家哪一家的什麼最好吃。' },
  { id: 'regular', name: '咖啡館常客', icon: '☕', unit: '次光顧', keys: ['cafe'], target: 10, tags: ['cafe'],
    want: (d, x) => (0.3 + d.outgoing * 0.4 + d.romantic * 0.3) * fond(x, ['social', 'eat']), start: '{a}想成為咖啡館的熟面孔。', done: '咖啡館的店長已經記得{a}平常點什麼了。' },
  { id: 'beachkid', name: '海邊的孩子', icon: '🌊', unit: '次去海邊', keys: ['beach'], target: 12, tags: ['beach'],
    want: (d, x) => (0.4 + d.adventurous * 0.4 + d.impulsive * 0.3) * fond(x, ['gaze', 'play']), start: '{a}最近很想往海邊跑。', done: '{a}曬黑了一點，海邊的每塊石頭都認得這張臉了。' },
  { id: 'forestfriend', name: '森林之友', icon: '🌲', unit: '次去森林', keys: ['forest'], target: 12, tags: ['forest'],
    want: (d, x) => (0.4 + d.patient * 0.4 + (1 - d.outgoing) * 0.3) * fond(x, ['nature']), start: '{a}想多去森林裡走走。', done: '{a}和森林裡的貓頭鷹好像變成朋友了。' },
  { id: 'neat', name: '整潔達人', icon: '🧹', unit: '次打掃', keys: ['tidy'], target: 8, tags: ['tidy'], acts: ['tidy'],
    want: (d, x) => (0.2 + d.meticulous * 1.1 + d.responsible * 0.3) * fond(x, ['tidy']), start: '{a}想把家裡和自己都打理得清清爽爽。', done: '{a}的家亮晶晶的，連角落都沒有灰塵。' },
  { id: 'dreamer', name: '發呆專家', icon: '☁️', unit: '次放空', keys: ['gaze'], target: 12, tags: ['gaze'],
    want: (d, x) => (0.3 + d.creative * 0.4 + d.romantic * 0.4 + (1 - d.impulsive) * 0.2) * fond(x, ['gaze']), start: '{a}想好好看看這座島，什麼都不急。', done: '{a}說，看了這麼多次風景，每一次都不一樣。' },
  { id: 'player', name: '玩樂高手', icon: '🎈', unit: '次玩耍', keys: ['play'], target: 15, tags: ['play'],
    want: (d, x) => (0.4 + d.humor * 0.4 + d.impulsive * 0.5) * fond(x, ['play']), start: '{a}的目標是：每天都要玩得很開心！', done: '{a}已經發明了好幾種新玩法。' },
  { id: 'friends', name: '交朋友', icon: '🤝', unit: '個朋友', social: true, tags: ['social'],
    target: (x) => Math.min(3, x.others.length),
    measure: (x) => x.others.filter((o) => FRIENDLY.has(stateOf(rel(x.doc, x.self, o)))).length,
    want: (d, x) => (x.others.length ? 0.5 + d.outgoing * 0.6 + d.initiative * 0.5 : 0) * fond(x, ['social']), start: '{a}想和島上的大家都變成朋友。', done: '{a}和島上的大家都成為朋友了！' },
  { id: 'bestie', name: '摯友', icon: '💞', unit: '', social: true, target: 1,
    pickWho: (x, rand) => {
      const cands = x.others.filter((o) => { const st = stateOf(rel(x.doc, x.self, o)); return !CLOSE.has(st) && st !== 'cut' && st !== 'rival' && rel(x.doc, x.self, o).aff > 0.1; });
      return cands.length ? cands.sort((a, b) => rel(x.doc, x.self, b).aff - rel(x.doc, x.self, a).aff)[Math.floor(rand() * Math.min(2, cands.length))] : undefined;
    },
    measure: (x, g) => (g.who ? (CLOSE.has(stateOf(rel(x.doc, x.self, g.who))) ? 1 : Math.max(0, Math.min(0.95, rel(x.doc, x.self, g.who).aff / 0.6))) : 0),
    want: (d, x) => (x.others.length ? 0.4 + d.clingy * 0.5 + d.empathy * 0.4 + d.romantic * 0.2 : 0) * fond(x, ['social', 'together']),
    start: '{a}想和{b}變成無話不談的好朋友。', done: '{a}和{b}已經是無話不談的摯友了。' },
  { id: 'kind', name: '溫柔的人', icon: '🫶', unit: '次照顧別人', keys: ['care', 'share'], target: 6, social: true,
    want: (d, x) => (x.others.length ? 0.2 + d.empathy * 1.0 : 0) * fond(x, ['care']), start: '{a}想多照顧身邊的人。', done: '大家心情不好時，第一個想到的就是{a}。' },
  { id: 'chatter', name: '人氣王', icon: '💬', unit: '次聊天', keys: ['social'], target: 20, social: true,
    want: (d, x) => (x.others.length ? 0.3 + d.outgoing * 0.8 + d.humor * 0.3 : 0) * fond(x, ['social']), start: '{a}想認識更多人、聊更多天。', done: '{a}成了島上的人氣王，走到哪裡都有人打招呼。' },
  { id: 'worker', name: '打工達人', icon: '💼', unit: '天上班', keys: ['job'], target: 8, tags: ['job'],
    want: (d, x) => (x.c.job ? 0.5 + d.responsible * 0.9 + d.competitive * 0.3 : 0), start: '{a}想把打工做好，一天都不缺席。', done: '{a}已經是店裡最可靠的人了。' },
];
export const GOAL = new Map(GOALS.map((g) => [g.id, g]));

export function goalTarget(def: GoalDef, x: GoalCtx) { return typeof def.target === 'function' ? def.target(x) : def.target; }

/** Current progress (0 … target). */
export function goalProgress(g: Goal, x: GoalCtx): number {
  const def = GOAL.get(g.id);
  if (!def) return 0;
  if (def.measure) return def.measure(x, g);
  return Math.max(0, sum(x.c, def.keys ?? []) - g.base);
}

export function newGoal(x: GoalCtx, day: number, rand: () => number): Goal | null {
  const m = mindOf(x.c);
  const recent = new Set((m.done ?? []).slice(-4).map((d) => d.id));
  // only goals that can really start: someone to be about, not already met
  const pool: { g: Goal; w: number }[] = [];
  for (const def of GOALS) {
    const w = recent.has(def.id) ? 0 : def.want(x.c.pers.dims, x);
    const target = goalTarget(def, x);
    if (w <= 0 || target <= 0) continue;
    const who = def.pickWho?.(x, rand);
    if (def.pickWho && !who) continue;
    const g: Goal = { id: def.id, day, base: def.keys ? sum(x.c, def.keys) : 0, target, moved: day, lastV: 0, who };
    if (def.id === 'explorer') g.snap = Object.fromEntries(TOWN.map((p) => [p, x.c.counters[p] ?? 0]));
    g.lastV = goalProgress(g, x);
    if (g.lastV >= g.target) continue;
    pool.push({ g, w });
  }
  if (!pool.length) return null;
  // stronger wishes win more often, but anyone can surprise
  const ws = pool.map((p) => p.w * p.w);
  let r = rand() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) if ((r -= ws[i]) <= 0) return pool[i].g;
  return pool[0].g;
}

/** Does this action move the goal forward? */
export function advances(def: GoalDef, a: ActionDef, partner?: string, who?: string): boolean {
  if (def.acts?.includes(a.id)) return true;
  if (def.tags?.some((t) => a.tags.includes(t))) return true;
  if (def.social && partner && (!who || who === partner)) return true;
  return false;
}

// ------------------------------------------------------------------ plans

const TAG_LABEL: Record<string, string> = {
  beach: '去海邊', forest: '去森林走走', cafe: '去咖啡館', library: '去圖書館', plaza: '去廣場', street: '逛商店街', books: '看書', perform: '唱唱歌',
  craft: '做手作', stars: '看星星', nature: '親近自然', collect: '撿些東西收藏', exercise: '活動筋骨', gaze: '看看風景', play: '玩一玩', tidy: '整理打掃',
  social: '找人聊天', explore: '去沒去過的地方', town: '去鎮上逛逛', job: '上班',
};
export const SLOTS: [number, number, string][] = [[8, 11, '早上'], [11, 14, '中午'], [14, 17, '下午'], [17, 20, '傍晚'], [20, 23, '晚上']];
export const slotName = (from: number) => SLOTS.find((s) => s[0] === from)?.[2] ?? `${from} 點`;

function placeOfAct(a: ActionDef): string | null {
  if (a.only) return a.only;
  if (a.at === 'wander' || a.at === 'here' || a.at === 'partner') return null;
  return SPOT.get(a.at)?.place ?? null;
}

/** Can this action happen in that slot (opening hours, its own `when` on a dry day)? */
function fitsSlot(a: ActionDef, slot: [number, number, string], w: WorldView): boolean {
  const mid = (slot[0] + slot[1]) / 2;
  const p = placeOfAct(a);
  if (p && !isOpen(p as never, mid)) return false;
  const ww: WorldView = { ...w, hour: mid, night: mid < 5.5 || mid >= 19.5, weather: w.weather === 'storm' ? 'rain' : w.weather };
  return !a.when || a.when(ww);
}

const matchesItem = (it: PlanItem, a: ActionDef, partner?: string) =>
  it.k === 'act' ? it.v === a.id : it.k === 'tag' ? a.tags.includes(it.v) : !!partner && it.v === partner && !!a.social;

/** Today's 2–3 intentions. */
export function makePlan(x: GoalCtx, w: WorldView, names: (id: string) => string, rand: () => number, after = 0): PlanItem[] {
  const c = x.c, m = mindOf(c), d = c.pers.dims;
  const items: PlanItem[] = [];
  const used = new Set<number>();
  const slotFor = (a: ActionDef | null): [number, number, string] | null => {
    const ok = SLOTS.filter((s, i) => !used.has(i) && s[1] - 1 > after && (!a || fitsSlot(a, s, w)));
    if (!ok.length) return null;
    const s = ok[Math.floor(rand() * ok.length)];
    used.add(SLOTS.indexOf(s));
    return s;
  };
  const add = (k: PlanKind, v: string, label: string, why: PlanItem['why'], a: ActionDef | null) => {
    if (items.some((i) => i.k === k && i.v === v)) return;
    const s = slotFor(a);
    if (s) items.push({ k, v, label, from: s[0], to: s[1], why });
  };
  // 1. a step toward the goal
  const g = m.goal && GOAL.get(m.goal.id);
  if (g) {
    if (g.social && m.goal!.who) add('meet', m.goal!.who, `和${names(m.goal!.who)}待在一起`, 'goal', null);
    else {
      // only steps that can happen in some slot today (open, right weather, the furniture is there)
      const cands = ACTIONS.filter((a) => advances(g, a) && !a.req && a.at !== 'partner' && a.id !== 'sleep_home' && SLOTS.some((s) => s[1] - 1 > after && fitsSlot(a, s, w)));
      const a = cands[Math.floor(rand() * cands.length)];
      if (a) {
        const tag = g.tags?.find((t) => a.tags.includes(t) && TAG_LABEL[t]);
        if (tag && !g.acts?.includes(a.id)) add('tag', tag, TAG_LABEL[tag], 'goal', a);
        else add('act', a.id, a.label, 'goal', a);
      }
    }
  }
  // 2. someone they want to see: warmth × how long it has been
  const friend = x.others
    .filter((o) => { const st = stateOf(rel(x.doc, x.self, o)); return st !== 'cut' && st !== 'rival' && rel(x.doc, x.self, o).aff > 0; })
    .map((o) => { const r = rel(x.doc, x.self, o); return { o, s: (0.3 + r.aff) * (1 + Math.min(3, (x.doc.lastTick - (r.last || 0)) / 86_400_000)) }; })
    .sort((a, b) => b.s - a.s)[0];
  if (friend && rand() < 0.35 + d.outgoing * 0.4 + d.clingy * 0.2) add('meet', friend.o, `和${names(friend.o)}聊聊`, 'friend', null);
  // 3. something they have come to love, or a favourite kind of fun
  const loved = Object.entries(m.taste ?? {}).filter(([id, v]) => v > 0.12 && ACTION.get(id) && !ACTION.get(id)!.req && ACTION.get(id)!.at !== 'partner').sort((a, b) => b[1] - a[1]);
  const pickLoved = loved[Math.floor(rand() * Math.min(3, loved.length))];
  if (pickLoved) { const a = ACTION.get(pickLoved[0])!; add('act', a.id, a.label, 'taste', a); }
  else {
    const fun = ACTIONS.filter((a) => !a.req && a.at !== 'partner' && a.tags.some((t) => ['play', 'gaze', 'nature', 'perform', 'collect', 'explore'].includes(t)) && fitsSlot(a, [14, 17, ''], w));
    const best = fun.map((a) => ({ a, s: traitLike(c, a.tags) * (0.7 + rand() * 0.6) })).sort((p, q) => q.s - p.s)[0];
    if (best) add('act', best.a.id, best.a.label, 'fun', best.a);
  }
  // meticulous characters plan a little more
  const n = 2 + (d.meticulous > 0.6 || d.responsible > 0.7 ? 1 : 0);
  return items.slice(0, n).sort((a, b) => a.from - b.from);
}

/** How strongly they keep to a plan (0.1 the carefree … 1 the punctilious). */
export const adherence = (d: Dims) => Math.max(0.1, Math.min(1, 0.45 + d.meticulous * 0.35 + d.responsible * 0.3 - d.impulsive * 0.35));

// ------------------------------------------------------------------ scoring

/** Actions that answer basic needs or duties never get boring. */
const NEVER_BORING = new Set(['eat_home', 'sleep_home', 'bath', 'fest_gather', 'care', 'makeup', 'share', 'tidy', 'home_rest']);
const LEISURE = ['play', 'explore', 'gaze', 'solo', 'perform', 'collect', 'games', 'nature', 'exercise', 'books', 'craft'];
const isBoring = (a: ActionDef) => !NEVER_BORING.has(a.id) && !a.tags.includes('job');

/**
 * The mind's multiplier on an action's score: goal pull, today's plan (inside
 * its time window), learned taste, boredom and novelty.
 */
export function drive(c: CharLife, a: ActionDef, w: WorldView, partner?: string): number {
  const m = c.mind;
  if (!m) return 1;
  const d = c.pers.dims;
  let k = 1;
  const g = m.goal && GOAL.get(m.goal.id);
  if (g && advances(g, a, partner, m.goal!.who)) k *= 1.35 + d.responsible * 0.25 + d.initiative * 0.2;
  if (m.plan && m.plan.day === w.day) {
    for (const it of m.plan.items) {
      if (it.done || w.hour < it.from - 0.5 || w.hour >= it.to + 0.5) continue;
      if (matchesItem(it, a, partner)) { k *= 1.4 + 1.6 * adherence(d); break; }
    }
  }
  k *= 1 + (m.taste?.[a.id] ?? 0);
  // a piece of furniture that just arrived gets tried out
  const piece = PIECE_OF.get(a.id);
  if (piece && w.decoNew?.has(piece.id)) k *= 1.5 + d.curious * 0.4 + d.impulsive * 0.2;
  if (isBoring(a)) {
    let b = m.bore?.[a.id] ?? 0;
    for (const t of a.tags) if (LEISURE.includes(t)) b += (m.bore?.['#' + t] ?? 0) * 0.5;
    if (a.social) b *= 0.5; // people are less boring than places
    k *= 1 / (1 + b * (0.6 + d.curious * 0.5 + d.impulsive * 0.3 - d.patient * 0.25));
    // never tried it: the curious want to
    if (!(c.counters['a:' + a.id] > 0) && !a.social) k *= 1.1 + d.curious * 0.35 + d.adventurous * 0.2;
  }
  return k;
}

// ------------------------------------------------------------------ reasons

/** the piece of furniture an action belongs to */
const PIECE_OF = new Map(DECO.filter((x) => x.act).map((x) => [x.act!, x]));

const NEED_WHY: Record<Need, string> = {
  hunger: '肚子餓了', energy: '有點累了', fun: '覺得好無聊', social: '想找人說說話', solitude: '想一個人靜一靜',
  comfort: '想舒服地待一下', hygiene: '覺得身上黏黏的', curiosity: '想看看新鮮的東西',
};

/** Why they chose this (2–3 short phrases, most important first). */
export function explain(self: string, c: CharLife, a: ActionDef, w: WorldView, doc: LifeDoc, partner: string | undefined, names: (id: string) => string, prefs: Record<string, number> = {}): string[] {
  const out: [number, string][] = [];
  const m = c.mind;
  if (a.req && a.tags.includes('job')) out.push([3, '今天要上班']);
  if (a.tags.includes('festival')) out.push([3, '今晚是節慶']);
  let bestNeed: Need | null = null, bestV = 0;
  for (const [n, g] of Object.entries(a.gain) as [Need, number][]) {
    const v = g > 0 ? g * urgency(c.needs[n]) : 0;
    if (v > bestV) { bestV = v; bestNeed = n; }
  }
  if (bestNeed && bestV > 0.04) out.push([1 + bestV * 8, NEED_WHY[bestNeed]]);
  if (a.id === 'sleep_home' && w.hour >= 20) out.push([3, '該睡覺了']);
  if (m?.plan && m.plan.day === w.day) {
    const it = m.plan.items.find((i) => !i.done && w.hour >= i.from - 0.5 && w.hour < i.to + 0.5 && matchesItem(i, a, partner));
    if (it) out.push([2.6, `今天本來就打算${it.label}`]);
  }
  const g = m?.goal && GOAL.get(m.goal.id);
  if (g && advances(g, a, partner, m!.goal!.who)) out.push([2.4, `為了心願「${g.name}」`]);
  if (partner) {
    const r = rel(doc, self, partner);
    const st = stateOf(r);
    const nm = names(partner);
    if (a.social === 'care') out.push([3, `${nm}看起來不太好`]);
    else if (a.social === 'makeup') out.push([3, `想和${nm}和好`]);
    else if (st === 'crush' || st === 'dating' || st === 'engaged' || st === 'married') out.push([2.2, `想見${nm}`]);
    else if (r.aff > 0.45) out.push([1.6, `想和${nm}待在一起`]);
    else if (r.chats < 3) out.push([1.4, `想多認識${nm}`]);
  }
  if ((m?.taste?.[a.id] ?? 0) > 0.15) out.push([1.8, '最近很喜歡做這件事']);
  else if (!(c.counters['a:' + a.id] > 0) && !a.social && !a.req) out.push([1.2, '還沒試過，想試試看']);
  const piece = PIECE_OF.get(a.id);
  if (piece) {
    if (w.decoNew?.has(piece.id)) out.push([2.3, `家裡新來了${piece.name}`]);
    else if (styleTaste(c.pers.dims, prefs)[piece.style] > 0.3) out.push([1.3, `喜歡${piece.name}的${STYLE_ZH[piece.style]}感`]);
  }
  if (a.id === 'rain_play') out.push([2.5, '下雨了！']);
  if (a.id === 'snow_play') out.push([2.5, '下雪了！']);
  const liked = a.tags.find((t) => (prefs[t] ?? 1) > 1.2 || traitLike(c, [t]) > 1.25);
  if (liked && TAG_LABEL[liked]) out.push([1.1, `本來就喜歡${TAG_LABEL[liked]}`]);
  const seen = new Set<string>();
  const res = out.sort((x, y) => y[0] - x[0]).map((x) => x[1]).filter((s) => !seen.has(s) && seen.add(s)).slice(0, 3);
  return res.length ? res : ['隨意走走'];
}

// ------------------------------------------------------------------ learning

export interface Outcome {
  /** a goal just finished */
  goalDone?: { def: GoalDef; who?: string };
  /** a plan item just ticked off */
  planDone?: PlanItem;
  /** taste crossed into love (first time it gets clearly positive) */
  loved?: string;
}

/**
 * After an action: how did it feel? Taste moves toward it, boredom builds,
 * plan items tick off, goals advance.
 */
export function experience(x: GoalCtx, a: ActionDef, w: WorldView, partner: string | undefined, rand: () => number): Outcome {
  const c = x.c, m = mindOf(c), d = c.pers.dims;
  const out: Outcome = {};
  // how it felt: who they are, who they were with, the weather, and the day's luck
  let sat = Math.log2(Math.max(0.25, traitLike(c, a.tags) * a.tags.reduce((k, t) => k * (x.prefs[t] ?? 1), 1))) * 0.6;
  if (partner) sat += rel(x.doc, x.self, partner).aff * 0.4;
  const wet = (w.weather === 'rain' || w.weather === 'storm') && !a.tags.includes('home') && !a.tags.includes('rain') && placeOfAct(a) !== 'cafe' && placeOfAct(a) !== 'library';
  if (wet && !c.pers.traits.includes('rainlover')) sat -= 0.35;
  if (c.ill) sat -= 0.2;
  sat += (rand() - 0.5) * (0.9 + (1 - d.steady) * 0.4);
  sat = Math.max(-1, Math.min(1, sat));
  const t = (m.taste ??= {});
  const before = t[a.id] ?? 0;
  t[a.id] = Math.max(-0.5, Math.min(0.5, before + 0.18 * (sat * 0.5 - before)));
  if (Math.abs(t[a.id]) < 0.005) delete t[a.id];
  if (before <= 0.15 && (t[a.id] ?? 0) > 0.15) out.loved = a.id;
  // boredom
  if (isBoring(a)) {
    const b = (m.bore ??= {});
    b[a.id] = (b[a.id] ?? 0) + 0.35;
    for (const tag of a.tags) if (LEISURE.includes(tag)) b['#' + tag] = (b['#' + tag] ?? 0) + 0.12;
  }
  // today's plan
  if (m.plan && m.plan.day === w.day) {
    const it = m.plan.items.find((i) => !i.done && matchesItem(i, a, partner));
    if (it) { it.done = true; out.planDone = it; }
  }
  // the goal
  if (m.goal) {
    const def = GOAL.get(m.goal.id);
    if (!def) m.goal = undefined;
    else {
      const v = goalProgress(m.goal, x);
      if (v !== m.goal.lastV) { m.goal.lastV = v; m.goal.moved = w.day ?? m.goal.moved; }
      if (v >= m.goal.target) {
        out.goalDone = { def, who: m.goal.who };
        (m.done ??= []).push({ id: def.id, day: w.day ?? 0, who: m.goal.who });
        if (m.done.length > 12) m.done.splice(0, m.done.length - 12);
        m.goal = undefined;
        m.rest = w.day;
      }
    }
  }
  return out;
}

export interface DailyNote { text: string; star?: boolean; kind: 'plan' | 'goal-new' | 'goal-drop' | 'goal-done' }

/**
 * Once a day: tastes settle, boredom fades, yesterday's plan is looked back
 * on, a stalled goal is let go, a new goal may form, and today's plan is made.
 */
export function mindDaily(x: GoalCtx, name: string, w: WorldView, names: (id: string) => string, rand: () => number, after = 0): DailyNote[] {
  const c = x.c, m = mindOf(c);
  const day = w.day ?? 0;
  const notes: DailyNote[] = [];
  for (const [k, v] of Object.entries(m.taste ?? {})) { const nv = v * 0.98; if (Math.abs(nv) < 0.005) delete m.taste![k]; else m.taste![k] = nv; }
  for (const [k, v] of Object.entries(m.bore ?? {})) { const nv = v * 0.55; if (nv < 0.02) delete m.bore![k]; else m.bore![k] = nv; }
  // yesterday's plan
  const p = m.plan;
  if (p && p.day < day && p.items.length) {
    const done = p.items.filter((i) => i.done), miss = p.items.filter((i) => !i.done);
    if (!miss.length && done.length >= 2) notes.push({ kind: 'plan', text: `${name}昨天想做的事全都做到了：${done.map((i) => i.label).join('、')}。`, star: done.length >= 3 });
    else if (!done.length) notes.push({ kind: 'plan', text: miss.length > 1 ? `${name}昨天本來想${miss.map((i) => i.label).join('、')}，結果都沒做成。` : `${name}昨天本來想${miss[0].label}，結果沒做成。` });
    else if (rand() < 0.4) notes.push({ kind: 'plan', text: `${name}昨天做到了${done.map((i) => i.label).join('、')}，可是${miss.map((i) => i.label).join('、')}沒做到。` });
  }
  // the goal: finished goals were noted the moment they happened; a stalled one is let go
  if (m.goal) {
    const def = GOAL.get(m.goal.id);
    const v = def ? goalProgress(m.goal, x) : 0;
    if (def && v !== m.goal.lastV) { m.goal.lastV = v; m.goal.moved = day; }
    const patience = 8 + Math.round(c.pers.dims.patient * 6 + c.pers.dims.responsible * 4);
    const whoGone = def?.pickWho && m.goal.who && !x.others.includes(m.goal.who);
    if (!def || whoGone || day - m.goal.moved > patience) {
      if (def) notes.push({ kind: 'goal-drop', text: `${name}好像沒那麼執著於「${def.name}」了，想先放一放。` });
      m.goal = undefined;
      m.rest = day;
    }
  }
  if (!m.goal && (m.rest === undefined || day - m.rest >= 1)) {
    const g = newGoal(x, day, rand);
    if (g) {
      m.goal = g;
      const def = GOAL.get(g.id)!;
      notes.push({ kind: 'goal-new', text: fillGoal(def.start, name, g.who ? names(g.who) : '') });
    }
  }
  m.plan = { day, at: after, items: makePlan(x, w, names, rand, after) };
  return notes;
}

/**
 * If the clock was turned back past the hour today's plan was drawn up (a
 * changed device clock, a debug jump), draw it up again for the hours now ahead.
 */
export function replanIfRewound(x: GoalCtx, w: WorldView, names: (id: string) => string, rand: () => number): boolean {
  const m = x.c.mind, h = w.hour ?? 0;
  if (!m?.plan || m.plan.day !== w.day || (m.plan.at ?? 0) <= h + 1) return false;
  m.plan = { day: m.plan.day, at: Math.floor(h), items: makePlan(x, w, names, rand, Math.floor(h)) };
  return true;
}

/** A short line they might say out loud when a reason is strong. */
export function mutter(why: string[], c: CharLife): string | null {
  const top = why[0];
  if (!top) return null;
  if (top.startsWith('今天本來就打算')) return `今天說好要${top.slice(7)}！`;
  if (top.startsWith('為了心願')) return `${GOAL.get(c.mind?.goal?.id ?? '')?.icon ?? '✨'}加油！`;
  if (top === '還沒試過，想試試看') return '試試看這個～';
  if (top === '最近很喜歡做這件事') return '又想做這個了～';
  return null;
}

export const NEEDS_LIST = NEEDS;
