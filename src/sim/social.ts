/**
 * Relationships & social life (P6).
 *
 *  - State machine over a directed graph (陌生 → 認識 → 好友 → 知己 / 曖昧 →
 *    情侶 → 訂婚 → 結婚, 前任 / 離異, 不和 → 死對頭, 絕交) driven by
 *    familiarity, warmth, directed trust & romance, conflict and events.
 *  - Identity labels (family, childhood friends, mentor…) that the player sets.
 *  - Chemistry from personality: first impressions and growth rates.
 *  - Nicknames, fights → cold war → making up, 絕交 with a recovery path.
 *  - Secrets, rumours (gossip spreads them; leaks have consequences),
 *    social circles, invitations (plans that happen later).
 *  - Major steps (confess, propose, wed, break up, divorce, cut ties) are
 *    proposals the PLAYER decides on.
 *
 * Pure: everything it needs (time, randomness, names, journal) comes in
 * through `SocialCtx`, so it runs the same live, during offline catch-up and
 * in the headless 7-day story test.
 */
import { see } from '../econ/tally';
import { hashStr } from './personality';
import {
  addMoodlet, clamp, relKey, remember,
  type CharLife, type Circle, type Identity, type JournalEntry, type LifeDoc, type Plan, type Proposal,
  type Rel, type RelAct, type RelState, type Rumor, type Secret,
} from './life';
import type { SceneKind } from '../content/theater';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export interface SocialCtx {
  doc: LifeDoc;
  now: number;
  rand: () => number;
  name: (id: string) => string;
  journal: (e: JournalEntry) => void;
  /** global switch (settings) */
  romance: boolean;
  /** who is around to witness a scene (live: nearby actors; offline: anyone) */
  witnesses?: (a: string, b: string) => string[];
  /** live only: a big moment worth staging as a 小劇場 */
  scene?: (kind: SceneKind, a: string, b: string) => void;
}

// ------------------------------------------------------------ labels

export const STATE_ZH: Record<RelState, string> = {
  stranger: '陌生', acquaint: '認識', friend: '好友', close: '知己', crush: '曖昧', dating: '情侶', engaged: '訂婚',
  married: '結婚', ex: '前任', divorced: '離異', tense: '不和', rival: '死對頭', cut: '絕交',
};

export const IDENTITY: Record<Identity, { zh: string; family?: boolean; fam?: number; aff?: number; trust?: number; romance?: number; chem?: number }> = {
  sibling: { zh: '兄弟姊妹', family: true, fam: 0.75, aff: 0.4, trust: 0.4 },
  parent: { zh: '親子', family: true, fam: 0.8, aff: 0.45, trust: 0.45 },
  cousin: { zh: '表親', family: true, fam: 0.5, aff: 0.25, trust: 0.2 },
  childhood: { zh: '青梅竹馬', fam: 0.6, aff: 0.35, trust: 0.35, romance: 0.1 },
  classmate: { zh: '同學', fam: 0.25, aff: 0.1 },
  colleague: { zh: '同事', fam: 0.25, aff: 0.05 },
  mentor: { zh: '師徒', fam: 0.35, aff: 0.15, trust: 0.35 },
  neighbor: { zh: '鄰居', fam: 0.2, aff: 0.05 },
  soulmate: { zh: '靈魂伴侶', fam: 0.3, aff: 0.3, trust: 0.3, chem: 0.4 },
  contract: { zh: '契約婚姻', fam: 0.3, aff: 0 },
};

export const isFamily = (r: Rel) => !!r.ids?.some((i) => IDENTITY[i].family);
const ROMANTIC: RelState[] = ['crush', 'dating', 'engaged', 'married'];
const BONDED: RelState[] = ['friend', 'close', 'crush', 'dating', 'engaged', 'married'];

/** Label shown in the UI; family pairs read on the kinship axis instead. */
export function relLabel(r: Rel | undefined): string {
  if (!r) return '陌生';
  const s = stateOf(r);
  if (isFamily(r) && !ROMANTIC.includes(s)) {
    if (s === 'cut') return '鬧翻';
    return r.aff > 0.5 ? '親密' : r.aff > 0.1 ? '一般' : '疏遠';
  }
  if (s === 'married' && r.aff > 0.85) return '恩愛';
  if (r.fight?.cold) return `${STATE_ZH[s]}・冷戰中`;
  if (r.fight) return `${STATE_ZH[s]}・吵架中`;
  return STATE_ZH[s];
}

export function stateOf(r: Rel): RelState {
  return r.state ?? (r.aff <= -0.25 ? 'tense' : r.fam >= 0.35 && r.aff >= 0.3 ? 'friend' : r.fam >= 0.08 ? 'acquaint' : 'stranger');
}

export function relOf(doc: LifeDoc, a: string, b: string): Rel {
  const r = (doc.rels[relKey(a, b)] ??= { fam: 0, aff: 0, last: 0, chats: 0 });
  r.state ??= stateOf(r);
  return r;
}

const get = (m: Record<string, number> | undefined, id: string) => m?.[id] ?? 0;
function add(r: Rel, field: 'trust' | 'romance', id: string, d: number) {
  const m = (r[field] ??= {});
  m[id] = clamp((m[id] ?? 0) + d);
}
const pick = <T,>(arr: T[], rand: () => number) => arr[Math.floor(rand() * arr.length)];
const pct = (v: number) => Math.max(-1, Math.min(1, v));

// ------------------------------------------------------------ chemistry

const SPARKS: [string, string, number, string][] = [
  ['chatty', 'shy', 0.05, '一個愛說、一個愛聽'],
  ['hothead', 'hothead', -0.3, '兩座火山'],
  ['hothead', 'gentle', 0.15, '一個點火、一個滅火'],
  ['neat', 'messy', -0.2, '房間的事永遠吵不完'],
  ['bossy', 'bossy', -0.25, '誰都想當老大'],
  ['bossy', 'meek', 0.05, '一個說、一個做'],
  ['jester', 'aloof', -0.05, '笑話常常冷場'],
  ['jester', 'sunny', 0.15, '笑點一樣低'],
  ['sharp', 'fragile', -0.3, '一句話就能傷人'],
  ['caring', 'fragile', 0.2, '剛好需要被照顧'],
  ['nightowl', 'earlybird', -0.1, '作息完全相反'],
  ['chef', 'foodie', 0.25, '一個煮、一個吃'],
  ['dreamer', 'dreamer', 0.15, '能一起發呆一下午'],
  ['stargazer', 'stargazer', 0.2, '夜空同好'],
  ['gossip', 'gossip', 0.1, '消息互通有無'],
  ['tsundere', 'clingy', 0.1, '一個躲、一個追'],
  ['loner', 'clingy', -0.15, '一個要空間、一個要陪伴'],
  ['peacemaker', 'hothead', 0.1, '總能把對方勸下來'],
  ['sulky', 'sharp', -0.15, '一個嘴快、一個記仇'],
  ['generous', 'foodie', 0.15, '點心永遠有得分'],
  ['jealous', 'chatty', -0.08, '朋友太多讓人吃醋'],
];

export interface Chemistry { v: number; label: string; notes: string[] }

export function chemistry(a: CharLife, b: CharLife, r?: Rel): Chemistry {
  const keys = ['outgoing', 'humor', 'curious', 'meticulous', 'patient', 'romantic'] as const;
  let d = 0;
  for (const k of keys) d += Math.abs(a.pers.dims[k] - b.pers.dims[k]);
  const sim = 1 - d / keys.length;
  const warm = (a.pers.dims.empathy + b.pers.dims.empathy) / 2;
  let v = (sim * 0.7 + warm * 0.3) * 2 - 1.1;
  const notes: string[] = [];
  const has = (c: CharLife, t: string) => c.pers.traits.includes(t);
  for (const [x, y, dv, note] of SPARKS) {
    if ((has(a, x) && has(b, y)) || (x !== y && has(a, y) && has(b, x))) { v += dv; notes.push(note); }
  }
  if (a.pers.dims.competitive > 0.7 && b.pers.dims.competitive > 0.7) { v -= 0.1; notes.push('什麼都要比一比'); }
  for (const i of r?.ids ?? []) if (IDENTITY[i].chem) { v += IDENTITY[i].chem!; notes.push(IDENTITY[i].zh); }
  v = pct(v);
  const label = v > 0.5 ? '天生合拍' : v > 0.2 ? '合得來' : v > -0.15 ? '普通' : v > -0.45 ? '有點卡' : '水火不容';
  return { v, label, notes };
}

// ------------------------------------------------------------ attraction

/**
 * Whether x could fall for y at all (0..1). Not everyone is everyone's type: a stable roll per
 * direction (so a crush can be one-sided), chemistry, and x's own romantic streak. Soulmates and
 * childhood friends lean in. Romance toward y never climbs past this.
 */
export function drawn(doc: LifeDoc, r: Rel, x: string, y: string): number {
  const cx = doc.chars[x], cy = doc.chars[y];
  if (!cx || !cy) return 0;
  const ch = chemistry(cx, cy, r).v;
  const type = (hashStr(`${relKey(x, y)}>${x}`) >>> 0) / 4294967296;
  let v = 0.1 + type * 0.6 + Math.max(0, ch) * 0.3 - Math.max(0, -ch) * 0.3 + (cx.pers.dims.romantic - 0.5) * 0.2;
  if (r.ids?.includes('soulmate')) v += 0.3;
  if (r.ids?.includes('childhood')) v += 0.1;
  return clamp(v);
}

/** Where everyday warmth levels off: easy pairs reach 1, awkward ones settle at cordial. Big moments
 *  (events, making up) can lift a pair above it for a while; it eases back down a little each day. */
export function warmCap(r: Rel, ch: number): number {
  return Math.min(1, 0.64 + Math.max(0, ch) * 0.4 + (ROMANTIC.includes(stateOf(r)) ? 0.15 : 0) + (isFamily(r) ? 0.1 : 0));
}

/** Who x is falling for most right now (romance ≥ 0.3), if anyone. Partners count first, and a
 *  feeling that is returned weighs more than one that is not. */
export function heartOf(doc: LifeDoc, x: string): { id: string; v: number; score: number } | null {
  let best: { id: string; v: number; score: number } | null = null;
  for (const [k, r] of Object.entries(doc.rels)) {
    const [p, q] = k.split('|');
    if (p !== x && q !== x) continue;
    const o = p === x ? q : p;
    const st = stateOf(r);
    const v = get(r.romance, x) + (st === 'dating' || st === 'engaged' || st === 'married' ? 1 : 0);
    if (v < 0.3) continue;
    const score = v + get(r.romance, o) * 0.5;
    if (!best || score > best.score) best = { id: o, v, score };
  }
  return best;
}

/** Back-compat 0..1 score used by the older sim code. */
export const compat01 = (a: CharLife, b: CharLife) => (chemistry(a, b).v + 1) / 2;

// ------------------------------------------------------------ identity

export function setIdentity(doc: LifeDoc, a: string, b: string, ids: Identity[]) {
  const r = relOf(doc, a, b);
  r.ids = [...new Set(ids)].filter((i) => i in IDENTITY);
  for (const i of r.ids) {
    const d = IDENTITY[i];
    if (d.fam) r.fam = Math.max(r.fam, d.fam);
    if (d.aff) r.aff = Math.max(r.aff, d.aff);
    if (d.trust) { add(r, 'trust', a, 0); add(r, 'trust', b, 0); r.trust![a] = Math.max(r.trust![a], d.trust); r.trust![b] = Math.max(r.trust![b], d.trust); }
    if (d.romance && !isFamily(r)) { add(r, 'romance', a, d.romance); add(r, 'romance', b, d.romance); }
  }
  if (isFamily(r)) { r.romance = {}; if (ROMANTIC.includes(stateOf(r))) r.state = 'close'; }
  if (r.ids.includes('contract') && !ROMANTIC.includes(stateOf(r)) && !isFamily(r)) r.state = 'married';
  if (stateOf(r) === 'stranger' && r.fam >= 0.08) r.state = 'acquaint';
}

export function romanceAllowed(ctx: SocialCtx, r: Rel) {
  return ctx.romance && !r.noRomance && !isFamily(r);
}

// ------------------------------------------------------------ nicknames

function core(name: string): string {
  const cjk = [...name].filter((ch) => /\p{Script=Han}/u.test(ch));
  if (cjk.length) return cjk.slice(-2).join('');
  const w = name.replace(/[^A-Za-z]/g, '');
  return w ? w.slice(0, 3) : name.slice(0, 2);
}

export function coinNick(name: string, style: 'friend' | 'lover' | 'rival' | 'family', rand: () => number): string {
  const c = core(name);
  const chars = [...c];
  const last = chars[chars.length - 1] ?? c;
  const pools: Record<typeof style, string[]> = {
    friend: [`小${last}`, `${last}${last}`, `阿${last}`, `${c}醬`, `${last}寶`],
    lover: [`${last}${last}`, '親愛的', `我家${last}${last}`, '寶貝', `小${last}兒`],
    rival: ['那傢伙', `笨${last}`, '冤家', `${c}大人`, '某人'],
    family: [`${last}${last}`, `小${last}`, `${c}仔`],
  };
  return pick(pools[style], rand);
}


// ------------------------------------------------------------ secrets

const SECRETS: [string | null, string][] = [
  ['timid', '其實晚上不開燈就睡不著'], ['timid', '很怕打雷，每次都躲在被子裡'],
  ['chef', '偷偷在研究一道祕密食譜'], ['kitchendisaster', '上次廚房冒煙其實不是意外，是第三次了'],
  ['tsundere', '其實很在意大家怎麼看自己'], ['fragile', '曾經因為一句玩笑話哭了一整晚'],
  ['stargazer', '幫天上每一顆星星都取了名字'], ['dreamer', '在寫一本永遠不打算給人看的小說'],
  ['collector', '床底下藏著一整箱亮晶晶的石頭'], ['foodie', '半夜會偷偷起來吃點心'],
  ['neat', '其實會偷偷重新擺好大家的鞋子'], ['messy', '把襪子藏在沙發縫裡已經三個月了'],
  ['shy', '每天都會對著鏡子練習打招呼'], ['showoff', '那些厲害的招式其實練了好幾個晚上'],
  ['sleepy', '有一次在浴缸裡睡著了'], ['workaholic', '其實很羨慕大家可以什麼都不做'],
  ['jealous', '看到大家玩得很開心時，偶爾會有點寂寞'], ['aloof', '其實很想加入大家，只是不知道怎麼開口'],
  [null, '不太會游泳'], [null, '小時候把同一本書讀了二十遍'], [null, '收藏了每一張別人送的紙條'],
  [null, '偷偷許過一個很大的願望'], [null, '怕蜘蛛怕得要命'], [null, '記得每個人的生日'],
];

export function ensureSecrets(c: CharLife, id: string, now: number, rand: () => number) {
  if (c.secrets?.length) return;
  const own = SECRETS.filter(([t]) => t && c.pers.traits.includes(t)).map(([, s]) => s);
  const any = SECRETS.filter(([t]) => !t).map(([, s]) => s);
  const list: Secret[] = [];
  const first = own.length ? pick(own, rand) : pick(any, rand);
  list.push({ id: `${id}:s0`, text: first, known: [], t: now });
  if (rand() < 0.6) {
    const second = pick(any.filter((s) => s !== first), rand);
    list.push({ id: `${id}:s1`, text: second, known: [], t: now });
  }
  c.secrets = list;
}

// ------------------------------------------------------------ transitions

function to(ctx: SocialCtx, r: Rel, a: string, b: string, s: RelState, why: string, line?: string, opts: { star?: boolean; sfx?: string } = {}) {
  const from = stateOf(r);
  if (from === s) return;
  r.state = s;
  r.since = ctx.now;
  see(ctx.doc, 'rel:' + s, ctx.now); // achievements: the island's firsts
  (r.hist ??= []).push({ t: ctx.now, s, why });
  if (r.hist.length > 30) r.hist.splice(0, r.hist.length - 30);
  if (line) ctx.journal({ t: ctx.now, who: [a, b], text: line, sfx: opts.sfx, star: opts.star ?? (s !== 'acquaint') });
}

function propose(ctx: SocialCtx, r: Rel, by: string, other: string, act: RelAct, reason: string) {
  const asked = r.asked?.[act] ?? 0;
  if (asked === -1 || asked === null || ctx.now - asked < 2 * DAY) return; // -1 = never ask again (JSON-safe)

  const id = `r_${relKey(by, other)}_${act}`;
  if (ctx.doc.proposals.some((p) => p.id === id)) return;
  (r.asked ??= {})[act] = ctx.now;
  ctx.doc.proposals.push({ id, kind: 'rel', char: by, other, act, trait: '', reason, at: ctx.now, status: 'open' });
}

/** Automatic transitions; major ones become proposals for the player. */
export function evaluate(ctx: SocialCtx, a: string, b: string) {
  const { doc } = ctx;
  const ca = doc.chars[a], cb = doc.chars[b];
  if (!ca || !cb) return;
  const r = relOf(doc, a, b);
  const s = stateOf(r);
  const A = ctx.name(a), B = ctx.name(b);
  const ra = get(r.romance, a), rb = get(r.romance, b);
  const ta = get(r.trust, a), tb = get(r.trust, b);
  const love = romanceAllowed(ctx, r);
  const days = (t?: number) => (ctx.now - (t ?? ctx.now)) / DAY;

  // cutting ties: repeated fights that turned into a cold war
  if (r.fight?.cold && r.aff <= -0.45 && (r.fights ?? 0) >= 3 && !['cut', 'married', 'engaged', 'dating'].includes(s)) {
    const by = (ca.pers.dims.confront + (1 - ca.pers.dims.patient)) >= (cb.pers.dims.confront + (1 - cb.pers.dims.patient)) ? a : b;
    const o = by === a ? b : a;
    propose(ctx, r, by, o, 'cut', isFamily(r) ? `${ctx.name(by)}和${ctx.name(o)}吵到不想再見面了。要讓他們鬧翻、各自冷靜嗎？` : `${ctx.name(by)}說再也不想跟${ctx.name(o)}說話了。要讓他們絕交嗎？`);
  }

  switch (s) {
    case 'stranger':
      if (r.fam >= 0.08) to(ctx, r, a, b, 'acquaint', 'met', `${A}和${B}正式認識了。`, { sfx: '你好～' });
      break;
    case 'acquaint':
      if (r.aff <= -0.25) to(ctx, r, a, b, 'tense', 'friction', `${A}和${B}之間的氣氛有點僵。`, { sfx: '……' });
      else if (r.aff >= 0.3 && r.fam >= 0.35) to(ctx, r, a, b, 'friend', 'warmth', `${A}和${B}成了好朋友！`, { sfx: '耶～' });
      break;
    case 'friend':
      if (r.aff <= -0.25) to(ctx, r, a, b, 'tense', 'friction', `${A}和${B}的友情出現了裂痕。`, { sfx: '喀' });
      else if (r.aff < 0.12) to(ctx, r, a, b, 'acquaint', 'drift', `${A}和${B}最近比較少往來了。`);
      else if (love && ra >= 0.45 && rb >= 0.45) to(ctx, r, a, b, 'crush', 'spark', `${A}和${B}之間好像多了點什麼……兩個人對看時都會臉紅。`, { sfx: '噗通' });
      else if (r.fam >= 0.7 && r.aff >= 0.6 && ta >= 0.45 && tb >= 0.45) to(ctx, r, a, b, 'close', 'trust', `${A}和${B}已經是無話不說的知己了。`, { sfx: '嘿嘿' });
      break;
    case 'close':
      if (r.aff < 0.4) to(ctx, r, a, b, 'friend', 'drift', `${A}和${B}沒有以前那麼黏了。`);
      else if (love && ra >= 0.45 && rb >= 0.45) to(ctx, r, a, b, 'crush', 'spark', `從知己變成了……${A}和${B}自己都還沒發現。`, { sfx: '噗通噗通' });
      break;
    case 'crush':
      if (r.aff <= -0.2 || (ra < 0.3 && rb < 0.3)) to(ctx, r, a, b, 'friend', 'cooled', `${A}和${B}之間的心動淡了，還是好朋友。`);
      break;
    case 'dating':
    case 'engaged':
      if (r.fight && r.aff < -0.15) {
        const by = ra <= rb ? a : b;
        propose(ctx, r, by, by === a ? b : a, 'breakup', `${ctx.name(by)}和${ctx.name(by === a ? b : a)}最近一直在吵架，${ctx.name(by)}想分手。要讓他們分開嗎？`);
      } else if (s === 'dating' && days(r.since) >= 7 && r.aff >= 0.75 && r.fam >= 0.8 && (r.fights ?? 0) < 6) {
        const by = ra >= rb ? a : b;
        propose(ctx, r, by, by === a ? b : a, 'propose', `${ctx.name(by)}偷偷準備了戒指，想向${ctx.name(by === a ? b : a)}求婚。要讓他試試看嗎？`);
      } else if (s === 'engaged' && days(r.since) >= 2 && r.aff >= 0.6) {
        propose(ctx, r, a, b, 'wed', `${A}和${B}訂婚兩天了，要幫他們辦一場婚禮嗎？`);
      }
      break;
    case 'married':
      if (r.fight && r.aff < -0.35 && !r.ids?.includes('contract')) propose(ctx, r, ra <= rb ? a : b, ra <= rb ? b : a, 'divorce', `${A}和${B}的婚姻出現了很大的裂痕。要讓他們離婚嗎？`);
      break;
    case 'ex':
    case 'divorced':
      if (love && ra >= 0.5 && rb >= 0.5 && r.aff >= 0.4) to(ctx, r, a, b, 'crush', 'rekindle', `${A}和${B}……好像又有點復合的火花。`, { sfx: '噗通' });
      break;
    case 'tense':
      if (r.aff >= -0.05) to(ctx, r, a, b, 'acquaint', 'thaw', `${A}和${B}的關係緩和下來了。`, { sfx: '呼——' });
      else if (r.aff <= -0.55 && (r.conflict ?? 0) >= 0.5) to(ctx, r, a, b, 'rival', 'rivalry', `${A}和${B}正式成了死對頭，見面就要互瞪。`, { sfx: '哼！' });
      break;
    case 'rival':
      if (love && ra >= 0.4 && rb >= 0.4 && r.fam >= 0.55) to(ctx, r, a, b, 'crush', 'banter', `吵著吵著……${A}和${B}好像變成了歡喜冤家。`, { sfx: '咦——？！' });
      else if (r.aff >= -0.2) to(ctx, r, a, b, 'tense', 'thaw', `${A}和${B}沒有以前那麼針鋒相對了。`);
      break;
  }

  // a confession waiting to happen
  const st = stateOf(r);
  if (love && ['friend', 'close', 'crush', 'ex', 'divorced'].includes(st) && r.fam >= 0.45 && r.aff >= 0.35 && !r.fight) {
    const by = ra >= rb ? a : b;
    if (Math.max(ra, rb) >= 0.55 && ctx.rand() < 0.35) {
      const o = by === a ? b : a;
      const c = doc.chars[by];
      propose(ctx, r, by, o, 'confess', `${ctx.name(by)}${c.pers.dims.confident < 0.4 ? '鼓起了很大的勇氣' : '下定決心'}，想向${ctx.name(o)}告白。要讓他說出口嗎？`);
    }
  }
}

// ------------------------------------------------------------ interactions

export type SocialKind = 'chat' | 'play' | 'care' | 'share' | 'makeup' | 'date' | 'group';

/** First contact: first impressions come from chemistry. */
export function meet(ctx: SocialCtx, a: string, b: string) {
  const r = relOf(ctx.doc, a, b);
  if (r.met) return;
  r.met = ctx.now;
  const ca = ctx.doc.chars[a], cb = ctx.doc.chars[b];
  if (!ca || !cb) return;
  const ch = chemistry(ca, cb, r);
  r.aff = pct(r.aff + ch.v * 0.12);
  r.trust ??= {}; r.romance ??= {};
}

/** A pleasant interaction finished. Grows the bond, then maybe a little story happens. */
export function grow(ctx: SocialCtx, a: string, b: string, kind: SocialKind) {
  const { doc } = ctx;
  const ca = doc.chars[a], cb = doc.chars[b];
  if (!ca || !cb) return;
  meet(ctx, a, b);
  const r = relOf(doc, a, b);
  const s = stateOf(r);
  if (s === 'cut' && kind !== 'makeup') return;
  r.last = ctx.now;
  const ch = chemistry(ca, cb, r).v;
  const k = kind === 'care' || kind === 'share' ? 1.6 : kind === 'date' ? 1.8 : kind === 'group' ? 0.6 : 1;
  // bonds deepen fast at first, then slowly (the last steps to 1 take weeks, not days)
  r.fam = clamp(r.fam + 0.03 * Math.min(k, 1.3) * (1 - r.fam * 0.85));
  const da = (0.02 + Math.max(0, ch) * 0.05 + Math.min(0, ch) * 0.02) * k;
  const cap = warmCap(r, ch);
  r.aff = pct(r.aff + (da > 0 ? da * Math.max(0, Math.min(1 - Math.max(0, r.aff) * 0.85, (cap - r.aff) / cap * 1.6)) : da));
  add(r, 'trust', a, 0.02 * k);
  add(r, 'trust', b, 0.02 * k);
  if (kind === 'care') add(r, 'trust', b, 0.05);
  r.conflict = Math.max(0, (r.conflict ?? 0) - 0.03);
  if (romanceAllowed(ctx, r) && (r.aff > 0.25 || s === 'rival')) {
    for (const [x, cx, y] of [[a, ca, b], [b, cb, a]] as const) {
      const pull = drawn(doc, r, x, y);
      const now = get(r.romance, x);
      if (now >= pull) continue; // just not their type (or not more than this)
      // one heart at a time: someone already falling for another barely notices this one —
      // unless this one is plainly falling for them back
      const back = get(r.romance, y);
      const h = heartOf(doc, x);
      const settled = h && h.v >= 0.45;
      const taken = h && h.id !== y && h.score > now + back * 0.5
        ? (settled ? (back >= 0.45 ? 0.15 : 0.03) : (back >= 0.3 ? 0.5 : 0.15)) : 1;
      const base = 0.011 * (0.35 + cx.pers.dims.romantic) * (1 + ch) * (0.4 + pull) * (1 + back * 1.2);
      const boost = (kind === 'play' || kind === 'share' || kind === 'date' ? 1.35 : 1) * (ROMANTIC.includes(s) ? 1.25 : 1) * (s === 'rival' ? 0.5 : 1);
      add(r, 'romance', x, Math.min(base * boost * taken, pull - now));
    }
  }
  if (r.fight && kind !== 'makeup') r.aff = Math.min(r.aff, 0); // still sore
  crushSecret(ctx, a, b, r);
  crushSecret(ctx, b, a, r);
  evaluate(ctx, a, b);
}

/** Someone who is quietly falling for someone gains a secret about it. */
function crushSecret(ctx: SocialCtx, x: string, of: string, r: Rel) {
  const c = ctx.doc.chars[x];
  if (!c || get(r.romance, x) < 0.45 || stateOf(r) === 'dating' || stateOf(r) === 'married' || stateOf(r) === 'engaged') return;
  ensureSecrets(c, x, ctx.now, ctx.rand);
  if (c.secrets!.some((s) => s.about === of)) return;
  c.secrets!.push({ id: `${x}:crush:${of}`, text: `偷偷喜歡${ctx.name(of)}`, known: [], t: ctx.now, about: of });
}

/** A fight broke out (the sim decided the outcome). */
export function fight(ctx: SocialCtx, a: string, b: string) {
  meet(ctx, a, b);
  const r = relOf(ctx.doc, a, b);
  r.aff = pct(r.aff - 0.15);
  r.conflict = clamp((r.conflict ?? 0) + 0.25);
  r.fights = (r.fights ?? 0) + 1;
  r.fight = { t: ctx.now, cold: false, by: a };
  r.last = ctx.now;
  // jealous of the moment: rumours start when someone saw it
  const seen = (ctx.witnesses?.(a, b) ?? []).filter((w) => w !== a && w !== b);
  if (seen.length) rumor(ctx, 'fight', [a, b], `聽說${ctx.name(a)}和${ctx.name(b)}吵架了`, seen.slice(0, 1));
  evaluate(ctx, a, b);
}

/** Returns true when the reconciliation already made its own journal line. */
export function makeUp(ctx: SocialCtx, a: string, b: string, mediator?: string): boolean {
  const r = relOf(ctx.doc, a, b);
  const wasCut = stateOf(r) === 'cut';
  const days = r.fight ? Math.round((ctx.now - r.fight.t) / DAY) : 0;
  r.fight = undefined;
  r.conflict = Math.max(0, (r.conflict ?? 0) - 0.3);
  r.aff = Math.max(r.aff, wasCut ? 0 : 0.15);
  r.last = ctx.now;
  for (const x of [a, b]) {
    const c = ctx.doc.chars[x];
    if (!c) continue;
    c.moodlets = c.moodlets.filter((m) => m.id !== 'argue' && m.id !== 'coldwar');
    addMoodlet(c, { id: 'makeup', text: '和好了', emo: 'content', v: 0.2, hours: 6 }, ctx.now);
    for (const m of c.memories) if (m.kind === 'argue' && m.with.includes(x === a ? b : a)) m.kind = 'argue_resolved';
  }
  const A = ctx.name(a), B = ctx.name(b);
  if (wasCut) {
    to(ctx, r, a, b, 'acquaint', 'reconcile', mediator
      ? `在${ctx.name(mediator)}的牽線下，絕交了 ${days || '好幾'} 天的${A}和${B}終於又說話了。`
      : `絕交了 ${days || '好幾'} 天之後，${A}先開口跟${B}打了招呼。兩個人都有點不好意思。`, { star: true, sfx: '那個……' });
    for (const x of [a, b]) remember(ctx.doc.chars[x], { t: ctx.now, kind: 'reconcile', text: `和${x === a ? B : A}重新開始`, with: [x === a ? b : a], emo: 'content', importance: 0.8 });
    ctx.scene?.('reconcile', a, b);
    return true;
  } else if (days >= 1) {
    ctx.journal({ t: ctx.now, who: [a, b], text: `冷戰了 ${days} 天，${A}和${B}終於和好了。`, sfx: '呼——', star: true });
    ctx.scene?.('makeup', a, b);
    return true;
  }
  return false;
}

// ------------------------------------------------------------ rumours & secrets

function rumor(ctx: SocialCtx, kind: Rumor['kind'], about: string[], text: string, known: string[], src?: string): Rumor {
  const list = (ctx.doc.rumors ??= []);
  const ex = list.find((x) => x.kind === kind && x.text === text);
  if (ex) { for (const k of known) if (!ex.known.includes(k)) ex.known.push(k); return ex; }
  const r: Rumor = { id: `rm${ctx.now.toString(36)}${list.length}`, kind, about, text, known: [...known], src, t: ctx.now };
  list.push(r);
  if (list.length > 40) list.splice(0, list.length - 40);
  return r;
}

/**
 * After a good chat, maybe something small happens: a nickname, a secret
 * shared, gossip passed on, an invitation, a confession building up.
 * At most one beat per chat so the journal stays readable.
 */
export function chatBeat(ctx: SocialCtx, a: string, b: string): string | null {
  const { doc, rand } = ctx;
  const ca = doc.chars[a], cb = doc.chars[b];
  if (!ca || !cb) return null;
  const r = relOf(doc, a, b);
  const s = stateOf(r);
  if (s === 'cut' || r.fight) return null;
  const A = ctx.name(a), B = ctx.name(b);
  ensureSecrets(ca, a, ctx.now, rand);
  ensureSecrets(cb, b, ctx.now, rand);

  // 1. nickname
  if (BONDED.includes(s) || s === 'rival') {
    r.nick ??= {};
    if (!r.nick[a] && rand() < (s === 'rival' ? 0.5 : 0.25)) {
      const style = s === 'rival' ? 'rival' : isFamily(r) ? 'family' : ['dating', 'engaged', 'married'].includes(s) ? 'lover' : 'friend';
      const n = coinNick(B, style, rand);
      r.nick[a] = n;
      ctx.journal({ t: ctx.now, who: [a, b], text: s === 'rival' ? `${A}開始叫${B}「${n}」，${B}氣得跳腳。` : `${A}開始叫${B}「${n}」了。`, sfx: s === 'rival' ? '喂！' : '嘿嘿' });
      return 'nick';
    }
  }

  // 2. a secret shared with someone trusted
  const ta = get(r.trust, a);
  const mine = ca.secrets!.filter((x) => !x.known.includes(b) && x.about !== b);
  if (mine.length && ta >= 0.3 && BONDED.includes(s) && rand() < 0.15 + ca.pers.dims.expressive * 0.15) {
    const sec = pick(mine, rand);
    sec.known.push(b);
    add(r, 'trust', a, 0.06);
    add(r, 'trust', b, 0.04);
    r.aff = pct(r.aff + 0.04);
    remember(cb, { t: ctx.now, kind: 'secret', text: `${A}告訴我：${sec.text}`, with: [a], emo: 'content', importance: 0.7 });
    remember(ca, { t: ctx.now, kind: 'secret_told', text: `把祕密告訴了${B}`, with: [b], emo: 'content', importance: 0.6 });
    ctx.journal({ t: ctx.now, who: [a, b], text: `${A}湊到${B}耳邊，小聲說了一個祕密。`, note: `祕密：${A}${sec.text}`, sfx: '噓——' });
    return 'secret';
  }

  // 3. gossip: pass on a rumour, or leak a secret that isn't yours
  const gossipy = 0.08 + (ca.pers.traits.includes('gossip') ? 0.35 : 0) + (ca.pers.traits.includes('chatty') ? 0.1 : 0) - ca.pers.dims.responsible * 0.08;
  if (rand() < gossipy) {
    // nobody spreads gossip about themselves, and a fight isn't news to the one who was in it
    const rumors = (doc.rumors ?? []).filter((x) => x.known.includes(a) && !x.known.includes(b) && !x.about.includes(a) && !(x.kind === 'fight' && x.about.includes(b)));
    if (rumors.length) {
      const rm = pick(rumors, rand);
      rm.known.push(b);
      ctx.journal({ t: ctx.now, who: [a, b], text: `${A}跟${B}說：「${rm.text}耶！」`, sfx: '咦——？！' });
      if (rm.about.includes(b)) heardAboutSelf(ctx, b, rm, a);
      return 'gossip';
    }
    // leaking someone else's secret (the gossip doesn't mean harm…)
    if (ca.pers.traits.includes('gossip') || rand() < 0.25) {
      const leakable: [string, Secret][] = [];
      for (const [oid, oc] of Object.entries(doc.chars)) {
        if (oid === a || oid === b) continue;
        for (const sec of oc.secrets ?? []) if (sec.known.includes(a) && !sec.known.includes(b)) leakable.push([oid, sec]);
      }
      if (leakable.length) {
        const [owner, sec] = pick(leakable, rand);
        sec.known.push(b);
        const rm = rumor(ctx, 'secret', [owner], `聽說${ctx.name(owner)}${sec.text}`, [a, b], a);
        ctx.journal({ t: ctx.now, who: [a, b], text: `${A}一不小心把${ctx.name(owner)}的祕密說給${B}聽了……`, note: rm.text, sfx: '啊、糟了' , star: true });
        return 'leak';
      }
    }
  }

  // 4. an invitation for later
  if (r.aff >= 0.3 && !(doc.plans ?? []).some((p) => p.status === 'set' && (p.from === a || p.from === b) && (p.to.includes(a) || p.to.includes(b))) && rand() < 0.1 + ca.pers.dims.initiative * 0.12) {
    return invite(ctx, a, [b]) ? 'invite' : null;
  }
  return null;
}

/** Someone finds out what is being said about them. */
function heardAboutSelf(ctx: SocialCtx, who: string, rm: Rumor, teller: string) {
  const c = ctx.doc.chars[who];
  if (!c) return;
  const W = ctx.name(who);
  if (rm.kind === 'couple') {
    addMoodlet(c, { id: 'rumored', text: '被大家傳緋聞', emo: 'embarrassed', v: -0.05, hours: 4 }, ctx.now);
    ctx.journal({ t: ctx.now, who: [who, teller], text: `${W}聽到自己的緋聞，整張臉都紅了。`, sfx: '才、才沒有！' });
    return;
  }
  if (rm.kind === 'secret' && rm.src && rm.src !== who) {
    const r = relOf(ctx.doc, who, rm.src);
    add(r, 'trust', who, -0.4);
    addMoodlet(c, { id: 'betrayed', text: `祕密被${ctx.name(rm.src)}說出去了`, emo: 'sad', v: -0.3, hours: 12, src: rm.src }, ctx.now);
    remember(c, { t: ctx.now, kind: 'betrayed', text: `${ctx.name(rm.src)}把我的祕密說出去了`, with: [rm.src], emo: 'sad', importance: 0.8 });
    ctx.journal({ t: ctx.now, who: [who, rm.src], text: `${W}發現自己的祕密被${ctx.name(rm.src)}說了出去，氣得說不出話。`, sfx: '你怎麼可以……', star: true });
    fight(ctx, who, rm.src);
  }
}

// ------------------------------------------------------------ invitations

const INVITES: { act: string; label: string; hour: number; dry?: boolean; night?: boolean }[] = [
  { act: 'picnic', label: '野餐', hour: 12, dry: true },
  { act: 'seaview', label: '看海', hour: 17 },
  { act: 'stargaze', label: '看星星', hour: 21, dry: true, night: true },
  { act: 'campfire', label: '烤火', hour: 19, dry: true },
  { act: 'explore', label: '探險', hour: 10, dry: true },
  { act: 'cook', label: '做點心', hour: 15 },
  { act: 'watch_pond', label: '看魚', hour: 16 },
];
export const INVITE_LABEL = Object.fromEntries(INVITES.map((i) => [i.act, i.label]));

function nextAt(now: number, hour: number) {
  const d = new Date(now);
  d.setHours(hour, 0, 0, 0);
  let t = d.getTime();
  if (t - now < 2 * HOUR) t += DAY;
  return t;
}

/** `from` invites `to` (1 or many) to do something later. Returns false if declined. */
export function invite(ctx: SocialCtx, from: string, to: string[], circle?: Circle): boolean {
  const { doc, rand } = ctx;
  const cf = doc.chars[from];
  if (!cf) return false;
  const pref = INVITES.filter((i) => !(i.act === 'stargaze' && !cf.pers.traits.includes('stargazer') && rand() < 0.4));
  const iv = cf.pers.traits.includes('stargazer') && rand() < 0.5 ? INVITES[2] : pick(pref, rand);
  const F = ctx.name(from);
  if (!circle) {
    const o = to[0], co = doc.chars[o];
    const r = relOf(doc, from, o);
    const yes = 0.45 + r.aff * 0.5 + (co ? (co.pers.dims.outgoing - 0.5) * 0.2 : 0) - (co?.ill ? 0.5 : 0);
    if (rand() > yes) {
      if (co) addMoodlet(cf, { id: 'declined', text: `被${ctx.name(o)}婉拒了`, emo: 'sad', v: -0.06, hours: 2, src: o }, ctx.now);
      ctx.journal({ t: ctx.now, who: [from, o], text: `${F}約${ctx.name(o)}一起${iv.label}，${ctx.name(o)}說下次吧。${F}有點失落。`, sfx: '欸……' });
      return false;
    }
  }
  const at = nextAt(ctx.now, iv.hour);
  const plan: Plan = { id: `pl${ctx.now.toString(36)}${(doc.plans ?? []).length}`, from, to, act: iv.act, at, status: 'set', circle: circle?.id };
  (doc.plans ??= []).push(plan);
  if (doc.plans.length > 30) doc.plans.splice(0, doc.plans.length - 30);
  const when = new Date(at).getDate() === new Date(ctx.now).getDate() ? '今天' : '明天';
  const r = relOf(doc, from, to[0]);
  const romantic = !circle && ROMANTIC.includes(stateOf(r));
  ctx.journal({
    t: ctx.now, who: [from, ...to],
    text: circle ? `${F}號召「${circle.name}」的大家，${when}一起${iv.label}！` : romantic ? `${F}約了${ctx.name(to[0])}${when}${iv.hour}點一起${iv.label}——是約會！` : `${F}約了${ctx.name(to[0])}${when}${iv.hour}點一起${iv.label}。`,
    sfx: romantic ? '噗通' : '好呀！',
  });
  return true;
}

/**
 * A plan's time came. `present` = who actually showed up (live: who could be
 * routed there; offline: who was awake). Applies the bond and the story.
 */
export function keepPlan(ctx: SocialCtx, plan: Plan, present: string[]) {
  const all = [plan.from, ...plan.to];
  const came = all.filter((x) => present.includes(x));
  const label = INVITE_LABEL[plan.act] ?? plan.act;
  if (came.length < 2) {
    plan.status = 'missed';
    const absent = all.filter((x) => !present.includes(x));
    const host = present.includes(plan.from) ? plan.from : came[0];
    if (host && absent.length) {
      const c = ctx.doc.chars[host];
      if (c) addMoodlet(c, { id: 'stood_up', text: '約好的人沒來', emo: 'sad', v: -0.15, hours: 4 }, ctx.now);
      for (const x of absent) { const r = relOf(ctx.doc, host, x); r.aff = pct(r.aff - 0.05); }
      ctx.journal({ t: ctx.now, who: all, text: `${ctx.name(host)}在約好的地方等了好久，${absent.map(ctx.name).join('、')}都沒有來。`, sfx: '唉……' });
    }
    return;
  }
  plan.status = 'done';
  const circle = plan.circle && ctx.doc.circles?.find((c) => c.id === plan.circle);
  for (let i = 0; i < came.length; i++) for (let j = i + 1; j < came.length; j++) grow(ctx, came[i], came[j], circle ? 'group' : 'date');
  for (const x of came) {
    const c = ctx.doc.chars[x];
    if (!c) continue;
    addMoodlet(c, { id: 'plan', text: circle ? `和${circle.name}的大家${label}` : `和${came.filter((y) => y !== x).map(ctx.name).join('、')}${label}`, emo: 'happy', v: 0.25, hours: 6 }, ctx.now);
    remember(c, { t: ctx.now, kind: 'plan', text: `${circle ? `「${circle.name}」聚會：` : `和${came.filter((y) => y !== x).map(ctx.name).join('、')}`}${label}`, with: came.filter((y) => y !== x), emo: 'happy', importance: circle ? 0.55 : 0.5 });
  }
  const r = relOf(ctx.doc, came[0], came[1]);
  const romantic = !circle && ROMANTIC.includes(stateOf(r));
  const names = came.map(ctx.name).join('、');
  const LINES: Record<string, string[]> = {
    picnic: ['在草地上鋪開野餐墊，分著吃飯糰。', '一起野餐，風把餐巾吹跑了三次。'],
    seaview: ['並肩坐著看海，誰都沒說話，卻很舒服。', '看著夕陽一點一點沉進海裡。'],
    stargaze: ['躺在草地上數星星，數到一半有人睡著了。', '一起找到了一顆特別亮的星星。'],
    campfire: ['圍著營火烤棉花糖，有一顆烤焦了。', '在營火旁講了好久的故事。'],
    explore: ['一起去島的另一頭探險，撿到一顆奇怪的石頭。', '探險迷路了一下，最後笑著走回來。'],
    cook: ['一起做點心，廚房裡全是麵粉。', '烤了一盤歪歪扭扭的餅乾，卻特別好吃。'],
    watch_pond: ['蹲在池塘邊看魚，替每條魚取了名字。', '一起看魚，有一條魚好像在跟他們打招呼。'],
  };
  const SFX: Record<string, string> = { picnic: '啊姆', seaview: '嘩啦——', stargaze: '哇……', campfire: '劈啪', explore: '咦？', cook: '噗——', watch_pond: '啵' };
  ctx.journal({
    t: ctx.now, who: came,
    text: `${circle ? `「${circle.name}」的` : ''}${names}${romantic ? '約會中，' : '按照約定，'}${pick(LINES[plan.act] ?? ['一起度過了愉快的時光。'], ctx.rand)}`,
    sfx: SFX[plan.act], star: romantic || !!circle,
  });
}

// ------------------------------------------------------------ circles

const CIRCLE_NAMES = ['午後茶會', '海風小隊', '星空同好會', '鬆餅聯盟', '散步俱樂部', '祕密基地', '貓貓互助會', '小島探險隊', '晚安聯盟', '甜點研究社'];

export function recomputeCircles(ctx: SocialCtx, ids: string[]) {
  const { doc } = ctx;
  const adj = new Map<string, string[]>(ids.map((i) => [i, []]));
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const r = doc.rels[relKey(ids[i], ids[j])];
    if (r && BONDED.includes(stateOf(r)) && r.aff >= 0.3 && !r.fight) { adj.get(ids[i])!.push(ids[j]); adj.get(ids[j])!.push(ids[i]); }
  }
  const seen = new Set<string>();
  const groups: string[][] = [];
  for (const i of ids) {
    if (seen.has(i)) continue;
    const g: string[] = [];
    const q = [i];
    seen.add(i);
    while (q.length) { const x = q.pop()!; g.push(x); for (const y of adj.get(x)!) if (!seen.has(y)) { seen.add(y); q.push(y); } }
    if (g.length >= 3) groups.push(g.sort());
  }
  const old = doc.circles ?? [];
  const next: Circle[] = [];
  for (const g of groups) {
    const prev = old.find((c) => c.members.filter((m) => g.includes(m)).length >= Math.min(g.length, c.members.length) * 0.66);
    if (prev) {
      const joined = g.filter((m) => !prev.members.includes(m));
      if (joined.length) ctx.journal({ t: ctx.now, who: g, text: `${joined.map(ctx.name).join('、')}加入了「${prev.name}」。`, sfx: '歡迎～' });
      next.push({ ...prev, members: g });
    } else {
      const used = new Set([...old, ...next].map((c) => c.name));
      let h = 0;
      for (const ch of g.join('')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      let name = CIRCLE_NAMES[h % CIRCLE_NAMES.length];
      for (let k = 1; used.has(name) && k < CIRCLE_NAMES.length; k++) name = CIRCLE_NAMES[(h + k) % CIRCLE_NAMES.length];
      const c: Circle = { id: `cc${ctx.now.toString(36)}${next.length}`, name, members: g, since: ctx.now };
      next.push(c);
      ctx.journal({ t: ctx.now, who: g, text: `${g.map(ctx.name).join('、')}常常玩在一起，大家開始叫他們「${name}」。`, sfx: '喔喔！', star: true });
    }
  }
  doc.circles = next;
}

// ------------------------------------------------------------ daily

/** Once per game day: time heals or hardens things, rumours fade, circles form, plans get made. */
export function dailySocial(ctx: SocialCtx, ids: string[]) {
  const { doc, rand } = ctx;
  for (const id of ids) if (doc.chars[id]) ensureSecrets(doc.chars[id], id, ctx.now, rand);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = ids[i], b = ids[j];
    const r = doc.rels[relKey(a, b)];
    if (!r) continue;
    const s = stateOf(r);
    const quiet = (ctx.now - (r.last || ctx.now)) / DAY;
    // distance: bonds drift a little without contact (never below acquaintance)
    if (quiet > 3 && !isFamily(r)) {
      r.fam = Math.max(0.1, r.fam - 0.01);
      if (r.aff > 0) r.aff = Math.max(0, r.aff - 0.01);
      for (const k of Object.keys(r.romance ?? {})) r.romance![k] = Math.max(0, r.romance![k] - 0.01);
    }
    // a glow from a big moment eases back toward where the pair's chemistry keeps them
    const ca = doc.chars[a], cb = doc.chars[b];
    if (ca && cb && !r.fight) {
      const cap = warmCap(r, chemistry(ca, cb, r).v);
      if (r.aff > cap + 0.02) r.aff = Math.max(cap, r.aff - 0.01);
    }
    // a heart that has settled on someone else lets the old flutter fade
    if (!['dating', 'engaged', 'married'].includes(s)) for (const [x, y] of [[a, b], [b, a]]) {
      const h = heartOf(doc, x), v = get(r.romance, x);
      if (h && h.id !== y && h.v >= 0.45 && v > 0 && h.score > v + get(r.romance, y) * 0.5) r.romance![x] = Math.max(0, v - 0.02);
    }
    r.conflict = (r.conflict ?? 0) * 0.85;
    // fights: unresolved for a day → cold war; a long cold war slowly thaws
    if (r.fight) {
      const d = (ctx.now - r.fight.t) / DAY;
      if (!r.fight.cold && d >= 0.75) {
        r.fight.cold = true;
        for (const x of [a, b]) {
          const c = doc.chars[x];
          if (c) addMoodlet(c, { id: 'coldwar', text: `和${ctx.name(x === a ? b : a)}冷戰中`, emo: 'grumpy', v: -0.15, hours: 24, src: x === a ? b : a }, ctx.now);
        }
        ctx.journal({ t: ctx.now, who: [a, b], text: `${ctx.name(a)}和${ctx.name(b)}冷戰中，見面都把頭撇開。`, sfx: '哼。', star: true });
      } else if (r.fight.cold && d >= 4) {
        r.aff = pct(r.aff + 0.05);
      }
    }
    // cut ties always have a way back
    if (s === 'cut' && ctx.now - (r.since ?? ctx.now) >= 3 * DAY) {
      const mediators = ids.filter((x) => x !== a && x !== b && doc.chars[x] && (doc.chars[x].pers.traits.includes('peacemaker') || doc.chars[x].pers.dims.empathy > 0.7));
      const ca = doc.chars[a], cb = doc.chars[b];
      const soft = ((ca?.pers.dims.empathy ?? 0.5) + (cb?.pers.dims.empathy ?? 0.5)) / 2;
      if (rand() < 0.15 + soft * 0.2 + (mediators.length ? 0.2 : 0)) makeUp(ctx, a, b, mediators.length ? pick(mediators, rand) : undefined);
    }
    evaluate(ctx, a, b);
  }
  // rumours fade after a few days
  if (doc.rumors) doc.rumors = doc.rumors.filter((x) => ctx.now - x.t < 4 * DAY);
  // couples get talked about
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const r = doc.rels[relKey(ids[i], ids[j])];
    if (r && (stateOf(r) === 'crush' || stateOf(r) === 'dating')) {
      const gossip = ids.find((x) => x !== ids[i] && x !== ids[j] && doc.chars[x]?.pers.traits.includes('gossip')) ?? (rand() < 0.4 ? ids.find((x) => x !== ids[i] && x !== ids[j]) : undefined);
      if (gossip) rumor(ctx, 'couple', [ids[i], ids[j]], `聽說${ctx.name(ids[i])}和${ctx.name(ids[j])}${stateOf(r) === 'dating' ? '在交往' : '之間有點什麼'}`, [gossip]);
    }
  }
  recomputeCircles(ctx, ids);
  // circles meet up
  for (const c of doc.circles ?? []) {
    if ((doc.plans ?? []).some((p) => p.circle === c.id && p.status === 'set')) continue;
    if (rand() < 0.45) {
      const host = pick(c.members, rand);
      invite(ctx, host, c.members.filter((m) => m !== host), c);
    }
  }
  if (doc.plans) doc.plans = doc.plans.filter((p) => p.status === 'set' || ctx.now - p.at < 3 * DAY);
}

/** Plans whose time has come (and not more than 3 hours late). */
export function duePlans(doc: LifeDoc, now: number): Plan[] {
  return (doc.plans ?? []).filter((p) => p.status === 'set' && now >= p.at);
}

// ------------------------------------------------------------ player decisions

export function resolveRel(ctx: SocialCtx, p: Proposal, choice: 'accept' | 'decline' | 'never') {
  const a = p.char, b = p.other!;
  const r = relOf(ctx.doc, a, b);
  const A = ctx.name(a), B = ctx.name(b);
  const ca = ctx.doc.chars[a], cb = ctx.doc.chars[b];
  if (!ca || !cb || !p.act) return;
  if (choice === 'never') { (r.asked ??= {})[p.act] = -1; }
  const both = (fn: (c: CharLife, self: string, other: string) => void) => { fn(ca, a, b); fn(cb, b, a); };
  if (choice !== 'accept') {
    switch (p.act) {
      case 'confess':
        addMoodlet(ca, { id: 'unsaid', text: '話到嘴邊又吞了回去', emo: 'embarrassed', v: -0.05, hours: 3 }, ctx.now);
        ctx.journal({ t: ctx.now, who: [a, b], text: `${A}走到${B}面前，張了張嘴，最後只說了句「今天天氣真好」。`, sfx: '……啊哈哈' });
        break;
      case 'propose':
        ctx.journal({ t: ctx.now, who: [a], text: `${A}把戒指盒收回口袋，決定再等等。`, sfx: '喀噠' });
        break;
      case 'wed':
        ctx.journal({ t: ctx.now, who: [a, b], text: `${A}和${B}決定婚禮再晚一點辦。` });
        break;
      case 'breakup': case 'divorce': case 'cut':
        r.fight = undefined;
        r.aff = Math.max(r.aff + 0.2, -0.1);
        r.conflict = Math.max(0, (r.conflict ?? 0) - 0.3);
        both((c, self, other) => {
          c.moodlets = c.moodlets.filter((m) => m.id !== 'argue' && m.id !== 'coldwar');
          addMoodlet(c, { id: 'mediated', text: `和${ctx.name(other)}談開了`, emo: 'content', v: 0.1, hours: 6 }, ctx.now);
          void self;
        });
        ctx.journal({ t: ctx.now, who: [a, b], text: `在你的勸說下，${A}和${B}坐下來好好談了一次。`, sfx: '嗯……好吧', star: true });
        break;
    }
    return;
  }
  const ra = get(r.romance, a), rb = get(r.romance, b);
  const ch = chemistry(ca, cb, r).v;
  switch (p.act) {
    case 'confess': {
      const yes = rb >= 0.42 || (rb >= 0.3 && ch > 0.25 && ctx.rand() < 0.6);
      if (yes) {
        to(ctx, r, a, b, 'dating', 'confessed', `${A}向${B}告白了！${B}紅著臉點了點頭。兩個人開始交往了。`, { star: true, sfx: '噗通噗通——' });
        r.nick ??= {};
        r.nick[a] ??= coinNick(B, 'lover', ctx.rand);
        both((c, _s, o) => {
          addMoodlet(c, { id: 'love', text: `和${ctx.name(o)}在一起了`, emo: 'excited', v: 0.45, hours: 24, src: o }, ctx.now);
          remember(c, { t: ctx.now, kind: 'confess', text: `和${ctx.name(o)}開始交往`, with: [o], emo: 'excited', importance: 1, pinned: true });
          c.secrets = c.secrets?.filter((s) => s.about !== o);
        });
        rumor(ctx, 'couple', [a, b], `聽說${A}和${B}在交往`, []);
        jealousy(ctx, a, b);
        ctx.scene?.('confess_yes', a, b);
      } else {
        add(r, 'romance', a, -0.2);
        addMoodlet(ca, { id: 'rejected', text: `被${B}婉拒了`, emo: 'sad', v: -0.35, hours: 18, src: b }, ctx.now);
        remember(ca, { t: ctx.now, kind: 'rejected', text: `向${B}告白，被溫柔地拒絕了`, with: [b], emo: 'sad', importance: 0.85 });
        addMoodlet(cb, { id: 'awkward', text: `不知道怎麼面對${A}`, emo: 'embarrassed', v: -0.1, hours: 8, src: a }, ctx.now);
        if (stateOf(r) === 'crush') to(ctx, r, a, b, 'friend', 'rejected');
        ctx.journal({ t: ctx.now, who: [a, b], text: `${A}向${B}告白了……${B}低著頭說：「我們還是當好朋友吧。」`, sfx: '啪嚓', star: true });
        ctx.scene?.('confess_no', a, b);
      }
      break;
    }
    case 'propose':
      if (r.aff >= 0.6 && rb >= 0.5) {
        to(ctx, r, a, b, 'engaged', 'proposed', `${A}單膝跪下拿出戒指——${B}哭著說了「好」！`, { star: true, sfx: '喀噠……噗通！' });
        both((c, _s, o) => remember(c, { t: ctx.now, kind: 'engaged', text: `和${ctx.name(o)}訂婚了`, with: [o], emo: 'excited', importance: 1, pinned: true }));
        ctx.scene?.('propose_yes', a, b);
      } else {
        r.aff = pct(r.aff - 0.03);
        ctx.journal({ t: ctx.now, who: [a, b], text: `${A}向${B}求婚，${B}說：「再給我一點時間好嗎？」`, sfx: '欸……', star: true });
        ctx.scene?.('propose_wait', a, b);
      }
      break;
    case 'wed':
      to(ctx, r, a, b, 'married', 'wedding', `${A}和${B}在海邊辦了一場小小的婚禮，大家都來祝福了！`, { star: true, sfx: '叮咚——叮咚——' });
      both((c, _s, o) => {
        addMoodlet(c, { id: 'wedding', text: `和${ctx.name(o)}結婚了`, emo: 'excited', v: 0.5, hours: 48, src: o }, ctx.now);
        remember(c, { t: ctx.now, kind: 'wedding', text: `和${ctx.name(o)}的婚禮`, with: [o], emo: 'excited', importance: 1, pinned: true });
      });
      for (const [id, c] of Object.entries(ctx.doc.chars)) if (id !== a && id !== b) addMoodlet(c, { id: 'guest', text: `參加了${A}和${B}的婚禮`, emo: 'happy', v: 0.15, hours: 12 }, ctx.now);
      ctx.scene?.('wedding', a, b);
      break;
    case 'breakup':
    case 'divorce':
      to(ctx, r, a, b, p.act === 'breakup' ? 'ex' : 'divorced', p.act, p.act === 'breakup' ? `${A}和${B}分手了。兩個人都哭了一整晚。` : `${A}和${B}決定分開生活。`, { star: true, sfx: '啪嚓' });
      r.fight = undefined;
      r.romance = { [a]: Math.min(ra, 0.25), [b]: Math.min(rb, 0.25) };
      if (r.nick) { delete r.nick[a]; delete r.nick[b]; }
      both((c, _s, o) => {
        addMoodlet(c, { id: 'heartbreak', text: `和${ctx.name(o)}分開了`, emo: 'sad', v: -0.4, hours: 48, src: o }, ctx.now);
        remember(c, { t: ctx.now, kind: p.act!, text: `和${ctx.name(o)}分開`, with: [o], emo: 'sad', importance: 0.9 });
      });
      rumor(ctx, 'breakup', [a, b], `聽說${A}和${B}分手了`, []);
      ctx.scene?.('breakup', a, b);
      break;
    case 'cut':
      to(ctx, r, a, b, 'cut', 'cut', isFamily(r) ? `${A}和${B}鬧翻了，誰都不肯先低頭。` : `${A}和${B}絕交了。`, { star: true, sfx: '砰！' });
      r.fight = undefined;
      if (r.nick) { delete r.nick[a]; delete r.nick[b]; }
      both((c, _s, o) => {
        addMoodlet(c, { id: 'cut', text: `和${ctx.name(o)}絕交了`, emo: 'grumpy', v: -0.3, hours: 36, src: o }, ctx.now);
        remember(c, { t: ctx.now, kind: 'cut', text: `和${ctx.name(o)}絕交`, with: [o], emo: 'grumpy', importance: 0.9 });
      });
      ctx.scene?.('cut', a, b);
      break;
  }
}

/** A new couple: anyone sweet on either of them feels it. */
function jealousy(ctx: SocialCtx, a: string, b: string) {
  for (const [x, c] of Object.entries(ctx.doc.chars)) {
    if (x === a || x === b) continue;
    for (const [lover, other] of [[a, b], [b, a]]) {
      const r = ctx.doc.rels[relKey(x, lover)];
      if (!r || get(r.romance, x) < 0.4) continue;
      addMoodlet(c, { id: 'jealous', text: `${ctx.name(lover)}和${ctx.name(other)}在一起了`, emo: 'sad', v: -0.25, hours: 24, src: lover }, ctx.now);
      ctx.journal({ t: ctx.now, who: [x, lover], text: `${ctx.name(x)}看著${ctx.name(lover)}和${ctx.name(other)}，心裡酸酸的。`, sfx: '……', star: true });
      if (c.pers.traits.includes('jealous')) {
        const ro = relOf(ctx.doc, x, other);
        ro.conflict = clamp((ro.conflict ?? 0) + 0.25);
        ro.aff = pct(ro.aff - 0.1);
      }
    }
  }
}

/**
 * Someone saw their sweetheart having a lovely time with somebody else.
 * Jealous or clingy characters take it to heart (at most once a day per pair);
 * returns who got jealous so the live sim can show it.
 */
export function witnessJealousy(ctx: SocialCtx, a: string, b: string, seen: string[]): string[] {
  const hurt: string[] = [];
  for (const x of seen) {
    const c = ctx.doc.chars[x];
    if (!c || x === a || x === b) continue;
    const touchy = c.pers.traits.includes('jealous') || c.pers.traits.includes('possessive') || c.pers.dims.clingy > 0.7;
    if (!touchy) continue;
    for (const [lover, other] of [[a, b], [b, a]]) {
      const r = ctx.doc.rels[relKey(x, lover)];
      if (!r || !ROMANTIC.includes(stateOf(r))) continue;
      const ro = ctx.doc.rels[relKey(lover, other)];
      if (ro && (isFamily(ro) || ROMANTIC.includes(stateOf(ro)))) continue; // family isn't a threat; an existing couple is another story
      if (c.moodlets.some((m) => m.id === 'jealous' && m.src === lover)) continue;
      addMoodlet(c, { id: 'jealous', text: `看到${ctx.name(lover)}和${ctx.name(other)}很要好`, emo: 'grumpy', v: -0.2, hours: 24, src: lover }, ctx.now);
      r.conflict = clamp((r.conflict ?? 0) + 0.12);
      const rx = relOf(ctx.doc, x, other);
      rx.aff = pct(rx.aff - 0.06);
      rx.conflict = clamp((rx.conflict ?? 0) + 0.1);
      remember(c, { t: ctx.now, kind: 'jealous', text: `看到${ctx.name(lover)}和${ctx.name(other)}很要好，心裡酸酸的`, with: [lover, other], emo: 'grumpy', importance: 0.55 });
      ctx.journal({ t: ctx.now, who: [x, lover, other], text: `${ctx.name(x)}遠遠看著${ctx.name(lover)}和${ctx.name(other)}有說有笑，嘴巴嘟得老高。`, sfx: '哼……', star: true });
      hurt.push(x);
    }
  }
  return hurt;
}

/** Two who don't want to see each other right now (cut ties, or a cold war). */
export function avoids(doc: LifeDoc, a: string, b: string) {
  const r = doc.rels[relKey(a, b)];
  return !!r && (stateOf(r) === 'cut' || !!r.fight?.cold);
}

/** For speech bubbles: how `by` calls `of` (nickname or name). */
export function nameFor(ctx: Pick<SocialCtx, 'doc' | 'name'>, by: string, of: string) {
  const r = ctx.doc.rels[relKey(by, of)];
  return r?.nick?.[by] ?? ctx.name(of);
}
