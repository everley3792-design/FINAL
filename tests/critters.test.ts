import { describe, expect, it } from 'vitest';
import { crittersFor } from '../src/render/critters';

const at = (p: Partial<Parameters<typeof crittersFor>[0]>) => crittersFor({ place: 'out', outdoor: true, hour: 11, season: 'summer', weather: 'clear', ...p });

describe('ambient critters follow place, time, season and weather', () => {
  it('butterflies on green ground by day, never in winter, rain or indoors', () => {
    expect(at({}).butterfly).toBeGreaterThan(0);
    expect(at({ place: 'forest' }).butterfly).toBeGreaterThan(0);
    expect(at({ season: 'winter' }).butterfly).toBe(0);
    expect(at({ weather: 'rain' }).butterfly).toBe(0);
    expect(at({ hour: 22 }).butterfly).toBe(0);
    expect(at({ place: 'beach' }).butterfly).toBe(0);
    expect(Object.values(at({ place: 'home', outdoor: false })).every((n) => n === 0)).toBe(true);
  });
  it('fireflies on spring and summer nights in the green, not in autumn or rain', () => {
    expect(at({ hour: 22 }).firefly).toBeGreaterThan(0);
    expect(at({ hour: 22, place: 'forest' }).firefly).toBeGreaterThan(at({ hour: 22 }).firefly);
    expect(at({ hour: 22, season: 'autumn' }).firefly).toBe(0);
    expect(at({ hour: 22, weather: 'storm' }).firefly).toBe(0);
    expect(at({ hour: 12 }).firefly).toBe(0);
  });
  it('autumn leaves and spring petals, more of them on a windy day', () => {
    expect(at({ season: 'autumn' }).leaf).toBeGreaterThan(0);
    expect(at({ season: 'autumn', weather: 'wind' }).leaf).toBeGreaterThan(at({ season: 'autumn' }).leaf);
    expect(at({ season: 'spring' }).petal).toBeGreaterThan(0);
    expect(at({ season: 'summer' }).leaf + at({ season: 'summer' }).petal).toBe(0);
  });
  it('birds cross the sky on dry days, not at night', () => {
    expect(at({}).bird).toBe(1);
    expect(at({ hour: 23 }).bird).toBe(0);
    expect(at({ weather: 'snow' }).bird).toBe(0);
  });
});
