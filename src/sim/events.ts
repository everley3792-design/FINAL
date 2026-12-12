/**
 * Event engine (P7). Pure: picks an event a character is eligible for (time,
 * weather, place, traits, mood, needs, habits, relationship, story so far),
 * applies its effects, writes the journal line and queues follow-ups. Live,
 * the sim calls it every so often per character; offline, the catch-up does.
 */
import type { EventDef, EventStep } from '../content/schema';
import { addMoodlet, clamp, emotion, NEEDS, relKey, remember, type CharLife, type JournalEntry, type LifeDoc } from './life';
import { relOf, stateOf } from './social';
import { isOutdoor, type Place } from '../world/locations';
import { decoOf, homeScore } from '../world/decor';
import { stuff } from './items';
import { mindOf } from './mind';
import { lv, type SkillId } from '../econ/skills';

/** `when.place`: a place id ('out' = the island, 'home' = the house, 'plaza'…), or 'outdoors' = anywhere outside. */
export const placeMatches = (want: string[], p: Place) => want.includes(p) || (want.includes('outdoors') && isOutdoor(p));

export interface EventState {
  /** `${char}|${event}` → last game time it happened */
  last: Record<string, number>;
  /** follow-ups waiting for their time */
  queue: { id: string; char: string; other?: string; at: number }[];
}

export interface EventCtx {
  doc: LifeDoc;
  now: number;
  hour: number;
  weather: string;
  season: string;
  /** today's festival, if any */
  fest?: string | null;
  rand: () => number;
  name: (id: string) => string;
  journal: (e: JournalEntry) => void;
  /** where a character is ('out' / 'home') */
  placeOf: (id: string) => Place;
  /** awake and free to have a little moment */
  free: (id: string) => boolean;
  /** live only: show the event on the character */
  show?: (id: string, steps: EventStep[], who: { a: string; b?: string }) => void;
  /** optional note prefixed to journal lines (offline: 你不在的時候) */
  tag?: string;
}

const HOUR = 3_600_000;
export const evState = (doc: LifeDoc): EventState => (doc.ev ??= { last: {}, queue: [] });

const inHours = (h: number, [from, to]: [number, number]) => (from <= to ? h >= from && h < to : h >= from || h < to);

/** Can `a` (and partner `b`) have this event right now? */
export function eligible(ev: EventDef, ctx: EventCtx, a: string, b?: string): boolean {
  const c = ctx.doc.chars[a];
  if (!c) return false;
  if ((ev.cast === 2) !== !!b) return false;
  const st = evState(ctx.doc);
  const last = st.last[`${a}|${ev.id}`];
  if (last !== undefined && (ev.once || ctx.now - last < ev.cooldown * HOUR)) return false;
  const w = ev.when;
  if (!w) return true;
  if (w.who && w.who !== a) return false;
  if (w.hours && !inHours(ctx.hour, w.hours)) return false;
  if (w.weather && !w.weather.includes(ctx.weather)) return false;
  if (w.season && !w.season.includes(ctx.season)) return false;
  if (w.fest && !(ctx.fest && w.fest.includes(ctx.fest))) return false;
  if (w.place && !placeMatches(w.place, ctx.placeOf(a))) return false;
  if (w.traits && !w.traits.some((t) => c.pers.traits.includes(t))) return false;
  if (w.notTraits && w.notTraits.some((t) => c.pers.traits.includes(t))) return false;
  if (w.emo && !w.emo.includes(emotion(c))) return false;
  if (w.needs) for (const [n, [lo, hi]] of Object.entries(w.needs) as [keyof CharLife['needs'], [number, number]][]) if (c.needs[n] < lo || c.needs[n] > hi) return false;
  if (w.counters) for (const [k, v] of Object.entries(w.counters)) if ((c.counters[k] ?? 0) < v) return false;
  if (w.prereq && !w.prereq.every((p) => st.last[`${a}|${p}`] !== undefined)) return false;
  if (!homeOk(w, ctx.doc) || !mindOk(w, c) || !bagOk(w, ctx.doc)) return false;
  if (w.skill) for (const [k, v] of Object.entries(w.skill)) if (lv(c, k as SkillId) < v) return false;
  if (b) {
    const cb = ctx.doc.chars[b];
    if (!cb) return false;
    const r = ctx.doc.rels[relKey(a, b)];
    if (w.rel && !(r ? w.rel.includes(stateOf(r)) : w.rel.includes('stranger'))) return false;
    if (w.aff !== undefined && (r?.aff ?? 0) < w.aff) return false;
    if (w.fam !== undefined && (r?.fam ?? 0) < w.fam) return false;
    if (r && (stateOf(r) === 'cut' || r.fight?.cold) && !w.rel?.includes(stateOf(r))) return false;
  }
  return true;
}

// V3 conditions: the house, the character's goals and wishes, the bag and the collection log
function homeOk(w: NonNullable<EventDef['when']>, doc: LifeDoc) {
  if (!w.deco && !w.style && w.homeStars === undefined) return true;
  const set = Object.values(decoOf(doc).set);
  if (w.deco && !w.deco.some((d) => set.includes(d))) return false;
  if (!w.style && w.homeStars === undefined) return true;
  const h = homeScore(doc);
  if (w.style && !(h.main && w.style.includes(h.main))) return false;
  return w.homeStars === undefined || h.comfortLv + h.beautyLv >= w.homeStars;
}
function mindOk(w: NonNullable<EventDef['when']>, c: CharLife) {
  if (!w.goal && !w.goalDone && w.wish === undefined) return true;
  const m = mindOf(c);
  if (w.goal && !(m.goal && w.goal.includes(m.goal.id))) return false;
  if (w.goalDone && !(m.done ?? []).some((d) => w.goalDone!.includes(d.id))) return false;
  return w.wish === undefined || w.wish === !!m.want;
}
function bagOk(w: NonNullable<EventDef['when']>, doc: LifeDoc) {
  if (!w.has && !w.dex && w.dexN === undefined) return true;
  const s = stuff(doc);
  if (w.has && !w.has.some((id) => (s.bag[id] ?? 0) > 0)) return false;
  if (w.dex && !w.dex.some((id) => s.dex[id])) return false;
  return w.dexN === undefined || Object.keys(s.dex).length >= w.dexN;
}

const fill = (t: string, A: string, B: string) => t.replace(/\{a\}/g, A).replace(/\{b\}/g, B);

/** Apply an event: effects, journal, memory, follow-ups. */
export function fire(ev: EventDef, ctx: EventCtx, a: string, b?: string) {
  const c = ctx.doc.chars[a];
  if (!c) return;
  const cb = b ? ctx.doc.chars[b] : undefined;
  const st = evState(ctx.doc);
  st.last[`${a}|${ev.id}`] = ctx.now;
  if (b) st.last[`${b}|${ev.id}`] = ctx.now;
  const A = ctx.name(a), B = b ? ctx.name(b) : '';
  const f = ev.effect ?? {};
  for (const [n, v] of Object.entries(f.needs ?? {})) if ((NEEDS as readonly string[]).includes(n)) c.needs[n as keyof CharLife['needs']] = clamp(c.needs[n as keyof CharLife['needs']] + (v as number));
  if (cb) for (const [n, v] of Object.entries(f.needsB ?? {})) if ((NEEDS as readonly string[]).includes(n)) cb.needs[n as keyof CharLife['needs']] = clamp(cb.needs[n as keyof CharLife['needs']] + (v as number));
  if (f.moodlet) addMoodlet(c, { ...f.moodlet, text: fill(f.moodlet.text, A, B), src: b }, ctx.now);
  if (cb && f.moodletB) addMoodlet(cb, { ...f.moodletB, text: fill(f.moodletB.text, A, B), src: a }, ctx.now);
  if (b && (f.aff || f.fam)) {
    const r = relOf(ctx.doc, a, b);
    // warm moments matter less to a pair that is already close (diminishing, like everyday time together)
    if (f.aff) r.aff = Math.max(-1, Math.min(1, r.aff + (f.aff > 0 ? f.aff * (1 - Math.max(0, r.aff) * 0.85) : f.aff)));
    if (f.fam) r.fam = clamp(r.fam + f.fam);
    r.last = ctx.now;
  }
  if (f.memory) {
    remember(c, { t: ctx.now, kind: 'ev:' + ev.id, text: fill(f.memory.text, A, B), with: b ? [b] : [], emo: f.memory.emo, importance: f.memory.importance });
    if (cb && f.memory.both) remember(cb, { t: ctx.now, kind: 'ev:' + ev.id, text: fill(f.memory.text, B, A), with: [a], emo: f.memory.emo, importance: f.memory.importance * 0.8 });
  }
  if (f.counter) c.counters[f.counter] = (c.counters[f.counter] ?? 0) + 1;
  for (const fu of ev.followups ?? []) if (ctx.rand() < fu.chance) st.queue.push({ id: fu.id, char: a, other: b, at: ctx.now + fu.hours * HOUR });
  if (st.queue.length > 40) st.queue.splice(0, st.queue.length - 40);
  if (ev.category !== 'mood') {
    ctx.journal({ t: ctx.now, who: b ? [a, b] : [a], text: fill(ev.text, A, B), sfx: ev.sfx, cmt: fill(ev.note, A, B), dur: ev.dur, star: ev.star, note: ctx.tag, ev: ev.id });
  }
  if (ev.steps?.length) ctx.show?.(a, ev.steps, { a, b });
}

/**
 * Give `a` a little moment: a due follow-up first, otherwise a weighted pick
 * among everything they (and someone nearby, for pair events) qualify for.
 * Returns the event that happened, if any.
 */
export function tryEvent(ctx: EventCtx, a: string, events: EventDef[], byId: Map<string, EventDef>, others: string[]): EventDef | null {
  if (!ctx.free(a)) return null;
  const st = evState(ctx.doc);
  // stale follow-ups (more than two days late) are dropped
  st.queue = st.queue.filter((q) => ctx.now - q.at < 48 * HOUR);
  const due = st.queue.find((q) => q.char === a && q.at <= ctx.now);
  if (due) {
    const ev = byId.get(due.id);
    const ok = ev && (!due.other || ctx.free(due.other)) && eligible(ev, ctx, a, ev.cast === 2 ? due.other ?? pickPartner(ctx, ev, a, others) : undefined);
    if (ok && ev) {
      st.queue.splice(st.queue.indexOf(due), 1);
      fire(ev, ctx, a, ev.cast === 2 ? due.other ?? pickPartner(ctx, ev, a, others) : undefined);
      return ev;
    }
  }
  const pool: { ev: EventDef; b?: string; w: number }[] = [];
  const nearby = others.filter((o) => o !== a && ctx.free(o) && ctx.placeOf(o) === ctx.placeOf(a));
  for (const ev of events) {
    if (ev.cast === 1) { if (eligible(ev, ctx, a)) pool.push({ ev, w: ev.weight }); continue; }
    for (const b of nearby) if (eligible(ev, ctx, a, b)) pool.push({ ev, b, w: ev.weight / nearby.length });
  }
  if (!pool.length) return null;
  let r = ctx.rand() * pool.reduce((s, x) => s + x.w, 0);
  for (const x of pool) {
    r -= x.w;
    if (r <= 0) { fire(x.ev, ctx, a, x.b); return x.ev; }
  }
  const x = pool[pool.length - 1];
  fire(x.ev, ctx, a, x.b);
  return x.ev;
}

function pickPartner(ctx: EventCtx, ev: EventDef, a: string, others: string[]) {
  const ok = others.filter((o) => o !== a && ctx.free(o) && eligible(ev, ctx, a, o));
  return ok.length ? ok[Math.floor(ctx.rand() * ok.length)] : undefined;
}
