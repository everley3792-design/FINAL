/**
 * Shop goods (P9): things bought rather than found — gifts that characters
 * react to, food to carry, tools that change how life goes, garden supplies,
 * craft results and festival specials. Collectables (fish, shells, crops,
 * dishes, gacha toys) live in sim/items.ts; both share one bag.
 */
export type GoodKind = 'gift' | 'food' | 'tool' | 'garden' | 'craft' | 'festival';
export const GOOD_KIND_ZH: Record<GoodKind, string> = { gift: '禮物', food: '食物', tool: '工具', garden: '園藝', craft: '手作', festival: '節慶限定' };

export interface GoodDef {
  id: string;
  name: string;
  icon: string;
  kind: GoodKind;
  /** shop price (0 = not sold, e.g. crafts) */
  price: number;
  desc: string;
  /** what kind of character it suits (matched against likes / traits) */
  tags?: string[];
  /** food: hunger restored when eaten */
  hunger?: number;
  /** tools: owned once, changes the game */
  once?: boolean;
  /** festival goods: which festival sells them */
  fest?: string;
}

const G = (id: string, name: string, icon: string, kind: GoodKind, price: number, desc: string, o: Partial<GoodDef> = {}): GoodDef => ({ id, name, icon, kind, price, desc, ...o });

export const GOODS: GoodDef[] = [
  // gifts
  G('bouquet', '小花束', '💐', 'gift', 60, '花店老闆親手綁的，配色很溫柔。', { tags: ['flowers', 'garden', 'nature'] }),
  G('cake', '草莓小蛋糕', '🍰', 'gift', 45, '一口大小，上面一顆草莓。', { tags: ['sweet', 'eat', 'food'] }),
  G('yarn', '毛線球', '🧶', 'gift', 30, '滾來滾去最好玩。', { tags: ['play', 'cozy'] }),
  G('picturebook', '繪本', '📕', 'gift', 80, '一本關於月亮和小貓的書。', { tags: ['books', 'read', 'solo', 'dream'] }),
  G('candle', '香氛蠟燭', '🕯️', 'gift', 70, '點起來有一點點森林的味道。', { tags: ['cozy', 'home', 'rest'] }),
  G('starlamp', '星星小夜燈', '🌟', 'gift', 120, '把星星投在天花板上。', { tags: ['stars', 'night', 'dream'] }),
  G('tea', '茶葉禮盒', '🍵', 'gift', 90, '三種口味的茶葉，附一個小茶匙。', { tags: ['cozy', 'calm', 'eat'] }),
  G('fishsnack', '小魚乾', '🐟', 'gift', 25, '香香脆脆，貓咪不可能拒絕吧？', { tags: ['fish', 'eat', 'food'] }),
  G('musicbox', '音樂盒', '🎵', 'gift', 150, '轉一轉會唱一首小夜曲。', { tags: ['music', 'perform', 'dream'] }),
  G('hairclip', '蝴蝶結髮夾', '🎀', 'gift', 55, '戴上去會想照鏡子。', { tags: ['style', 'showoff'] }),
  G('paints', '水彩組', '🎨', 'gift', 110, '十二色，附一支好用的筆。', { tags: ['art', 'craft', 'create'] }),
  G('puzzle', '拼圖', '🧩', 'gift', 65, '五百片的星空拼圖。', { tags: ['games', 'play', 'solo'] }),
  G('ball', '彈力球', '⚽', 'gift', 35, '可以彈得好高好高。', { tags: ['play', 'exercise', 'sport'] }),
  // food
  G('onigiri', '飯糰', '🍙', 'food', 20, '鮭魚口味，帶在身上餓了就吃。', { hunger: 0.35, tags: ['eat'] }),
  G('croissant', '可頌', '🥐', 'food', 25, '麵包店的招牌，奶油味很香。', { hunger: 0.35, tags: ['eat', 'sweet'] }),
  G('bento', '便當', '🍱', 'food', 45, '有煎蛋和炸雞塊。', { hunger: 0.7, tags: ['eat'] }),
  G('cocoa', '熱可可', '☕', 'food', 30, '冬天喝最好，上面有棉花糖。', { hunger: 0.15, tags: ['sweet', 'cozy'] }),
  // tools (once)
  G('rod', '好釣竿', '🎣', 'tool', 400, '竿子更長、線更細，稀有的魚比較願意上鉤。', { once: true }),
  G('can', '澆水壺', '🪣', 'tool', 250, '一次可以澆整個菜園，作物乾得比較慢。', { once: true }),
  G('toolbox', '工具箱', '🧰', 'tool', 300, '有了它，壞掉的東西一定修得好，也比較不容易壞。', { once: true }),
  G('cookbook', '食譜筆記', '📒', 'tool', 350, '記滿小訣竅，做出來的料理更好吃、更值錢。', { once: true }),
  // garden
  G('fertilizer', '肥料', '🌾', 'garden', 40, '撒在菜園裡，作物會長得快很多。'),
  // festival
  G('lantern', '小燈籠', '🏮', 'festival', 50, '提著它走夜路，影子也跟著暖暖的。', { fest: 'newyear', tags: ['night', 'cozy'] }),
  G('sparkler', '仙女棒', '🎇', 'festival', 30, '點起來會劈哩啪啦地閃。', { fest: 'summer', tags: ['play', 'night'] }),
  G('mooncake', '月餅', '🥮', 'festival', 60, '蛋黃酥口味，要和大家分著吃。', { fest: 'moon', hunger: 0.4, tags: ['eat', 'sweet'] }),
  G('jackolantern', '南瓜燈', '🎃', 'festival', 70, '笑得有點歪的南瓜燈。', { fest: 'harvest', tags: ['play', 'night'] }),
  G('gingerbread', '薑餅人', '🍪', 'festival', 35, '每一個的表情都不一樣。', { fest: 'winter', hunger: 0.25, tags: ['sweet', 'eat'] }),
  G('flowercrown', '花冠', '🌸', 'festival', 80, '用當季的花編的。', { fest: 'spring', tags: ['flowers', 'style'] }),
  // crafts (made at home, not sold in the shop)
  G('shell_necklace', '貝殼項鍊', '📿', 'craft', 0, '用撿來的貝殼串的，每一顆都不一樣。', { tags: ['style', 'sea'] }),
  G('acorn_doll', '橡實娃娃', '🧸', 'craft', 0, '戴著橡實帽子的小人偶。', { tags: ['play', 'nature', 'cozy'] }),
  G('pressed_card', '押花書籤', '🔖', 'craft', 0, '把四葉草和羽毛壓在紙裡。', { tags: ['books', 'nature', 'dream'] }),
  G('windchime', '海玻璃風鈴', '🎐', 'craft', 0, '風一吹，就有海的聲音。', { tags: ['music', 'sea', 'calm'] }),
  G('berry_tart_box', '莓果禮盒', '🎁', 'craft', 0, '把莓果醬裝進漂亮的盒子裡。', { tags: ['sweet', 'eat'] }),
];
export const GOOD = new Map(GOODS.map((g) => [g.id, g]));

/** Crafting recipes: materials from the bag → a craft good. */
export interface CraftDef { id: string; needs: Record<string, number> }
export const CRAFTS: CraftDef[] = [
  { id: 'windchime', needs: { sea_glass: 3 } },
  { id: 'shell_necklace', needs: { scallop: 2, conch: 1 } },
  { id: 'pressed_card', needs: { feather: 1, clover4: 1 } },
  { id: 'acorn_doll', needs: { acorn: 3 } },
  { id: 'berry_tart_box', needs: { berry_jam: 1 } },
];
