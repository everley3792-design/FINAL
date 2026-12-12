/**
 * All event content in one book: the built-in packs plus the player's own
 * events (kept in the save). Player events are validated before they get in.
 */
import { DAILY } from './daily';
import { INTERACTIONS } from './interactions';
import { MOODS } from './moods';
import { checkPack, type EventDef, type Problem } from './schema';
import { SPECIAL } from './special';
import { PLACE_EVENTS } from './places';
import { FEST_EVENTS } from './festivals';
import { MOMENTS } from './moments';

export const BUILTIN: EventDef[] = [...DAILY, ...SPECIAL, ...INTERACTIONS, ...MOODS, ...PLACE_EVENTS, ...FEST_EVENTS, ...MOMENTS];
export const BUILTIN_IDS = new Set(BUILTIN.map((e) => e.id));

export class EventBook {
  all: EventDef[] = BUILTIN;
  byId = new Map<string, EventDef>(BUILTIN.map((e) => [e.id, e]));

  /** Replace the player's events (assumed already validated). */
  setCustom(list: EventDef[] = []) {
    this.all = [...BUILTIN, ...list.map((e) => ({ ...e, custom: true }))];
    this.byId = new Map(this.all.map((e) => [e.id, e]));
  }
}

/**
 * Validate player events against each other and the built-ins. Ids may not
 * shadow a built-in or repeat; followups/prereqs may point at either.
 */
export function checkCustom(list: unknown, existing: EventDef[] = []): Problem[] {
  if (!Array.isArray(list)) return [{ id: '?', msg: '必須是事件陣列' }];
  if (list.length > 300) return [{ id: '?', msg: '一次最多 300 條' }];
  const problems = checkPack([...existing, ...list], BUILTIN_IDS);
  for (const e of list as any[]) if (typeof e?.id === 'string' && BUILTIN_IDS.has(e.id)) problems.push({ id: e.id, msg: '和內建事件的 id 重複' });
  return problems;
}
