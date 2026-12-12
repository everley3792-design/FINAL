/**
 * Gifts and wishes (P9). Every character has their own taste: what their
 * traits and free-text likes point to, plus a small personal quirk nobody
 * can guess — so the player learns it by giving things, and the discovered
 * reactions are remembered per character (圖鑑-style 「喜好」).
 */
import type { CharacterRecord } from '../sim/character';
import type { CharLife } from '../sim/life';
import { TRAIT } from '../sim/personality';
import { ITEM, type ItemKind } from '../sim/items';
import { GOOD, GOODS } from './goods';

/** −2 討厭 … 2 超喜歡 */
export type Taste = -2 | -1 | 0 | 1 | 2;
export const TASTE_ZH: Record<Taste, string> = { [-2]: '討厭', [-1]: '不太喜歡', 0: '普通', 1: '喜歡', 2: '超喜歡' } as Record<Taste, string>;
export const TASTE_ICON: Record<Taste, string> = { [-2]: '😖', [-1]: '😕', 0: '🙂', 1: '😊', 2: '😍' } as Record<Taste, string>;

const KIND_TAGS: Record<ItemKind, string[]> = {
  fish: ['fish', 'eat', 'sea'], sea: ['sea', 'collect', 'calm'], forage: ['nature', 'eat'], crop: ['garden', 'eat', 'nature'],
  dish: ['eat', 'cozy'], toy: ['play', 'collect'], find: ['collect', 'dream'], bug: ['nature', 'collect', 'play'],
};
export const tagsOf = (id: string): string[] => GOOD.get(id)?.tags ?? (ITEM.get(id) ? KIND_TAGS[ITEM.get(id)!.kind] : []);

/** free-text likes → gift tags */
const WORDS: [RegExp, string[]][] = [
  [/甜|點心|蛋糕|糖|餅/, ['sweet']], [/魚/, ['fish']], [/花|植物|草|葉/, ['flowers', 'garden', 'nature']], [/書|故事|字|讀/, ['books']],
  [/星|夜|月/, ['stars', 'night']], [/毛毯|軟|被窩|暖|睡|打盹/, ['cozy', 'rest']], [/海|貝|浪/, ['sea']], [/畫|手作|做|縫/, ['art', 'craft', 'create']],
  [/音樂|歌|唱|琴/, ['music', 'perform']], [/玩|遊戲|球|跑/, ['play', 'games', 'sport']], [/蝴蝶結|打扮|衣|飾|漂亮/, ['style']], [/吃|飯|零食|食/, ['eat', 'food']],
  [/雨|安靜|茶/, ['calm']], [/散步|冒險|探險/, ['nature', 'explore']], [/夢/, ['dream']],
];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** How much this character likes this thing (deterministic per character & item). */
export function tasteScore(rec: Pick<CharacterRecord, 'id' | 'persona'>, c: CharLife, item: string): number {
  const tags = tagsOf(item);
  let v = 0;
  for (const t of tags) {
    for (const tr of c.pers.traits) { const k = TRAIT.get(tr)?.likes?.[t]; if (k) v += Math.log(k) * 0.9; }
    for (const s of rec.persona.likes) for (const [re, ts] of WORDS) if (re.test(s) && ts.includes(t)) v += 0.75;
    for (const s of rec.persona.dislikes) for (const [re, ts] of WORDS) if (re.test(s) && ts.includes(t)) v -= 1.1;
  }
  if (c.pers.traits.includes('foodie') && tags.includes('eat')) v += 0.5;
  if (c.pers.traits.includes('possessive') || c.pers.traits.includes('generous')) v += 0.1;
  const rare = ITEM.get(item)?.rare ?? (GOOD.get(item)?.price ?? 0) / 60;
  v += Math.min(0.5, rare * 0.12);
  if (item === 'old_boot') v -= 1.2;
  // a personal quirk: everyone has a few surprising loves and dislikes
  v += (hash(rec.id + ':' + item) - 0.5) * 1.5;
  return v;
}

export function taste(rec: Pick<CharacterRecord, 'id' | 'persona'>, c: CharLife, item: string): Taste {
  const v = tasteScore(rec, c, item);
  return v >= 1.15 ? 2 : v >= 0.4 ? 1 : v > -0.45 ? 0 : v > -1.1 ? -1 : -2;
}

export const giftable = (id: string) => (ITEM.has(id) || (GOOD.has(id) && !GOOD.get(id)!.once));

/** Effect of a gift on the receiver: mood value, fun/social gain. */
export function giftEffect(t: Taste) {
  return { mood: [-0.15, -0.05, 0.08, 0.18, 0.32][t + 2], fun: [0, 0.02, 0.08, 0.15, 0.25][t + 2] };
}

/** Pick something they'd wish for: something they like that can be bought or found now. */
export function pickWish(rec: Pick<CharacterRecord, 'id' | 'persona'>, c: CharLife, rand: () => number, festival?: string | null): string | null {
  const pool = [
    ...GOODS.filter((g) => (g.kind === 'gift' || g.kind === 'food' || (g.kind === 'festival' && g.fest === festival))).map((g) => g.id),
    ...['bream', 'conch', 'sea_glass', 'raspberry', 'chanterelle', 'feather', 'pretty_stone', 'strawberry', 'cookies', 'fish_soup', 'berry_jam', 'fruit_tart', 'toy_bunny', 'toy_whale', 'toy_fox'],
  ];
  const liked = pool.map((id) => ({ id, v: tasteScore(rec, c, id) })).filter((x) => x.v >= 0.4).sort((a, b) => b.v - a.v).slice(0, 8);
  if (!liked.length) return null;
  return liked[Math.floor(rand() * liked.length)].id;
}

export const WISH_DAYS = 3;
export const WISH_REWARD = 60;
