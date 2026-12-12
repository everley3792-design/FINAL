/**
 * The one way money and things change hands (P9).
 *
 * `transact` checks everything first, then applies coins, bag items, the
 * receipt and the caller's own flag (quest claimed, listing sold…) to the
 * same in-memory document; the caller saves that document once, in one
 * IndexedDB transaction. So a receipt can never be stored without its flag,
 * nothing pays twice, and every refusal says why (legacy bug B3).
 */
import type { SaveDoc } from '../core/save';
import type { LifeDoc } from '../sim/life';
import { gain, ITEM, RECIPES, stuff } from '../sim/items';
import { CRAFTS, GOOD, GOODS, type GoodDef } from './goods';
import { track } from './tally';
import { DECO_BY, decoOf, owned } from '../world/decor';
import { workValue, worksOf } from '../sim/works';

export type TxFail = 'duplicate' | 'insufficient' | 'missing' | 'invalid' | 'not_ready' | 'owned' | 'unavailable';
export type TxResult = { ok: true } | { ok: false; reason: TxFail; msg: string };
const fail = (reason: TxFail, msg: string): TxResult => ({ ok: false, reason, msg });

export const isThing = (id: string) => ITEM.has(id) || GOOD.has(id);
export const nameOf = (id: string) => ITEM.get(id)?.name ?? GOOD.get(id)?.name ?? id;
export const iconOf = (id: string) => ITEM.get(id)?.icon ?? GOOD.get(id)?.icon ?? '📦';

export function life(save: SaveDoc): LifeDoc {
  return (save.life ??= { lastTick: Date.now(), chars: {}, rels: {}, journal: [], proposals: [] });
}
export const bagOf = (save: SaveDoc) => stuff(life(save)).bag;
export const count = (save: SaveDoc, id: string) => bagOf(save)[id] ?? 0;
export const owns = (save: SaveDoc, tool: string) => count(save, tool) > 0;

export interface Tx {
  coins?: number;
  /** + to add, − to take (bag) */
  items?: Record<string, number>;
  /** who it is for (dex "found by") */
  by?: string;
  /** the caller's own state change, applied in the same step */
  also?: (s: SaveDoc) => void;
}

export function transact(save: SaveDoc, rid: string, src: string, tx: Tx, now: number, day: number): TxResult {
  const coins = Math.round(tx.coins ?? 0);
  if (!rid || !Number.isFinite(coins)) return fail('invalid', '這筆交易的資料不正確');
  const L = save.ledger;
  if (L.receipts.includes(rid)) return fail('duplicate', '這筆已經處理過了，不會重複發放');
  if (coins < 0 && L.coins + coins < 0) return fail('insufficient', `金幣不夠（還差 ${-(L.coins + coins)}）`);
  // checks only read: a refused transaction leaves the document exactly as it was
  const held = save.life?.stuff?.bag ?? {};
  for (const [id, n] of Object.entries(tx.items ?? {})) {
    if (!Number.isInteger(n) || !isThing(id)) return fail('invalid', `不認得的物品：${id}`);
    if (n < 0 && (held[id] ?? 0) + n < 0) return fail('missing', `包包裡的${nameOf(id)}不夠（需要 ${-n}，有 ${held[id] ?? 0}）`);
  }
  // all checks passed: apply everything together
  L.coins = Math.min(9_999_999, L.coins + coins);
  const lf = life(save);
  const bag = bagOf(save);
  for (const [id, n] of Object.entries(tx.items ?? {})) {
    if (n > 0 && ITEM.has(id)) gain(lf, id, tx.by ?? 'shop', now, n);
    else { bag[id] = Math.min(999, (bag[id] ?? 0) + n); if (bag[id] <= 0) delete bag[id]; }
  }
  L.receipts.push(rid);
  if (L.receipts.length > 5000) L.receipts.splice(0, L.receipts.length - 5000);
  L.log.unshift({ t: now, src, amount: coins, rid });
  L.log.length = Math.min(L.log.length, 200);
  if (coins > 0) track(lf, day, 'earn', coins);
  if (coins < 0) track(lf, day, 'spend', -coins);
  tx.also?.(save);
  return { ok: true };
}

// ---------------------------------------------------------------- prices

const RARE_VALUE = [0, 12, 30, 80, 250];

/** What the shop pays for one of these (0 = can't be sold). */
export function value(id: string, cookbook = false): number {
  const it = ITEM.get(id);
  if (it) {
    if (it.kind !== 'dish') return RARE_VALUE[it.rare];
    const r = RECIPES.find((x) => x.id === id);
    const base = r && Object.keys(r.needs).length ? Object.entries(r.needs).reduce((s, [k, n]) => s + value(k) * n, 0) * 1.4 + 25 : 18;
    return Math.round(base * (cookbook ? 1.25 : 1));
  }
  const g = GOOD.get(id);
  if (!g || g.once) return 0;
  if (g.kind === 'craft') {
    const c = CRAFTS.find((x) => x.id === id)!;
    return Math.round(Object.entries(c.needs).reduce((s, [k, n]) => s + value(k, cookbook) * n, 0) * 1.6 + 15);
  }
  return Math.round(g.price * 0.4);
}

// ---------------------------------------------------------------- shop

/** Small seeded generator (stable per day). */
export function seeded(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export interface Offer { good: GoodDef; price: number; featured?: boolean }

/** Today's shop: everything regular, three 每日精選 at 30% off, festival specials while one is on. */
export function shopToday(day: number, festival?: string | null): Offer[] {
  const r = seeded(day + 17);
  const pool = GOODS.filter((g) => g.price > 0 && !g.once && (g.kind === 'gift' || g.kind === 'food' || g.kind === 'garden'));
  const featured = new Set<string>();
  while (featured.size < 3) featured.add(pool[Math.floor(r() * pool.length)].id);
  return GOODS.filter((g) => g.price > 0 && (g.kind !== 'festival' || g.fest === festival)).map((g) => ({
    good: g, price: featured.has(g.id) ? Math.round(g.price * 0.7) : g.price, featured: featured.has(g.id) || undefined,
  }));
}

export function buy(save: SaveDoc, id: string, n: number, day: number, now: number, festival?: string | null): TxResult {
  const o = shopToday(day, festival).find((x) => x.good.id === id);
  if (!o) return fail('unavailable', '今天沒有賣這個');
  if (!Number.isInteger(n) || n < 1 || n > 99) return fail('invalid', '數量不正確');
  if (o.good.once && (owns(save, id) || n > 1)) return fail('owned', `已經有${o.good.name}了`);
  const lf = life(save);
  return transact(save, `buy:${now}:${id}:${save.ledger.log.length}`, `購買${o.good.name}`, { coins: -o.price * n, items: { [id]: n }, also: () => track(lf, day, 'buy', n) }, now, day);
}

export function sell(save: SaveDoc, id: string, n: number, day: number, now: number): TxResult {
  const v = value(id, owns(save, 'cookbook'));
  if (!v) return fail('unavailable', `${nameOf(id)}不收購`);
  if (!Number.isInteger(n) || n < 1) return fail('invalid', '數量不正確');
  const lf = life(save);
  return transact(save, `sell:${now}:${id}:${save.ledger.log.length}`, `賣出${nameOf(id)}`, { coins: v * n, items: { [id]: -n }, also: () => track(lf, day, 'sell', n) }, now, day);
}

// ---------------------------------------------------------------- creations (V4)

/** Sell a painting, song or poem at the workshop stall (once: the receipt is the work itself). Hung and favourite works stay home. */
export function sellWork(save: SaveDoc, workId: string, day: number, now: number): TxResult {
  const lf = life(save);
  const st = worksOf(lf);
  const w = st.list.find((x) => x.id === workId);
  if (!w) return fail('invalid', '找不到這件作品');
  if (w.hung) return fail('unavailable', '掛在家裡的畫不賣');
  if (w.fav) return fail('unavailable', '收藏起來的作品不賣（先取消收藏）');
  if (w.lib) return fail('unavailable', '在圖書館展出的作品不賣（先帶回家）');
  return transact(save, `work:${w.id}:${w.t}`, `賣出〈${w.title}〉`, { coins: workValue(w), also: () => { st.list.splice(st.list.indexOf(w), 1); track(lf, day, 'sellwork'); } }, now, day);
}

// ---------------------------------------------------------------- decoration (V2)

/** Buy a piece of decoration: owned once, ever (the receipt is the piece itself). */
export function buyDeco(save: SaveDoc, id: string, day: number, now: number): TxResult {
  const def = DECO_BY.get(id);
  if (!def) return fail('invalid', '不認得這件家具');
  const lf = life(save);
  if (owned(lf, id)) return fail('owned', `已經有${def.name}了`);
  return transact(save, `deco:${id}`, `購買${def.name}`, { coins: -def.price, also: () => { decoOf(lf).own.push(id); track(lf, day, 'buy', 1); } }, now, day);
}
