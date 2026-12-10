/**
 * Player-made events: the one-line mode (a sentence, a sound, how often, for
 * whom) and the advanced JSON import/export. Imports are all-or-nothing: the
 * result is either a new full list or a list of problems, never half of each.
 */
import { checkCustom } from './index';
import type { EventDef, Problem } from './schema';

export type Freq = 'often' | 'sometimes' | 'rarely';
export const FREQ_ZH: Record<Freq, string> = { often: '頻繁', sometimes: '經常', rarely: '偶爾' };
const FREQ: Record<Freq, { weight: number; cooldown: number }> = { often: { weight: 3, cooldown: 6 }, sometimes: { weight: 1.5, cooldown: 14 }, rarely: { weight: 0.6, cooldown: 40 } };

export interface Quick { text: string; sfx: string; freq: Freq; who?: string; note?: string }

/** A sentence becomes an event. The character's name can be written as {a}; if it isn't, it goes in front. */
export function quickEvent(q: Quick, taken: Iterable<string>): EventDef {
  const ids = new Set(taken);
  let n = 1;
  while (ids.has(`u:${n}`)) n++;
  const raw = q.text.trim().replace(/[<>]/g, '');
  const text = /\{a\}/.test(raw) ? raw : `{a}${raw}`;
  return {
    id: `u:${n}`, category: 'daily', cast: 1, ...FREQ[q.freq],
    text, sfx: q.sfx.trim() || '♪', note: (q.note?.trim() || '自己的小習慣').slice(0, 40),
    ...(q.who ? { when: { who: q.who } } : {}),
    custom: true,
  };
}

export function freqOf(e: EventDef): Freq {
  return e.weight >= 3 ? 'often' : e.weight >= 1.5 ? 'sometimes' : 'rarely';
}

export type ImportResult = { ok: true; list: EventDef[]; added: number } | { ok: false; problems: Problem[] };

/** Parse JSON (a list, or { events: [...] }), validate against what is already there, and merge. */
export function importCustom(json: string, existing: EventDef[]): ImportResult {
  let data: unknown;
  try { data = JSON.parse(json); } catch { return { ok: false, problems: [{ id: '?', msg: '不是有效的 JSON' }] }; }
  const list = Array.isArray(data) ? data : (data as any)?.events;
  if (!Array.isArray(list)) return { ok: false, problems: [{ id: '?', msg: '找不到事件陣列（可以是 [...] 或 { "events": [...] }）' }] };
  const problems = checkCustom(list, existing);
  if (problems.length) return { ok: false, problems };
  const clean = list.map((e: EventDef) => ({ ...JSON.parse(JSON.stringify(e)), custom: true }));
  return { ok: true, list: [...existing, ...clean], added: clean.length };
}

export const exportCustom = (list: EventDef[]) => JSON.stringify({ format: 'ocs-events', version: 1, events: list.map(({ custom, ...e }) => e) }, null, 2);
