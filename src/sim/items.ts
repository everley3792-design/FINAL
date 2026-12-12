/**
 * Things (P8): what characters find, catch, grow and cook. Pure data and
 * pure functions over the shared household bag and the collection log
 * (圖鑑); the sim calls `loot` when an action completes, `tend` when
 * someone gardens and `cook` / `eatDish` in the kitchen.
 */
import type { WorldView } from './actions';
import type { LifeDoc } from './life';

export type ItemKind = 'fish' | 'sea' | 'forage' | 'crop' | 'dish' | 'bug' | 'toy' | 'find';
export const KIND_ZH: Record<ItemKind, string> = { fish: '魚', sea: '海邊', forage: '山野', crop: '農作物', dish: '料理', bug: '蟲蟲', toy: '扭蛋', find: '奇妙發現' };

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
  I('pinecone', '松果', '🌲', 'forage', 1, '秋天和冬天滿地都是，一片一片像鱗片。'),
  I('wild_herb', '野薄荷', '🌿', 'forage', 1, '揉一揉葉子，手上整天都是涼涼的味道。'),
  I('honeycomb', '野蜂巢', '🍯', 'forage', 3, '蜂群搬家後留下的，還滴著蜜。'),
  I('driftwood', '漂流木', '🪵', 'sea', 1, '被浪推上岸的木頭，摸起來滑滑的。'),
  I('maple_leaf', '紅楓葉', '🍁', 'find', 2, '紅得很透，舉起來能看見葉脈。'),
  I('cherry_petal', '櫻花瓣', '🌸', 'find', 2, '春天的第一場風帶來的。'),
  I('snow_crystal', '雪結晶', '❄️', 'find', 3, '落在手套上沒有融化，六個角都完完整整。'),
  I('meteorite', '小隕石', '☄️', 'find', 4, '流星雨的隔天早上在草地上找到的，摸起來還有一點暖。'),
  // crops (garden)
  I('radish', '小蘿蔔', '🥕', 'crop', 1, '紅紅圓圓，長得最快。'),
  I('tomato', '番茄', '🍅', 'crop', 1, '夏天的味道。'),
  I('strawberry', '草莓', '🍓', 'crop', 2, '春天要搶在鳥之前採。'),
  I('pumpkin', '南瓜', '🎃', 'crop', 2, '秋天才長得這麼圓。'),
  I('sunflower', '向日葵', '🌻', 'crop', 2, '總是看著太陽的方向。'),
  I('cabbage', '冬甘藍', '🥬', 'crop', 2, '霜打過反而更甜。'),
  I('golden_tomato', '金番茄', '🍅', 'crop', 4, '照顧得特別好的時候才會長出來。'),
  I('potato', '馬鈴薯', '🥔', 'crop', 1, '挖的時候一串一串跑出來。'),
  I('peas', '豌豆', '🫛', 'crop', 1, '一個豆莢裡排著七顆。'),
  I('corn', '玉米', '🌽', 'crop', 2, '鬍鬚變成咖啡色就熟了。'),
  I('eggplant', '茄子', '🍆', 'crop', 2, '亮紫色的，像擦過的皮鞋。'),
  I('watermelon', '西瓜', '🍉', 'crop', 2, '拍拍看，聲音悶悶的才甜。'),
  I('sweet_potato', '地瓜', '🍠', 'crop', 2, '秋天挖出來，烤一烤整條街都香。'),
  I('spinach', '菠菜', '🥬', 'crop', 1, '冷天也長得很好。'),
  I('lavender', '薰衣草', '💜', 'crop', 2, '紫色的小花穗，曬乾了還是香。'),
  I('giant_pumpkin', '巨無霸南瓜', '🎃', 'crop', 3, '要兩個人才搬得動，大家搶著跟它合照。'),
  I('star_melon', '星紋西瓜', '🍉', 'crop', 4, '瓜皮上的紋路像一片星空。'),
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
  I('potato_salad', '馬鈴薯沙拉', '🥗', 'dish', 1, '壓得綿綿的，加了脆脆的蘿蔔丁。'),
  I('corn_soup', '玉米濃湯', '🥣', 'dish', 2, '一顆一顆玉米粒在湯裡浮浮沉沉。'),
  I('melon_ice', '西瓜冰沙', '🍧', 'dish', 2, '夏天下午最需要的東西。'),
  I('ratatouille', '普羅旺斯燉菜', '🥘', 'dish', 3, '茄子和番茄慢慢燉到軟軟的。'),
  I('roast_potato', '烤地瓜', '🍠', 'dish', 1, '剝開來冒出一大團白煙。'),
  I('pea_soup', '豌豆湯', '🥣', 'dish', 1, '綠綠的，喝起來有春天的味道。'),
  I('quiche', '菠菜鹹派', '🥧', 'dish', 3, '酥皮底，切開來是綠色和黃色的層次。'),
  I('grilled_squid', '烤小卷', '🦑', 'dish', 2, '刷上醬汁烤得捲起來。'),
  I('tuna_bowl', '鮪魚丼', '🍚', 'dish', 3, '早上剛釣到的，鮮甜得不得了。'),
  I('eel_rice', '鰻魚飯', '🍱', 'dish', 4, '雨夜的收穫，醬汁淋得滿滿的。'),
  I('herb_tea', '薄荷茶', '🍵', 'dish', 1, '睡前喝一杯，肚子暖暖的。'),
  I('honey_cake', '蜂蜜蛋糕', '🍰', 'dish', 3, '切開來金黃金黃的，整間屋子都是蜜香。'),
  I('lavender_cookie', '薰衣草餅乾', '🍪', 'dish', 2, '淡淡的紫色，吃起來像花園。'),
  I('meuniere', '奶油煎比目魚', '🐟', 'dish', 3, '煎得外酥內嫩，配一顆馬鈴薯。'),
  I('pear_compote', '糖煮梨', '🍐', 'dish', 1, '煮到半透明，淋一點糖漿。'),
  // bugs (island meadow, forest) — looked at, written down, let go
  I('cabbage_white', '紋白蝶', '🦋', 'bug', 1, '在菜園附近飛來飛去，最常見的蝴蝶。'),
  I('ladybug', '七星瓢蟲', '🐞', 'bug', 1, '數了數，真的是七顆星。'),
  I('dragonfly', '紅蜻蜓', '🪰', 'bug', 1, '停在竿子尖端，一動也不動。'),
  I('snail', '小蝸牛', '🐌', 'bug', 1, '下雨天才出來散步。'),
  I('cicada', '油蟬', '🪲', 'bug', 2, '叫得整個夏天都在震動。'),
  I('cricket', '蟋蟀', '🦗', 'bug', 2, '秋天夜裡在草叢裡唧唧叫。'),
  I('swallowtail', '鳳蝶', '🦋', 'bug', 2, '黑色翅膀上有藍色的光。'),
  I('firefly', '螢火蟲', '✨', 'bug', 3, '夏夜的森林裡，一閃一閃地飛。'),
  I('stag_beetle', '鍬形蟲', '🪲', 'bug', 3, '兩根大角，被看了還很神氣。'),
  I('luna_moth', '月光天蠶蛾', '🦋', 'bug', 4, '淡綠色的大翅膀，只在滿月前後出現。'),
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
  bc_waves: { chance: 0.2, drops: [D('sea_glass', 3), D('bottle_note', 0.6), D('driftwood', 4)] },
  fr_berries: { chance: 0.95, drops: [D('blueberry', 6), D('raspberry', 2.5)] },
  fr_acorns: { chance: 0.95, drops: [D('acorn', 8), D('capped_acorn', 0.8), D('pinecone', 5, S('autumn', 'winter'))] },
  fr_mush: { chance: 0.7, drops: [D('chanterelle', 5), D('fairy_ring', 1.2, (w) => w.hour >= 17 || rain(w)), D('wild_herb', 3)] },
  fr_owl: { chance: 0.25, drops: [D('feather', 1)] },
  fr_hike: { chance: 0.3, drops: [D('clover4', 1, S('spring', 'summer')), D('pretty_stone', 2), D('maple_leaf', 3, S('autumn')), D('honeycomb', 0.6, S('summer', 'autumn')), D('wild_herb', 1.5)] },
  forage: { chance: 0.9, drops: [D('pear', 1)] },
  explore: { chance: 0.3, drops: [D('pretty_stone', 3), D('clover4', 0.6, S('spring', 'summer')), D('feather', 1), D('cherry_petal', 2.5, S('spring')), D('snow_crystal', 1.5, (w) => w.weather === 'snow'), D('meteorite', 0.08, (w) => w.night && w.weather === 'clear')] },
  // V3: bug watching (island meadow by day, forest at dusk) — looked at, written down, let go
  bugs: { chance: 0.85, drops: [
    D('cabbage_white', 6, S('spring', 'summer')), D('ladybug', 5, (w) => w.season !== 'winter'), D('dragonfly', 4, S('summer', 'autumn')), D('snail', 6, rain),
    D('cicada', 3, (w) => S('summer')(w) && !w.night), D('swallowtail', 2, (w) => S('spring', 'summer')(w) && !w.night), D('cricket', 3, (w) => S('autumn')(w) && w.hour >= 16)] },
  fr_bugs: { chance: 0.85, drops: [
    D('ladybug', 3, (w) => w.season !== 'winter'), D('cicada', 3, (w) => S('summer')(w) && !w.night), D('stag_beetle', 1.5, (w) => S('summer')(w) && w.hour >= 18),
    D('firefly', 2.5, (w) => S('summer')(w) && w.night), D('cricket', 3, S('autumn')), D('luna_moth', 0.3, (w) => w.night && S('spring', 'summer')(w)), D('snail', 3, rain)] },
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
  /** the last few dishes the kitchen made (newest first) */
  cooked?: string[];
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
/** Log a sighting without keeping it (bugs are looked at and let go); true the first time. */
export function sight(doc: LifeDoc, id: string, by: string, now: number): boolean {
  const s = stuff(doc);
  const d = s.dex[id];
  if (d) { d.n += 1; return false; }
  s.dex[id] = { t: now, by, n: 1 };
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

export interface CropDef {
  id: string; seasons: string[]; hours: number; yield: [number, number]; seed: string;
  /** a special one that sometimes grows from a well-kept plot (watered in the last half day) */
  rare?: { id: string; chance: number };
}
export const CROPS: CropDef[] = [
  { id: 'radish', seasons: ['spring', 'summer', 'autumn'], hours: 24, yield: [2, 3], seed: '蘿蔔種子' },
  { id: 'strawberry', seasons: ['spring'], hours: 48, yield: [3, 5], seed: '草莓苗' },
  { id: 'tomato', seasons: ['summer'], hours: 40, yield: [3, 4], seed: '番茄種子', rare: { id: 'golden_tomato', chance: 0.15 } },
  { id: 'sunflower', seasons: ['summer'], hours: 56, yield: [1, 1], seed: '向日葵種子' },
  { id: 'pumpkin', seasons: ['autumn'], hours: 72, yield: [1, 2], seed: '南瓜種子', rare: { id: 'giant_pumpkin', chance: 0.18 } },
  { id: 'cabbage', seasons: ['winter', 'autumn'], hours: 60, yield: [1, 2], seed: '甘藍苗' },
  { id: 'potato', seasons: ['spring', 'autumn'], hours: 36, yield: [2, 4], seed: '種薯' },
  { id: 'peas', seasons: ['spring'], hours: 30, yield: [3, 5], seed: '豌豆種子' },
  { id: 'corn', seasons: ['summer'], hours: 50, yield: [2, 3], seed: '玉米種子' },
  { id: 'eggplant', seasons: ['summer', 'autumn'], hours: 44, yield: [2, 3], seed: '茄子苗' },
  { id: 'watermelon', seasons: ['summer'], hours: 80, yield: [1, 1], seed: '西瓜苗', rare: { id: 'star_melon', chance: 0.12 } },
  { id: 'sweet_potato', seasons: ['autumn'], hours: 60, yield: [2, 4], seed: '地瓜藤' },
  { id: 'spinach', seasons: ['autumn', 'winter', 'spring'], hours: 28, yield: [2, 3], seed: '菠菜種子' },
  { id: 'lavender', seasons: ['spring', 'summer'], hours: 48, yield: [2, 3], seed: '薰衣草苗' },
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

export interface TendResult { kind: 'harvest' | 'plant' | 'water'; crop?: string; n?: number;
  /** the crop's special variant came up too (golden tomato, giant pumpkin, star melon) */
  golden?: boolean; rare?: string }

/** One gardening session: harvest what's ripe, else plant an empty plot, else water. */
export function tend(doc: LifeDoc, by: string, now: number, w: WorldView, rand: () => number, bonus = 0): TendResult {
  const g = stuff(doc).garden;
  const ripe = g.find((p) => p.crop && growth(p, now) >= 1);
  if (ripe) {
    const c = CROP.get(ripe.crop!)!;
    const n = c.yield[0] + Math.floor(rand() * (c.yield[1] - c.yield[0] + 1)) + (rand() < bonus ? 1 : 0);
    // a well-kept plot (watered in the last half day) sometimes gives the crop's special one
    const golden = !!c.rare && now - (ripe.watered ?? 0) < 12 * HOUR && rand() < c.rare.chance;
    gain(doc, c.id, by, now, n);
    if (golden) gain(doc, c.rare!.id, by, now);
    g[g.indexOf(ripe)] = {};
    return { kind: 'harvest', crop: c.id, n, golden, rare: golden ? c.rare!.id : undefined };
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
  { id: 'eel_rice', needs: { eel: 1 }, hunger: 0.85, mood: '鰻魚飯的醬汁拌飯最好吃' },
  { id: 'tuna_bowl', needs: { tuna: 1 }, hunger: 0.8, mood: '鮪魚丼鮮甜得說不出話' },
  { id: 'meuniere', needs: { flounder: 1, potato: 1 }, hunger: 0.75, mood: '奶油煎魚好香' },
  { id: 'mushroom_risotto', needs: { chanterelle: 2 }, hunger: 0.7, mood: '野菇燉飯暖暖的' },
  { id: 'ratatouille', needs: { eggplant: 1, tomato: 1 }, hunger: 0.7, mood: '燉菜軟軟的很下飯' },
  { id: 'quiche', needs: { spinach: 2, chanterelle: 1 }, hunger: 0.7, mood: '鹹派的酥皮掉滿桌' },
  { id: 'fish_soup', needs: { mackerel: 1, radish: 1 }, hunger: 0.7, mood: '喝了熱熱的魚湯' },
  { id: 'pumpkin_pie', needs: { pumpkin: 1 }, hunger: 0.6, mood: '南瓜派好香' },
  { id: 'corn_soup', needs: { corn: 2 }, hunger: 0.6, mood: '玉米濃湯喝到見底' },
  { id: 'grilled_fish', needs: { sardine: 2 }, hunger: 0.6, mood: '鹽烤魚皮脆脆的' },
  { id: 'grilled_squid', needs: { squid: 1 }, hunger: 0.55, mood: '烤小卷有海的味道' },
  { id: 'honey_cake', needs: { honeycomb: 1 }, hunger: 0.5, mood: '蜂蜜蛋糕甜到心裡' },
  { id: 'fruit_tart', needs: { strawberry: 2, blueberry: 2 }, hunger: 0.5, mood: '水果塔漂亮得捨不得吃' },
  { id: 'potato_salad', needs: { potato: 1, radish: 1 }, hunger: 0.5, mood: '馬鈴薯沙拉綿綿的' },
  { id: 'roast_potato', needs: { sweet_potato: 1 }, hunger: 0.5, mood: '烤地瓜燙手又香甜' },
  { id: 'pea_soup', needs: { peas: 2 }, hunger: 0.5, mood: '豌豆湯綠綠的很清爽' },
  { id: 'salad', needs: { tomato: 1, radish: 1 }, hunger: 0.45, mood: '自己種的菜特別好吃' },
  { id: 'lavender_cookie', needs: { lavender: 1 }, hunger: 0.35, mood: '薰衣草餅乾香香的' },
  { id: 'berry_jam', needs: { blueberry: 3 }, hunger: 0.35, mood: '果醬甜甜的' },
  { id: 'pear_compote', needs: { pear: 2 }, hunger: 0.35, mood: '糖煮梨滑滑的' },
  { id: 'melon_ice', needs: { watermelon: 1 }, hunger: 0.3, mood: '西瓜冰沙冰到頭痛' },
  { id: 'herb_tea', needs: { wild_herb: 2 }, hunger: 0.15, mood: '薄荷茶喝完很放鬆' },
  { id: 'cookies', needs: {}, hunger: 0.3, mood: '剛烤好的餅乾' },
];
export const RECIPE = new Map(RECIPES.map((r) => [r.id, r]));
export const canMake = (doc: LifeDoc, r: { needs: Record<string, number> }) => Object.entries(r.needs).every(([id, n]) => has(doc, id, n));

/**
 * Cook a dish the bag allows (cookies need nothing). Without `rand`: the
 * finest one. With it, a cook's choice: better dishes are likelier, but
 * whatever was made the last few times gets passed over, so the kitchen
 * doesn't serve the same thing all week.
 */
export function cook(doc: LifeDoc, by: string, now: number, rand?: () => number): Recipe {
  const can = RECIPES.filter((x) => canMake(doc, x));
  const recent = (stuff(doc).cooked ??= []);
  let r = can[0];
  if (rand && can.length > 1) {
    const w = can.map((x) => (x.id === 'cookies' ? 0.15 : x.hunger + (ITEM.get(x.id)?.rare ?? 1) * 0.15) * (recent.includes(x.id) ? 0.2 : 1));
    let k = rand() * w.reduce((a, b) => a + b, 0);
    r = can.find((_, i) => (k -= w[i]) <= 0) ?? can[can.length - 1];
  }
  recent.unshift(r.id);
  recent.length = Math.min(recent.length, 4);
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
