/**
 * Mailbox (V4). Letters arrive in the morning: notes the characters write to
 * you about their days, thank-you letters after a gift, a letter on your
 * return after a long time away, anniversaries, a town letter when the
 * season turns or a festival is near, fan mail when someone made something
 * lovely, and now and then a bottle washed up with no sender at all.
 *
 * Every letter is written from something that really happened (a memory, a
 * goal, a wish, a work, a gift), in the writer's own voice — the speech style
 * chosen in the creator, or one read from the personality for the demo cats.
 * Attachments are claimed once (the receipt is the letter); a reply is one of
 * a few choices and leaves the writer a little happier and a memory of it.
 *
 * All the randomness here runs on hashed streams so the rest of the sim's
 * luck is never shifted.
 */
import { hash01 } from '../core/clock';
import type { CharacterRecord } from './character';
import type { SpeechStyle } from './create';
import { addMoodlet, remember, type CharLife, type LifeDoc } from './life';
import { hashStr } from './personality';
import { CROPS, ITEM } from './items';
import { GOAL, mindOf } from './mind';
import { GOOD } from '../econ/goods';
import { DECO_BY } from '../world/decor';
import { worksOf, WORK_ZH, type Work } from './works';

export type LetterKind = 'note' | 'thanks' | 'away' | 'anniv' | 'season' | 'invite' | 'fan' | 'bottle' | 'library';
export const LETTER_ZH: Record<LetterKind, string> = { note: '近況', thanks: '謝卡', away: '留言', anniv: '紀念日', season: '小鎮來信', invite: '邀請函', fan: '粉絲信', bottle: '瓶中信', library: '圖書館來信' };

export interface Letter {
  id: string;
  t: number;
  kind: LetterKind;
  /** a character id, or '' for the town / unknown */
  from: string;
  fromName: string;
  title: string;
  body: string[];
  sign: string;
  stamp: string;
  /** paper tint */
  paper: string;
  gift?: { coins?: number; items?: Record<string, number> };
  claimed?: boolean;
  read?: boolean;
  replies?: string[];
  replied?: number;
}

export interface Pending { kind: 'thanks'; from: string; item: string; love: number; t: number }
export interface MailState { box: Letter[]; n: number; day: number; pending: Pending[]; seen: Record<string, number> }
export const mailOf = (doc: LifeDoc): MailState => {
  const m = (doc.mail ??= { box: [], n: 0, day: -1, pending: [], seen: {} });
  m.box ??= []; m.pending ??= []; m.seen ??= {};
  return m;
};
export const MAX_LETTERS = 80;
export const unread = (doc: LifeDoc) => mailOf(doc).box.filter((l) => !l.read).length;

// ------------------------------------------------------------------ voice

export interface Voice { style: SpeechStyle; you: string }

/** The writer's speech style: chosen in the creator, or read from who they are. */
export function voiceOf(rec: CharacterRecord, c: CharLife): Voice {
  const ex = rec.persona.extra as { speech?: SpeechStyle; callMe?: string };
  const d = c.pers.dims, t = c.pers.traits;
  const style: SpeechStyle = ex?.speech ?? (t.includes('tsundere') ? 'tsun' : t.includes('sleepy') ? 'sleepy' : t.includes('aloof') || (d.expressive < 0.3 && d.independent > 0.6) ? 'cool'
    : d.outgoing > 0.65 && d.impulsive > 0.5 ? 'lively' : t.includes('dreamer') || d.romantic > 0.7 ? 'sweet' : t.includes('gentle') || (d.meticulous > 0.6 && d.empathy > 0.55) ? 'polite' : 'sweet');
  // no 稱謂 chosen: the plain pronoun, and the polite one for a polite writer
  const you = (typeof ex?.callMe === 'string' && ex.callMe.trim()) || (style === 'polite' ? '您' : '你');
  return { style, you };
}

// every line reads right with a 稱謂 (主人、小美) or with the plain 你／您
const OPEN: Record<SpeechStyle, string[]> = {
  sweet: ['親愛的{you}～', '{you}～在看信嗎～', '寫給最喜歡的{you}～'],
  lively: ['嘿！是我！', '{you}！聽我說聽我說！', '哈囉哈囉{you}！'],
  cool: ['{you}：', '給{you}。', '……是我。'],
  polite: ['{you}好：', '{you}近來可好？', '寫信給{you}：'],
  sleepy: ['{you}……', '呼啊……{you}……', '{you}，早安……還是晚安……'],
  tsun: ['{you}：', '喂，{you}。', '給、給{you}的……'],
};
const CLOSE: Record<SpeechStyle, string[]> = {
  sweet: ['今天也要好好吃飯喔～', '想{you}了～早點回來嘛～', '抱一個～'],
  lively: ['下次一起去玩！一定喔！', '就這樣！掰掰！', '明天也要很有精神！'],
  cool: ['就這樣。', '別太累。', '……保重。'],
  polite: ['祝{you}一切順心。', '天氣變化大，請多保重。', '期待下次見面。'],
  sleepy: ['寫著寫著好睏……先睡了……', 'zzz……', '那個……晚安……'],
  tsun: ['才不是特地寫給{you}的。哼。', '看完就丟掉也沒關係……不准丟。', '……就這樣啦。'],
};
const SIGN: Record<SpeechStyle, string> = { sweet: '愛{you}的 {name}', lively: '超有精神的 {name}！', cool: '{name}', polite: '{name} 敬上', sleepy: '睏睏的 {name}', tsun: '才沒有想{you}的 {name}' };
const signOf = (v: Voice, name: string) => fill(SIGN[v.style], v, name);

/** Reply choices per letter kind (the first is always the warmest). */
const REPLIES: Record<LetterKind, string[]> = {
  note: ['謝謝你寫信給我，我也很想你', '聽起來好有趣！再多說一點', '要好好照顧自己喔'],
  thanks: ['你喜歡就好！', '下次再帶別的給你', '不客氣～'],
  away: ['我回來了！', '謝謝你們幫忙顧家', '下次會早點回來'],
  anniv: ['以後也請多多指教', '能遇見你真好', '我們再一起過好多個日子'],
  season: [], invite: [], fan: [], bottle: [], library: [],
};

const fill = (t: string, v: Voice, name: string) => t.split('{you}').join(v.you).split('{name}').join(name);

// ------------------------------------------------------------------ writing

export interface MailCtx {
  doc: LifeDoc;
  today: number;
  now: number;
  date: Date;
  season: string;
  records: CharacterRecord[];
  name: (id: string) => string;
  /** festival tomorrow (name, icon) */
  festTomorrow?: { id: string; name: string; icon: string; desc: string } | null;
}

const PAPER = ['#FFF8EC', '#F3F8FF', '#FFF1F3', '#F2F8EE', '#FBF4FF'];

function letterBase(m: MailState, x: MailCtx, o: Omit<Letter, 'id' | 't'>): Letter {
  const l: Letter = { id: `l${++m.n}`, t: x.now, ...o };
  m.box.push(l);
  // the box keeps unclaimed gifts and the newest letters
  while (m.box.length > MAX_LETTERS) {
    // the oldest read letter with nothing left to claim, then the oldest with nothing to claim, then the oldest
    const done = (b: Letter) => !b.gift || !!b.claimed;
    let i = m.box.findIndex((b) => b.read && done(b));
    if (i < 0) i = m.box.findIndex(done);
    m.box.splice(Math.max(0, i), 1);
  }
  return l;
}

/** What the writer has been up to, from their freshest memorable moment not yet written about. */
function lately(m: MailState, c: CharLife, now: number, name: (id: string) => string): string | null {
  const mem = c.memories.filter((x) => now - x.t < 36 * 3_600_000 && x.importance >= 0.2 && !m.seen['mem:' + x.id]).sort((a, b) => b.importance - a.importance)[0];
  if (!mem) return null;
  m.seen['mem:' + mem.id] = 1;
  const names = mem.with.map(name).filter((n) => n !== '?' && !mem.text.includes(n));
  const what = names.length && !mem.text.startsWith('和') ? `和${names.join('、')}${mem.text.startsWith('一起') ? '' : '一起'}${mem.text}` : mem.text;
  const when = new Date(mem.t).getDate() === new Date(now).getDate() ? '今天一早' : '昨天';
  switch (mem.emo) {
    case 'happy': case 'excited': case 'inspired': return `想到${when}${what}，到現在還會笑出來。`;
    case 'sad': case 'lonely': return `${when}${what}……有一點點難過，不過寫下來就好多了。`;
    case 'grumpy': return `${when}${what}，現在想想好像也沒那麼氣了。`;
    case 'sick': return `${when}${what}，現在已經好一點了，別擔心。`;
    default: return `${when}${what}。`;
  }
}

function goalLine(m: MailState, id: string, c: CharLife, today: number): string | null {
  const g = mindOf(c).goal;
  const def = g && GOAL.get(g.id);
  if (!def) return null;
  // a goal is news once a week, not every letter
  const k = `goal:${id}:${g.id}`;
  if (m.seen[k] !== undefined && today - m.seen[k] < 7) return null;
  m.seen[k] = today;
  return `我最近在努力「${def.name}」${def.icon}，等我做到了，第一個跟{you}說。`;
}

function wishLine(m: MailState, id: string, c: CharLife, today: number): string | null {
  const said = (k: string) => { if (m.seen[k] !== undefined && today - m.seen[k] < 5) return true; m.seen[k] = today; return false; };
  if (c.wish) {
    const nm = GOOD.get(c.wish.item)?.name ?? ITEM.get(c.wish.item)?.name;
    if (nm && !said(`wish:${id}:${c.wish.item}`)) return `對了……我最近一直在想${nm}。只是說說而已啦。`;
  }
  const want = mindOf(c).want;
  if (want) { const d = DECO_BY.get(want.id); if (d && !said(`want:${id}:${want.id}`)) return `我在想，家裡如果放一個${d.name}${d.icon}，會不會更像我們的家？`; }
  return null;
}

/** A note from a character about their days. */
function note(m: MailState, x: MailCtx, rec: CharacterRecord, r: () => number): Letter | null {
  const c = x.doc.chars[rec.id];
  if (!c) return null;
  const v = voiceOf(rec, c);
  const parts = [lately(m, c, x.now, x.name), goalLine(m, rec.id, c, x.today), wishLine(m, rec.id, c, x.today)].filter((p): p is string => !!p).map((p) => fill(p, v, rec.name));
  // nothing new to tell: no letter (a letter is never filler)
  if (!parts.length) return null;
  // two of the three at most, so each letter feels written, not filled in
  const body = parts.length > 2 ? [parts[0], parts[1 + Math.floor(r() * 2)]] : parts;
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  return letterBase(m, x, {
    kind: 'note', from: rec.id, fromName: rec.name, title: `${rec.name}的近況`, stamp: '✉️', paper: PAPER[hashStr(rec.id) % PAPER.length],
    body: [fill(pick(OPEN[v.style]), v, rec.name), ...body, fill(pick(CLOSE[v.style]), v, rec.name)], sign: signOf(v, rec.name), replies: REPLIES.note,
  });
}

function thanks(m: MailState, x: MailCtx, p: Pending, rec: CharacterRecord, r: () => number): Letter | null {
  const c = x.doc.chars[rec.id];
  if (!c) return null;
  const v = voiceOf(rec, c);
  const nm = GOOD.get(p.item)?.name ?? ITEM.get(p.item)?.name ?? '禮物';
  const how = p.love >= 2 ? [`{you}送的${nm}，我真的、真的好喜歡。`, `我把${nm}放在每天都看得到的地方了。`]
    : [`謝謝{you}送我${nm}。`, `${nm}我會好好收著的。`];
  // a loved gift is answered with something small of their own
  const back = p.love >= 2 ? pickBack(x.doc, r) : undefined;
  return letterBase(m, x, {
    kind: 'thanks', from: rec.id, fromName: rec.name, title: `給你的謝卡`, stamp: '💌', paper: '#FFF1F3',
    body: [fill(OPEN[v.style][0], v, rec.name), fill(how[Math.floor(r() * how.length)], v, rec.name), back ? `這是回禮，${ITEM.get(Object.keys(back)[0])?.name ?? '一點小東西'}，是我自己找到的喔。` : fill(CLOSE[v.style][0], v, rec.name)],
    sign: signOf(v, rec.name), gift: back ? { items: back } : undefined, replies: REPLIES.thanks,
  });
}

/** Something the household found and can spare: one of the dex finds (forage / sea). */
function pickBack(doc: LifeDoc, r: () => number): Record<string, number> | undefined {
  const found = Object.keys(doc.stuff?.dex ?? {}).filter((k) => { const i = ITEM.get(k); return i && (i.kind === 'forage' || i.kind === 'sea') && i.rare <= 2; });
  if (!found.length) return { sea_glass: 1 };
  return { [found[Math.floor(r() * found.length)]]: 1 };
}

/** You came back after a long time away: the one who missed you most writes. */
export function awayLetter(doc: LifeDoc, x: MailCtx, hours: number, lines: string[]): Letter | null {
  const m = mailOf(doc);
  if (hours < 8 || !x.records.length) return null;
  let best: CharacterRecord | null = null, bv = -1;
  for (const rec of x.records) {
    const c = doc.chars[rec.id];
    if (!c) continue;
    const v = c.pers.dims.clingy + c.pers.dims.expressive * 0.5 + hash01(hashStr(`${rec.id}|away|${x.today}`)) * 0.4;
    if (v > bv) { bv = v; best = rec; }
  }
  if (!best) return null;
  const c = doc.chars[best.id], v = voiceOf(best, c);
  const long = fill(hours >= 30 ? `{you}走了${Math.round(hours / 24)}天` : `{you}走了${Math.round(hours)}個小時`, v, best.name);
  const said = lines.slice(0, 2).map((l) => l.replace(/。$/, '') + '。');
  return letterBase(m, x, {
    kind: 'away', from: best.id, fromName: best.name, title: '你不在的時候', stamp: '🏠', paper: '#F2F8EE',
    body: [fill(OPEN[v.style][0], v, best.name), `${long}，家裡一切都好。`, ...(said.length ? ['這段時間發生了好多事：', ...said] : ['大家都乖乖的，只是常常往門口看。']), fill(CLOSE[v.style][1], v, best.name)],
    sign: signOf(v, best.name), replies: REPLIES.away,
  });
}

const ANNIV = [7, 30, 100, 365];
function anniv(m: MailState, x: MailCtx, rec: CharacterRecord): Letter | null {
  const born = rec.createdAt;
  if (!born) return null;
  const d = Math.floor((x.now - born) / 86_400_000);
  if (!ANNIV.includes(d) || m.seen[`anniv:${rec.id}:${d}`]) return null;
  const c = x.doc.chars[rec.id];
  if (!c) return null;
  m.seen[`anniv:${rec.id}:${d}`] = x.today;
  const v = voiceOf(rec, c);
  const best = c.memories.filter((y) => y.pinned || y.importance >= 0.5).sort((a, b) => b.importance - a.importance)[0];
  return letterBase(m, x, {
    kind: 'anniv', from: rec.id, fromName: rec.name, title: `來到這裡第 ${d} 天`, stamp: '🎂', paper: '#FBF4FF',
    body: [fill(OPEN[v.style][0], v, rec.name), `今天是我來到島上的第 ${d} 天。`, best ? `我最記得的是${best.text}的那一天。` : '每天都過得好快。', fill(CLOSE[v.style][2], v, rec.name)],
    sign: signOf(v, rec.name), gift: { coins: d >= 100 ? 300 : d >= 30 ? 150 : 60 }, replies: REPLIES.anniv,
  });
}

const SEASON_ZH: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };
const SEASON_TOWN: Record<string, [string, string, string]> = {
  spring: ['花店的老闆娘', '鎮上的櫻花開了，廣場的花圃也換上新的花苗。', '附上一點春天，種在你們的菜園裡吧。'],
  summer: ['咖啡館的店長', '夏天到了，店裡開始賣冰咖啡和檸檬水。', '天氣熱，記得讓大家多喝水。附上一點夏天的收成。'],
  autumn: ['圖書館員', '秋天是讀書的季節，新書都上架了。', '森林裡的楓葉開始變紅，散步的時候別錯過。'],
  winter: ['麵包店老闆', '冬天到了，店裡的熱可可和肉桂捲回來了。', '下雪的日子路滑，出門慢慢走。'],
};
function season(m: MailState, x: MailCtx, r: () => number): Letter | null {
  const key = `season:${x.date.getFullYear()}:${x.season}`;
  if (m.seen[key]) return null;
  m.seen[key] = x.today;
  const [who, a, b] = SEASON_TOWN[x.season] ?? SEASON_TOWN.spring;
  const crops = CROPS.filter((c) => c.seasons.includes(x.season) && ITEM.has(c.id));
  const crop = crops.length ? crops[Math.floor(r() * crops.length)].id : undefined;
  return letterBase(m, x, {
    kind: 'season', from: '', fromName: who, title: `${SEASON_ZH[x.season] ?? '新的季節'}來了`, stamp: x.season === 'winter' ? '❄️' : x.season === 'autumn' ? '🍁' : x.season === 'summer' ? '🌻' : '🌸', paper: '#F3F8FF',
    body: ['島上的大家好：', a, b], sign: `小鎮・${who}`, gift: crop ? { items: { [crop]: 2 } } : { coins: 80 },
  });
}

function invite(m: MailState, x: MailCtx): Letter | null {
  const f = x.festTomorrow;
  if (!f) return null;
  const key = `invite:${x.date.getFullYear()}:${f.id}`;
  if (m.seen[key]) return null;
  m.seen[key] = x.today;
  return letterBase(m, x, {
    kind: 'invite', from: '', fromName: '鎮長', title: `${f.name}邀請函`, stamp: f.icon, paper: '#FFF8EC',
    body: ['敬邀島上的各位：', `明天就是${f.name}${f.icon}。${f.desc}`, '傍晚廣場有聚會，歡迎全家一起來。'], sign: '小鎮鎮長 敬上', gift: { coins: 50 },
  });
}

const FANS = ['住在街角的老奶奶', '咖啡館的常客', '路過的旅人', '圖書館的小讀者', '花店的老闆娘'];
function fan(m: MailState, x: MailCtx, w: Work, r: () => number): Letter | null {
  const key = `fan:${w.id}`;
  if (m.seen[key]) return null;
  m.seen[key] = x.today;
  const who = FANS[Math.floor(r() * FANS.length)];
  const by = x.name(w.by);
  const what = w.kind === 'paint' ? `那幅〈${w.title}〉` : w.kind === 'song' ? `那首〈${w.title}〉` : `那首詩〈${w.title}〉`;
  const how = w.kind === 'paint' ? '看了好久都捨不得走開' : w.kind === 'song' ? '從窗外聽到，忍不住跟著哼' : '抄在筆記本裡，讀了好幾遍';
  return letterBase(m, x, {
    kind: 'fan', from: '', fromName: who, title: `寫給${by}`, stamp: '⭐', paper: '#FFF8EC',
    body: [`${by}你好：`, `${by}的${what}，我${how}。`, `一點點心意，請收下，希望能看到你更多的${WORK_ZH[w.kind]}。`], sign: `一位${who}`, gift: { coins: 20 + w.q * 15 },
  });
}

/** The librarian, the morning after a work first goes up on the wall (once per work). */
function library(m: MailState, x: MailCtx, w: Work, r: () => number): Letter | null {
  const key = `lib:${w.id}`;
  if (m.seen[key]) return null;
  m.seen[key] = x.today;
  const by = x.name(w.by);
  const what = w.kind === 'paint' ? '畫' : w.kind === 'song' ? '曲子' : '詩';
  const seen = w.kind === 'paint'
    ? ['今天有兩個小朋友在畫前面站了好久，還在討論畫裡藏了什麼。', '來借書的老先生戴上眼鏡，在畫前面看了一整個下午。', '有位客人問我能不能把它印成明信片——我說要先問問畫的人。']
    : w.kind === 'song'
      ? ['我把譜放在借書櫃台旁邊，今天有人照著譜哼了起來。', '繪本角的小朋友聽我哼了一遍，就跟著唱了整個下午。', '常來的小學生把譜抄了一份，說要帶回去彈給奶奶聽。']
      : ['今天有位客人把它抄進筆記本裡，臨走前又回來讀了一次。', '常來自習的學生說，讀了這首詩，今天的作業好像沒那麼難了。', '我把它貼在還書箱上面，好幾個人還書時都停下來讀。'];
  return letterBase(m, x, {
    kind: 'library', from: '', fromName: '圖書館館員', title: `〈${w.title}〉掛上作品牆了`, stamp: '📚', paper: '#F4F1E6',
    body: ['島上的各位好：', `謝謝你們把${by}的${what}〈${w.title}〉借給圖書館，已經掛在入口旁的作品牆上了。`, seen[Math.floor(r() * seen.length)], '想帶回家的時候，隨時說一聲就好。'],
    sign: '小鎮圖書館 館員',
  });
}

const BOTTLE = [
  ['如果你撿到這封信，', '那今天一定是個好日子。', '願你的海永遠是晴天。'],
  ['我在很遠很遠的島上，', '這裡的星星和你那裡的，是同一片嗎？', '——一個也在看星星的人'],
  ['今天寫下三個願望，', '放進瓶子裡，交給海。', '第三個，送給撿到的你。'],
  ['不知道這封信會漂多久，', '也不知道會被誰打開。', '但願打開它的你，今天也被溫柔對待。'],
];
function bottle(m: MailState, x: MailCtx, r: () => number): Letter {
  const b = BOTTLE[Math.floor(r() * BOTTLE.length)];
  return letterBase(m, x, {
    kind: 'bottle', from: '', fromName: '不知道是誰', title: '海邊撿到的瓶中信', stamp: '🍾', paper: '#EEF6F8',
    body: b, sign: '', gift: { items: { sea_glass: 1 } },
  });
}

/**
 * The morning post (once a day). Thank-you letters for yesterday's gifts come
 * first; then at most one or two of the rest, so the box is a pleasure, not a chore.
 */
export function mailDaily(x: MailCtx): Letter[] {
  const m = mailOf(x.doc);
  if (m.day >= x.today) return [];
  m.day = x.today;
  let k = 0;
  const r = () => hash01(hashStr(`mail|${x.today}|${k++}`));
  const out: Letter[] = [];
  const recs = x.records.filter((rec) => x.doc.chars[rec.id]);
  for (const p of m.pending.splice(0)) {
    const rec = recs.find((y) => y.id === p.from);
    const l = rec && thanks(m, x, p, rec, r);
    if (l) out.push(l);
  }
  for (const rec of recs) { const l = anniv(m, x, rec); if (l) out.push(l); }
  const s = season(m, x, r);
  if (s) out.push(s);
  const inv = invite(m, x);
  if (inv) out.push(inv);
  // fan mail for yesterday's best work: a good one sometimes, a great one often
  const fresh = worksOf(x.doc).list.filter((w) => w.q >= 3 && x.now - w.t < 30 * 3_600_000 && !m.seen[`fan:${w.id}`]);
  const best = fresh.reduce<Work | undefined>((a, w) => (!a || w.q >= a.q ? w : a), undefined);
  if (best && r() < 0.2 + (best.q - 3) * 0.2) { const l = fan(m, x, best, r); if (l) out.push(l); }
  // the librarian writes about what went up on the wall yesterday
  const lent = worksOf(x.doc).list.find((w) => w.lib && x.now - w.lib < 30 * 3_600_000 && !m.seen[`lib:${w.id}`]);
  if (lent) { const l = library(m, x, lent, r); if (l) out.push(l); }
  // a note from someone who has something to say
  if (out.length < 2 && recs.length && r() < 0.42) {
    const w = recs.map((rec) => { const c = x.doc.chars[rec.id]!; return 0.3 + c.pers.dims.expressive * 0.5 + c.pers.dims.clingy * 0.4 + c.pers.dims.romantic * 0.2; });
    let roll = r() * w.reduce((a, b) => a + b, 0);
    const rec = recs.find((_, i) => (roll -= w[i]) <= 0) ?? recs[recs.length - 1];
    const l = note(m, x, rec, r);
    if (l) out.push(l);
  }
  if (out.length === 0 && r() < 0.05) out.push(bottle(m, x, r));
  return out;
}

/** After a gift: a thank-you letter comes with tomorrow's post (liked or loved gifts only). */
export function queueThanks(doc: LifeDoc, from: string, item: string, love: number, t: number) {
  if (love < 1) return;
  const m = mailOf(doc);
  if (m.pending.some((p) => p.from === from)) return;
  m.pending.push({ kind: 'thanks', from, item, love, t });
}

/** Answer a letter: the writer is glad of it and remembers. Returns false if it can't be answered (again). */
export function reply(doc: LifeDoc, id: string, choice: number, now: number, you = '你'): boolean {
  const l = mailOf(doc).box.find((x) => x.id === id);
  if (!l || !l.replies?.length || l.replied !== undefined || choice < 0 || choice >= l.replies.length) return false;
  l.replied = choice;
  l.read = true;
  const c = l.from ? doc.chars[l.from] : undefined;
  if (c) {
    addMoodlet(c, { id: 'reply', text: `收到${you}的回信`, emo: 'happy', v: choice === 0 ? 0.2 : 0.14, hours: 24 }, now);
    remember(c, { t: now, kind: 'letter', text: `收到${you}的回信：「${l.replies[choice]}」`, with: [], emo: 'happy', importance: 0.45 });
  }
  return true;
}
