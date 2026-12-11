import { describe, expect, it } from 'vitest';
import { BEDS, mixFor, Sound, VOICES, type Scene } from '../src/audio/sound';
import { LOC_IDS, isOutdoor, isOpen } from '../src/world/locations';

const at = (p: Partial<Scene>): Scene => ({ place: 'out', outdoor: true, hour: 10, weather: 'clear', season: 'spring', gather: false, open: true, ...p });
const loud = (m: ReturnType<typeof mixFor>) => Object.entries(m).filter(([, v]) => v > 0).map(([k]) => k).sort();

describe('ambience: every place sounds like itself', () => {
  it('the island by day: birds, a little wind, the sea far off — no crickets, no rain', () => {
    const m = mixFor(at({}));
    expect(m.birds).toBeGreaterThan(0.5);
    expect(m.waves).toBeGreaterThan(0);
    expect(m.wind).toBeGreaterThan(0);
    expect(m.crickets).toBe(0);
    expect(m.rain).toBe(0);
  });

  it('night swaps birds for crickets (except in winter)', () => {
    const n = mixFor(at({ hour: 22 }));
    expect(n.birds).toBe(0);
    expect(n.crickets).toBeGreaterThan(0.5);
    expect(mixFor(at({ hour: 22, season: 'winter' })).crickets).toBe(0);
  });

  it('the beach has big waves and gulls; the forest a stream and the most birds', () => {
    const b = mixFor(at({ place: 'beach' })), f = mixFor(at({ place: 'forest' }));
    expect(b.waves).toBeGreaterThan(mixFor(at({})).waves);
    expect(b.gulls).toBeGreaterThan(0);
    expect(f.stream).toBeGreaterThan(0);
    expect(f.birds).toBeGreaterThanOrEqual(Math.max(...(['out', 'plaza', 'street', 'beach'] as const).map((p) => mixFor(at({ place: p })).birds)));
  });

  it('rain silences the birds and is muffled indoors; a storm brings thunder', () => {
    const r = mixFor(at({ weather: 'rain' }));
    expect(r.rain).toBeGreaterThan(0.5);
    expect(r.birds).toBe(0);
    const s = mixFor(at({ weather: 'storm' }));
    expect(s.thunder).toBeGreaterThan(0);
    expect(s.wind).toBeGreaterThan(r.wind);
    const inside = mixFor(at({ place: 'home', outdoor: false, weather: 'rain' }));
    expect(inside.rain).toBeGreaterThan(0);
    expect(inside.rain).toBeLessThan(r.rain);
    expect(inside.birds).toBe(0);
  });

  it('the café murmurs and clinks while open, the library turns pages, home is quiet room tone', () => {
    const c = mixFor(at({ place: 'cafe', outdoor: false }));
    expect(c.murmur).toBeGreaterThan(0.5);
    expect(c.clinks).toBeGreaterThan(0);
    expect(mixFor(at({ place: 'cafe', outdoor: false, open: false })).clinks).toBe(0);
    expect(mixFor(at({ place: 'library', outdoor: false })).pages).toBeGreaterThan(0);
    expect(loud(mixFor(at({ place: 'home', outdoor: false })))).toEqual(['room']);
  });

  it('a festival gathering brings drums and a crowd to the plaza (and faintly elsewhere outdoors)', () => {
    const p = mixFor(at({ place: 'plaza', hour: 20.5, gather: true }));
    expect(p.drums).toBe(1);
    expect(p.murmur).toBeGreaterThan(0.5);
    expect(mixFor(at({ hour: 20.5, gather: true })).drums).toBeGreaterThan(0);
    expect(mixFor(at({ place: 'home', outdoor: false, gather: true })).drums).toBe(0);
  });

  it('no two places sound the same at noon, and every level is within 0…1', () => {
    const seen = new Set<string>();
    for (const place of ['out', 'home', ...LOC_IDS] as const) {
      for (const hour of [3, 7, 12, 18, 22]) for (const weather of ['clear', 'rain', 'storm', 'snow', 'wind', 'fog'] as const) {
        const m = mixFor(at({ place, outdoor: isOutdoor(place), hour, weather, open: isOpen(place, hour) }));
        for (const k of [...BEDS, ...VOICES]) { expect(m[k]).toBeGreaterThanOrEqual(0); expect(m[k]).toBeLessThanOrEqual(1); }
      }
      seen.add(JSON.stringify(mixFor(at({ place, outdoor: isOutdoor(place), hour: 12, open: isOpen(place, 12) }))));
    }
    expect(seen.size).toBe(8);
  });
});

describe('the engine without WebAudio', () => {
  it('is a quiet no-op: nothing throws, volumes clamp, effects are still recorded', () => {
    const s = new Sound();
    expect(s.available).toBe(false);
    s.unlock();
    s.setVolumes({ master: 3, sfx: -1, amb: Number.NaN });
    expect(s.volumes).toEqual({ master: 1, sfx: 0, amb: 0 });
    s.scene(at({ place: 'beach' }));
    s.play('coin');
    s.play('boom', { pan: 2 });
    expect(s.played).toEqual(['coin', 'boom']);
    expect(s.level()).toBe(0);
    expect(s.state).toBe('none');
    expect(s.current.waves).toBeGreaterThan(0.5);
  });
});
