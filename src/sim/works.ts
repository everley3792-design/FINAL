/**
 * 作品 (V4) — what the characters make of their days. A painting at the
 * easel, a tune at the piano or on the plaza stage, a short poem at the
 * writing desk or in the café. Each work is drawn from the maker's life:
 * what they did and saw lately (memories, the place, the weather, the
 * season), who they were with, how they feel, and who they are (a romantic
 * paints the night, an outgoing one their friends). Skill and care decide how
 * good it is. Works stay in the household's collection; paintings can be hung
 * on the wall like any picture, songs can be played back, poems read.
 *
 * Pure and deterministic: every choice comes from a seed hashed from the
 * maker, the time and the kind, so a work never changes after it is made and
 * the simulation's own random stream is not touched.
 */
import { hash01 } from '../core/clock';
import { hashStr } from './personality';
import type { CharLife, Emotion, LifeDoc } from './life';
import { emotion } from './life';
import type { Dims } from './personality';
import { lv } from '../econ/skills';
import { see, track } from '../econ/tally';
import { DECO_BY, decoOf } from '../world/decor';

export type WorkKind = 'paint' | 'song' | 'poem';
export const WORK_ZH: Record<WorkKind, string> = { paint: '畫', song: '歌', poem: '詩' };
export type Subject = 'sea' | 'stars' | 'flowers' | 'forest' | 'rain' | 'snow' | 'home' | 'friend' | 'town' | 'dream';
export const SUBJECTS: Subject[] = ['sea', 'stars', 'flowers', 'forest', 'rain', 'snow', 'home', 'friend', 'town', 'dream'];
export const SUBJECT_ZH: Record<Subject, string> = { sea: '海', stars: '星空', flowers: '花', forest: '森林', rain: '雨', snow: '雪', home: '家', friend: '朋友', town: '小鎮', dream: '夢' };

export interface Work {
  id: string;
  t: number;
  by: string;
  kind: WorkKind;
  title: string;
  about: Subject;
  /** the friend it is about, if any */
  with?: string;
  /** how they felt making it */
  emo: Emotion;
  /** 1–5 */
  q: number;
  seed: number;
  /** paintings: five colours, sky → ground → accents */
  pal?: string[];
  /** songs: [scale step from the root (99 = rest), beats] */
  notes?: [number, number][];
  root?: number;
  bpm?: number;
  minor?: boolean;
  /** poems */
  lines?: string[];
  fav?: boolean;
  /** hung on the wall (slot) */
  hung?: string;
  /** on show at the town library since then */
  lib?: number;
}

export interface WorksState { list: Work[]; n: number }
export const worksOf = (doc: LifeDoc): WorksState => (doc.works ??= { list: [], n: 0 });
export const MAX_WORKS = 160;

// ------------------------------------------------------------------ the library's wall

/** How many works the board in the library shows (the newest lent). */
export const SHOW_MAX = 3;
/** Works on show at the library, newest first. */
export const onShow = (doc: LifeDoc): Work[] => worksOf(doc).list.filter((w) => w.lib).sort((a, b) => b.lib! - a.lib!);

/**
 * Lend a work to the library's wall (on) or bring it home (off). A painting
 * on the home wall has to come down first; one kept as decoration but not up
 * is handed over. The first showing of each work is counted.
 */
export function lend(doc: LifeDoc, id: string, on: boolean, day: number, now: number): { ok: true } | { ok: false; msg: string } {
  const w = worksOf(doc).list.find((x) => x.id === id);
  if (!w) return { ok: false, msg: '找不到這件作品' };
  if (!on) {
    if (!w.lib) return { ok: false, msg: '這件作品不在圖書館' };
    delete w.lib;
    return { ok: true };
  }
  if (w.lib) return { ok: false, msg: '已經在圖書館展出了' };
  if (w.hung) {
    const st = decoOf(doc);
    if (Object.values(st.set).includes(w.hung)) return { ok: false, msg: '先把畫從家裡的牆上取下來' };
    st.own = st.own.filter((o) => o !== w.hung);
    DECO_BY.delete(w.hung);
    delete w.hung;
  }
  w.lib = now;
  if (see(doc, 'show:' + w.id, now)) track(doc, day, 'show');
  return { ok: true };
}

/** What makes what, and how often a session at it ends in a finished piece. */
export const MAKES: Record<string, { kind: WorkKind; chance: number }> = {
  deco_paint: { kind: 'paint', chance: 0.55 },
  sketch: { kind: 'paint', chance: 0.45 },
  deco_piano: { kind: 'song', chance: 0.35 },
  cf_piano: { kind: 'song', chance: 0.3 },
  pz_stage: { kind: 'song', chance: 0.4 },
  hum: { kind: 'song', chance: 0.08 },
  deco_write: { kind: 'poem', chance: 0.45 },
  cf_write: { kind: 'poem', chance: 0.25 },
};

// ------------------------------------------------------------------ choosing a subject

export interface MakeCtx {
  doc: LifeDoc;
  by: string;
  c: CharLife;
  now: number;
  /** where they are making it */
  place: string;
  season: string;
  weather: string;
  hour: number;
  /** names of the others */
  name: (id: string) => string;
}

const PLACE_SUBJECT: Record<string, Subject> = { beach: 'sea', forest: 'forest', plaza: 'town', street: 'town', cafe: 'town', library: 'dream', home: 'home', out: 'sea' };

/** Weighted subjects from what they lived lately and who they are. */
export function subjects(x: MakeCtx): [Subject, number, string?][] {
  const d = x.c.pers.dims;
  const w = new Map<Subject, number>(SUBJECTS.map((s) => [s, 0.15]));
  const add = (s: Subject, v: number) => w.set(s, (w.get(s) ?? 0) + v);
  // the last three days of memories
  let friend: string | undefined, best = 0;
  for (const m of x.c.memories) {
    if (x.now - m.t > 72 * 3_600_000) continue;
    const v = 0.3 + m.importance;
    if (m.place && PLACE_SUBJECT[m.place]) add(PLACE_SUBJECT[m.place], v);
    if (/星|月|夜/.test(m.text)) add('stars', v);
    if (/花|櫻|向日葵|薰衣草/.test(m.text)) add('flowers', v * 0.8);
    if (/海|浪|貝|魚/.test(m.text)) add('sea', v * 0.8);
    if (/雨/.test(m.text)) add('rain', v * 0.6);
    if (/雪/.test(m.text)) add('snow', v * 0.8);
    for (const o of m.with) if (x.doc.chars[o] && v > best) { best = v; friend = o; }
  }
  if (friend) add('friend', 0.6 + best + d.empathy * 0.4 + d.outgoing * 0.3);
  // what is outside right now
  if (x.weather === 'rain' || x.weather === 'storm') add('rain', 1.2);
  if (x.weather === 'snow') add('snow', 1.6);
  if (x.season === 'spring' || x.season === 'summer') add('flowers', 0.5);
  if (x.hour >= 19 || x.hour < 5) add('stars', 0.6);
  add(PLACE_SUBJECT[x.place] ?? 'home', 0.7);
  // who they are
  add('stars', d.romantic * 0.8);
  add('dream', d.creative * 0.6 + d.romantic * 0.3);
  add('home', (1 - d.adventurous) * 0.4 + d.clingy * 0.3);
  add('forest', d.patient * 0.3);
  add('town', d.outgoing * 0.4);
  if (x.season !== 'winter') w.set('snow', Math.min(w.get('snow')!, x.weather === 'snow' ? 9 : 0.02));
  return [...w].map(([s, v]) => [s, v, s === 'friend' ? friend : undefined] as [Subject, number, string?]).filter(([s, , f]) => s !== 'friend' || f);
}

const pick = <T,>(xs: readonly T[], r: number) => xs[Math.min(xs.length - 1, Math.floor(r * xs.length))];

// ------------------------------------------------------------------ titles

const MOOD_ADJ: Record<string, string[]> = {
  happy: ['閃閃發亮的', '暖暖的', '金色的', '晴朗的'],
  content: ['安靜的', '午後的', '溫柔的', '剛剛好的'],
  excited: ['彩色的', '熱鬧的', '滿滿的', '亮晶晶的'],
  inspired: ['遠方的', '透明的', '會發光的', '第一次看見的'],
  sad: ['有點寂寞的', '濕濕的', '說不出口的', '下午四點的'],
  lonely: ['一個人的', '空空的', '等人的', '很遠很遠的'],
  tired: ['想睡的', '慢吞吞的', '軟綿綿的', '打哈欠的'],
  grumpy: ['不想說話的', '皺眉頭的', '有點吵的', '歪歪的'],
  bored: ['發呆的', '沒什麼事的', '長長的', '重複的'],
};
const adjFor = (e: Emotion) => MOOD_ADJ[e] ?? MOOD_ADJ.content;
const SEASON_ZH: Record<string, string> = { spring: '春天', summer: '夏天', autumn: '秋天', winter: '冬天' };

// nouns carry no 的 of their own, so 〈adjective＋noun〉 and 〈season的noun〉 never stack two
const PAINT_NOUN: Record<Subject, string[]> = {
  sea: ['海平線', '浪花', '潮間帶', '燈塔', '退潮'],
  stars: ['星空', '月亮', '銀河', '流星', '夜空'],
  flowers: ['花圃', '花瓣雨', '向日葵', '一束花', '花田'],
  forest: ['森林小徑', '大樹', '樹影', '蘑菇圈', '林間空地'],
  rain: ['雨天', '雨窗', '水窪', '雨傘', '雨後'],
  snow: ['雪地', '初雪', '雪花', '雪人', '雪夜'],
  home: ['小屋', '窗邊', '餐桌', '屋頂', '窗台'],
  friend: ['肖像', '側臉', '笑臉', '背影', '睡臉'],
  town: ['廣場', '街角', '咖啡館', '石板路', '鐘塔'],
  dream: ['夢', '雲朵城堡', '另一個島', '浮島', '顏色'],
};
const SONG_FORM = ['之歌', '小調', '圓舞曲', '搖籃曲', '進行曲', '短歌', '練習曲'];
const POEM_FORM = ['', '筆記', '小詩', '四行', '隨想'];

function titleFor(kind: WorkKind, about: Subject, e: Emotion, season: string, friendName: string | undefined, r: () => number): string {
  const adj = pick(adjFor(e), r());
  const form = r();
  const sz = SEASON_ZH[season] ?? '';
  // someone they love: named plainly, never buried under adjectives
  if (about === 'friend' && friendName) {
    const f = friendName, n = pick(PAINT_NOUN.friend, r());
    if (kind === 'paint') return form < 0.45 ? `${f}的${n}` : form < 0.75 ? `${sz}的${f}` : `正在${pick(['發呆', '午睡', '看海', '偷笑', '吃點心'], r())}的${f}`;
    if (kind === 'song') return form < 0.6 ? `給${f}的${pick(['歌', '小調', '搖籃曲', '散步曲'], r())}` : `${f}之歌`;
    return form < 0.4 ? `寫給${f}` : form < 0.7 ? `${f}的${n}` : `給${f}的${pick(['小詩', '四行', '信', '詩'], r())}`;
  }
  const noun = pick(PAINT_NOUN[about], r());
  if (kind === 'paint') return form < 0.4 ? `${adj}${noun}` : form < 0.7 ? `${sz}的${noun}` : noun;
  if (kind === 'song') return form < 0.5 ? `${noun}${pick(SONG_FORM, r())}` : `${adj}${noun}`;
  return form < 0.45 ? `${adj}${noun}` : `${noun}${pick(POEM_FORM, r())}`;
}

// ------------------------------------------------------------------ paintings

const SUBJECT_PAL: Record<Subject, string[]> = {
  sea: ['#9ED4E8', '#3E8FB8', '#F2E2B8', '#FFFFFF', '#F6B26B'],
  stars: ['#1E2350', '#3A3F7A', '#2E3B2E', '#FFF3B0', '#C8D4FF'],
  flowers: ['#CFEBF5', '#8CCB7E', '#5F9B57', '#F49AB0', '#FFD966'],
  forest: ['#D9EFD5', '#5E8F5A', '#3F6B3F', '#8A6648', '#F2CF7A'],
  rain: ['#AEB8C4', '#7D8B9A', '#5B6B78', '#E3EEF6', '#F2D287'],
  snow: ['#DDE6F0', '#F7FAFF', '#C7D3E0', '#FFFFFF', '#E37A6B'],
  home: ['#FBE3C4', '#C98B5E', '#8A6648', '#FFF3B0', '#9EC7A0'],
  friend: ['#FCE8D8', '#F2B8A0', '#8A6648', '#3A3030', '#F49AB0'],
  town: ['#F6D9B8', '#E59A6B', '#B96B4A', '#7FA7C9', '#FFF3B0'],
  dream: ['#E8D5F5', '#B79AE0', '#7FC8C8', '#F7B6D2', '#FFF3B0'],
};
const SEASON_TINT: Record<string, string> = { spring: '#F7C6D6', summer: '#FFE08A', autumn: '#E8A15C', winter: '#CFE0F0' };
const MOOD_TINT: Partial<Record<Emotion, string>> = { sad: '#7B8BA8', lonely: '#8C93B0', excited: '#FF9F6B', inspired: '#B7A6FF', happy: '#FFD36B', grumpy: '#A0785A', tired: '#B8B0C8' };

/** mix two #rrggbb colours */
export function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

function palette(about: Subject, e: Emotion, season: string, d: Dims, r: () => number): string[] {
  const base = SUBJECT_PAL[about];
  const tint = MOOD_TINT[e];
  const st = SEASON_TINT[season];
  // bold painters push the accents, quiet ones wash everything a little
  const wash = 0.08 + (1 - d.expressive) * 0.14;
  return base.map((c, i) => {
    let x = c;
    if (tint) x = mix(x, tint, i < 2 ? 0.22 : 0.1);
    if (st && i >= 3) x = mix(x, st, 0.25);
    x = mix(x, '#FFFFFF', wash * (0.5 + r()));
    return x;
  });
}

// ------------------------------------------------------------------ songs

export const MAJOR = [0, 2, 4, 5, 7, 9, 11];
export const MINOR = [0, 2, 3, 5, 7, 8, 10];

function melody(d: Dims, minor: boolean, q: number, r: () => number): [number, number][] {
  // a walk over scale steps, two phrases, the second answering the first and coming home
  const len = 6 + Math.round(q * 0.8) + Math.floor(r() * 3);
  const leap = 1 + d.impulsive * 2 + d.adventurous;
  const out: [number, number][] = [];
  let s = pick([0, 2, 4], r());
  const beats = d.steady > 0.6 ? [1, 1, 1, 2] : d.impulsive > 0.6 ? [0.5, 0.5, 1, 1.5] : [0.5, 1, 1, 2];
  for (let phrase = 0; phrase < 2; phrase++) {
    for (let i = 0; i < len; i++) {
      const last = phrase === 1 && i === len - 1;
      if (last) { out.push([0, 2]); break; }
      if (i === len - 1) { out.push([pick([4, 1, 6], r()), 2]); continue; }
      if (i > 0 && r() < 0.08 + (1 - d.expressive) * 0.08) { out.push([99, 0.5]); continue; }
      const step = Math.round((r() - 0.5) * 2 * leap);
      s = Math.max(-3, Math.min(9, s + (step === 0 ? (r() < 0.5 ? 1 : -1) : step)));
      // the second phrase echoes the first's opening
      const v = phrase === 1 && i < 3 && out[i] ? out[i][0] : s;
      out.push([v, pick(beats, r())]);
    }
  }
  return out;
}

/** scale step → semitones from the root */
export function stepToSemi(step: number, minor: boolean): number {
  const sc = minor ? MINOR : MAJOR;
  const oct = Math.floor(step / 7);
  return oct * 12 + sc[((step % 7) + 7) % 7];
}

// ------------------------------------------------------------------ poems

const SCENE: Record<Subject, string[]> = {
  sea: ['浪把沙灘寫滿又擦掉', '海平線上停著一艘很小的船', '貝殼裡住著昨天的潮聲', '燈塔一圈一圈數著夜晚', '退潮的時候，海把石頭借給我們'],
  stars: ['星星在屋頂上排隊', '月亮從雲後面探出一半的臉', '銀河像打翻的牛奶', '流星走得太快，願望追不上', '夜空把燈一盞一盞點亮'],
  flowers: ['花圃裡的芽踮起腳尖', '花瓣落在肩上不肯走', '向日葵整天轉頭找太陽', '風把花香送到門口', '有一朵花開得比別的晚'],
  forest: ['大樹把影子鋪成地毯', '小路在蕨葉後面轉彎', '貓頭鷹問了一個問題', '樹葉之間漏下一點點光', '蘑菇撐著小小的傘'],
  rain: ['雨在窗上畫歪歪的線', '水窪裡有另一片天空', '傘下的世界只有兩個人那麼大', '屋簷滴答滴答地數數', '雨停了，空氣變得好乾淨'],
  snow: ['雪把聲音都收起來了', '第一片雪落在鼻尖', '腳印排成一行回家', '雪人戴著我的圍巾', '世界白得像一張還沒寫的信'],
  home: ['門口的燈為誰亮著', '餐桌上還有一個熱熱的杯子', '窗邊的位置被陽光佔走了', '屋頂上住著一隻麻雀', '回家的路我閉著眼睛也會走'],
  friend: ['{f}笑的時候眼睛會不見', '{f}說話的聲音像午後', '和{f}走同一條路，就不覺得遠', '{f}的影子比我的長一點', '{f}把最後一塊餅乾分給我'],
  town: ['廣場的鐘慢了三分鐘', '麵包店的香味拐過街角', '咖啡館的窗戶起了霧', '街燈一盞一盞醒過來', '鴿子在石板路上散步'],
  dream: ['我夢見魚在天上游', '雲朵是一座會走的城', '另一個島上也有另一個我', '顏色們在開會', '夢裡的門通向昨天'],
};
const DETAIL = ['我數了數，剛好十三下', '沒有人發現，只有我', '我把它記在本子的最後一頁', '風輕輕把它吹亂', '我站了很久很久', '口袋裡裝滿了這個下午', '我想把它留給明天'];
const FEEL: Partial<Record<Emotion, string[]>> = {
  happy: ['心裡有個小小的鈴鐺在響', '今天的我很喜歡今天', '笑意從腳趾頭冒上來'],
  content: ['一切都剛剛好', '慢一點也沒關係', '就這樣，很好'],
  excited: ['心跳比腳步還快', '我想大聲告訴每一個人', '連尾巴都停不下來'],
  inspired: ['原來世界這麼大', '我好像懂了什麼', '有一扇窗在心裡打開'],
  sad: ['有些話留在喉嚨裡', '眼睛有點熱', '我假裝那只是雨'],
  lonely: ['我想起一個人', '空位子比較安靜', '如果你也在就好了'],
  tired: ['眼皮比雲還重', '想把今天摺起來收好', '明天再說吧'],
  grumpy: ['哼，今天不算', '我只是有點不開心', '明天會好一點的'],
  bored: ['時間在打哈欠', '什麼都沒發生也是一種發生', '我在等一件事'],
};
const CLOSE_BY: [keyof Dims, string[]][] = [
  ['romantic', ['晚安，親愛的世界', '把這一刻送給你', '月亮替我保密']],
  ['humor', ['（寫完就去吃點心了）', '以上，報告完畢', '其實我也不太懂，嘿嘿']],
  ['sensitive', ['我會記得的', '輕輕的，就好', '別讓它飛走']],
  ['adventurous', ['明天要去更遠的地方', '下一個轉角見', '地圖上又多了一個點']],
  ['clingy', ['所以你要一直在喔', '我們一起回家吧', '不要走太遠']],
  ['patient', ['慢慢等，花會開的', '一天一點點', '總有一天']],
];

function poem(about: Subject, e: Emotion, d: Dims, friendName: string | undefined, r: () => number): string[] {
  const f = friendName ?? '你';
  const scene = SCENE[about].map((s) => s.split('{f}').join(f));
  const a = Math.floor(r() * scene.length);
  const b = (a + 1 + Math.floor(r() * (scene.length - 1))) % scene.length;
  const top = CLOSE_BY.slice().sort((x, y) => d[y[0]] - d[x[0]])[Math.floor(r() * 2)];
  return [scene[a], r() < 0.5 ? scene[b] : pick(DETAIL, r()), pick(FEEL[e] ?? FEEL.content!, r()), pick(top[1], r())];
}

// ------------------------------------------------------------------ making one

/** How good it comes out: the matching skill, care, and a little luck. */
export function quality(c: CharLife, kind: WorkKind, r: number): number {
  const d = c.pers.dims;
  const sk = kind === 'song' ? lv(c, 'music') : kind === 'paint' ? lv(c, 'craft') : lv(c, 'know');
  const q = 1 + sk * 0.35 + d.meticulous * 0.8 + d.creative * 0.8 + (r - 0.5) * 1.2;
  return Math.max(1, Math.min(5, Math.round(q)));
}

export function makeWork(x: MakeCtx, kind: WorkKind): Work {
  const st = worksOf(x.doc);
  const seed = hashStr(`${x.by}|${kind}|${x.now}|${st.n}`);
  let k = 0;
  const r = () => hash01(seed + k++ * 7919);
  const e = emotion(x.c);
  const subs = subjects(x);
  let roll = r() * subs.reduce((s, [, v]) => s + v, 0);
  let [about, , withId] = subs[subs.length - 1];
  for (const sx of subs) { roll -= sx[1]; if (roll <= 0) { [about, , withId] = sx; break; } }
  const fname = withId ? x.name(withId) : undefined;
  const d = x.c.pers.dims;
  const q = quality(x.c, kind, r());
  const w: Work = { id: `w${++st.n}`, t: x.now, by: x.by, kind, title: titleFor(kind, about, e, x.season, fname, r), about, emo: e, q, seed };
  if (withId) w.with = withId;
  if (kind === 'paint') w.pal = palette(about, e, x.season, d, r);
  if (kind === 'song') {
    w.minor = e === 'sad' || e === 'lonely' || (about === 'rain' && r() < 0.6) || (d.sensitive > 0.65 && r() < 0.4);
    w.root = 57 + Math.floor(r() * 8);
    w.bpm = Math.round(66 + d.impulsive * 40 + d.outgoing * 20 + (e === 'excited' ? 20 : e === 'tired' ? -14 : 0));
    w.notes = melody(d, w.minor, q, r);
  }
  if (kind === 'poem') w.lines = poem(about, e, d, fname, r);
  st.list.push(w);
  // keep the favourites, the hung ones and the newest
  if (st.list.length > MAX_WORKS) {
    const drop = st.list.findIndex((o) => !o.fav && !o.hung && !o.lib);
    if (drop >= 0) st.list.splice(drop, 1);
  }
  return w;
}

/** A line for the journal when a work is finished. */
export function workLine(w: Work, name: string, first: boolean): string {
  const verb = w.kind === 'paint' ? '畫好了一幅' : w.kind === 'song' ? '寫好了一首曲子' : '寫了一首詩';
  const tail = w.q >= 5 ? '——自己看了都很滿意。' : first ? '——第一件作品！' : w.q <= 1 ? '，有點不太滿意，但還是收好了。' : '。';
  return `${name}${verb}〈${w.title}〉${tail}`;
}

/** A song as something the speaker can play: semitones over the root (null = rest) and beats. */
export function tune(w: Work): { notes: [number | null, number][]; root: number; bpm: number } {
  return { notes: (w.notes ?? []).map(([s, b]) => [s === 99 ? null : stepToSemi(s, !!w.minor), b]), root: w.root ?? 60, bpm: w.bpm ?? 90 };
}

/** Selling value at the workshop stall. */
export const workValue = (w: Work) => 20 + w.q * w.q * 12 + (w.kind === 'paint' ? 20 : 0);
