import { describe, expect, it } from 'vitest';
import { arrival, hops, LINKS, LOCS, pathTo, PLACES } from '../src/world/locations';
import { walkable } from '../src/world/space';
import { SPOTS } from '../src/world/spots';
import { TOWN } from '../src/world/townspots';

describe('locations', () => {
  it('every place is reachable from every other', () => {
    for (const a of PLACES) for (const b of PLACES) if (a !== b) expect(pathTo(a, b).length, `${a}->${b}`).toBeGreaterThan(0);
    expect(hops('home', 'cafe')).toBe(4);
  });
  it('gates and arrival points stand on walkable floor', () => {
    for (const l of LINKS) {
      expect(walkable(l.gate.x, l.gate.y, l.from), `gate ${l.from}->${l.to}`).toBe(true);
      const p = arrival(l.to, l.from);
      expect(walkable(p.x, p.y, l.to), `arrival ${l.from}->${l.to} ${p.x},${p.y}`).toBe(true);
    }
  });
  it('every town spot use-point is walkable and every place has 6+ spots', () => {
    for (const s of SPOTS) for (const u of s.use) expect(walkable(u.x, u.y, s.place), `${s.id} ${u.x},${u.y} @${s.place}`).toBe(true);
    for (const l of LOCS) if (l.id !== 'out' && l.id !== 'home') expect(TOWN[l.id as keyof typeof TOWN].spots.length).toBeGreaterThanOrEqual(6);
  });
});
