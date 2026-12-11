/**
 * Utility AI. Scores every (action, partner) pair for one character:
 *
 *   value  = Σ gain[need] × (0.2 + 3 × urgency(need))     (what it fixes)
 *   × trait likes × personality dims × personal prefs      (who they are)
 *   × time / weather / sleep window / illness              (context)
 *   × relationship (social)                                (who's around)
 *   × distance falloff × repeat penalty × habit            (practicality)
 *   × mind: goal pull, today's plan, taste, boredom, novelty (mind.ts)
 *   × jitter 0.85–1.15
 *
 * then picks among the top three weighted by score² — characters are
 * sensible but never robotic. Pure function: no actors, no rendering.
 */
import { ACTIONS, indoor, type ActionDef, type WorldView } from './actions';
import type { Place } from '../world/space';
import { emotion, rel, urgency, type CharLife, type LifeDoc, type Need } from './life';
import { TRAIT } from './personality';
import { SPOT } from '../world/spots';
import { isOpen, pathTo } from '../world/locations';
import { avoids, stateOf } from './social';
import { canMake, CROPS, growth, RECIPES } from './items';
import { CRAFTS } from '../econ/goods';
import { FURN_KEYS, isDirty, keyOfSpot } from '../world/furniture';
import { drive } from './mind';

export interface Agent {
  id: string;
  name: string;
  life: CharLife;
  x: number;
  y: number;
  /** on the island or inside the house */
  place: Place;
  /** can be approached for a social action */
  approachable: boolean;
  /** tag weights from the character's free-text likes */
  prefs: Record<string, number>;
}

export interface Choice { act: ActionDef; partner?: string; score: number }

export function sleepWindow(traits: string[]): { bed: number; wake: number } {
  if (traits.includes('nightowl')) return { bed: 2, wake: 10 };
  if (traits.includes('earlybird')) return { bed: 21, wake: 5 };
  return { bed: 23, wake: 7 };
}

export function inBedTime(hour: number, traits: string[]): boolean {
  const { bed, wake } = sleepWindow(traits);
  return bed > wake ? hour >= bed || hour < wake : hour >= bed && hour < wake;
}

const DIM_TAG: Record<string, (d: CharLife['pers']['dims']) => number> = {
  explore: (d) => 0.6 + d.adventurous * 0.5 + d.curious * 0.4,
  social: (d) => 0.5 + d.outgoing * 0.7 + d.initiative * 0.4,
  solo: (d) => 0.6 + (1 - d.outgoing) * 0.6 + d.independent * 0.3,
  gaze: (d) => 0.6 + d.creative * 0.4 + d.romantic * 0.3,
  tidy: (d) => 0.5 + d.meticulous * 0.8,
  play: (d) => 0.6 + d.humor * 0.4 + d.impulsive * 0.4,
  care: (d) => 0.3 + d.empathy * 1.3,
  rest: (d) => 0.7 + (1 - d.impulsive) * 0.4,
  work: (d) => 0.6 + d.responsible * 0.6,
  perform: (d) => 0.5 + d.expressive * 0.6 + d.outgoing * 0.3,
};

function needValue(c: CharLife, a: ActionDef): number {
  let v = 0;
  for (const [n, g] of Object.entries(a.gain) as [Need, number][]) {
    v += g > 0 ? g * (0.2 + 3 * urgency(c.needs[n])) : g * 0.6;
  }
  return v;
}

function personal(self: Agent, a: ActionDef): number {
  const c = self.life;
  let m = 1;
  for (const tag of a.tags) {
    for (const t of c.pers.traits) m *= TRAIT.get(t)?.likes?.[tag] ?? 1;
    m *= DIM_TAG[tag]?.(c.pers.dims) ?? 1;
    m *= self.prefs[tag] ?? 1;
  }
  // habits: things they often do become a little more likely
  m *= 1 + Math.min(0.3, (c.counters['a:' + a.id] ?? 0) / 120);
  return m;
}

/** Things waiting at home make their chores more tempting (P8). */
function chores(doc: LifeDoc, a: ActionDef, w: WorldView): number {
  // a shift waiting: they go to work (req already checked it's theirs, today, on hours)
  if (a.req && a.tags.includes('job')) return 1;
  // festival night: everybody wants to be at the plaza
  if (a.tags.includes('festival')) return 3;
  // furniture: broken things can't be used, dirty ones are less inviting, mess calls for tidying
  if (doc.furn) {
    const k = keyOfSpot(a.at);
    if (k && doc.furn[k]?.broken) return 0;
    if (a.id === 'cook' && doc.furn.kitchen?.broken) return 0;
    if (k && doc.furn[k] && isDirty(doc.furn[k])) return 0.7;
    if (a.id === 'tidy') {
      const mess = FURN_KEYS.filter((x) => doc.furn![x] && (doc.furn![x].broken || doc.furn![x].dirt >= 0.8)).length;
      if (mess) return 1 + mess * 0.45;
    }
  }
  if (!doc.stuff) return a.id === 'craft' ? 0 : 1;
  const now = doc.lastTick;
  if (a.id === 'garden') {
    const g = doc.stuff.garden;
    if (g.some((p) => p.crop && growth(p, now) >= 1)) return 1.8;
    if (g.some((p) => !p.crop) && CROPS.some((c) => c.seasons.includes(w.season))) return 1.3;
    return 1;
  }
  if (a.id === 'cook') return RECIPES.some((r) => r.id !== 'cookies' && canMake(doc, r)) ? 1.5 : 1;
  if (a.id === 'craft') return CRAFTS.some((r) => canMake(doc, r)) ? 1.6 : 0;
  if (a.id === 'eat_home') return RECIPES.some((r) => (doc.stuff!.bag[r.id] ?? 0) > 0) ? 1.3 : 1;
  return 1;
}

function context(self: Agent, a: ActionDef, w: WorldView): number {
  const c = self.life, tr = c.pers.traits;
  const bed = inBedTime(w.hour, tr);
  if (a.id === 'sleep_home') {
    if (bed) return 1;
    return c.needs.energy < 0.15 ? 0.6 : 0;
  }
  let m = 1;
  // nobody goes to bed early on a festival night
  if (bed && !a.tags.includes('festival')) m *= a.tags.includes('stars') && (tr.includes('stargazer') || tr.includes('nightowl')) ? 0.6 : 0.08;
  if (c.ill) {
    if (a.tags.some((t) => t === 'play' || t === 'explore' || t === 'exercise')) m *= 0.15;
    if (a.tags.includes('rest') || a.tags.includes('home')) m *= 1.8;
  }
  if ((w.weather === 'rain' || w.weather === 'storm') && !indoor(a) && !a.tags.includes('rain')) m *= tr.includes('rainlover') ? 1 : 0.55;
  if (tr.includes('timid') && w.weather === 'storm' && !indoor(a)) m *= 0.3;
  return m;
}

const TRIP = new Map<string, number>();
function tripCost(from: Place, to: Place) {
  const town = pathTo(from, to).filter((p) => p !== 'home' && p !== 'out').length;
  const v = 0.81 * Math.pow(0.7, town);
  TRIP.set(from + '>' + to, v);
  return v;
}

function distanceFactor(self: Agent, x: number, y: number, place: Place) {
  if (place === self.place) return 1 - 0.35 * Math.min(1, Math.hypot(self.x - x, self.y - y) / 900);
  // going through the door counts as a walk of its own; every street of town
  // beyond that makes a trip less tempting, so characters mostly do what is
  // around them and set off now and then
  return TRIP.get(self.place + '>' + place) ?? tripCost(self.place, place);
}

export function scoreAll(self: Agent, others: Agent[], w: WorldView, doc: LifeDoc, recent: string[], rand = Math.random): Choice[] {
  const out: Choice[] = [];
  const c = self.life;
  for (const a of ACTIONS) {
    if (a.when && !a.when(w)) continue;
    if (a.only && a.only !== self.place) continue;
    if (a.req && !a.req(c, w)) continue;
    const spot = a.at !== 'wander' && a.at !== 'here' && a.at !== 'partner' ? SPOT.get(a.at) : null;
    if (spot && !isOpen(spot.place, w.hour)) continue;
    // a piece of decoration not in the room yet has nowhere to stand
    if (spot && !spot.use.length) continue;
    let base = needValue(c, a);
    // a shift is a duty, not a need: the responsible feel it most
    if (a.req && a.tags.includes('job')) base = 1.1 + c.pers.dims.responsible * 1.1;
    if (a.id === 'sleep_home' && inBedTime(w.hour, c.pers.traits)) base = 2.5 + urgency(c.needs.energy) * 4;
    if (base <= 0) continue;
    let s = base * personal(self, a) * context(self, a, w) * chores(doc, a, w);
    if (recent.slice(0, 3).includes(a.id)) s *= 0.35;
    if (s <= 0.001) continue;

    if (a.at !== 'partner') {
      const sp = a.at !== 'wander' && a.at !== 'here' ? SPOT.get(a.at) : null;
      if (sp) {
        s *= distanceFactor(self, sp.use[0].x, sp.use[0].y, sp.place);
        // don't go where someone you're not speaking to is hanging out
        for (const o of others) if (o.id !== self.id && o.place === sp.place && avoids(doc, self.id, o.id) && Math.hypot(o.x - sp.use[0].x, o.y - sp.use[0].y) < 240) s *= 0.25;
      }
      else if (a.at === 'wander' && self.place === 'home') s *= 0.8;
      out.push({ act: a, score: s * drive(c, a, w) * (0.85 + rand() * 0.3) });
      continue;
    }

    for (const o of others) {
      if (o.id === self.id || !o.approachable || o.place !== self.place) continue;
      const r = rel(doc, self.id, o.id);
      const st = stateOf(r);
      // 絕交: no contact at all (the way back is the daily reconcile)
      if (st === 'cut') continue;
      let m = (1 + r.fam * 0.5) * (r.aff < -0.3 ? 0.15 : 1 + r.aff * 0.6);
      if (r.fight && a.social !== 'makeup') m *= r.fight.cold ? 0.05 : 0.3;
      if (st === 'crush' || st === 'dating' || st === 'engaged' || st === 'married') m *= 1.5;
      else if (st === 'close') m *= 1.25;
      else if (st === 'rival') m *= a.social === 'chat' ? 0.6 : 0.2;
      // curiosity about the barely-known, a little "seen you already" for the one just met
      if (r.chats < 3 && st !== 'tense') m *= 1.2 + c.pers.dims.curious * 0.6;
      if (r.last && doc.lastTick - r.last < 3 * 3_600_000 && a.social !== 'care' && a.social !== 'makeup') m *= 0.55;
      const oe = emotion(o.life);
      switch (a.social) {
        case 'care':
          if (!o.life.ill && oe !== 'sad' && oe !== 'lonely') continue;
          m *= 2 + r.aff;
          break;
        case 'makeup': {
          if (!r.fight) continue;
          // the longer it lasts, the more someone wants it over (sulky ones hold out)
          const days = (doc.lastTick - r.fight.t) / 86_400_000;
          m = (1.2 + c.pers.dims.empathy + (1 - c.pers.dims.confront) * 0.4 - (c.pers.traits.includes('sulky') ? 0.6 : 0)) * (r.fight.cold ? 1.4 : 0.6) * (1 + Math.min(2, Math.max(0, days)));
          break;
        }
        case 'play':
          if (r.aff < 0.05 || o.life.needs.energy < 0.3 || c.needs.energy < 0.3 || o.life.ill) continue;
          m *= 0.6 + o.life.pers.dims.impulsive * 0.6;
          break;
        case 'share':
          if (c.needs.hunger < 0.5 || (r.aff < 0.25 && !c.pers.traits.includes('generous'))) continue;
          m *= c.pers.traits.includes('possessive') ? 0.3 : 1;
          break;
        default:
          if (o.life.ill) m *= 0.5;
          // clingy characters seek their favourite person
          m *= 1 + c.pers.dims.clingy * Math.max(0, r.aff) * 0.8;
      }
      const sc = s * m * drive(c, a, w, o.id) * distanceFactor(self, o.x, o.y, o.place) * (0.85 + rand() * 0.3);
      if (sc > 0.001) out.push({ act: a, partner: o.id, score: sc });
    }
  }
  // a shift is a commitment, not a whim: it keeps pace with whatever else tempts them
  // (the responsible nearly always go, the carefree sometimes don't) unless a need is pressing
  const job = out.find((x) => x.act.req && x.act.tags.includes('job'));
  if (job && Math.min(...Object.values(c.needs)) >= 0.18) {
    const best = out.reduce((m, x) => (x === job ? m : Math.max(m, x.score)), 0);
    job.score = Math.max(job.score, best * (0.72 + 0.33 * c.pers.dims.responsible) * (0.9 + rand() * 0.2));
  }
  return out.sort((x, y) => y.score - x.score);
}

/** Weighted pick among the top three (score²). */
export function pick(choices: Choice[], rand = Math.random): Choice | null {
  const top = choices.slice(0, 3);
  if (!top.length) return null;
  const w = top.map((c) => c.score * c.score);
  let r = rand() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < top.length; i++) if ((r -= w[i]) <= 0) return top[i];
  return top[0];
}

/** Free-text likes → tag preferences (e.g. 「星星」→ stars). */
export function prefsFromLikes(likes: string[], dislikes: string[]): Record<string, number> {
  const map: [RegExp, string[]][] = [
    [/星|夜空|月/, ['stars']], [/睡|午覺|被窩|懶/, ['rest']], [/花|植物|草/, ['garden', 'nature']], [/書|故事|字/, ['solo']],
    [/吃|甜|點心|零食|魚|飯/, ['eat']], [/海|雲|天空|風景/, ['gaze']], [/雨/, ['rain']], [/玩|遊戲|跑/, ['play']],
    [/朋友|聊天|大家/, ['social']], [/探險|冒險|新/, ['explore']], [/唱|音樂|歌/, ['perform']], [/乾淨|整理/, ['tidy']],
  ];
  const out: Record<string, number> = {};
  const apply = (arr: string[], k: number) => {
    for (const s of arr) for (const [re, tags] of map) if (re.test(s)) for (const t of tags) out[t] = (out[t] ?? 1) * k;
  };
  apply(likes, 1.35);
  apply(dislikes, 0.6);
  return out;
}
