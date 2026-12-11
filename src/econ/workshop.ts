/**
 * 工坊 (P9): a little stall in town where the player lists things the island
 * made or found. Visitors buy over game time — the closer the asking price is
 * to what it's worth, the sooner. Listing takes the item out of the bag, and
 * a sale pays and removes the listing in the same transaction (`ws:<id>`),
 * so a listing can never sell twice or vanish without paying.
 */
import type { SaveDoc } from '../core/save';
import { life, nameOf, owns, transact, value, type TxResult } from './econ';
import { track } from './tally';

export interface Listing { id: string; item: string; price: number; at: number }
export interface Stall { list: Listing[]; seq: number; at: number }
export const MAX_LISTINGS = 6;

export const stall = (save: SaveDoc): Stall => (life(save).stall ??= { list: [], seq: 0, at: 0 });

/** What a listing is fairly worth at the stall (better than the shop's buy-back). */
export const fair = (save: SaveDoc, item: string) => Math.max(1, Math.round(value(item, owns(save, 'cookbook')) * 1.6 + 6));

export function listItem(save: SaveDoc, item: string, price: number, now: number, day: number): TxResult {
  const s = stall(save);
  if (s.list.length >= MAX_LISTINGS) return { ok: false, reason: 'invalid', msg: `攤位最多放 ${MAX_LISTINGS} 樣` };
  if (!value(item)) return { ok: false, reason: 'unavailable', msg: `${nameOf(item)}不能上架` };
  const p = Math.round(price);
  if (!(p >= 1 && p <= fair(save, item) * 3)) return { ok: false, reason: 'invalid', msg: `價格要在 1～${fair(save, item) * 3} 之間` };
  const id = `L${++s.seq}`;
  return transact(save, `wsl:${id}:${now}`, `工坊上架${nameOf(item)}`, { items: { [item]: -1 }, also: () => s.list.push({ id, item, price: p, at: now }) }, now, day);
}

export function unlist(save: SaveDoc, id: string, now: number, day: number): TxResult {
  const s = stall(save);
  const l = s.list.find((x) => x.id === id);
  if (!l) return { ok: false, reason: 'missing', msg: '這個商品已經不在攤位上了' };
  return transact(save, `wsu:${id}:${now}`, `工坊下架${nameOf(l.item)}`, { items: { [l.item]: 1 }, also: () => { s.list = s.list.filter((x) => x !== l); } }, now, day);
}

/** Hourly chance that a listing sells. */
export function saleRate(save: SaveDoc, l: Listing) {
  const r = fair(save, l.item) / l.price;
  return Math.min(0.6, 0.07 * r * r * r);
}

/** Advance the stall to `now` (game time); returns what sold. */
export function tickStall(save: SaveDoc, now: number, day: number, rand: () => number): Listing[] {
  const s = stall(save);
  const h = s.at ? Math.min(48, Math.max(0, (now - s.at) / 3_600_000)) : 0;
  s.at = now;
  if (!h || !s.list.length) return [];
  const sold: Listing[] = [];
  for (const l of [...s.list]) {
    if (rand() >= 1 - Math.exp(-saleRate(save, l) * h)) continue;
    const r = transact(save, `ws:${l.id}`, `工坊賣出${nameOf(l.item)}`, {
      coins: l.price,
      also: () => { s.list = s.list.filter((x) => x.id !== l.id); track(life(save), day, 'ws_sold'); track(life(save), day, 'sell'); },
    }, now, day);
    if (r.ok) sold.push(l);
    else if (r.reason === 'duplicate') s.list = s.list.filter((x) => x.id !== l.id); // already paid once: never again
  }
  return sold;
}
