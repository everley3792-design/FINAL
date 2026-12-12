/**
 * Simulation core. Runs on a fixed 10 Hz tick in GAME time (decoupled from
 * rendering), owns the LifeDoc, and turns Utility-AI choices into generic
 * actor commands. Rendering never decides anything; the sim never draws.
 */
import { dayOf, hash01, type GameClock } from '../core/clock';
import type { CharacterRecord } from './character';
import { Actor, clearPath, randomSpot, walkable } from '../world/actor';
import { SPOT, usableDeco } from '../world/spots';
import { DECO_BY, decoOf, homeScore, opinion, owned, reaction, wantFor } from '../world/decor';
import { ACTION, indoor, narrate, placeOf, type ActionDef, type WorldView } from './actions';
import type { Place } from '../world/space';
import { isOpen, isOutdoor, linkOf, LOC_IDS as TOWN_PLACES, NEXT, pathTo } from '../world/locations';
import { inBedTime, pick, prefsFromLikes, scoreAll, sleepWindow, type Agent, type Choice } from './brain';
import {
  addMoodlet, clamp, dailyHealth, emotion, fadeMemories, growthCheck, newCharLife, NEEDS, pruneMoodlets, rel, remember, tickNeeds,
  type CharLife, type Identity, type JournalEntry, type LifeDoc, type Need, type Rel,
} from './life';
import { derivePersonality, gaitParams, hashStr } from './personality';
import {
  avoids, chatBeat, compat01, dailySocial, duePlans, fight, grow, keepPlan, makeUp, meet, nameFor, relOf, resolveRel, setIdentity, stateOf, witnessJealousy,
  type SocialCtx,
} from './social';
import type { Face } from '../render/rig';
import type { SceneKind } from '../content/theater';
import { EventBook } from '../content/index';
import type { EventDef } from '../content/schema';
import { tryEvent, type EventCtx } from './events';
import { age, defOf, furn, isDirty, keyOfSpot, tidyUp, wear } from '../world/furniture';
import { canMake, cook, CROP, eatDish, gain, has, ITEM, rainOn, roll, sight, stuff, take, tend } from './items';
import { CRAFTS, GOOD } from '../econ/goods';
import { pickWish, WISH_DAYS } from '../econ/gifts';
import { festivalOn, gathering } from '../econ/festivals';
import { see, track } from '../econ/tally';
import { makeWork, MAKES, onShow, SHOW_MAX, workLine, type Work } from './works';
import { awayLetter, mailDaily, type Letter, type MailCtx } from './mail';
import { gainMul, learn, lv, SKILL, xpOf } from '../econ/skills';
import { JOB } from '../econ/jobs';
import { experience, explain, fillGoal, GOAL, goalProgress, mindDaily, mindOf, mutter, replanIfRewound, type GoalCtx, type GoalDef } from './mind';

const TICK = 0.1; // seconds of real time per sim step
const HOUR = 3_600_000;

const EMO_ICON: Record<string, string> = { happy: '😊', content: '🙂', excited: '🤩', inspired: '💡', bored: '😑', lonely: '🥺', tired: '😪', hungry: '🍙', sad: '😢', grumpy: '😤', embarrassed: '😳', sick: '🤧', scared: '😨' };
const NEED_EMOTE: Partial<Record<Need, string>> = { hunger: '🍙', energy: '😪', social: '💬', hygiene: '🛁', fun: '😑', comfort: '🪑' };

const ARGUE = ['你怎麼這樣說啦！', '哼，不想理你了。', '明明就是你的錯……', '我才沒有！'];
const MAKEUP = ['那個……對不起啦。', '我們和好好不好？', '上次是我不對。'];
const SICK = ['哈啾！', '頭暈暈的……', '好想躺著……'];

interface Run { tag: string; started: number; doing: number; outcome?: 'good' | 'argue'; secs: number; resp?: boolean }

export class Sim {
  doc!: LifeDoc;
  private acc = 0;
  private slow = 0;
  private seq = 0;
  private runs = new Map<string, Run>();
  private recent = new Map<string, string[]>();
  private emoteIn = new Map<string, number>();
  /** "While you were away" summary from the last catch-up. */
  awaySummary: string | null = null;
  onChange?: () => void;
  /** settings: may characters fall in love (global switch) */
  romanceOn: () => boolean = () => true;
  /** a big moment happened live (小劇場 hook) */
  onScene?: (kind: SceneKind, a: string, b: string) => void;
  /** characters a scene is directing: the sim keeps its hands off them */
  private held = new Set<string>();
  private agedAt = 0;
  /** furniture state changed (stage redraws it) */
  onFurn?: () => void;
  /** V4: someone finished a painting, a song or a poem (the game plays a fresh song if it is on screen) */
  onCreate?: (w: Work) => void;
  /** V4: letters just arrived in the mailbox */
  onMail?: (ls: Letter[]) => void;
  /** every event the island knows (built-in + the player's own) */
  events = new EventBook();
  /** an event just happened live (UI may react) */
  onEvent?: (ev: EventDef, a: string) => void;
  private evAt = new Map<string, number>();
  /** randomness source (tests inject a seeded one) */
  rand: () => number = Math.random;
  /** a character finished a life goal (the game grants a reward) */
  onGoal?: (id: string, goal: string, day: number, at: number) => void;
  private prefCache = new Map<string, { key: string; prefs: Record<string, number> }>();
  /** a shift was worked: the game pays the wage (receipt-deduped, once a day) */
  onWork?: (id: string, job: string, day: number, at: number) => void;
  /** where each actor was last second (visit tracking) */
  private lastPlace = new Map<string, Place>();

  constructor(private clock: GameClock, private actors: () => Actor[], private records: () => CharacterRecord[]) {}

  // ---------------------------------------------------------------- setup

  attach(doc: LifeDoc) {
    this.doc = doc;
    this.events.setCustom(doc.custom);
    for (const r of this.records()) this.ensure(r);
    const now = this.clock.now();
    const gap = now - doc.lastTick;
    if (gap > 20 * 60_000) this.catchUp(gap / HOUR);
    doc.lastTick = now;
    // anything mid-action when the app closed restarts fresh
    for (const c of Object.values(doc.chars)) c.act = undefined;
  }

  ensure(r: CharacterRecord): CharLife {
    let c = this.doc.chars[r.id];
    if (!c) {
      const pers = derivePersonality(r.id, r.persona.sliders, r.persona.traits);
      // choices made in the creator win over derived quirks; locked traits are respected by growth
      const ex = r.persona.extra as { quirks?: Record<string, unknown>; locked?: string[] };
      if (ex?.quirks) Object.assign(pers.quirks, ex.quirks);
      if (Array.isArray(ex?.locked)) pers.locked = ex.locked.filter((t) => pers.traits.includes(t));
      c = this.doc.chars[r.id] = newCharLife(pers, this.clock.dayIndex());
    }
    // a newcomer (or a character from an older save) gets a goal and a plan for the rest of today
    if (!c.mind) {
      for (const n of mindDaily(this.goalCtx(r.id), r.name, this.world(), (x) => this.name(x), this.rand, this.clock.hour())) {
        this.journal({ t: this.clock.now(), who: [r.id], text: n.text, cmt: n.kind === 'goal-new' ? '新的心願' : undefined });
      }
    }
    return c;
  }

  /** Wire a freshly spawned actor to the sim. */
  bind(a: Actor) {
    const c = this.ensure(a.rec);
    a.brain = (x) => this.decide(x);
    a.onPetted = (x) => this.petted(x);
    a.rig.setGait?.(gaitParams(c.pers.quirks));
    a.petFace = bashful(c) ? 'shy' : 'happy';
  }

  life(id: string) { return this.doc.chars[id]; }

  /** Everything the social engine needs, for this moment. */
  social(note?: string, at?: number): SocialCtx {
    return {
      doc: this.doc,
      now: at ?? this.clock.now(),
      rand: this.rand,
      name: (id) => this.name(id),
      journal: (e) => this.journal(note ? { ...e, note: e.note ? `${note}・${e.note}` : note } : e),
      romance: this.romanceOn(),
      scene: at === undefined ? this.onScene : undefined,
      witnesses: (a, b) => {
        const A = this.actors();
        const pa = A.find((x) => x.rec.id === a);
        if (!pa) return this.records().map((r) => r.id).filter((x) => x !== a && x !== b && this.rand() < 0.3);
        return A.filter((o) => o.rec.id !== a && o.rec.id !== b && o.place === pa.place && Math.hypot(o.x - pa.x, o.y - pa.y) < 420).map((o) => o.rec.id);
      },
    };
  }
  /** Event-engine context for this moment (live) or for a past hour (catch-up). */
  eventCtx(o: { at?: number; hour?: number; note?: string; placeOf?: (id: string) => Place; free?: (id: string) => boolean } = {}): EventCtx {
    const at = o.at ?? this.clock.now();
    return {
      doc: this.doc, now: at, hour: o.hour ?? this.clock.hour(), weather: this.clock.weather(at), season: this.clock.season(), fest: festivalOn(new Date(at))?.id ?? null, rand: this.rand,
      name: (id) => this.name(id),
      journal: (e) => this.journal(e),
      placeOf: o.placeOf ?? ((id) => this.actors().find((x) => x.rec.id === id)?.place ?? 'out'),
      free: o.free ?? ((id) => this.freeForEvent(id)),
      tag: o.note,
    };
  }

  /** awake, on screen, not directed, not with the player, not mid-conversation */
  private freeForEvent(id: string) {
    const a = this.actors().find((x) => x.rec.id === id);
    const c = this.doc.chars[id];
    if (!a || !c || a.body === 'sleep' || a.controlled || this.held.has(id)) return false;
    const d = c.act ? ACTION.get(c.act.id) : undefined;
    return !(c.act?.by === 'player' || d?.social || d?.body === 'sleep');
  }

  /** Every 40–100 game minutes, each character may have a little moment. */
  private liveEvents(now: number) {
    const A = this.actors();
    for (const a of A) {
      const id = a.rec.id;
      const due = this.evAt.get(id);
      if (due === undefined || due - now > 3 * HOUR) { this.evAt.set(id, now + (15 + this.rand() * 45) * 60_000); continue; }
      if (now < due) continue;
      this.evAt.set(id, now + (40 + this.rand() * 60) * 60_000);
      if (this.rand() > 0.6 || !this.freeForEvent(id)) continue;
      const near = A.filter((o) => o !== a && o.place === a.place && !o.hidden && Math.hypot(o.x - a.x, o.y - a.y) < 420).map((o) => o.rec.id);
      const ev = tryEvent(this.eventCtx(), id, this.events.all, this.events.byId, near);
      if (!ev) continue;
      if (ev.category === 'mood') a.emote(EMO_ICON[ev.effect?.moodlet?.emo ?? 'content'] ?? '💭');
      else {
        a.say(ev.sfx, 2.6);
        const b = this.doc.ev?.last && ev.cast === 2 ? near.find((o) => this.doc.ev!.last[`${o}|${ev.id}`] === now) : undefined;
        if (b) A.find((x) => x.rec.id === b)?.emote('❗');
      }
      this.onEvent?.(ev, id);
    }
  }

  /** Replace the player's events (validated by the caller). */
  setCustomEvents(list: EventDef[]) {
    this.doc.custom = list;
    this.events.setCustom(list);
    this.onChange?.();
  }

  name(id: string) { return this.records().find((r) => r.id === id)?.name ?? '?'; }

  world(): WorldView {
    const hour = this.clock.hour();
    const f = festivalOn(this.clock.date());
    const day = this.clock.dayIndex();
    return { hour, weather: this.clock.weather(), season: this.clock.season(), night: hour < 5.5 || hour >= 19.5, dow: this.clock.date().getDay(), day, fest: f?.id ?? null, gather: gathering(f, hour), ...this.decoView(day) };
  }

  /** The furniture the brain can use (and which of it is new). */
  private decoView(day: number): { deco: Set<string>; decoNew: Set<string> } {
    const deco = usableDeco(this.doc), at = this.doc.deco?.at ?? {};
    return { deco, decoNew: new Set([...deco].filter((id) => (at[id] ?? -9) >= day - 1)) };
  }

  /**
   * V2: a piece of decoration was just put in place. Everyone has an
   * opinion (style taste + what they are into); whoever is home says so,
   * the strongest feelings go in the journal, and whoever had wished for it
   * is over the moon. A usable piece starts with their opinion as a taste.
   */
  /** How much someone would like a piece (−1…1; a wished-for piece is 1). */
  decoOpinion(id: string, pieceId: string): number {
    const c = this.doc.chars[id], def = DECO_BY.get(pieceId);
    if (!c || !def) return 0;
    return mindOf(c).want?.id === pieceId ? 1 : opinion(c.pers.dims, this.prefsOf(id), def);
  }

  /** The piece someone is wishing for, if any. */
  decoWant(id: string): string | undefined {
    const c = this.doc.chars[id];
    return c ? mindOf(c).want?.id : undefined;
  }

  decoPlaced(id: string) {
    const def = DECO_BY.get(id);
    if (!def) return;
    const now = this.clock.now(), today = this.clock.dayIndex();
    const seen = (decoOf(this.doc).seen ??= {});
    if (seen[id] === today) { this.onChange?.(); return; }
    seen[id] = today;
    let wrote = 0;
    for (const r of this.records()) {
      const c = this.doc.chars[r.id];
      if (!c) continue;
      const m = mindOf(c);
      const wanted = m.want?.id === id;
      const v = wanted ? 1 : opinion(c.pers.dims, this.prefsOf(r.id), def);
      const re = reaction(r.name, def, v, Math.random());
      const a = this.actors().find((x) => x.rec.id === r.id);
      if (a?.place === 'home') a.say(wanted ? '是我想要的那個！' : re.say, 2.6);
      if (wanted) {
        m.want = undefined;
        this.journal({ t: now, who: [r.id], text: `${r.name}一直想要的${def.name}終於來了！高興得在屋子裡轉圈圈。`, star: true, cmt: '家具心願實現了' });
        addMoodlet(c, { id: 'deco', text: `家裡有了${def.name}`, emo: 'excited', v: 0.4, hours: 24 }, now);
        remember(c, { t: now, kind: 'deco', text: `家裡終於有了${def.name}`, with: [], emo: 'happy', importance: 0.6 });
      } else if (re.mood) {
        addMoodlet(c, { id: 'deco', text: re.mood > 0 ? `喜歡新的${def.name}` : `不太習慣新的${def.name}`, emo: re.mood > 0 ? 'happy' : 'grumpy', v: re.mood > 0 ? 0.2 : -0.08, hours: re.mood > 0 ? 12 : 6 }, now);
        if (wrote < 2) { this.journal({ t: now, who: [r.id], text: re.text }); wrote++; }
      }
      if (def.act) { const t = (m.taste ??= {}); t[def.act] ??= Math.max(-0.3, Math.min(0.3, v * 0.25)); }
    }
    this.onChange?.();
  }

  // ---------------------------------------------------------------- tick

  /** Called every render frame with real dt; runs fixed sim steps. */
  frame(dt: number) {
    this.acc = Math.min(1, this.acc + dt);
    while (this.acc >= TICK) {
      this.acc -= TICK;
      this.step();
    }
  }

  private step() {
    const now = this.clock.now();
    let dh = (now - this.doc.lastTick) / HOUR;
    this.doc.lastTick = now;
    if (dh < 0) dh = 0;
    if (dh > 2) { this.catchUp(dh, true); dh = 0; } // big manual time jump: settle coarsely
    const actors = this.actors();
    for (const a of actors) {
      const c = this.doc.chars[a.rec.id];
      if (!c) continue;
      const crowd = actors.filter((o) => o !== a && o.place === a.place && Math.hypot(o.x - a.x, o.y - a.y) < 240).length;
      const asleep = a.body === 'sleep' || c.act?.id === 'sleep_home';
      tickNeeds(c, dh, crowd, asleep);
      this.track(a, c, now);
    }
    if (this.clock.dayIndex() > this.doc.chars[Object.keys(this.doc.chars)[0]]?.lastDay) this.daily();
    this.slow += TICK;
    if (this.slow >= 1) { this.slow = 0; this.second(now); }
  }

  /** Once per real second: moods → faces, emotes, cleanup. */
  private second(now: number) {
    this.runPlans(now);
    this.keepApart(now);
    this.liveEvents(now);
    if (this.agedAt) age(this.doc, Math.max(0, now - this.agedAt) / HOUR);
    this.agedAt = now;
    const wx = this.clock.weather();
    if (wx === 'rain' || wx === 'storm') rainOn(this.doc, now); // rain waters the garden
    for (const a of this.actors()) {
      const c = this.doc.chars[a.rec.id];
      if (!c) continue;
      const was = this.lastPlace.get(a.rec.id);
      if (was !== a.place) { this.lastPlace.set(a.rec.id, a.place); if (was) this.visited(a.place, now); }
      pruneMoodlets(c, now);
      const e = emotion(c);
      a.baseFace = (e === 'sick' || e === 'sad' || e === 'lonely' || e === 'tired' ? 'sad' : e === 'grumpy' ? 'grumpy' : 'normal') as Face;
      a.speedMul = c.ill ? 0.7 : c.needs.energy < 0.2 ? 0.82 : 1;
      // thought bubbles
      const left = (this.emoteIn.get(a.rec.id) ?? 4 + Math.random() * 6) - 1;
      this.emoteIn.set(a.rec.id, left);
      if (left > 0 || a.body === 'sleep' || a.body === 'walk') continue;
      this.emoteIn.set(a.rec.id, 7 + Math.random() * 9);
      const def = c.act && ACTION.get(c.act.id);
      if (def?.emotes && this.runs.get(a.rec.id)?.doing) a.emote(this.runs.get(a.rec.id)?.outcome === 'argue' ? '💢' : def.emotes[Math.floor(Math.random() * def.emotes.length)]);
      else if (c.ill && Math.random() < 0.5) a.say(SICK[Math.floor(Math.random() * SICK.length)], 2.2);
      else {
        const low = NEEDS.filter((n) => c.needs[n] < 0.25 && NEED_EMOTE[n]).sort((x, y) => c.needs[x] - c.needs[y])[0];
        if (low) a.emote(NEED_EMOTE[low]!);
        else if (Math.random() < 0.08) a.say(a.line('idle'), 3);
      }
    }
    this.onChange?.();
  }

  private apartAt = new Map<string, number>();
  /**
   * Cut ties or a cold war: when the two end up close on the island, they turn
   * away; the one less willing to face it walks off (if just idling about).
   */
  private keepApart(now: number) {
    const A = this.actors();
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j];
      if (a.place !== b.place || a.hidden || b.hidden || Math.hypot(a.x - b.x, a.y - b.y) > 170) continue;
      if (!avoids(this.doc, a.rec.id, b.rec.id) || this.held.has(a.rec.id) || this.held.has(b.rec.id)) continue;
      const key = a.rec.id + '|' + b.rec.id;
      if (now - (this.apartAt.get(key) ?? 0) < 90_000 * this.clock.s.speed) continue;
      this.apartAt.set(key, now);
      const ca = this.doc.chars[a.rec.id], cb = this.doc.chars[b.rec.id];
      if (!ca || !cb) continue;
      const [go, stay] = ca.pers.dims.confront <= cb.pers.dims.confront ? [a, b] : [b, a];
      for (const [x, o] of [[go, stay], [stay, go]] as const) {
        if (x.body === 'sleep' || x.controlled) continue;
        if (this.doc.chars[x.rec.id]?.act) { x.emote('💢'); continue; }
        const away: 1 | -1 = x.x >= o.x ? 1 : -1;
        const cmds: Parameters<Actor['plan']>[0] = [{ k: 'act', body: 'idle', face: 'grumpy', dur: 1.4, facing: away }];
        if (x === go) {
          const p = randomSpot(x.place);
          if (walkable(x.x + away * 260, x.y, x.place, 30) && clearPath(x.x, x.y, x.x + away * 260, x.y, x.place)) cmds.push({ k: 'walk', x: x.x + away * 260, y: x.y });
          else cmds.push({ k: 'walk', x: p.x, y: p.y });
        }
        x.plan(cmds);
      }
      go.say(this.rand() < 0.5 ? '哼。' : '……', 2);
    }
  }

  /** Plans whose time has come: everyone free heads there; the meeting itself is the social engine's. */
  private runPlans(now: number) {
    for (const plan of duePlans(this.doc, now)) {
      const all = [plan.from, ...plan.to];
      const present: string[] = [];
      for (const id of all) {
        const a = this.actors().find((x) => x.rec.id === id);
        const c = this.doc.chars[id];
        if (!c || this.held.has(id)) continue;
        if (!a) { if (!inBedTime(this.clock.hour(), c.pers.traits)) present.push(id); continue; }
        const busy = a.body === 'sleep' || c.act?.by === 'player' || a.controlled;
        if (busy && !(c.pers.dims.responsible > 0.6 && a.body !== 'sleep')) continue;
        present.push(id);
        if (ACTION.get(plan.act)) { this.finish(a, false); this.execute(a, { act: ACTION.get(plan.act)!, score: 1 }, 'ai'); }
      }
      keepPlan(this.social(), plan, now - plan.at > 3 * HOUR ? [] : present);
    }
  }

  // ---------------------------------------------------------------- deciding

  agents(): Agent[] {
    return this.actors().map((a) => {
      const c = this.doc.chars[a.rec.id];
      // Friends may interrupt a daydream, never a meal, a nap, a bath or a player's request.
      const d = c?.act ? ACTION.get(c.act.id) : undefined;
      const interruptible = !d || (!d.social && !indoor(d) && !d.tags.includes('eat') && d.body !== 'sleep' && c.act?.by !== 'player');
      return {
        id: a.rec.id, name: a.rec.name, life: c, x: a.x, y: a.y, place: a.place,
        approachable: !!c && !a.culled && !a.controlled && a.body !== 'sleep' && interruptible && !this.held.has(a.rec.id),
        prefs: prefsFromLikes(a.rec.persona.likes, a.rec.persona.dislikes),
      };
    }).filter((g) => g.life);
  }

  /** Free-text likes → tag weights, cached per character until the persona changes. */
  private prefsOf(id: string): Record<string, number> {
    const r = this.records().find((x) => x.id === id);
    if (!r) return {};
    const key = r.persona.likes.join('|') + '#' + r.persona.dislikes.join('|');
    const hit = this.prefCache.get(id);
    if (hit && hit.key === key) return hit.prefs;
    const prefs = prefsFromLikes(r.persona.likes, r.persona.dislikes);
    this.prefCache.set(id, { key, prefs });
    return prefs;
  }

  /** What the mind needs to judge goals and plans for one character. */
  private goalCtx(id: string): GoalCtx {
    return { c: this.doc.chars[id], doc: this.doc, self: id, others: this.records().map((r) => r.id).filter((x) => x !== id && this.doc.chars[x]), prefs: this.prefsOf(id) };
  }

  /** The current life goal with its progress, for the status sheet. */
  goalView(id: string): { def: GoalDef; v: number; target: number; who?: string } | null {
    const g = this.doc.chars[id]?.mind?.goal;
    const def = g && GOAL.get(g.id);
    if (!g || !def) return null;
    return { def, v: Math.min(g.target, goalProgress(g, this.goalCtx(id))), target: g.target, who: g.who };
  }

  /** Top choices for one character (used by the brain and the "想做的事" UI). */
  choices(id: string): Choice[] {
    const ags = this.agents();
    const self = ags.find((g) => g.id === id);
    if (!self) return [];
    return scoreAll(self, ags, this.world(), this.doc, this.recent.get(id) ?? []);
  }

  /** Hand characters to a scene (finishing whatever they were doing), or take them back. */
  hold(ids: string[], on: boolean) {
    for (const id of ids) {
      if (!on) { this.held.delete(id); continue; }
      this.held.add(id);
      const a = this.actors().find((x) => x.rec.id === id);
      if (a) this.finish(a, false);
    }
  }

  private decide(a: Actor) {
    const c = this.doc.chars[a.rec.id];
    if (!c || c.act || this.held.has(a.rec.id)) return;
    replanIfRewound(this.goalCtx(a.rec.id), this.world(), (x) => this.name(x), this.rand);
    const ch = pick(this.choices(a.rec.id));
    if (ch) {
      const why = explain(a.rec.id, c, ch.act, this.world(), this.doc, ch.partner, (x) => this.name(x), this.prefsOf(a.rec.id));
      mindOf(c).thought = { act: ch.act.id, with: ch.partner, why, t: this.clock.now() };
      this.execute(a, ch, 'ai');
      // now and then a strong reason is said out loud
      const line = Math.random() < 0.12 ? mutter(why, c) : null;
      if (line && !a.hidden) a.say(line, 2.4);
    } else this.stroll(a);
  }

  private stroll(a: Actor) {
    // indoors with nothing to do: usually wander back outside
    if (a.place === 'home' && Math.random() < 0.6) { this.goTo(a, 'out'); return; }
    // in town with nothing to do: drift home now and then, or wander to a neighbouring place
    if (a.place !== 'home' && a.place !== 'out') {
      const r = Math.random();
      if (r < 0.25 || !isOpen(a.place, this.clock.date().getHours())) { this.goTo(a, 'out'); return; }
      if (r < 0.4) { const n = NEXT[a.place].filter((x) => isOpen(x, this.clock.date().getHours())); if (n.length) { this.goTo(a, n[Math.floor(Math.random() * n.length)]); return; } }
    }
    const p = randomSpot(a.place);
    a.command({ k: 'walk', x: p.x, y: p.y });
  }

  /** Commands that bring `a` to `place`: through the house door and/or along town gates. */
  private route(a: Actor, place: Place, tag?: string): Parameters<Actor['plan']>[0] {
    if (a.place === place) return [];
    const cmds: Parameters<Actor['plan']>[0] = [];
    let cur = a.place;
    for (const next of pathTo(cur, place)) {
      if ((cur === 'home' && next === 'out') || (cur === 'out' && next === 'home')) {
        const door = SPOT.get(cur === 'home' ? 'idoor' : 'door')!.use[0];
        cmds.push({ k: 'walk', x: door.x, y: door.y, tag }, { k: cur === 'home' ? 'exit' : 'enter', tag });
      } else {
        const g = linkOf(cur, next)!.gate;
        cmds.push({ k: 'walk', x: g.x, y: g.y, tag }, { k: 'travel', to: next, tag });
      }
      cur = next;
    }
    return cmds;
  }

  /** Player sent a character somewhere (house tap / ground tap across the door / world map). */
  goTo(a: Actor, place: Place, p?: { x: number; y: number }) {
    this.finish(a, false);
    const cmds = this.route(a, place);
    const q = p ?? randomSpot(place);
    if (!p && place === 'home') { const sp = SPOT.get('table')!.use[0]; q.x = sp.x; q.y = sp.y + 60; }
    cmds.push({ k: 'walk', x: q.x, y: q.y });
    a.plan(cmds);
  }

  /** Player asked a character to do something (pie menu / status sheet). */
  doAction(id: string, actionId: string): boolean {
    const a = this.actors().find((x) => x.rec.id === id);
    const def = ACTION.get(actionId);
    if (!a || !def) return false;
    let partner: string | undefined;
    if (def.at === 'partner') {
      partner = this.choices(id).find((ch) => ch.act.id === actionId)?.partner;
      if (!partner) { a.say('現在找不到人一起耶……', 2.4); return false; }
    }
    this.finish(a, false);
    this.execute(a, { act: def, partner, score: 1 }, 'player');
    return true;
  }

  private execute(a: Actor, ch: Choice, by: 'ai' | 'player') {
    const c = this.doc.chars[a.rec.id];
    const def = ch.act;
    const tag = `${def.id}#${++this.seq}`;
    const secs = def.secs[0] + Math.random() * (def.secs[1] - def.secs[0]);
    const now = this.clock.now();
    let x = a.x, y = a.y, face: 1 | -1 | undefined, elev: number | undefined;

    if (def.at === 'partner') {
      const p = this.actors().find((o) => o.rec.id === ch.partner);
      const pc = p && this.doc.chars[p.rec.id];
      if (!p || !pc) return this.stroll(a);
      this.finish(p, false);
      const side = a.x < p.x ? -1 : 1;
      x = p.x + side * 30;
      y = p.y + 2;
      if (!walkable(x, y, p.place)) { x = p.x - side * 30; }
      pc.act = { id: def.id, phase: 'do', spot: 'partner', x: p.x, y: p.y, startAt: now, endAt: 0, partner: a.rec.id, by };
      this.runs.set(p.rec.id, { tag: 'resp:' + tag, started: now, doing: now, secs: secs + 20, resp: true });
      // a bashful character meeting someone they barely know goes pink
      const timid = bashful(pc) && rel(this.doc, a.rec.id, p.rec.id).fam < 0.35;
      p.plan([{ k: 'act', body: def.social === 'play' ? 'hop' : 'idle', face: def.social === 'care' ? 'normal' : timid ? 'shy' : undefined, dur: secs + 20, lookAt: a.rec.id, tag: 'resp:' + tag }]);
      p.emote(def.social === 'care' ? '🥹' : '❗');
      a.plan([
        ...this.route(a, p.place, tag),
        { k: 'walk', x, y, tag },
        { k: 'act', body: def.body, dur: secs, lookAt: p.rec.id, tag },
      ]);
    } else {
      const place = def.at === 'wander' && isOutdoor(a.place) ? a.place : placeOf(def) ?? a.place;
      if (def.at === 'wander') ({ x, y } = randomSpot(place));
      else if (def.at !== 'here') {
        const sp = SPOT.get(def.at)!;
        const used = new Set(Object.values(this.doc.chars).filter((o) => o !== c && o.act?.spot === def.at).map((o) => `${o.act!.x},${o.act!.y}`));
        const slot = sp.use.find((u) => !used.has(`${u.x},${u.y}`)) ?? sp.use[0];
        x = slot.x; y = slot.y; face = slot.face; elev = slot.elev;
      }
      const cmds = this.route(a, place, tag);
      if (cmds.length || Math.hypot(x - a.x, y - a.y) > 4) cmds.push({ k: 'walk', x, y, tag });
      cmds.push({ k: 'act', body: def.body, face: def.face, dur: def.untilHour ? Infinity : secs, facing: face, elev, tag });
      a.plan(cmds);
    }

    let endAt = 0;
    if (def.untilHour) {
      const { wake } = sleepWindow(c.pers.traits);
      const d = this.clock.date();
      d.setHours(wake, Math.floor(Math.random() * 40), 0, 0);
      endAt = d.getTime();
      if (endAt <= now) endAt += 24 * HOUR;
      if (!inBedTime(this.clock.hour(), c.pers.traits)) endAt = now + (1.5 + Math.random()) * HOUR; // emergency nap
    }
    c.act = { id: def.id, phase: 'go', spot: def.at === 'partner' ? 'partner' : String(def.at), x, y, startAt: now, endAt, partner: ch.partner, by };
    this.runs.set(a.rec.id, { tag, started: now, doing: 0, secs });
    const rec = this.recent.get(a.rec.id) ?? [];
    rec.unshift(def.id);
    this.recent.set(a.rec.id, rec.slice(0, 5));
    if (def.id === 'sleep_home') a.emote('🌙');
  }

  // ---------------------------------------------------------------- tracking

  private track(a: Actor, c: CharLife, now: number) {
    const act = c.act;
    const run = this.runs.get(a.rec.id);
    if (!act || !run) return;
    const def = ACTION.get(act.id)!;
    const tagNow = a.curTag;

    if (run.resp) {
      // responder: released by the initiator, or interrupted by the player
      if (tagNow !== run.tag) { c.act = undefined; this.runs.delete(a.rec.id); }
      return;
    }

    if (!run.doing && tagNow === run.tag && a.body !== 'walk' && (a.body === def.body || def.at === 'partner')) {
      run.doing = now;
      act.phase = 'do';
      if (def.social) this.socialStart(a, c, def, run);
    }
    if (act.endAt && run.doing && now >= act.endAt) {
      // timed by the game clock (sleep): the sim ends it
      this.complete(a, c, def, run, 1);
      a.plan([{ k: 'wake' }]);
      return;
    }
    if (tagNow !== run.tag) {
      const ok = a.lastEnd.tag === run.tag && a.lastEnd.ok;
      const frac = ok ? 1 : run.doing ? Math.min(1, (now - run.doing) / Math.max(1, run.secs * 1000 * this.clock.s.speed)) : 0;
      this.complete(a, c, def, run, ok ? 1 : frac);
    }
  }

  /** Stop tracking (player interrupt etc.) and apply partial effects. */
  private finish(a: Actor, _ok: boolean) {
    const c = this.doc.chars[a.rec.id];
    const run = this.runs.get(a.rec.id);
    if (!c?.act || !run) { if (c) c.act = undefined; return; }
    if (run.resp) { c.act = undefined; this.runs.delete(a.rec.id); return; }
    const def = ACTION.get(c.act.id)!;
    this.complete(a, c, def, run, run.doing ? 0.5 : 0);
  }

  private complete(a: Actor, c: CharLife, def: ActionDef, run: Run, frac: number) {
    const now = this.clock.now();
    const partnerId = c.act?.partner;
    c.act = undefined;
    this.runs.delete(a.rec.id);
    if (partnerId) this.release(partnerId, run.tag);
    if (a.body === 'sleep' && !a.busy) a.command({ k: 'wake' }); // a nap ran out
    if (frac <= 0) return;

    const argue = run.outcome === 'argue';
    // furniture: a dirty piece gives less; using it wears it (P8)
    const fk = keyOfSpot(def.at);
    const fmul = (fk && isDirty(furn(this.doc, fk)) ? defOf(fk).dirtyMul ?? 1 : 1) * gainMul(c, def.id, def.tags, !!def.social);
    for (const [n, g] of Object.entries(def.gain) as [Need, number][]) c.needs[n] = clamp(c.needs[n] + g * frac * (g > 0 ? fmul : 1) * (argue && n === 'social' ? -0.5 : 1));
    // V2: time at home is more restful in a comfortable home
    if (a.place === 'home') { const lvC = homeScore(this.doc).comfortLv; if (lvC) c.needs.comfort = clamp(c.needs.comfort + 0.015 * lvC * frac); }
    const worn = fk && a.place === 'home' && frac >= 0.6 ? wear(this.doc, fk, c.pers.traits, Math.random) : null;
    if (worn && fk) {
      const d = defOf(fk);
      a.say(worn === 'broken' ? `欸？${d.brokenName}……` : `${d.dirtyName}…`, 2.6);
      if (worn === 'broken') this.journal({ t: now, who: [a.rec.id], text: `${a.rec.name}發現${d.name}壞了：${d.brokenName}。`, sfx: worn === 'broken' ? '喀嚓' : undefined });
      this.onFurn?.();
    }
    for (const t of def.tags) c.counters[t] = (c.counters[t] ?? 0) + 1;
    c.counters['a:' + def.id] = (c.counters['a:' + def.id] ?? 0) + 1;
    if (this.world().night) c.counters.night = (c.counters.night ?? 0) + 1;
    if (this.clock.weather() === 'rain' && !indoor(def)) c.counters.rainedOn = (c.counters.rainedOn ?? 0) + 1;
    if (frac < 0.6) return;
    this.did(a.rec.id, a.rec.name, c, def, partnerId, now, this.world());
    const found = !partnerId ? this.things(a.rec.id, a.rec.name, c, def, now, this.world(), Math.random) : null;
    if (found) {
      if (found.icon) a.emote(found.icon);
      this.journal({ t: now, who: [a.rec.id], text: found.text, sfx: def.sfx?.[0], star: found.star, dur: Math.round((now - run.started) / 60_000) });
      return;
    }

    const pc = partnerId ? this.doc.chars[partnerId] : undefined;
    const A = a.rec.name, B = partnerId ? this.name(partnerId) : '';
    if (pc && partnerId) {
      const r = relOf(this.doc, a.rec.id, partnerId);
      r.chats++;
      if (argue) {
        this.journal({ t: now, who: [a.rec.id, partnerId], text: `${A}和${B}吵架了，兩個人都氣鼓鼓的。`, sfx: '哼！', star: true });
        return;
      }
      for (const [n, g] of Object.entries(def.gain) as [Need, number][]) if (n === 'social' || n === 'fun') pc.needs[n] = clamp(pc.needs[n] + g * 0.8);
      const ctx = this.social();
      const told = def.social === 'makeup' && makeUp(ctx, a.rec.id, partnerId);
      grow(ctx, a.rec.id, partnerId, def.social === 'makeup' ? 'makeup' : (def.social ?? 'chat'));
      if (def.social === 'care') {
        addMoodlet(pc, { id: 'cared', text: `${A}來關心我`, emo: 'happy', v: 0.3, hours: 8, src: a.rec.id }, now);
        remember(pc, { t: now, kind: 'cared', text: `生病時${A}來照顧我`, with: [a.rec.id], emo: 'happy', importance: 0.6 });
      } else if (def.social === 'makeup') {
        remember(c, { t: now, kind: 'makeup', text: `和${B}和好了`, with: [partnerId], emo: 'content', importance: 0.6 });
        if (told) return;
      } else {
        addMoodlet(c, { id: 'chat', text: `和${B}${def.label}`, emo: 'happy', v: 0.15, hours: 3, src: partnerId }, now);
        addMoodlet(pc, { id: 'chat', text: `和${A}${def.label}`, emo: 'happy', v: 0.15, hours: 3, src: a.rec.id }, now);
        if (r.chats === 1) {
          remember(c, { t: now, kind: 'first', text: `第一次和${B}${def.label}`, with: [partnerId], emo: 'happy', importance: 0.5 });
          remember(pc, { t: now, kind: 'first', text: `第一次和${A}${def.label}`, with: [a.rec.id], emo: 'happy', importance: 0.5 });
        }
        // somebody's sweetheart may be watching…
        for (const x of witnessJealousy(ctx, a.rec.id, partnerId, ctx.witnesses?.(a.rec.id, partnerId) ?? [])) {
          const w = this.actors().find((o) => o.rec.id === x);
          if (w && w.body !== 'sleep') { w.say('哼……', 2.4); w.baseFace = 'grumpy'; }
        }
        // the conversation may turn into a little story (nickname, secret, gossip, invitation…)
        if (def.social === 'chat' || def.social === 'play' || def.social === 'share') {
          const beat = chatBeat(ctx, a.rec.id, partnerId);
          if (beat) return;
        }
      }
    } else if (def.importance) {
      remember(c, { t: now, kind: def.id, text: def.label, with: [], emo: 'happy', importance: def.importance });
    }
    const loud = !!partnerId || !!def.importance || Math.random() < 0.45;
    if (loud) {
      const tpl = def.narr[Math.floor(Math.random() * def.narr.length)];
      this.journal({ t: now, who: partnerId ? [a.rec.id, partnerId] : [a.rec.id], text: narrate(tpl, A, B, SPOT.get(def.at as any)?.name ?? ''), sfx: def.sfx?.[Math.floor(Math.random() * def.sfx.length)], dur: Math.round((now - run.started) / 60_000) });
    }
  }

  private release(id: string, tag: string) {
    const p = this.actors().find((x) => x.rec.id === id);
    const run = this.runs.get(id);
    if (!p || !run?.resp || run.tag !== 'resp:' + tag) return;
    this.runs.delete(id);
    const pc = this.doc.chars[id];
    if (pc) pc.act = undefined;
    if (p.curTag === run.tag) p.plan([]);
  }

  /** Decide how a social action goes, the moment both are together. */
  private socialStart(a: Actor, c: CharLife, def: ActionDef, run: Run) {
    const pid = c.act?.partner;
    const p = pid ? this.actors().find((x) => x.rec.id === pid) : undefined;
    const pc = pid ? this.doc.chars[pid] : undefined;
    if (!p || !pc || !pid) return;
    const argue = def.social === 'chat' || def.social === 'play' ? argueChance(c, pc, relOf(this.doc, a.rec.id, pid)) : 0;
    meet(this.social(), a.rec.id, pid);
    if (this.rand() < argue) {
      run.outcome = 'argue';
      const now = this.clock.now();
      fight(this.social(), a.rec.id, pid);
      for (const [x, other, oname] of [[c, pid, this.name(pid)], [pc, a.rec.id, a.rec.name]] as const) {
        addMoodlet(x, { id: 'argue', text: `跟${oname}吵架了`, emo: 'grumpy', v: -0.3 - x.pers.dims.sensitive * 0.2, hours: 6 + x.pers.dims.sensitive * 6, src: other }, now);
        remember(x, { t: now, kind: 'argue', text: `和${oname}吵架`, with: [other], emo: 'grumpy', importance: 0.6 });
      }
      a.plan([{ k: 'act', body: 'idle', face: 'grumpy', dur: 4, lookAt: pid, tag: run.tag }]);
      p.plan([{ k: 'act', body: 'idle', face: 'grumpy', dur: 4.5, lookAt: a.rec.id, tag: this.runs.get(pid)?.tag }]);
      a.say(ARGUE[Math.floor(Math.random() * ARGUE.length)], 2.6);
      run.secs = 4;
    } else {
      run.outcome = 'good';
      const nick = nameFor(this.social(), a.rec.id, pid);
      if (def.social === 'makeup') a.say(MAKEUP[Math.floor(Math.random() * MAKEUP.length)], 2.6);
      else if (nick !== this.name(pid) && this.rand() < 0.5) a.say(`「${nick}」！`, 2.2);
      else if (def.social === 'care') a.say('你還好嗎？', 2.2);
      else if (def.emotes) a.emote(def.emotes[0]);
    }
  }

  // ---------------------------------------------------------------- player touch

  private petted(a: Actor) {
    const c = this.doc.chars[a.rec.id];
    if (!c) return;
    const now = this.clock.now();
    const shy = c.pers.traits.includes('touchshy') && !c.moodlets.some((m) => m.id === 'petted');
    if (shy) addMoodlet(c, { id: 'startled', text: '突然被摸，嚇一跳', emo: 'embarrassed', v: -0.05, hours: 0.5 }, now);
    addMoodlet(c, { id: 'petted', text: '被你摸摸', emo: 'happy', v: 0.2, hours: 2 }, now);
    c.needs.social = clamp(c.needs.social + 0.06);
    c.needs.comfort = clamp(c.needs.comfort + 0.04);
    c.counters.petted = (c.counters.petted ?? 0) + 1;
    if (c.counters.petted % 8 === 1) this.journal({ t: now, who: [a.rec.id], text: shy ? `你摸了摸${a.rec.name}，牠嚇了一跳，然後又湊了過來。` : bashful(c) ? `你摸了摸${a.rec.name}，牠害羞得把臉埋起來，尾巴卻搖個不停。` : `你摸了摸${a.rec.name}，牠舒服得瞇起了眼睛。`, sfx: '呼嚕呼嚕' });
  }

  /**
   * Interactions that happened on the Android desktop while the app was in
   * the background (already validated and merged per character + kind).
   * One reaction per session: twenty strokes are a good petting, not twenty.
   */
  desktop(e: { kind: 'pet' | 'toss' | 'wake' | 'drop'; id: string; n: number; t: number }) {
    const c = this.doc.chars[e.id];
    if (!c) return;
    const now = this.clock.now();
    const name = this.name(e.id);
    const k = Math.min(1, Math.log2(1 + e.n) / 5);
    c.counters['desk_' + e.kind] = (c.counters['desk_' + e.kind] ?? 0) + e.n;
    if (e.kind === 'pet') {
      addMoodlet(c, { id: 'petted', text: '在桌面上被你摸摸', emo: 'happy', v: 0.12 + 0.12 * k, hours: 3 }, now);
      c.needs.social = clamp(c.needs.social + 0.04 + 0.08 * k);
      c.needs.comfort = clamp(c.needs.comfort + 0.03 + 0.05 * k);
      c.counters.petted = (c.counters.petted ?? 0) + e.n;
      this.journal({ t: now, who: [e.id], text: bashful(c) ? `${name}在你的桌面上散步，被你摸了 ${e.n} 下，害羞得一直躲到視窗後面。` : `${name}在你的桌面上散步，被你摸了 ${e.n} 下，心情好得不得了。`, sfx: '呼嚕呼嚕', note: '桌面寵物' });
    } else if (e.kind === 'toss') {
      const dizzy = e.n >= 4;
      addMoodlet(c, dizzy ? { id: 'tossed', text: '在桌面上被拋來拋去', emo: 'grumpy', v: -0.08, hours: 1 } : { id: 'tossed', text: '在桌面上飛了一下', emo: 'excited', v: 0.06, hours: 1 }, now);
      c.needs.fun = clamp(c.needs.fun + (dizzy ? 0.02 : 0.06));
      this.journal({ t: now, who: [e.id], text: dizzy ? `${name}在桌面上被你拋了 ${e.n} 次，頭暈暈的，有點不高興。` : `${name}在桌面上被你拋起來，落地時還轉了一圈。`, sfx: dizzy ? '咕嚕咕嚕……' : '咻——', note: '桌面寵物' });
    } else if (e.kind === 'wake') {
      addMoodlet(c, { id: 'woken', text: '在桌面上睡覺被吵醒', emo: 'tired', v: -0.05, hours: 1 }, now);
    }
  }

  // ---------------------------------------------------------------- daily & offline

  private daily() {
    const today = this.clock.dayIndex();
    const now = this.clock.now();
    for (const r of this.records()) {
      const c = this.doc.chars[r.id];
      if (!c || c.lastDay >= today) continue;
      const days = Math.min(3, today - c.lastDay);
      c.lastDay = today;
      fadeMemories(c, days);
      const h = dailyHealth(c, (c.counters.rainedOn ?? 0) > 6);
      c.counters.rainedOn = 0;
      if (h === 'caught') {
        addMoodlet(c, { id: 'ill', text: c.ill?.kind === 'tummy' ? '肚子痛' : '感冒了', emo: 'sick', v: -0.25, hours: 24 }, now);
        remember(c, { t: now, kind: 'ill', text: c.ill?.kind === 'tummy' ? '吃壞肚子' : '感冒了', with: [], emo: 'sick', importance: 0.4 });
        this.journal({ t: now, who: [r.id], text: `${r.name}${c.ill?.kind === 'tummy' ? '吃壞肚子了，今天要多休息。' : '感冒了，鼻子紅紅的。'}`, sfx: '哈啾！', star: true });
      } else if (h === 'recovered') {
        c.moodlets = c.moodlets.filter((m) => m.id !== 'ill');
        addMoodlet(c, { id: 'well', text: '病好了！', emo: 'happy', v: 0.25, hours: 8 }, now);
        this.journal({ t: now, who: [r.id], text: `${r.name}的病好了，又活蹦亂跳的。`, star: true });
      }
      const g = growthCheck(r.id, r.name, c, this.doc.proposals, now);
      if (g) this.doc.proposals.push(g);
      // wishes (P9): a wish lasts a few days; then, now and then, a new one
      if (c.wish && today - c.wish.since > WISH_DAYS) {
        this.journal({ t: now, who: [r.id], text: `${r.name}好像不再惦記${GOOD.get(c.wish.item)?.name ?? ITEM.get(c.wish.item)?.name ?? '那個東西'}了。` });
        c.wish = undefined;
      }
      if (!c.wish && this.rand() < 0.45) {
        const item = pickWish(r, c, this.rand, festivalOn(this.clock.date())?.id);
        if (item) {
          c.wish = { item, since: today, n: (c.counters.wishes ?? 0) + 1 };
          const nm = GOOD.get(item)?.name ?? ITEM.get(item)?.name;
          this.journal({ t: now, who: [r.id], text: `${r.name}一直在說好想要${nm}……`, cmt: '願望：送給牠就能實現' });
        }
      }
      // the mind: tastes settle, yesterday's plan, goals, today's plan
      for (const n of mindDaily(this.goalCtx(r.id), r.name, this.world(), (x) => this.name(x), this.rand)) {
        this.journal({ t: now, who: [r.id], text: n.text, star: n.star, cmt: n.kind === 'goal-new' ? '新的心願' : undefined });
      }
      // V2: a lovely home lifts the mood; now and then someone wishes the house had something
      const hs = homeScore(this.doc);
      if (hs.beautyLv >= 3) addMoodlet(c, { id: 'homey', text: hs.beautyLv >= 5 ? '家裡美得像畫一樣' : '家裡佈置得好舒服', emo: 'content', v: 0.08 * (hs.beautyLv - 2), hours: 24 }, now);
      const m = mindOf(c);
      if (m.want && (owned(this.doc, m.want.id) || today - m.want.day > 10)) m.want = undefined;
      // drawn from its own day-and-character stream, so it never shifts the rest of the sim's luck
      let wn = 0;
      const wr = () => hash01(hashStr(`${r.id}|want|${today}|${wn++}`));
      if (!m.want && wr() < 0.22) {
        const id = wantFor(c.pers.dims, this.prefsOf(r.id), m.goal?.id, (x: string) => owned(this.doc, x), wr);
        if (id) {
          m.want = { id, day: today };
          this.journal({ t: now, who: [r.id], text: `${r.name}說：「要是家裡有${DECO_BY.get(id)!.name}就好了……」`, cmt: '家具心願：商店的「家具」買得到' });
        }
      }
    }
    dailySocial(this.social(), this.records().map((r) => r.id).filter((id) => this.doc.chars[id]));
    // V4: the morning post
    const letters = mailDaily(this.mailCtx());
    if (letters.length) this.onMail?.(letters);
  }

  mailCtx(): MailCtx {
    const date = this.clock.date();
    const ft = festivalOn(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
    return {
      doc: this.doc, today: this.clock.dayIndex(), now: this.clock.now(), date, season: this.clock.season(), records: this.records(), name: (x) => this.name(x),
      festTomorrow: ft ? { id: ft.id, name: ft.name, icon: ft.icon, desc: ft.desc } : null,
    };
  }

  /**
   * Coarse catch-up for time the app was closed (or a manual jump). Never
   * punishing: characters look after themselves, needs never end below 0.3,
   * and a few highlights go into the journal as "while you were away".
   */
  catchUp(hours: number, quiet = false) {
    const H = Math.min(48, hours);
    age(this.doc, H);
    const steps = Math.ceil(H);
    const end = this.clock.now();
    const startHour = (this.clock.hour() - H + 48) % 24;
    const ags = this.agents().length ? this.agents() : this.records().map((r) => ({ id: r.id, name: r.name, life: this.doc.chars[r.id], x: 0, y: 0, place: 'out' as const, approachable: true, prefs: prefsFromLikes(r.persona.likes, r.persona.dislikes) }));
    const ids = ags.filter((g) => g.life).map((g) => g.id);
    const note = quiet ? undefined : '你不在的時候';
    const lines: string[] = [];
    // midnights inside the window (the last one is settled by daily() below)
    const nights: number[] = [];
    for (let s = 1; s < steps; s++) if ((startHour + s) % 24 < 1) nights.push(s);
    nights.pop();
    for (let s = 0; s < steps; s++) {
      const hour = (startHour + s) % 24;
      const at = end - (H - s) * HOUR;
      const ctx = this.social(note, at);
      this.doc.lastTick = at; // brain recency checks read the doc's clock
      if (nights.includes(s)) dailySocial(ctx, ids);
      const fd = festivalOn(new Date(at));
      const w: WorldView = { hour, weather: this.clock.weather(at), season: this.clock.season(), night: hour < 5.5 || hour >= 19.5, dow: new Date(at).getDay(), day: dayOf(at), fest: fd?.id ?? null, gather: gathering(fd, hour), ...this.decoView(dayOf(at)) };
      const busy = new Set<string>();
      // where each one was this step: mostly home or the island, sometimes out in town (if it's open)
      const spot = (): Place => {
        const r = this.rand();
        if (w.gather && r < 0.7) return 'plaza'; // festival night: everyone's at the plaza
        if (r >= (hour >= 7 && hour < 19 ? 0.65 : 0.25)) return 'home';
        if (r < 0.2 && hour >= 8 && hour < 21) { const t = TOWN_PLACES.filter((p) => isOpen(p, hour)); return t[Math.floor(this.rand() * t.length)]; }
        return 'out';
      };
      const where = new Map(ids.map((x) => [x, spot()]));
      // the brain sees them where they are this hour (town actions only happen in town)
      for (const g of ags) g.place = where.get(g.id) ?? g.place;
      for (const p of where.values()) if (p !== 'home' && p !== 'out' && this.rand() < 0.35) this.visited(p, at);
      const evCtx = this.eventCtx({ at, hour, note, placeOf: (x) => where.get(x) ?? 'out', free: (x) => !busy.has(x) && !!this.doc.chars[x] && !inBedTime(hour, this.doc.chars[x].pers.traits) });
      // plans that came due while away: whoever was awake showed up
      for (const plan of duePlans(this.doc, at)) {
        const present = [plan.from, ...plan.to].filter((x) => this.doc.chars[x] && !inBedTime(hour, this.doc.chars[x].pers.traits));
        keepPlan(ctx, plan, present);
        if (plan.status === 'done') present.forEach((x) => busy.add(x));
      }
      for (const g of ags) {
        const c = g.life;
        if (!c) continue;
        const bed = inBedTime(hour, c.pers.traits);
        tickNeeds(c, H / steps, 0.4, bed);
        if (bed) { c.needs.energy = clamp(c.needs.energy + 0.13); continue; }
        if (busy.has(g.id)) continue;
        if (this.rand() < 0.22) {
          const ev = tryEvent(evCtx, g.id, this.events.all, this.events.byId, ids.filter((x) => !busy.has(x) && x !== g.id));
          if (ev) {
            busy.add(g.id);
            if (ev.cast === 2) for (const x of ids) if (this.doc.ev?.last[`${x}|${ev.id}`] === at) busy.add(x);
            const last = this.doc.journal[this.doc.journal.length - 1];
            if (last?.ev === ev.id && lines.length < 6 && !quiet) lines.push(last.text);
            continue;
          }
        }
        const ch = pick(scoreAll(g, ags, w, this.doc, []));
        if (!ch) continue;
        const pc = ch.partner ? this.doc.chars[ch.partner] : undefined;
        if (ch.partner && pc && (busy.has(ch.partner) || inBedTime(hour, pc.pers.traits))) continue;
        for (const [n, v] of Object.entries(ch.act.gain) as [Need, number][]) c.needs[n] = clamp(c.needs[n] + v * 0.8);
        for (const t of ch.act.tags) c.counters[t] = (c.counters[t] ?? 0) + 1;
        c.counters['a:' + ch.act.id] = (c.counters['a:' + ch.act.id] ?? 0) + 1;
        this.did(g.id, g.name, c, ch.act, ch.partner, at, w, note);
        const b = ch.partner ? ags.find((x) => x.id === ch.partner)?.name ?? '' : '';
        if (ch.partner && pc) {
          busy.add(g.id); busy.add(ch.partner);
          const kind = ch.act.social ?? 'chat';
          const r = relOf(this.doc, g.id, ch.partner);
          r.chats++;
          meet(ctx, g.id, ch.partner);
          if ((kind === 'chat' || kind === 'play') && this.rand() < argueChance(c, pc, r)) {
            fight(ctx, g.id, ch.partner);
            this.journal({ t: at, who: [g.id, ch.partner], text: `${g.name}和${b}吵架了，兩個人都氣鼓鼓的。`, sfx: '哼！', star: true, note });
            for (const [x, o, on] of [[c, ch.partner, b], [pc, g.id, g.name]] as const) remember(x, { t: at, kind: 'argue', text: `和${on}吵架`, with: [o], emo: 'grumpy', importance: 0.6 });
            continue;
          }
          const told = kind === 'makeup' && makeUp(ctx, g.id, ch.partner);
          grow(ctx, g.id, ch.partner, kind === 'makeup' ? 'makeup' : kind);
          if (told) continue;
          if (kind !== 'care' && kind !== 'makeup') witnessJealousy(ctx, g.id, ch.partner, ids.filter((x) => x !== g.id && x !== ch.partner && !busy.has(x) && this.rand() < 0.25));
          if ((kind === 'chat' || kind === 'play' || kind === 'share') && chatBeat(ctx, g.id, ch.partner)) continue;
        }
        const found = !ch.partner ? this.things(g.id, g.name, c, ch.act, at, w, () => this.rand()) : null;
        if (found) {
          if (found.star || this.rand() < 0.35) this.journal({ t: at, who: [g.id], text: found.text, star: found.star, note });
          if (!quiet && lines.length < 6 && found.star) lines.push(found.text);
          continue;
        }
        if (!quiet && lines.length < 6 && this.rand() < 0.25) {
          const tpl = ch.act.narr[Math.floor(this.rand() * ch.act.narr.length)];
          const text = narrate(tpl, g.name, b);
          lines.push(text);
          this.journal({ t: at, who: ch.partner ? [g.id, ch.partner] : [g.id], text, note });
        }
      }
    }
    this.doc.lastTick = end;
    for (const g of ags) if (g.life) for (const n of NEEDS) g.life.needs[n] = Math.max(0.3, g.life.needs[n]);
    if (!quiet && hours >= 1) this.awaySummary = lines.length ? `你離開了 ${Math.round(hours)} 小時，大家過得很好：${lines[0]}` : `你離開了 ${Math.round(hours)} 小時，大家都過得很平靜。`;
    if (!quiet && hours >= 8) { const l = awayLetter(this.doc, this.mailCtx(), hours, lines); if (l) this.onMail?.([l]); }
    if (this.clock.dayIndex() > (Object.values(this.doc.chars)[0]?.lastDay ?? 0)) this.daily();
  }

  /**
   * What an action leaves behind (P8): a catch or a find, a harvest, a dish.
   * Returns the journal line when there is one worth telling.
   */
  /** A finished action counts: tally for quests, skill experience, and a shift's wage (P9). */
  private did(id: string, name: string, c: CharLife, def: ActionDef, partnerId: string | undefined, at: number, w: WorldView, note?: string) {
    const day = w.day ?? dayOf(at);
    track(this.doc, day, 'act:' + def.id);
    for (const t of def.tags) track(this.doc, day, 'tag:' + t);
    if (partnerId) track(this.doc, day, 'social');
    if (w.night) track(this.doc, day, 'night');
    // the mind: how it felt, today's plan, the life goal
    const o = experience(this.goalCtx(id), def, w, partnerId, this.rand);
    if (o.goalDone) {
      const g = o.goalDone.def;
      const text = fillGoal(g.done, name, o.goalDone.who ? this.name(o.goalDone.who) : '');
      this.journal({ t: at, who: o.goalDone.who ? [id, o.goalDone.who] : [id], text: `${g.icon} ${text}`, star: true, cmt: `心願「${g.name}」完成`, note });
      addMoodlet(c, { id: 'goal', text: `完成心願「${g.name}」`, emo: 'excited', v: 0.3, hours: 24 }, at);
      remember(c, { t: at, kind: 'goal', text: `完成了心願「${g.name}」`, with: o.goalDone.who ? [o.goalDone.who] : [], emo: 'excited', importance: 0.75 });
      c.counters.goals = (c.counters.goals ?? 0) + 1;
      track(this.doc, day, 'goal');
      this.onGoal?.(id, g.id, day, at);
    } else if (o.loved && this.rand() < 0.5) {
      this.journal({ t: at, who: [id], text: `${name}最近好像愛上了「${def.label}」。`, note });
    }
    for (const [s, l] of learn(c, xpOf(def.id, def.tags, !!partnerId))) {
      const sk = SKILL.get(s)!;
      this.journal({ t: at, who: [id], text: `${name}的${sk.name}升到 Lv${l} 了${sk.icon}${l === 5 ? '，已經是個中好手。' : l === 10 ? '——是大師級了！' : '。'}`, star: l === 5 || l === 10, note });
    }
    if (def.id.startsWith('job_')) {
      const job = JOB.get(def.id.slice(4));
      if (!job || c.workedDay === day) return;
      c.workedDay = day;
      track(this.doc, day, 'work');
      this.onWork?.(id, job.id, day, at);
    }
  }

  /** Someone arrived in a town place (quests count visits; the map remembers places seen). */
  private visited(p: Place, at: number) {
    if (p === 'home' || p === 'out') return;
    const day = dayOf(at);
    track(this.doc, day, 'visit');
    track(this.doc, day, 'visit:' + p);
    see(this.doc, 'place:' + p, at);
  }

  things(id: string, name: string, c: CharLife, def: ActionDef, now: number, w: WorldView, rand: () => number): { text: string; icon?: string; star?: boolean } | null {
    if (def.id === 'tidy') {
      const r = tidyUp(this.doc, c.pers.traits, rand);
      if (!r) return null;
      this.onFurn?.();
      const nm = defOf(r.k).name;
      return { text: r.act === 'fix' ? `${name}拿出工具箱，把${nm}修好了。` : r.act === 'water' ? `${name}幫${nm}澆了水，葉子慢慢抬起頭來。` : `${name}把${nm}打掃得亮晶晶的。`, icon: r.act === 'fix' ? '🔧' : r.act === 'water' ? '💧' : '✨' };
    }
    const day = w.day ?? dayOf(now);
    if (def.id === 'garden') {
      const r = tend(this.doc, id, now, w, rand, lv(c, 'garden') * 0.05);
      const crop = r.crop ? ITEM.get(r.crop)! : undefined;
      if (r.kind === 'harvest') track(this.doc, day, 'harvest', r.n! + (r.golden ? 1 : 0));
      if (r.kind === 'harvest') {
        const rare = r.rare ? ITEM.get(r.rare) : undefined;
        return { text: `${name}在菜園收成了${r.n}個${crop!.name}${rare ? `，裡面竟然有一顆${rare.name}${rare.icon}！` : '。'}`, icon: rare?.icon ?? crop!.icon, star: !!rare };
      }
      if (r.kind === 'plant') return rand() < 0.5 ? { text: `${name}在菜園種下了${CROP.get(r.crop!)!.seed}，蓋上土拍了拍。`, icon: '🌱' } : null;
      return null;
    }
    if (def.id === 'cook') {
      // the cook's choice runs on its own stream so story seeds stay put
      let ck = 0;
      const r = cook(this.doc, id, now, () => hash01(hashStr(`${id}|cook|${now}|${ck++}`)));
      const it = ITEM.get(r.id)!;
      track(this.doc, day, 'cook');
      track(this.doc, day, 'dish:' + r.id);
      // a good cook sometimes makes enough for two
      if (rand() < lv(c, 'cook') * 0.04) gain(this.doc, r.id, id, now);
      return r.id === 'cookies' ? null : { text: `${name}在廚房做了${it.name}${it.icon}，整間屋子都是香味。`, icon: it.icon, star: it.rare >= 3 };
    }
    if (def.id === 'craft') {
      const can = CRAFTS.filter((x) => canMake(this.doc, x));
      if (!can.length) return null;
      const r = can[Math.floor(rand() * can.length)];
      for (const [k, n] of Object.entries(r.needs)) take(this.doc, k, n);
      const bag = stuff(this.doc).bag;
      bag[r.id] = (bag[r.id] ?? 0) + 1;
      track(this.doc, day, 'craft');
      const first = see(this.doc, 'craft:' + r.id, now);
      const g = GOOD.get(r.id)!;
      return { text: `${name}做好了${g.name}${g.icon}${first ? '——第一次做就很像樣！' : '。'}`, icon: g.icon, star: first };
    }
    if (def.id === 'eat_home') {
      const r = eatDish(this.doc);
      if (!r) return null;
      c.needs.hunger = clamp(c.needs.hunger + r.hunger * 0.5);
      addMoodlet(c, { id: 'dish', text: r.mood, emo: 'happy', v: 0.08 + ITEM.get(r.id)!.rare * 0.04, hours: 4 }, now);
      return { text: `${name}把${ITEM.get(r.id)!.name}吃得一乾二淨。`, icon: ITEM.get(r.id)!.icon };
    }
    if (def.id === 'lb_show') {
      // the library's wall: whatever the island lent it (its own stream, so story seeds stay put)
      const shown = onShow(this.doc).slice(0, SHOW_MAX);
      const h = hash01(hashStr(`${id}|show|${now}`));
      if (!shown.length) return h < 0.35 ? { text: `${name}在空空的作品牆前站了一下，想著家裡有什麼可以拿來掛。`, icon: '📌' } : null;
      const wk = shown[Math.floor(h * shown.length)];
      const by = this.name(wk.by), what = wk.kind === 'paint' ? '畫' : wk.kind === 'song' ? '曲子' : '詩';
      const first = see(this.doc, `saw:${id}:${wk.id}`, now);
      if (wk.by === id) {
        addMoodlet(c, { id: 'shown', text: `自己的〈${wk.title}〉掛在圖書館`, emo: 'happy', v: 0.1, hours: 10 }, now);
        if (first) remember(c, { t: now, kind: 'make', text: `在圖書館看到自己的〈${wk.title}〉掛在牆上`, with: [], emo: 'happy', importance: 0.3 });
        return { text: `${name}在圖書館的作品牆前看到自己的〈${wk.title}〉，假裝不經意地多站了一會兒。`, icon: '🖼️', star: first };
      }
      if (wk.with === id) {
        addMoodlet(c, { id: 'muse', text: `圖書館掛著${by}寫我的${what}`, emo: 'happy', v: 0.12, hours: 12 }, now);
        if (first) remember(c, { t: now, kind: 'muse', text: `在圖書館發現${by}的〈${wk.title}〉寫的是我`, with: [wk.by], emo: 'happy', importance: 0.35 });
        return { text: `${name}在作品牆上發現${by}的〈${wk.title}〉寫的是自己，臉一下子紅了。`, icon: '🖼️', star: first };
      }
      if (!first && h > 0.5) return null;
      return { text: `${name}在圖書館的作品牆前看${by}的${what}〈${wk.title}〉，看了好久。`, icon: '🖼️' };
    }
    const mk = MAKES[def.id];
    if (mk) {
      // creations run on their own stream so story seeds stay put
      if (hash01(hashStr(`${id}|make|${def.id}|${now}`)) >= mk.chance) return null;
      const wk = makeWork({ doc: this.doc, by: id, c, now, place: placeOf(def) ?? 'out', season: w.season, weather: w.weather, hour: w.hour, name: (o) => this.name(o) }, mk.kind);
      track(this.doc, day, 'make');
      track(this.doc, day, 'make:' + mk.kind);
      if (wk.q >= 5) track(this.doc, day, 'masterpiece');
      const first = see(this.doc, `make:${id}`, now);
      remember(c, { t: now, kind: 'make', text: `完成了〈${wk.title}〉`, with: wk.with ? [wk.with] : [], emo: wk.q >= 4 ? 'happy' : 'content', importance: 0.12 + wk.q * 0.05 });
      // a portrait, a song or a poem for someone is a gift: it brings the two closer
      const sub = wk.with ? this.doc.chars[wk.with] : undefined;
      if (wk.with && sub) {
        let gk = 0;
        grow({ ...this.social(undefined, now), rand: () => hash01(hashStr(`${id}|gift-work|${now}|${gk++}`)) }, id, wk.with, 'share');
        const what = wk.kind === 'paint' ? '畫了我' : wk.kind === 'song' ? '為我寫了一首歌' : '為我寫了一首詩';
        addMoodlet(sub, { id: 'muse', text: `${name}${what}`, emo: 'happy', v: 0.12 + wk.q * 0.03, hours: 24 }, now);
        remember(sub, { t: now, kind: 'muse', text: `${name}${what}〈${wk.title}〉`, with: [id], emo: 'happy', importance: 0.35 + wk.q * 0.05 });
      }
      this.onCreate?.(wk);
      return { text: workLine(wk, name, first), icon: wk.kind === 'paint' ? '🎨' : wk.kind === 'song' ? '🎼' : '📝', star: wk.q >= 5 || first };
    }
    const fishing = def.id === 'bc_fish';
    const bias = fishing ? 1 + lv(c, 'fish') * 0.08 + (has(this.doc, 'rod') ? 0.6 : 0) : 1;
    const got = roll(def.id, w, rand, bias, def.tags.includes('explore') ? 1 + lv(c, 'know') * 0.05 : 1);
    if (!got) return null;
    const it = ITEM.get(got)!;
    const first = it.kind === 'bug' ? sight(this.doc, got, id, now) : gain(this.doc, got, id, now);
    track(this.doc, day, 'find');
    track(this.doc, day, 'find:' + it.kind);
    c.counters.finds = (c.counters.finds ?? 0) + 1;
    const verb = it.kind === 'fish' || got === 'old_boot' ? '釣到了' : it.kind === 'toy' ? '轉到了' : it.kind === 'find' ? '發現了' : it.kind === 'bug' ? '看到了' : '撿到了';
    if (it.rare >= 3) remember(c, { t: now, kind: 'find', text: `${verb}${it.name}`, with: [], emo: 'excited', importance: 0.25 + it.rare * 0.08 });
    if (!first && it.rare < 3 && rand() < 0.6) return null;
    const tail = first ? '（第一次！記進圖鑑了）' : it.kind === 'bug' ? '，看夠了就放牠走。' : '。';
    return { text: `${name}${verb}${it.name}${it.icon}${tail}`, icon: it.icon, star: it.rare >= 3 || (first && it.rare >= 2) };
  }

  journal(e: JournalEntry) {
    const j = this.doc.journal;
    const last = j[j.length - 1];
    if (last && last.text === e.text && e.t - last.t < 2 * HOUR) return;
    j.push(e);
    if (j.length > 400) j.splice(0, j.length - 400);
    this.onChange?.();
  }

  // ---------------------------------------------------------------- player edits

  /** The player sets who two characters are to each other, what one calls the other, or rules out romance. */
  editRel(a: string, b: string, patch: { ids?: Identity[]; nick?: string; noRomance?: boolean }) {
    if (!this.doc.chars[a] || !this.doc.chars[b] || a === b) return;
    if (patch.ids) setIdentity(this.doc, a, b, patch.ids);
    const r = relOf(this.doc, a, b);
    if (patch.nick !== undefined) {
      const n = patch.nick.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 10);
      r.nick ??= {};
      if (n && n !== this.name(b)) r.nick[a] = n; else delete r.nick[a];
    }
    if (patch.noRomance !== undefined) {
      r.noRomance = patch.noRomance || undefined;
      if (patch.noRomance) {
        r.romance = {};
        if (stateOf(r) === 'crush') r.state = 'friend';
        this.doc.proposals = this.doc.proposals.filter((p) => !(p.kind === 'rel' && p.act === 'confess' && [p.char, p.other].includes(a) && [p.char, p.other].includes(b)));
      }
    }
    this.onChange?.();
  }

  // ---------------------------------------------------------------- growth decisions

  resolveProposal(id: string, choice: 'accept' | 'decline' | 'later' | 'never') {
    const i = this.doc.proposals.findIndex((p) => p.id === id);
    if (i < 0) return;
    const p = this.doc.proposals[i];
    const c = this.doc.chars[p.char];
    if (choice === 'later') { p.status = 'later'; return; }
    this.doc.proposals.splice(i, 1);
    if (p.kind === 'rel') {
      resolveRel(this.social(), p, choice === 'accept' ? 'accept' : choice === 'never' ? 'never' : 'decline');
      this.onChange?.();
      return;
    }
    if (!c) return;
    if (choice === 'accept' && !c.pers.traits.includes(p.trait)) {
      c.pers.traits.push(p.trait);
      this.journal({ t: this.clock.now(), who: [p.char], text: `${this.name(p.char)}的個性有了一點變化。`, star: true });
    } else if (choice === 'never' || choice === 'decline') {
      c.noPropose.push(p.trait);
      // declining resets the habit counter so it isn't asked again immediately
    }
    this.onChange?.();
  }
}

/** 0..1 chemistry (see social.ts) — kept for older callers. */
export const compatibility = compat01;

/** How likely a chat turns into a fight, given moods, tempers and the relationship. */
export function argueChance(c: CharLife, pc: CharLife, r: Rel): number {
  const grump = (x: CharLife) => (emotion(x) === 'grumpy' || emotion(x) === 'tired' || emotion(x) === 'hungry' ? 0.12 : 0);
  const hot = (x: CharLife) => (x.pers.traits.includes('hothead') ? 0.06 : 0) + (x.pers.traits.includes('sharp') ? 0.04 : 0);
  const st = stateOf(r);
  const tone = st === 'rival' ? 0.18 : st === 'tense' ? 0.09 : st === 'close' || st === 'married' ? -0.02 : 0;
  return Math.max(0, 0.03 + grump(c) + grump(pc) + hot(c) + hot(pc) + (c.pers.dims.confront - 0.5) * 0.06 + (r.aff < 0 ? 0.08 : 0)
    + (r.conflict ?? 0) * 0.15 + tone - compat01(c, pc) * 0.04);
}

/** Shy, touch-shy or timid characters blush instead of beaming. */
export function bashful(c: CharLife) {
  return c.pers.traits.some((t) => t === 'shy' || t === 'touchshy' || t === 'timid');
}
