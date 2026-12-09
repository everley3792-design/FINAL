import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { charactersFromLegacy, demoCharacters, normLook } from '../src/sim/character';
import { extractBlobs } from '../src/core/legacy';

describe('characters', () => {
  it('demo roster has the three original cats', () => {
    const d = demoCharacters();
    expect(d.map((c) => c.id)).toEqual(['mochi', 'yuzu', 'sora']);
    expect(d[2].persona.traits).toContain('sleepy');
  });

  it('normLook clamps ranges, maps v2 aliases and rejects bad colours', () => {
    const l = normLook({ ears: 'pointy', eyeSize: 999, body: 'red', acc: 'sprout' });
    expect(l.ears).toBe('upright');
    expect(l.eyeSize).toBe(140);
    expect(l.body).toBe('#F4E8D7');
    expect(l.acc).toBe('leaf');
  });

  it('legacy overrides and custom characters are imported in player order', () => {
    const ls = { 'ocs.v1': { overrides: { mochi: { name: '小星', look: { body: '#112233' } } }, order: ['c9', 'sora'] } };
    const idb = { 'oc-shimeji/chars': [{ id: 'c9', name: '畫畫貓', blob: { $asset: 'legacy/x' }, w: 300, h: 400, data: { bio: 'hi', pers: { sl: { pace: 80 } } }, created: 5 }] };
    const r = charactersFromLegacy(ls, idb);
    expect(r[0].id).toBe('c9');
    expect(r[0].art).toEqual({ asset: 'legacy/x', w: 300, h: 400 });
    expect(r[0].persona.sliders.pace).toBe(80);
    const m = r.find((c) => c.id === 'mochi')!;
    expect(m.name).toBe('小星');
    expect(m.look.body).toBe('#112233');
  });

  it('extractBlobs moves blobs out of the JSON snapshot', async () => {
    const stored: Record<string, Blob> = {};
    const idb: Record<string, unknown[]> = { 'oc-shimeji/chars': [{ id: 'c1', blob: new Blob(['png'], { type: 'image/png' }) }] };
    const n = await extractBlobs(idb, async (id, b) => { stored[id] = b; });
    expect(n).toBe(1);
    const row = idb['oc-shimeji/chars'][0] as any;
    expect(row.blob.$asset).toBe('legacy/oc-shimeji/chars/c1/blob');
    expect(stored[row.blob.$asset].type).toBe('image/png');
    expect(() => JSON.stringify(idb)).not.toThrow();
  });
});
