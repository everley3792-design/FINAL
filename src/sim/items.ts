/**
 * Things (P8): what characters find, catch, grow and cook. Pure data and
 * pure functions over the shared household bag and the collection log
 * (圖鑑); the sim calls `loot` when an action completes, `tend` when
 * someone gardens and `cook` / `eatDish` in the kitchen.
 */
import type { WorldView } from './actions';
import type { LifeDoc } from './life';

export type ItemKind = 'fish' | 'sea' | 'forage' | 'crop' | 'dish' | 'toy' | 'find';
export const KIND_ZH: Record<ItemKind, string> = { fish: '魚', sea: '海邊', forage: '山野', crop: '農作物', dish: '料理', toy: '扭蛋', find: '奇妙發現' };

export interface ItemDef {
  id: string;
  name: string;
  icon: string;
  kind: ItemKind;
  /** 1 common … 4 legendary */
  rare: 1 | 2 | 3 | 4;
  desc: string;
}

const I = (id: string, name: string, icon: string, kind: ItemKind, rare: ItemDef['rare'], desc: string): ItemDef => ({ id, name, icon, kind, rare, desc });

export const ITEMS: ItemDef[] = [
  // fish (pier)
  I('sardine', '沙丁魚', '🐟', 'fish', 1, '成群游過棧橋下，銀色的一閃一閃。'),
  I('mackerel', '鯖魚', '🐟', 'fish', 1, '背上有藍綠色的波紋。'),
  I('bream', '鯛魚', '🐠', 'fish', 2, '紅通通的，釣到會想拍照。'),
  I('flounder', '比目魚', '🫓', 'fish', 2, '兩隻眼睛擠在同一邊，表情很無辜。'),
  I('squid', '小卷', '🦑', 'fish', 2, '晚上被燈光吸引過來的。'),
  I('eel', '星鰻', '🐍', 'fish', 3, '雨天的夜晚才咬鉤。'),
  I('pufferfish', '河豚', '🐡', 'fish', 3, '一拉上來就氣鼓鼓的。只能看，不能吃。'),
  I('tuna', '小鮪魚', '🐟', 'fish', 3, '夏天清晨才游得這麼近。'),
  I('sunfish', '翻車魚', '🌞', 'fish', 4, '傳說中曬太陽的大魚，牠自己也很驚訝。'),
  I('old_boot', '舊靴子', '🥾', 'find', 1, '釣魚的人一生至少要釣到一次。'),
  // sea (shells, tidepool)
  I('scallop', '扇貝殼', '🐚', 'sea', 1, '有一條一條的放射紋。'),
  I('conch', '粉紅螺貝', '🐚', 'sea', 2, '放在耳邊會聽到海浪。'),
  I('sand_dollar', '海膽骨', '⚪', 'sea', 2, '圓圓扁扁的，上面有一朵花的紋路。'),
  I('sea_glass', '海玻璃', '💠', 'sea', 2, '被浪磨了好多年，霧霧的藍綠色。'),
  I('starfish', '海星', '⭐', 'sea', 2, '看完就放回潮池了，只記在圖鑑裡。'),
  I('hermit', '寄居蟹', '🦀', 'sea', 1, '背著別人的殼搬家中。'),
  I('pearl', '珍珠', '🫧', 'sea', 4, '在一枚貝殼裡發現的，圓得不可思議。'),
  I('bottle_note', '瓶中信', '🍾', 'find', 4, '紙條上的字被海水暈開，只看得到「給你」兩個字。'),
  // forage (forest, island)
  I('blueberry', '藍莓', '🫐', 'forage', 1, '一邊摘一邊吃，手指會變紫。'),
  I('raspberry', '覆盆子', '🍓', 'forage', 2, '藏在刺叢深處，最甜的那種。'),
  I('acorn', '橡實', '🌰', 'forage', 1, '戴著小帽子。'),
  I('capped_acorn', '雙子橡實', '🌰', 'forage', 3, '兩顆長在同一頂帽子下。'),
  I('chanterelle', '雞油菌', '🍄', 'forage', 2, '黃澄澄的，聞起來有杏桃味。'),
  I('fairy_ring', '螢光蕈', '🍄', 'find', 3, '晚上會微微發光的蘑菇。'),
  I('feather', '貓頭鷹羽毛', '🪶', 'find', 2, '軟得像沒有重量。'),
  I('pear', '小島梨', '🍐', 'forage', 1, '島上果樹結的，脆脆的。'),
  I('clover4', '四葉草', '🍀', 'find', 3, '夾在本子裡壓乾了。'),
  I('pretty_stone', '亮晶晶的石頭', '💎', 'find', 2, '在陽光下會變顏色。'),
  // crops (garden)
  I('radish', '小蘿蔔', '🥕', 'crop', 1, '紅紅圓圓，長得最快。'),
  I('tomato', '番茄', '🍅', 'crop', 1, '夏天的味道。'),
  I('strawberry', '草莓', '🍓', 'crop', 2, '春天要搶在鳥之前採。'),
  I('pumpkin', '南瓜', '🎃', 'crop', 2, '秋天才長得這麼圓。'),
  I('sunflower', '向日葵', '🌻', 'crop', 2, '總是看著太陽的方向。'),
  I('cabbage', '冬甘藍', '🥬', 'crop', 2, '霜打過反而更甜。'),
  I('golden_tomato', '金番茄', '🍅', 'crop', 4, '照顧得特別好的時候才會長出來。'),
  // dishes (kitchen)
  I('cookies', '小餅乾', '🍪', 'dish', 1, '最基本的點心，誰都會做。'),
  I('fish_soup', '鮮魚湯', '🍲', 'dish', 2, '用今天釣的魚熬的。'),
  I('berry_jam', '莓果醬', '🍯', 'dish', 2, '抹在吐司上，整個早上都甜甜的。'),
  I('salad', '菜園沙拉', '🥗', 'dish', 1, '自己種的菜特別好吃。'),
  I('pumpkin_pie', '南瓜派', '🥧', 'dish', 3, '秋天的大餐，要等它烤好很難。'),
  I('mushroom_risotto', '野菇燉飯', '🍛', 'dish', 3, '森林的香味。'),
  I('fruit_tart', '水果塔', '🥮', 'dish', 3, '擺盤擺了很久。'),
  I('grilled_fish', '鹽烤魚', '🐟', 'dish', 2, '烤得剛剛好，皮脆脆的。'),
  I('feast', '小島大餐', '🍱', 'dish', 4, '用了魚、菜和山裡的東西，全員份。'),
  // capsule toys (street gacha)
  I('toy_cat', '招財貓', '🐱', 'toy', 1, '扭蛋「小鎮動物」系列。'),
  I('toy_frog', '雨蛙', '🐸', 'toy', 1, '扭蛋「小鎮動物」系列。'),
  I('toy_owl', '貓頭鷹', '🦉', 'toy', 1, '扭蛋「小鎮動物」系列。'),
  I('toy_bunny', '垂耳兔', '🐰', 'toy', 2, '扭蛋「小鎮動物」系列。'),
  I('toy_whale', '小鯨魚', '🐳', 'toy', 2, '扭蛋「小鎮動物」系列。'),
  I('toy_fox', '狐狸', '🦊', 'toy', 2, '扭蛋「小鎮動物」系列。'),
  I('toy_dragon', '小飛龍', '🐲', 'toy', 3, '扭蛋「小鎮動物」系列。'),
  I('toy_unicorn', '獨角獸（隱藏版）', '🦄', 'toy', 4, '扭蛋「小鎮動物」系列的隱藏版。'),
];
export const ITEM = new Map(ITEMS.map((i) => [i.id, i]));

// ------------------------------------------------------------------ loot

interface Drop { id: string; w: number; when?: (w: WorldView) => boolean }
const D = (id: string, w: number, when?: Drop['when']): Drop => ({ id, w, when });
const rain = (w: WorldView) => w.weather === 'rain' || w.weather === 'storm';
const S = (...s: string[]) => (w: WorldView) => s.includes(w.season);

/** action id → what it may bring home; `chance` = chance of finding anything. */
export const LOOT: Record<string, { chance: number; drops: Drop[] }> = {
  bc_fish: { chance: 0.85, drops: [
    D('sardine', 6), D('mackerel', 5), D('bream', 2.5, (w) => !w.night), D('flounder', 2), D('squid', 3, (w) => w.night),
    D('eel', 2, (w) => w.night && rain(w)), D('pufferfish', 1), D('tuna', 1.5, (w) => S('summer')(w) && w.hour < 10), D('sunfish', 0.25, (w) => w.weather === 'clear'), D('old_boot', 1.5)] },
  bc_shells: { chance: 0.9, drops: [D('scallop', 6), D('conch', 2.5), D('sand_dollar', 2), D('sea_glass', 2), D('pearl', 0.2)] },
  bc_tidepool: { chance: 0.8, drops: [D('hermit', 5), D('starfish', 3), D('sea_glass', 1)] },
  bc_waves: { chance: 0.12, drops: [D('sea_glass', 3), D('bottle_note', 0.6)] },
  fr_berries: { chance: 0.95, drops: [D('blueberry', 6), D('raspberry', 2.5)] },
  fr_acorns: { chance: 0.95, drops: [D('acorn', 8), D('capped_acorn', 0.8)] },
  fr_mush: { chance: 0.7, drops: [D('chanterelle', 5), D('fairy_ring', 1.2, (w) => w.hour >= 17 || rain(w))] },
  fr_owl: { chance: 0.25, drops: [D('feather', 1)] },
  fr_hike: { chance: 0.2, drops: [D('clover4', 1, S('spring', 'summer')), D('pretty_stone', 2)] },
  forage: { chance: 0.9, drops: [D('pear', 1)] },
  explore: { chance: 0.3, drops: [D('pretty_stone', 3), D('clover4', 0.6, S('spring', 'summer')), D('feather', 1)] },
  st_gacha: { chance: 1, drops: [
    D('toy_cat', 5), D('toy_frog', 5), D('toy_owl', 5), D('toy_bunny', 3), D('toy_whale', 3), D('toy_fox', 3), D('toy_dragon', 1.2), D('toy_unicorn', 0.35)] },
};

/** Roll a find for a finished action (null = nothing this time). */
export function roll(actionId: string, w: WorldView, rand: () => number, rareBias = 1, chanceMul = 1): string | null {
  const t = LOOT[actionId];
  if (!t || rand() >= Math.min(1, t.chance * chanceMul)) return null;
  const pool = t.drops.filter((d) => !d.when || d.when(w));
  // skill and tools: rare finds (★3+) weigh more
  const wt = (d: Drop) => d.w * ((ITEM.get(d.id)?.rare ?? 0) >= 3 ? rareBias : 1);
  const total = pool.reduce((s, d) => s + wt(d), 0);
  let r = rand() * total;
  for (const d of pool) if ((r -= wt(d)) < 0) return d.id;
  return pool.length ? pool[pool.length - 1].id : null;
}

// ------------------------------------------------------------------ bag & dex

export interface DexEntry { t: number; by: string; n: number }
export interface Stuff {
  /** household bag: item id → how many */
  bag: Record<string, number>;
  /** collection log: first time found, by whom, how many ever */
  dex: Record<string, DexEntry>;
  garden: Plot[];
}
export interface Plot { crop?: string; planted?: number; watered?: number; by?: string;
  /** fertilised: grows 1.5× as fast */
  fert?: boolean;
  /** tended with the watering can: stays moist for two days */
  can?: boolean }

export const PLOTS = 4;
export const stuff = (doc: LifeDoc): Stuff => (doc.stuff ??= { bag: {}, dex: {}, garden: Array.from({ length: PLOTS }, () => ({})) });

/** Add to the bag and the log; returns true the first time it is ever found. */
export function gain(doc: LifeDoc, id: string, by: string, now: number, n = 1): boolean {
  const s = stuff(doc);
  s.bag[id] = (s.bag[id] ?? 0) + n;
  const d = s.dex[id];
  if (d) { d.n += n; return false; }
  s.dex[id] = { t: now, by, n };
  return true;
}
export function take(doc: LifeDoc, id: string, n = 1): boolean {
  const s = stuff(doc);
  if ((s.bag[id] ?? 0) < n) return false;
  s.bag[id] -= n;
  if (!s.bag[id]) delete s.bag[id];
  return true;
}
export const has = (doc: LifeDoc, id: string, n = 1) => (stuff(doc).bag[id] ?? 0) >= n;

/** Fraction of the collection found, per kind and overall. */
export function progress(doc: LifeDoc) {
  const dex = stuff(doc).dex;
  const by = {} as Record<ItemKind, [number, number]>;
  for (const i of ITEMS) { const k = (by[i.kind] ??= [0, 0]); k[1]++; if (dex[i.id]) k[0]++; }
  return { by, found: Object.keys(dex).filter((k) => ITEM.has(k)).length, total: ITEMS.length };
}

// ------------------------------------------------------------------ garden

export interface CropDef { id: string; seasons: string[]; hours: number; yield: [number, number]; seed: string }
export const CROPS: CropDef[] = [
  { id: 'radish', seasons: ['spring', 'summer', 'autumn'], hours: 24, yield: [2, 3], seed: '蘿蔔種子' },
  { id: 'strawberry', seasons: ['spring'], hours: 48, yield: [3, 5], seed: '草莓苗' },
  { id: 'tomato', seasons: ['summer'], hours: 40, yield: [3, 4], seed: '番茄種子' },
  { id: 'sunflower', seasons: ['summer'], hours: 56, yield: [1, 1], seed: '向日葵種子' },
  { id: 'pumpkin', seasons: ['autumn'], hours: 72, yield: [1, 2], seed: '南瓜種子' },
  { id: 'cabbage', seasons: ['winter', 'autumn'], hours: 60, yield: [1, 2], seed: '甘藍苗' },
];
export const CROP = new Map(CROPS.map((c) => [c.id, c]));
const HOUR = 3_600_000;

/** 0…1 growth; a plot left dry for more than a day (two with the can) grows at half speed. */
export function growth(p: Plot, now: number): number {
  const c = p.crop ? CROP.get(p.crop) : undefined;
  if (!c || p.planted === undefined) return 0;
  const age = (now - p.planted) / HOUR;
  const dry = Math.max(0, (now - (p.watered ?? p.planted)) / HOUR - (p.can ? 48 : 24));
  return Math.min(1, ((age - dry * 0.5) * (p.fert ? 1.5 : 1)) / c.hours);
}
export const STAGE_ZH = ['剛種下', '冒芽了', '長葉子', '快成熟', '可以收成'];
export const stageOf = (p: Plot, now: number) => (p.crop ? (growth(p, now) >= 1 ? 4 : Math.min(3, Math.floor(growth(p, now) * 4))) : -1);

export interface TendResult { kind: 'harvest' | 'plant' | 'water'; crop?: string; n?: number; golden?: boolean }

/** One gardening session: harvest what's ripe, else plant an empty plot, else water. */
export function tend(doc: LifeDoc, by: string, now: number, w: WorldView, rand: () => number, bonus = 0): TendResult {
  const g = stuff(doc).garden;
  const ripe = g.find((p) => p.crop && growth(p, now) >= 1);
  if (ripe) {
    const c = CROP.get(ripe.crop!)!;
    const n = c.yield[0] + Math.floor(rand() * (c.yield[1] - c.yield[0] + 1)) + (rand() < bonus ? 1 : 0);
    // a well-kept plot (watered in the last half day) sometimes gives a golden tomato
    const golden = c.id === 'tomato' && now - (ripe.watered ?? 0) < 12 * HOUR && rand() < 0.15;
    gain(doc, c.id, by, now, n);
    if (golden) gain(doc, 'golden_tomato', by, now);
    g[g.indexOf(ripe)] = {};
    return { kind: 'harvest', crop: c.id, n, golden };
  }
  const empty = g.find((p) => !p.crop);
  const fits = CROPS.filter((c) => c.seasons.includes(w.season));
  if (empty && fits.length) {
    const c = fits[Math.floor(rand() * fits.length)];
    // bought supplies get used: fertiliser goes in at planting, the can keeps it moist
    Object.assign(empty, { crop: c.id, planted: now, watered: now, by, fert: take(doc, 'fertilizer') || undefined, can: has(doc, 'can') || undefined });
    return { kind: 'plant', crop: c.id };
  }
  const can = has(doc, 'can') || undefined;
  for (const p of g) if (p.crop) { p.watered = now; p.can = can; }
  return { kind: 'water' };
}

/** Rain waters every plot. */
export function rainOn(doc: LifeDoc, now: number) { for (const p of stuff(doc).garden) if (p.crop) p.watered = now; }

// ------------------------------------------------------------------ kitchen

export interface Recipe { id: string; needs: Record<string, number>; hunger: number; mood: string }
/** Best first: the kitchen makes the finest dish the bag allows. */
export const RECIPES: Recipe[] = [
  { id: 'feast', needs: { bream: 1, tomato: 2, chanterelle: 1 }, hunger: 0.9, mood: '一起吃了小島大餐' },
  { id: 'pumpkin_pie', needs: { pumpkin: 1 }, hunger: 0.6, mood: '南瓜派好香' },
  { id: 'mushroom_risotto', needs: { chanterelle: 2 }, hunger: 0.7, mood: '野菇燉飯暖暖的' },
  { id: 'fruit_tart', needs: { strawberry: 2, blueberry: 2 }, hunger: 0.5, mood: '水果塔漂亮得捨不得吃' },
  { id: 'fish_soup', needs: { mackerel: 1, radish: 1 }, hunger: 0.7, mood: '喝了熱熱的魚湯' },
  { id: 'grilled_fish', needs: { sardine: 2 }, hunger: 0.6, mood: '鹽烤魚皮脆脆的' },
  { id: 'berry_jam', needs: { blueberry: 3 }, hunger: 0.35, mood: '果醬甜甜的' },
  { id: 'salad', needs: { tomato: 1, radish: 1 }, hunger: 0.45, mood: '自己種的菜特別好吃' },
  { id: 'cookies', needs: {}, hunger: 0.3, mood: '剛烤好的餅乾' },
];
export const RECIPE = new Map(RECIPES.map((r) => [r.id, r]));
export const canMake = (doc: LifeDoc, r: { needs: Record<string, number> }) => Object.entries(r.needs).every(([id, n]) => has(doc, id, n));

/** Cook the best dish the bag allows (cookies need nothing). */
export function cook(doc: LifeDoc, by: string, now: number): Recipe {
  const r = RECIPES.find((x) => canMake(doc, x))!;
  for (const [id, n] of Object.entries(r.needs)) take(doc, id, n);
  gain(doc, r.id, by, now);
  return r;
}

/** Eat the most filling dish in the bag, if any. */
export function eatDish(doc: LifeDoc): Recipe | null {
  const r = RECIPES.find((x) => has(doc, x.id));
  if (!r) return null;
  take(doc, r.id);
  return r;
}
