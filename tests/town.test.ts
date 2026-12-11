import { describe, expect, it } from 'vitest';
import { ACTION, placeOf, type WorldView } from '../src/sim/actions';
import { scoreAll, type Agent } from '../src/sim/brain';
import { newCharLife, newLifeDoc, NEEDS } from '../src/sim/life';
import { derivePersonality } from '../src/sim/personality';
import { TOWN_ACTIONS } from '../src/sim/townacts';
import { PLACE_EVENTS } from '../src/content/places';
import { isOpen, type Place } from '../src/world/locations';
import { SPOT } from '../src/world/spots';
import { BOUNDS, randomSpot } from '../src/world/space';

const agent = (id: string, place: Place, low: string[]): Agent => {
  const life = newCharLife(derivePersonality(id, {}, []), 0);
  for (const n of NEEDS) life.needs[n] = 0.85;
  for (const n of low) (life.needs as any)[n] = 0.1;
  const p = randomSpot(place);
  return { id, name: id, life, x: p.x, y: p.y, place, approachable: true, prefs: {} };
};
const WEATHERS = ['clear', 'cloudy', 'rain', 'wind'];
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
function worldFor(act: (typeof TOWN_ACTIONS)['plaza'][number], place: Place): WorldView | null {
  for (const season of SEASONS) for (const weather of WEATHERS) for (const hour of [13, 10, 16, 19, 20, 8, 22, 23]) {
    const w = { hour, weather, season, night: hour < 6 || hour >= 19 };
    if ((!act.when || act.when(w)) && isOpen(place, hour) && !(hour >= 23)) return w;
  }
  return null;
}

describe('town interactions', () => {
  it('every place offers at least 8 different interactions', () => {
    for (const [place, acts] of Object.entries(TOWN_ACTIONS)) {
      expect(acts.length, place).toBeGreaterThanOrEqual(8);
      // not renamed copies: labels, narration and (spot, body) pairs are all distinct
      expect(new Set(acts.map((a) => a.label)).size, place).toBe(acts.length);
      expect(new Set(acts.flatMap((a) => a.narr)).size, place).toBe(acts.flatMap((a) => a.narr).length);
      expect(new Set(acts.map((a) => `${a.at}/${a.body}`)).size, place).toBe(acts.length);
      // spread over the place: at least 6 different smart objects
      expect(new Set(acts.filter((a) => SPOT.has(a.at)).map((a) => a.at)).size, place).toBeGreaterThanOrEqual(6);
    }
  });
  it('every town spot action really happens there', () => {
    for (const [place, acts] of Object.entries(TOWN_ACTIONS)) for (const a of acts) {
      if (SPOT.has(a.at)) expect(placeOf(a), a.id).toBe(place);
      else expect(a.only, a.id).toBe(place);
      expect(ACTION.get(a.id), a.id).toBe(a);
      if (a.social) for (const n of a.narr) expect(n, a.id).toContain('{b}');
    }
  });
  it('each interaction is offered where and when it can happen', () => {
    for (const [place, acts] of Object.entries(TOWN_ACTIONS)) for (const a of acts) {
      const w = worldFor(a, place as Place);
      expect(w, `${a.id} has a world where it can happen`).not.toBeNull();
      const low = Object.entries(a.gain).filter(([, v]) => (v ?? 0) > 0).map(([k]) => k);
      const self = agent('a', place as Place, low), other = agent('b', place as Place, []);
      const doc = newLifeDoc(0);
      doc.rels['a|b'] = { fam: 0.4, aff: 0.3, last: 0, chats: 6 };
      expect(scoreAll(self, [self, other], w!, doc, [], () => 0.5).some((c) => c.act.id === a.id), a.id).toBe(true);
    }
  });
  it('in a world where it can happen, some character picks each one (可觸發)', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const TRAITS = ['chatty', 'shy', 'curious', 'sleepy', 'foodie', 'bookworm', 'sporty', 'dreamer', 'artist', 'nightowl', 'earlybird', 'greenthumb', 'rainlover', 'stargazer'];
    const HOURS = [8, 10, 12, 14, 16, 18, 19, 20, 21, 22];
    for (const [place, acts] of Object.entries(TOWN_ACTIONS)) for (const act of acts) {
      let hits = 0, tries = 0;
      for (let i = 0; i < 400; i++) {
        let w: WorldView;
        do {
          const hour = HOURS[Math.floor(rnd() * HOURS.length)];
          w = { hour, weather: WEATHERS[Math.floor(rnd() * 4)], season: SEASONS[Math.floor(rnd() * 4)], night: hour >= 19 };
        } while ((act.when && !act.when(w)) || !isOpen(place as Place, w.hour));
        tries++;
        const tr = TRAITS.filter(() => rnd() < 0.15);
        const life = newCharLife(derivePersonality(`p${i}`, {}, tr), 0);
        // a free afternoon out: rested, the rest of the day's wants vary
        for (const n of NEEDS) life.needs[n] = 0.15 + rnd() * 0.8;
        life.needs.hygiene = 0.4 + rnd() * 0.55; life.needs.energy = 0.75 + rnd() * 0.2; life.needs.hunger = 0.35 + rnd() * 0.6;
        const b = BOUNDS[place as Place], p = { x: b.l + (b.r - b.l) * rnd(), y: (b.t + b.b) / 2 };
        const self: Agent = { id: 'a', name: 'a', life, x: p.x, y: p.y, place: place as Place, approachable: true, prefs: {} };
        const other: Agent = { ...self, id: 'b', life: newCharLife(derivePersonality(`q${i}`, {}, []), 0) };
        for (const n of NEEDS) other.life.needs[n] = 0.6;
        const doc = newLifeDoc(0);
        doc.rels['a|b'] = { fam: 0.4, aff: rnd() - 0.2, last: 0, chats: 6 };
        if (scoreAll(self, [self, other], w, doc, [], rnd).slice(0, 3).some((c) => c.act.id === act.id)) hits++;
      }
      expect(hits, `${place}:${act.id} picked ${hits}/${tries}`).toBeGreaterThanOrEqual(5);
    }
  });
  it('every place has its own events', () => {
    for (const place of Object.keys(TOWN_ACTIONS)) {
      const evs = PLACE_EVENTS.filter((e) => e.when?.place?.includes(place));
      expect(evs.length, place).toBeGreaterThanOrEqual(4);
      expect(evs.some((e) => e.cast === 2), `${place} has a moment for two`).toBe(true);
    }
  });
  it('closed places and place-bound actions are not offered', () => {
    const night: WorldView = { hour: 23, weather: 'clear', season: 'spring', night: true };
    const ids = scoreAll(agent('a', 'street', ['hunger', 'energy', 'curiosity']), [], night, newLifeDoc(0), [], () => 0.5).map((c) => c.act.id);
    expect(ids.some((id) => id.startsWith('cf_') || id.startsWith('lb_'))).toBe(false);
    const day: WorldView = { hour: 14, weather: 'clear', season: 'spring', night: false };
    const island = scoreAll(agent('a', 'out', ['curiosity', 'fun']), [], day, newLifeDoc(0), [], () => 0.5).map((c) => c.act.id);
    expect(island).not.toContain('st_window');
    expect(island).toContain('pz_board'); // a walk away, but still on the menu
  });
});
