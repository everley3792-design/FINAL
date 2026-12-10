import { describe, expect, it } from 'vitest';
import { SCRIPTS, fill, scriptsFor, type SceneKind } from '../src/content/theater';
import { Theater } from '../src/theater';

const KINDS: SceneKind[] = ['confess_yes', 'confess_no', 'propose_yes', 'propose_wait', 'wedding', 'breakup', 'cut', 'reconcile', 'makeup'];

describe('theater scripts', () => {
  it('every kind has a take; beats are ordered and inside the scene', () => {
    for (const k of KINDS) expect(scriptsFor(k).length, k).toBeGreaterThan(0);
    for (const s of SCRIPTS) {
      for (let i = 1; i < s.beats.length; i++) expect(s.beats[i].t).toBeGreaterThanOrEqual(s.beats[i - 1].t);
      expect(s.beats[s.beats.length - 1].t).toBeLessThan(s.len);
      expect(s.beats.some((b) => b.cap), `${s.kind} needs narration`).toBe(true);
    }
  });
  it('only known placeholders are used and all get filled', () => {
    const v = { a: 'A', b: 'B', na: 'NA', nb: 'NB' };
    for (const s of SCRIPTS) for (const b of s.beats) for (const t of [b.say, b.cap].filter(Boolean) as string[]) {
      expect(fill(t, v), t).not.toMatch(/[{}]/);
    }
  });
});

function fakeActor(id: string, x: number) {
  const said: string[] = [];
  const a: any = {
    rec: { id }, x, y: 500, place: 'out', hidden: false, body: 'idle', controlled: false, said, plans: 0,
    get busy() { return false; },
    plan() { a.plans++; },
    say(t: string) { said.push(t); },
  };
  return a;
}

describe('theater director', () => {
  it('gathers the two, plays the script with the camera, then gives them back', () => {
    const a = fakeActor('a', 300), b = fakeActor('b', 700), g = fakeActor('g', 900);
    const held: string[][] = [];
    const cams: unknown[] = [];
    const th = new Theater({
      actors: () => [a, b, g], name: (id) => id.toUpperCase(), nameFor: (_by, of) => of + '寶',
      hold: (ids, on) => held.push([on ? 'on' : 'off', ...ids]), camera: (t) => cams.push(t), reduced: () => false, rand: () => 0,
    });
    th.request('wedding', 'a', 'b');
    th.update(0.016);
    expect(th.busy).toBe(true);
    expect(held[0]).toEqual(['on', 'a', 'b', 'g']); // guests come to the wedding
    expect(cams[0]).toMatchObject({ x: 500, place: 'out' });
    const caps = new Set<string>();
    for (let t = 0; t < 30 && th.busy; t += 0.1) { th.update(0.1); if (th.view.value?.cap) caps.add(th.view.value.cap); }
    expect(th.busy).toBe(false);
    expect(held[held.length - 1]).toEqual(['off', 'a', 'b', 'g']);
    expect(cams[cams.length - 1]).toBeNull();
    expect([...caps].some((c) => c.includes('A和B'))).toBe(true);
    expect(a.said.some((s: string) => s.includes('b寶'))).toBe(true);
    expect(th.played).toEqual(['wedding']);
  });
  it('does not stage a scene when one of them is asleep or elsewhere; skip ends at once', () => {
    const a = fakeActor('a', 300), b = fakeActor('b', 700);
    b.place = 'home';
    const th = new Theater({ actors: () => [a, b], name: (x) => x, nameFor: (_b, o) => o, hold: () => {}, camera: () => {}, reduced: () => true, rand: () => 0 });
    th.request('confess_yes', 'a', 'b');
    th.update(0.1);
    expect(th.busy).toBe(false);
    b.place = 'out';
    th.request('makeup', 'a', 'b');
    th.update(0.1);
    expect(th.busy).toBe(true);
    th.skip();
    expect(th.busy).toBe(false);
    expect(th.view.value).toBeNull();
  });
});
