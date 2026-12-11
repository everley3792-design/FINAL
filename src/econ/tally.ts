/**
 * Progress tally (P9): one counter store that every quest, achievement and
 * statistic reads. The sim calls `track` when something happens; buckets for
 * "today" and "this week" are keyed by the GAME clock's day index, so moving
 * the in-game clock never breaks the daily systems (legacy bug B5).
 */
import type { LifeDoc } from '../sim/life';

export interface Tally {
  day: number;
  week: number;
  d: Record<string, number>;
  w: Record<string, number>;
  all: Record<string, number>;
  /** distinct things seen, e.g. places visited */
  seen: Record<string, number>;
}

export const weekOf = (day: number) => Math.floor((day + 3) / 7); // weeks start on Monday (day 0 = Thu 1970-01-01)

export function tally(doc: LifeDoc, day?: number): Tally {
  const t = (doc.tally ??= { day: day ?? 0, week: weekOf(day ?? 0), d: {}, w: {}, all: {}, seen: {} });
  if (day !== undefined) roll(t, day);
  return t;
}

/** Move the today/this-week buckets to `day` (a new day — or an earlier one after a manual clock change — starts empty). */
export function roll(t: Tally, day: number) {
  if (t.day !== day) { t.day = day; t.d = {}; }
  const w = weekOf(day);
  if (t.week !== w) { t.week = w; t.w = {}; }
}

export function track(doc: LifeDoc, day: number, metric: string, n = 1) {
  if (!metric || !Number.isFinite(n) || n <= 0) return;
  const t = tally(doc, day);
  t.d[metric] = (t.d[metric] ?? 0) + n;
  t.w[metric] = (t.w[metric] ?? 0) + n;
  t.all[metric] = (t.all[metric] ?? 0) + n;
}

/** Remember a distinct thing (place visited, dish cooked…); returns true the first time. */
export function see(doc: LifeDoc, key: string, at: number): boolean {
  const t = tally(doc);
  if (t.seen[key]) return false;
  t.seen[key] = at;
  return true;
}
export const seenCount = (doc: LifeDoc, prefix: string) => Object.keys(tally(doc).seen).filter((k) => k.startsWith(prefix)).length;
