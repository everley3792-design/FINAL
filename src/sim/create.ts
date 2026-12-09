/**
 * Character creation (pure data + logic, no UI).
 *
 *  quiz (6 questions) → sliders + suggested traits + quirk hints
 *  speech style + 稱謂 → generated lines (idle / pet / wake / hello …)
 *  → a CharacterRecord the rest of the game already understands.
 */
import { normLook, type CharacterRecord, type Look } from './character';
import { derivePersonality, normTraits, type Quirks } from './personality';

export const SLIDERS: [string, string, string, string][] = [
  // key, label, low end, high end
  ['lively', '活力', '慢悠悠', '精力旺盛'],
  ['social', '社交', '怕生', '自來熟'],
  ['expr', '表達', '含蓄', '情緒全寫在臉上'],
  ['pace', '步調', '慢條斯理', '急驚風'],
  ['indep', '獨立', '愛撒嬌', '自己來'],
  ['friendly', '友善', '有點刺', '溫暖'],
];

export interface QuizAnswer { label: string; sl?: Record<string, number>; traits?: string[]; quirks?: Partial<Quirks> }
export interface QuizQ { q: string; a: QuizAnswer[] }

export const QUIZ: QuizQ[] = [
  { q: '假日早上醒來，牠最想做什麼？', a: [
    { label: '衝出門曬太陽', sl: { lively: 22 }, traits: ['earlybird', 'outdoorsy'] },
    { label: '翻個身，再睡一下', sl: { lively: -22, pace: -10 }, traits: ['sleepy'] },
    { label: '泡杯茶，慢慢醒', sl: { pace: -18 }, traits: ['healthy'] },
    { label: '去敲朋友的門', sl: { social: 22 }, traits: ['chatty'] },
  ] },
  { q: '有新鄰居搬來的時候……', a: [
    { label: '第一個衝去打招呼', sl: { social: 24, friendly: 8 }, quirks: { greet: 'hop' } },
    { label: '躲在窗簾後偷看', sl: { social: -24 }, traits: ['shy'], quirks: { greet: 'nod' } },
    { label: '烤一盤點心送過去', sl: { friendly: 22 }, traits: ['caring'] },
    { label: '等對方自己來找', sl: { indep: 20, social: -8 }, traits: ['aloof'] },
  ] },
  { q: '開心的時候，牠會……', a: [
    { label: '整隻跳起來', sl: { expr: 24, lively: 8 }, quirks: { walk: 'bouncy' } },
    { label: '嘴角偷偷上揚，但不承認', sl: { expr: -20 }, traits: ['tsundere'] },
    { label: '哼起歌來', sl: { expr: 10 }, traits: ['sunny'] },
    { label: '拉著大家一起轉圈', sl: { expr: 14, social: 10 }, traits: ['jester'] },
  ] },
  { q: '走路的樣子比較像……', a: [
    { label: '蹦蹦跳跳', sl: { pace: 16, lively: 8 }, quirks: { walk: 'bouncy' } },
    { label: '慢慢悠悠，邊走邊看', sl: { pace: -22 }, traits: ['curious'], quirks: { walk: 'steady' } },
    { label: '踮著腳小碎步', sl: { pace: 6 }, quirks: { walk: 'prance' } },
    { label: '拖著腳，懶懶的', sl: { lively: -14 }, traits: ['couch'], quirks: { walk: 'shuffle' } },
  ] },
  { q: '遇到困難時……', a: [
    { label: '自己想辦法', sl: { indep: 24 }, traits: ['loner'] },
    { label: '馬上找人幫忙', sl: { indep: -22, social: 6 }, traits: ['clingy'] },
    { label: '先睡一覺再說', sl: { lively: -8, pace: -8 }, traits: ['procrastinator'] },
    { label: '氣呼呼地硬上', sl: { pace: 18, friendly: -10 }, traits: ['hasty'] },
  ] },
  { q: '牠最珍惜的是……', a: [
    { label: '身邊的朋友', sl: { friendly: 16, social: 8 }, traits: ['peacemaker'] },
    { label: '自己的小天地', sl: { indep: 12 }, traits: ['homebody'] },
    { label: '好吃的東西', sl: { lively: 4 }, traits: ['foodie'] },
    { label: '天上的星星和遠方', sl: { expr: 6 }, traits: ['dreamer', 'stargazer'] },
  ] },
];

/** Answers (one index per question) → sliders, traits and quirk hints. */
export function profileFromQuiz(answers: number[]) {
  const sl: Record<string, number> = { lively: 50, social: 50, expr: 50, pace: 50, indep: 50, friendly: 60 };
  const traits: string[] = [];
  const quirks: Partial<Quirks> = {};
  answers.forEach((ai, qi) => {
    const a = QUIZ[qi]?.a[ai];
    if (!a) return;
    for (const [k, v] of Object.entries(a.sl ?? {})) sl[k] = Math.max(5, Math.min(95, sl[k] + v));
    traits.push(...(a.traits ?? []));
    Object.assign(quirks, a.quirks);
  });
  return { sliders: sl, traits: normTraits(traits), quirks };
}

// ------------------------------------------------------------ speech

export type SpeechStyle = 'sweet' | 'lively' | 'cool' | 'polite' | 'sleepy' | 'tsun';
export const SPEECH: [SpeechStyle, string, string][] = [
  ['sweet', '軟萌', '說話軟軟的，句尾會拖長音～'],
  ['lively', '元氣', '有精神、愛用驚嘆號！'],
  ['cool', '酷酷', '話少、簡短，但很可靠。'],
  ['polite', '有禮', '客客氣氣，會說請和謝謝。'],
  ['sleepy', '睏睏', '說話慢、常打哈欠……'],
  ['tsun', '傲嬌', '嘴硬心軟，才、才不是在關心你。'],
];

const LINES: Record<SpeechStyle, Record<string, string[]>> = {
  sweet: {
    hello: ['{you}～我來了喔，以後請多多照顧～', '嗨嗨{you}，這裡就是我們的家嗎？好可愛～'],
    idle: ['今天的風好舒服喔～', '{you}，等一下陪我散步好不好～', '想吃甜甜的東西……'],
    pet: ['嘿嘿～再摸一下下嘛～', '{you}的手好暖喔～'], wake: ['唔……{you}早安～'],
  },
  lively: {
    hello: ['{you}！我是{name}！今天開始住這裡囉！', '哇——好大的島！{you}，我們去探險吧！'],
    idle: ['來比賽誰先跑到海邊！', '今天也要元氣滿滿！', '{you}！你看你看！'],
    pet: ['哈哈好癢！再來！', '耶！最喜歡{you}了！'], wake: ['起床了起床了！{you}早！'],
  },
  cool: {
    hello: ['……我是{name}。{you}，多指教。', '嗯。這裡還不錯。'],
    idle: ['……', '風向變了。', '{you}，別離太遠。'],
    pet: ['……嗯。可以繼續。', '別、別一直摸。'], wake: ['……早。'],
  },
  polite: {
    hello: ['初次見面，我是{name}，請{you}多多指教。', '謝謝{you}準備的家，我會好好珍惜的。'],
    idle: ['今天天氣真好呢。', '{you}要不要喝杯茶？', '我把這裡整理一下吧。'],
    pet: ['謝、謝謝{you}……有點害羞呢。', '這樣很舒服，謝謝。'], wake: ['{you}早安，昨晚睡得好嗎？'],
  },
  sleepy: {
    hello: ['呼啊……我是{name}……{you}好……', '這裡……看起來很好睡……'],
    idle: ['好睏喔……', '{you}……借我靠一下……', '雲在打呼……'],
    pet: ['唔……好舒服……要睡著了……', '就這樣……不要停……'], wake: ['……再五分鐘……'],
  },
  tsun: {
    hello: ['哼，我是{name}。才不是特地來找{you}的。', '這、這個家……還算可以啦。'],
    idle: ['才沒有在等{you}呢。', '哼。', '如果{you}很閒的話……陪我一下也不是不行。'],
    pet: ['誰、誰准你摸的……不過……可以啦。', '哼，只有今天喔。'], wake: ['幹嘛啦……我早就醒了。'],
  },
};

export function linesFor(style: SpeechStyle, callMe: string, name: string): Record<string, string[]> {
  const you = callMe.trim() || '你';
  const fill = (t: string) => t.split('{you}').join(you).split('{name}').join(name);
  const src = LINES[style] ?? LINES.sweet;
  return Object.fromEntries(Object.entries(src).map(([k, v]) => [k, v.map(fill)]));
}

// ------------------------------------------------------------ record

export interface Draft {
  name: string;
  sub: string;
  look: Look;
  sliders: Record<string, number>;
  traits: string[];
  quirks: Partial<Quirks>;
  locked: string[];
  speech: SpeechStyle;
  callMe: string;
  likes: string[];
  dislikes: string[];
  bio: string;
}

export const newDraft = (): Draft => ({
  name: '', sub: '', look: normLook({ body: '#F4E8D7', accent: '#C9A9A1', acc: 'ribbon', tail: 'curl' }),
  sliders: { lively: 50, social: 50, expr: 50, pace: 50, indep: 50, friendly: 60 }, traits: [], quirks: {}, locked: [],
  speech: 'sweet', callMe: '', likes: [], dislikes: [], bio: '',
});

export function recordFromDraft(d: Draft, now = Date.now(), rand = Math.random): CharacterRecord {
  const id = 'oc_' + now.toString(36) + Math.floor(rand() * 1e6).toString(36);
  const name = d.name.trim().slice(0, 16) || '小夥伴';
  return {
    id, name, sub: d.sub.trim().slice(0, 24), kind: 'custom', look: normLook(d.look), scale: 1, onIsland: true, createdAt: now,
    persona: {
      bio: d.bio.slice(0, 400), species: '貓咪', likes: d.likes.slice(0, 10), dislikes: d.dislikes.slice(0, 10),
      sliders: { ...d.sliders }, traits: normTraits(d.traits),
      extra: { quirks: { ...d.quirks }, locked: d.locked.filter((t) => d.traits.includes(t)), speech: d.speech, callMe: d.callMe.trim().slice(0, 12) },
    },
    lines: linesFor(d.speech, d.callMe, name),
  };
}

/** Personality preview for the creator (same derivation the sim uses). */
export function previewPersonality(d: Draft) {
  const p = derivePersonality('preview', d.sliders, d.traits);
  Object.assign(p.quirks, d.quirks);
  return p;
}
