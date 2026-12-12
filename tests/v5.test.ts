import { describe, expect, it } from 'vitest';
import { weatherStep } from '../src/render/weatherfx';
import { gradeAt } from '../src/render/palette';
import { PROP, type PropKind } from '../src/render/locart';
import { TOWN } from '../src/world/townspots';
import { LINKS, LOC, LOCS, type LocId } from '../src/world/locations';
import { persp } from '../src/world/space';

const run = (w: Parameters<typeof weatherStep>[1], secs: number, from = { wet: 0, cover: 0, fog: 0 }) => {
  const l = { ...from };
  for (let t = 0; t < secs; t += 0.1) weatherStep(l, w, 0.1);
  return l;
};

describe('V5: weather you can see on the ground', () => {
  it('rain fills the puddles in about ten seconds; they dry over a minute, not at once', () => {
    expect(run('rain', 5).wet).toBeGreaterThan(0.4);
    expect(run('rain', 5).wet).toBeLessThan(0.6);
    const soaked = run('storm', 12);
    expect(soaked.wet).toBe(1);
    const after = run('clear', 20, soaked);
    expect(after.wet).toBeGreaterThan(0.6);
    expect(run('clear', 70, soaked).wet).toBe(0);
  });
  it('snow settles, then melts slower than it came; it never lies under rain or fog alone', () => {
    const snowy = run('snow', 15);
    expect(snowy.cover).toBe(1);
    expect(snowy.wet).toBe(0);
    expect(run('clear', 30, snowy).cover).toBeGreaterThan(0.6);
    expect(run('clear', 100, snowy).cover).toBe(0);
    expect(run('rain', 30).cover).toBe(0);
    expect(run('fog', 30).cover).toBe(0);
  });
  it('fog rolls in and lifts within seconds', () => {
    const f = run('fog', 7);
    expect(f.fog).toBe(1);
    expect(run('clear', 9, f).fog).toBe(0);
  });
  it('rain dims the whole scene, a storm more; clear noon is untinted', () => {
    const clear = gradeAt(13, 'clear'), rain = gradeAt(13, 'rain'), storm = gradeAt(13, 'storm');
    expect(clear.ambientAlpha).toBe(0);
    expect(rain.ambientAlpha).toBeGreaterThan(0.2);
    expect(storm.ambientAlpha).toBeGreaterThan(rain.ambientAlpha);
    const lum = (c: number) => ((c >> 16) & 255) + ((c >> 8) & 255) + (c & 255);
    expect(lum(storm.skyTop)).toBeLessThan(lum(rain.skyTop));
  });
});

describe('V5: the town places are furnished, front to back', () => {
  const kinds = Object.keys(PROP) as PropKind[];
  it('every prop drawn is placed somewhere (no dead art), and every placed prop has art', () => {
    const used = new Set(Object.values(TOWN).flatMap((t) => t.props.map((p) => p.k)));
    // the signpost art is drawn at every gate by the scene itself
    for (const k of kinds) if (k !== 'sign') expect(used.has(k), k).toBe(true);
    for (const k of used) expect(PROP[k], k).toBeTruthy();
  });
  it('each place has plenty to look at, and every outdoor place has foreground framing', () => {
    for (const l of LOCS) {
      if (l.id === 'out' || l.id === 'home') continue;
      const props = TOWN[l.id as LocId].props;
      expect(props.length, l.id).toBeGreaterThanOrEqual(l.outdoor ? 18 : 14);
      if (l.outdoor) expect(props.some((p) => p.y > l.bounds.b), `${l.id} foreground`).toBe(true);
    }
  });
  it('nothing new stands on an interaction spot or a gate', () => {
    for (const [id, t] of Object.entries(TOWN) as [LocId, (typeof TOWN)[LocId]][]) {
      const blocks = t.props.filter((p) => p.block).map((p) => {
        const k = persp(p.y, id);
        return { x: p.x, y: p.y - 6, rx: p.block![0] * k, ry: p.block![1] * k, k: p.k };
      });
      const inside = (x: number, y: number) => blocks.find((b) => ((x - b.x) / b.rx) ** 2 + ((y - b.y) / b.ry) ** 2 < 1);
      for (const s of t.spots) for (const u of s.use) expect(inside(u.x, u.y)?.k, `${id} ${s.id}`).toBeUndefined();
      for (const g of LINKS.filter((l) => l.from === id)) expect(inside(g.gate.x, g.gate.y)?.k, `${id} gate → ${g.to}`).toBeUndefined();
    }
  });
  it('raised art (spray, steam) keeps its depth, and foreground pieces stay out of the walkable band', () => {
    for (const [id, t] of Object.entries(TOWN) as [LocId, (typeof TOWN)[LocId]][]) {
      for (const p of t.props) {
        if (p.lift) expect(p.lift).toBeGreaterThan(0);
        if (p.y > LOC.get(id)!.bounds.b) expect(p.block, `${id} ${p.k}`).toBeUndefined();
      }
    }
  });
});
