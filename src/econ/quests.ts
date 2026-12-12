/**
 * The one quest service (P9). Daily, weekly, festival and achievement goals
 * all read the same tally, and there is exactly one way to collect a reward:
 * `claim`, which goes through `transact` with receipt `q:<key>` and sets the
 * claimed flag in the same document (legacy bug B3). A quest counts as
 * claimed if EITHER the flag or the receipt exists, and the missing half is
 * restored — so even a hand-edited or half-old save can't pay twice.
 *
 * Instance keys: `d<day>:<id>`, `w<week>:<id>`, `f<year>:<fest>`, `a:<id>`.
 */
import type { SaveDoc } from '../core/save';
import type { LifeDoc } from '../sim/life';
import { ITEM, ITEMS, RECIPES, stuff } from '../sim/items';
import { stateOf } from '../sim/social';
import { LOC_IDS } from '../world/locations';
import { life, seeded, transact, type TxResult } from './econ';
import { CRAFTS, GOODS } from './goods';
import { decoOf, homeScore } from '../world/decor';
import { festivalOn, festYear, FESTS } from './festivals';
import { bestSkill } from './skills';
import { seenCount, tally, track, weekOf } from './tally';

export type QuestKind = 'daily' | 'weekly' | 'festival' | 'achievement';

export interface QuestDef {
  id: string;
  kind: QuestKind;
  title: string;
  desc: string;
  icon: string;
  /** tally metric (counted today / this week / ever) or `$computed` */
  metric: string;
  n: number;
  coins: number;
  items?: Record<string, number>;
  /** daily/weekly: only offered when this is true at the time of drawing */
  ok?: (c: DrawCtx) => boolean;
  fest?: string;
}
export interface DrawCtx { season: string; hasJob: boolean; canCraft: boolean; chars: number }

const Q = (kind: QuestKind) => (id: string, icon: string, title: string, desc: string, metric: string, n: number, coins: number, o: Partial<QuestDef> = {}): QuestDef =>
  ({ id, kind, icon, title, desc, metric, n, coins, ...o });
const D = Q('daily'), W = Q('weekly'), A = Q('achievement'), F = Q('festival');

export const DAILY: QuestDef[] = [
  D('find3', '🔍', '小小收穫', '撿到、釣到或發現 3 樣東西', 'find', 3, 30),
  D('fish2', '🎣', '海邊的晚餐', '在海邊棧橋釣到 2 條魚', 'find:fish', 2, 40),
  D('cook1', '🍳', '今天下廚', '在家裡做 1 道料理', 'cook', 1, 35),
  D('chat3', '💬', '聊聊天', '夥伴之間聊天、玩耍或互相關心 3 次', 'social', 3, 30, { ok: (c) => c.chars >= 2 }),
  D('visit3', '🚶', '出門走走', '到城鎮的地點 3 次（廣場、商店街、海邊……）', 'visit', 3, 30),
  D('garden2', '🌱', '菜園日', '照顧菜園 2 次', 'act:garden', 2, 30),
  D('buy1', '🛍️', '逛逛商店', '在商店買 1 樣東西', 'buy', 1, 25),
  D('sell3', '💰', '整理包包', '賣掉 3 樣東西', 'sell', 3, 30),
  D('gift1', '🎁', '一點心意', '送 1 份禮物給夥伴', 'gift', 1, 40),
  D('play2', '🤸', '玩一下', '玩耍 2 次', 'tag:play', 2, 25),
  D('books2', '📖', '書香', '看書或在圖書館待著 2 次', 'tag:books', 2, 30),
  D('cafe1', '☕', '咖啡時光', '去咖啡館坐坐', 'visit:cafe', 1, 25),
  D('photo1', '📷', '留個紀念', '拍 1 張照片', 'photo', 1, 25),
  D('nature4', '🍃', '親近自然', '在大自然裡活動 4 次', 'tag:nature', 4, 30),
  D('shells2', '🐚', '撿貝殼', '在海邊貝殼灘撿貝殼 2 次', 'act:bc_shells', 2, 30),
  D('rest4', '😴', '好好休息', '休息 4 次（午睡、坐長椅、泡澡……）', 'tag:rest', 4, 20),
  D('work1', '💼', '認真上班', '有工作的夥伴上 1 次班', 'work', 1, 30, { ok: (c) => c.hasJob }),
  D('craft1', '🧵', '手作時間', '做 1 樣手作', 'craft', 1, 40, { ok: (c) => c.canCraft }),
  D('stars1', '🌌', '看星星', '晚上看 1 次星星', 'tag:stars', 1, 30),
];

export const WEEKLY: QuestDef[] = [
  W('find15', '🧺', '收集週', '這週找到 15 樣東西', 'find', 15, 150),
  W('cook5', '🍲', '小廚師', '這週做 5 道料理', 'cook', 5, 150, { items: { fertilizer: 2 } }),
  W('sell12', '💰', '小生意', '這週賣掉 12 樣東西', 'sell', 12, 140),
  W('visit12', '🗺️', '城鎮常客', '這週到城鎮的地點 12 次', 'visit', 12, 120),
  W('social15', '🫶', '感情很好', '這週夥伴互動 15 次', 'social', 15, 140, { ok: (c) => c.chars >= 2 }),
  W('gift4', '💝', '送禮週', '這週送出 4 份禮物', 'gift', 4, 160),
  W('harvest6', '🥕', '豐收', '這週收成 6 個作物', 'harvest', 6, 150),
  W('work4', '🏢', '勤勞的一週', '這週上班 4 天', 'work', 4, 200, { ok: (c) => c.hasJob }),
  W('photo5', '🖼️', '攝影週', '這週拍 5 張照片', 'photo', 5, 120),
];

export const FEST_QUESTS: QuestDef[] = [
  F('newyear', '🎍', '新年倒數', '新年期間到廣場 2 次，和大家一起倒數', 'visit:plaza', 2, 150, { fest: 'newyear', items: { lantern: 1 } }),
  F('spring', '🌸', '花見', '花見祭當天去看花、買花 2 次', 'tag:flowers', 2, 150, { fest: 'spring', items: { flowercrown: 1 } }),
  F('summer', '🎆', '夏日祭', '夏日祭當天去海邊 2 次', 'visit:beach', 2, 150, { fest: 'summer', items: { sparkler: 3 } }),
  F('moon', '🌕', '賞月', '中秋晚上看 1 次星星和月亮', 'tag:stars', 1, 150, { fest: 'moon', items: { mooncake: 2 } }),
  F('harvest', '🎃', '不給糖就搗蛋', '萬聖夜玩耍 3 次', 'tag:play', 3, 150, { fest: 'harvest', items: { jackolantern: 1 } }),
  F('winter', '✨', '交換禮物', '冬日燈節送出 1 份禮物', 'gift', 1, 150, { fest: 'winter', items: { gingerbread: 3 } }),
];

export const ACHIEVEMENTS: QuestDef[] = [
  A('dex10', '📘', '小小收藏家', '圖鑑記下 10 種東西', '$dex', 10, 100),
  A('dex30', '📗', '收藏家', '圖鑑記下 30 種東西', '$dex', 30, 300),
  A('dexall', '📚', '島嶼百科', '圖鑑全部收齊', '$dex', ITEMS.length, 1000, { items: { musicbox: 1 } }),
  A('fish30', '🐟', '釣魚好手', '總共釣到 30 條魚', 'find:fish', 30, 200),
  A('sunfish', '🌞', '傳說的大魚', '釣到翻車魚', '$has:sunfish', 1, 300),
  A('unicorn', '🦄', '隱藏版', '轉到扭蛋隱藏版獨角獸', '$has:toy_unicorn', 1, 300),
  A('pearl', '🫧', '海的禮物', '找到珍珠', '$has:pearl', 1, 300),
  A('golden', '🏅', '金番茄', '菜園長出金番茄', '$has:golden_tomato', 1, 300),
  A('giant', '🎃', '巨無霸', '菜園長出抱不動的巨大南瓜', '$has:giant_pumpkin', 1, 300),
  A('starmelon', '🍉', '西瓜裡的星星', '菜園長出星星西瓜', '$has:star_melon', 1, 300),
  A('bugs', '🐞', '昆蟲觀察家', '圖鑑記下全部的蟲蟲', '$bugs', ITEMS.filter((i) => i.kind === 'bug').length, 400),
  A('luna', '🦋', '月下的訪客', '看見月光天蠶蛾', '$has:luna_moth', 1, 300),
  A('meteor', '☄️', '天外來客', '撿到一塊隕石', '$has:meteorite', 1, 400),
  A('home6', '🏡', '夢想小屋', '小屋的舒適＋美觀合計 6 顆星', '$home', 6, 400),
  A('make1', '🎨', '第一件作品', '有人自己完成了一幅畫、一首歌或一首詩', 'make', 1, 120),
  A('make30', '🖼️', '小小美術館', '大家累計完成 30 件作品', 'make', 30, 350),
  A('master', '🏆', '傑作', '完成一件五顆星的作品', 'masterpiece', 1, 300),
  A('songs5', '🎼', '島上的作曲家', '寫出 5 首曲子', 'make:song', 5, 200),
  A('poems5', '📜', '一本小詩集', '寫出 5 首詩', 'make:poem', 5, 200),
  A('gallery', '🖼️', '家庭畫廊', '牆上同時掛著兩幅家裡畫的畫', '$gallery', 2, 250),
  A('show3', '📚', '小鎮作品展', '三件作品在圖書館的作品牆展出過', 'show', 3, 200),
  A('cook20', '👩‍🍳', '家常菜', '總共做 20 道料理', 'cook', 20, 200),
  A('dishes', '📒', '食譜全開', '每一種料理都做過', '$dishes', RECIPES.length, 500),
  A('harvest50', '🌾', '老農夫', '總共收成 50 個作物', 'harvest', 50, 250),
  A('places', '🧭', '走遍小鎮', '城鎮的每個地點都去過', '$places', LOC_IDS.length, 200),
  A('visit100', '🚏', '常客', '到城鎮的地點 100 次', 'visit', 100, 200),
  A('friends3', '🤝', '好朋友們', '有 3 段朋友以上的關係', '$friends', 3, 200),
  A('dating', '💞', '心動', '島上第一次有人在交往', '$seen:rel:dating', 1, 200),
  A('married', '💍', '婚禮的鐘聲', '島上第一次有人結婚', '$seen:rel:married', 1, 500),
  A('gift20', '🎀', '送禮達人', '總共送出 20 份禮物', 'gift', 20, 200),
  A('loved', '😍', '正中下懷', '送出一份對方超喜歡的禮物', 'gift:love', 1, 150),
  A('wish5', '🌠', '願望成真', '實現夥伴的 5 個願望', 'wish', 5, 300),
  A('sell100', '🏪', '生意興隆', '總共賣掉 100 樣東西', 'sell', 100, 250),
  A('rich', '💎', '小富翁', '同時擁有 3000 金幣', '$coins', 3000, 0, { items: { starlamp: 1 } }),
  A('tools', '🧰', '工具齊全', '買齊四樣工具', '$tools', 4, 300),
  A('craft10', '✂️', '巧手', '總共做 10 樣手作', 'craft', 10, 200),
  A('crafts', '🎐', '手作全集', '每一種手作都做過', '$crafts', CRAFTS.length, 300),
  A('work20', '🪪', '老員工', '總共上班 20 次', 'work', 20, 300),
  A('skill5', '⭐', '有一技之長', '任一位夥伴的任一技能到 Lv5', '$skill', 5, 200),
  A('skill10', '🌟', '大師', '任一位夥伴的任一技能到 Lv10', '$skill', 10, 600),
  A('photo30', '🎞️', '相簿滿滿', '總共拍 30 張照片', 'photo', 30, 200),
  A('fest1', '🏮', '過節', '參加 1 次節慶', '$fests', 1, 150),
  A('festall', '🎊', '一整年', '每一個節慶都參加過', '$fests', FESTS.length, 800),
  A('ws10', '🏷️', '工坊小老闆', '工坊賣出 10 件作品', 'ws_sold', 10, 250),
  A('tidy30', '🧹', '整潔的家', '打掃、修理家具 30 次', 'act:tidy', 30, 150),
  A('night50', '🦉', '夜貓子', '夜裡活動 50 次', 'night', 50, 150),
];

export const ALL_QUESTS = [...DAILY, ...WEEKLY, ...FEST_QUESTS, ...ACHIEVEMENTS];

// ------------------------------------------------------------------ state

export interface QuestState {
  /** instance key → claimed at */
  claimed: Record<string, number>;
  /** today's / this week's draw (kept so the list never shifts mid-day) */
  day?: number; daily?: string[];
  week?: number; weekly?: string[];
}
const qs = (l: LifeDoc): QuestState => (l.quests ??= { claimed: {} });

export interface Quest { key: string; def: QuestDef; have: number; done: boolean; claimed: boolean }

function drawCtx(save: SaveDoc, season: string): DrawCtx {
  const l = life(save);
  const chars = Object.values(l.chars);
  const bag = stuff(l).bag;
  return {
    season, chars: chars.length,
    hasJob: chars.some((c) => !!c.job),
    canCraft: CRAFTS.some((c) => Object.entries(c.needs).every(([id, n]) => (bag[id] ?? 0) >= n)),
  };
}

function draw(pool: QuestDef[], n: number, seed: number, ctx: DrawCtx): string[] {
  const r = seeded(seed);
  const ok = pool.filter((q) => !q.ok || q.ok(ctx));
  const out: string[] = [];
  while (out.length < n && out.length < ok.length) {
    const q = ok[Math.floor(r() * ok.length)];
    if (!out.includes(q.id)) out.push(q.id);
  }
  return out;
}

/** Make sure today's and this week's draw exist (stable for the whole day / week). */
export function refresh(save: SaveDoc, day: number, season: string) {
  const s = qs(life(save));
  if (s.day !== day || !s.daily) { s.day = day; s.daily = draw(DAILY, 3, day * 31 + 7, drawCtx(save, season)); }
  const wk = weekOf(day);
  if (s.week !== wk || !s.weekly) { s.week = wk; s.weekly = draw(WEEKLY, 2, wk * 17 + 3, drawCtx(save, season)); }
  // keep the claimed map small: old daily / weekly keys can't be claimed again anyway
  for (const k of Object.keys(s.claimed)) {
    const m = /^([dw])(\d+):/.exec(k);
    if (m && (m[1] === 'd' ? day - +m[2] > 40 : wk - +m[2] > 8)) delete s.claimed[k];
  }
}

/** Current value of a metric for a quest of this kind. */
export function measure(save: SaveDoc, def: QuestDef, day: number): number {
  const l = life(save);
  const m = def.metric;
  if (m.startsWith('$')) {
    const st = stuff(l);
    if (m === '$dex') return Object.keys(st.dex).filter((k) => ITEM.has(k)).length;
    if (m.startsWith('$has:')) return st.dex[m.slice(5)] ? 1 : 0;
    if (m === '$dishes') return RECIPES.filter((r) => st.dex[r.id]).length;
    if (m === '$bugs') return ITEMS.filter((i) => i.kind === 'bug' && st.dex[i.id]).length;
    if (m === '$home') { const h = homeScore(l); return h.comfortLv + h.beautyLv; }
    if (m === '$gallery') return Object.values(decoOf(l).set).filter((id) => id?.startsWith('art:')).length;
    if (m === '$places') return LOC_IDS.filter((p) => tally(l).seen['place:' + p]).length;
    if (m === '$friends') return Object.values(l.rels).filter((r) => ['friend', 'close', 'crush', 'dating', 'engaged', 'married'].includes(stateOf(r))).length;
    if (m.startsWith('$seen:')) return tally(l).seen[m.slice(6)] ? 1 : 0;
    if (m === '$coins') return save.ledger.coins;
    if (m === '$tools') return GOODS.filter((g) => g.once && (st.bag[g.id] ?? 0) > 0).length;
    if (m === '$crafts') return CRAFTS.filter((c) => tally(l).seen['craft:' + c.id]).length;
    if (m === '$skill') return Math.max(0, ...Object.values(l.chars).map(bestSkill));
    if (m === '$fests') return seenCount(l, 'fest:');
    return 0;
  }
  const t = tally(l, day);
  const b = def.kind === 'daily' || def.kind === 'festival' ? t.d : def.kind === 'weekly' ? t.w : t.all;
  return b[m] ?? 0;
}

const isClaimed = (save: SaveDoc, key: string) => !!qs(life(save)).claimed[key] || save.ledger.receipts.includes('q:' + key);

function view(save: SaveDoc, key: string, def: QuestDef, day: number): Quest {
  const have = Math.min(def.n, measure(save, def, day));
  return { key, def, have, done: have >= def.n, claimed: isClaimed(save, key) };
}

export interface QuestBoard { daily: Quest[]; weekly: Quest[]; fest: Quest[]; ach: Quest[]; ready: number }

/** Everything on the board right now (refresh first). */
export function board(save: SaveDoc, day: number, date: Date, season: string): QuestBoard {
  refresh(save, day, season);
  const s = qs(life(save));
  const wk = weekOf(day);
  const by = (pool: QuestDef[], id: string) => pool.find((q) => q.id === id)!;
  const daily = (s.daily ?? []).map((id) => view(save, `d${day}:${id}`, by(DAILY, id), day));
  const weekly = (s.weekly ?? []).map((id) => view(save, `w${wk}:${id}`, by(WEEKLY, id), day));
  const f = festivalOn(date);
  const fest = f ? FEST_QUESTS.filter((q) => q.fest === f.id).map((q) => view(save, `f${festYear(f, date)}:${q.id}`, q, day)) : [];
  const ach = ACHIEVEMENTS.map((q) => view(save, `a:${q.id}`, q, day));
  const ready = [...daily, ...weekly, ...fest, ...ach].filter((q) => q.done && !q.claimed).length;
  return { daily, weekly, fest, ach, ready };
}

/** Resolve a key to a quest that is claimable *now* (old days/weeks can't be). */
function resolve(save: SaveDoc, key: string, day: number, date: Date, season: string): QuestDef | null {
  refresh(save, day, season);
  const s = qs(life(save));
  let m: RegExpExecArray | null;
  if ((m = /^d(\d+):(.+)$/.exec(key))) return +m[1] === day && s.daily?.includes(m[2]) ? DAILY.find((q) => q.id === m![2]) ?? null : null;
  if ((m = /^w(\d+):(.+)$/.exec(key))) return +m[1] === weekOf(day) && s.weekly?.includes(m[2]) ? WEEKLY.find((q) => q.id === m![2]) ?? null : null;
  if ((m = /^f(\d+):(.+)$/.exec(key))) {
    const f = festivalOn(date);
    return f && +m[1] === festYear(f, date) ? FEST_QUESTS.find((q) => q.id === m![2] && q.fest === f.id) ?? null : null;
  }
  if ((m = /^a:(.+)$/.exec(key))) return ACHIEVEMENTS.find((q) => q.id === m![1]) ?? null;
  return null;
}

/** The single claim path. */
export function claim(save: SaveDoc, key: string, now: number, day: number, date: Date, season: string): TxResult {
  const def = resolve(save, key, day, date, season);
  if (!def) return { ok: false, reason: 'unavailable', msg: '這個任務已經過期或不存在了' };
  const s = qs(life(save));
  const rid = 'q:' + key;
  const hasFlag = !!s.claimed[key], hasRcpt = save.ledger.receipts.includes(rid);
  if (hasFlag || hasRcpt) {
    // self-heal a half-written claim: never pay, just make both halves agree
    if (!hasFlag) s.claimed[key] = now;
    if (!hasRcpt) save.ledger.receipts.push(rid);
    return { ok: false, reason: 'duplicate', msg: '這個獎勵已經領過了' };
  }
  if (measure(save, def, day) < def.n) return { ok: false, reason: 'not_ready', msg: '還沒完成喔' };
  // reward, receipt and claimed flag land in the same document, in one step
  return transact(save, rid, `任務：${def.title}`, {
    coins: def.coins, items: def.items,
    also: () => { s.claimed[key] = now; track(life(save), day, 'quest'); },
  }, now, day);
}
