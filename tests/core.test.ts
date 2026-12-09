import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { GameClock, defaultClock } from '../src/core/clock';
import { SaveStore, applyGrant, migrate, newDoc } from '../src/core/save';
import { applyLegacy } from '../src/core/legacy';

describe('GameClock', () => {
  it('is continuous across speed changes', () => {
    let real = 1_000_000;
    const c = new GameClock(defaultClock(real), () => real);
    real += 1000;
    const before = c.now();
    c.setSpeed(4);
    expect(c.now()).toBe(before);
    real += 1000;
    expect(c.now()).toBe(before + 4000);
  });

  it('pause freezes time', () => {
    let real = 0;
    const c = new GameClock(defaultClock(real), () => real);
    c.setPaused(true);
    const t = c.now();
    real += 60_000;
    expect(c.now()).toBe(t);
  });

  it('setTimeOfDay stays on the same game day', () => {
    const c = new GameClock(defaultClock(Date.UTC(2026, 0, 10, 12)));
    const day = c.dayIndex();
    c.setTimeOfDay(23.5);
    expect(c.dayIndex()).toBe(day);
    c.setTimeOfDay(0.25);
    expect(c.dayIndex()).toBe(day);
  });

  it('auto weather is stable within a block', () => {
    const real = 5e12;
    const c = new GameClock(defaultClock(real), () => real);
    expect(c.weather()).toBe(c.weather());
  });
});

describe('Ledger', () => {
  it('dedupes receipts and keeps quest flag in the same mutation', () => {
    const d = newDoc();
    const flags: Record<string, boolean> = {};
    const r1 = applyGrant(d, 'q1', 'quest', 25, { apple: 1 }, () => (flags.q1 = true));
    expect(r1.ok).toBe(true);
    expect(d.ledger.coins).toBe(125);
    expect(d.inventory.apple).toBe(1);
    expect(flags.q1).toBe(true);
    const r2 = applyGrant(d, 'q1', 'quest', 25);
    expect(r2).toEqual({ ok: false, reason: 'duplicate' });
    expect(d.ledger.coins).toBe(125);
  });

  it('refuses overspend and negative stock', () => {
    const d = newDoc();
    expect(applyGrant(d, 'b1', 'shop', -500).ok).toBe(false);
    expect(applyGrant(d, 'b2', 'use', 0, { apple: -1 }).ok).toBe(false);
    expect(d.ledger.coins).toBe(100);
  });
});

describe('SaveStore', () => {
  it('round-trips the whole document atomically', async () => {
    const s = new SaveStore();
    const d = newDoc();
    applyGrant(d, 'x', 'test', 10);
    await s.write(d);
    const back = await s.load();
    expect(back?.ledger.coins).toBe(110);
    expect(back?.ledger.receipts).toContain('x');
  });

  it('migrate fills new fields and keeps unknown docs in legacy', () => {
    const partial = migrate({ version: 4, createdAt: 1, settings: { theme: 'dark' } });
    expect(partial.settings.theme).toBe('dark');
    expect(partial.settings.quality).toBe('balanced');
    const unknown = migrate({ version: 1, foo: 'bar' });
    expect(unknown.legacy?.localStorage.unknownDoc).toEqual({ version: 1, foo: 'bar' });
  });
});

describe('legacy import', () => {
  it('maps coins/theme and keeps the raw snapshot', () => {
    const d = newDoc();
    applyLegacy(d, { 'ocs.eco.v1': { coins: 340 }, 'ocs.v1': { theme: 'dark', haptics: false } }, { 'oc-shimeji/chars': [{ id: 'c1' }] });
    expect(d.ledger.coins).toBe(340);
    expect(d.settings.theme).toBe('dark');
    expect(d.settings.haptics).toBe(false);
    expect(d.firstRunDone).toBe(true);
    expect(d.legacy?.idb['oc-shimeji/chars']).toHaveLength(1);
  });
});
