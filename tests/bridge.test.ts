import { describe, expect, it } from 'vitest';
import { parseEvents, summarize, native } from '../src/bridge/native';

const now = 1_800_000_000_000;
const known = new Set(['yuzu', 'sora']);

describe('native bridge', () => {
  it('is a no-op without the Android shell', () => {
    expect(native.available).toBe(false);
    expect(native.canOverlay()).toBe(false);
    expect(native.startPets('{}')).toBe('unavailable');
    expect(native.drainEvents()).toBe('[]');
    expect(native.saveFile('a.json', 'application/json', 'e30=')).toBe(false);
  });

  it('accepts only whitelisted events for known characters', () => {
    const ev = parseEvents(JSON.stringify([
      { kind: 'pet', id: 'yuzu', n: 5, t: now - 1000 },
      { kind: 'toss', id: 'sora', n: 1, t: now },
      { kind: 'explode', id: 'yuzu', n: 1, t: now },
      { kind: 'pet', id: 'stranger', n: 3, t: now },
      { kind: 'pet', id: 'yuzu', n: 1e9, t: now + 10 * 86_400_000 },
      { kind: 'wake', id: 'yuzu', n: 'x', t: 'y' },
      null, 3, 'pet',
    ]), known, now);
    expect(ev.map((e) => e.kind)).toEqual(['pet', 'toss', 'pet', 'wake']);
    expect(ev[2].n).toBe(500); // clamped
    expect(ev[2].t).toBe(now); // future time replaced
    expect(ev[3]).toMatchObject({ n: 1, t: now });
  });

  it('survives garbage', () => {
    expect(parseEvents('not json', known, now)).toEqual([]);
    expect(parseEvents('{"kind":"pet"}', known, now)).toEqual([]);
    expect(parseEvents('x'.repeat(600 * 1024), known, now)).toEqual([]);
    expect(parseEvents(undefined, known, now)).toEqual([]);
  });

  it('merges a petting session into one reaction', () => {
    const s = summarize([
      { kind: 'pet', id: 'yuzu', n: 3, t: 1 },
      { kind: 'pet', id: 'yuzu', n: 4, t: 5 },
      { kind: 'toss', id: 'yuzu', n: 1, t: 2 },
    ]);
    expect(s).toEqual([{ kind: 'pet', id: 'yuzu', n: 7, t: 5 }, { kind: 'toss', id: 'yuzu', n: 1, t: 2 }]);
  });
});
