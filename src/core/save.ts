/**
 * Save system v4.
 *
 * The whole game state is ONE JSON document written in ONE IndexedDB
 * transaction. Reward receipts, quest completion flags, coins and inventory
 * live in the same document, so they can never disagree after a reload
 * (legacy bug B3). Large binary assets (imported art, frames) live in a
 * separate `assets` store keyed by id and are referenced from the document.
 */
import { ClockState, defaultClock } from './clock';
import type { CharacterRecord } from '../sim/character';
import type { LifeDoc } from '../sim/life';
import type { ItemDef } from './legacyLife';

export const SAVE_VERSION = 4;
const DB_NAME = 'ocs4';
const DOC_KEY = 'world';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  quality: 'quality' | 'balanced' | 'saver' | 'custom';
  /** last camera mode (跟隨／自由／全景／導播) */
  camMode?: 'follow' | 'free' | 'overview' | 'auto';
  reducedMotion: 'system' | 'on' | 'off';
  haptics: boolean;
  /** may characters fall in love (relationships stay friendships when off) */
  romance?: boolean;
  /** 小劇場 moments are photographed into the album */
  autoPhoto?: boolean;
  /** sound volumes 0..1 (P10) */
  sound?: { master: number; sfx: number; amb: number };
  custom: { fps: 30 | 60; resolution: number; particles: number; maxActors: number };
}

export interface Ledger {
  coins: number;
  /** Receipt ids already paid — dedupes every grant. */
  receipts: string[];
  log: { t: number; src: string; amount: number; rid: string }[];
}

export interface SaveDoc {
  version: number;
  createdAt: number;
  updatedAt: number;
  firstRunDone: boolean;
  clock: ClockState;
  settings: Settings;
  ledger: Ledger;
  inventory: Record<string, number>;
  characters: CharacterRecord[];
  /** Character the player currently controls (null = everyone autonomous). */
  controlled: string | null;
  /** null/undefined = never asked (existing players skip onboarding) */
  onboarded?: boolean;
  /** placed house */
  home?: { kind: 'cottage' | 'seaside' | 'dome' | 'terrace'; x: number; y: number };
  /** in-world tutorial progress */
  guide?: { step: number; done: boolean };
  /** Simulation state: needs, moods, memories, relationships, journal. */
  life?: LifeDoc;
  /** Untouched snapshot of v3.x data, kept so nothing is ever lost. */
  legacy?: { importedAt: number; localStorage: Record<string, unknown>; idb: Record<string, unknown[]>; lifeMapped?: boolean };
  /** item definitions the player owns (v3 items for now; the item system arrives in P9) */
  items?: ItemDef[];
  /** Android desktop pets last started (restarted from the settings panel). */
  desktopPets?: { ids: string[]; size: 's' | 'm' | 'l' };
}

export const defaultSettings = (): Settings => ({
  theme: 'system',
  quality: 'balanced',
  reducedMotion: 'system',
  haptics: true,
  custom: { fps: 60, resolution: 0.85, particles: 0.5, maxActors: 8 },
});

export const newDoc = (now = Date.now()): SaveDoc => ({
  version: SAVE_VERSION,
  createdAt: now,
  updatedAt: now,
  firstRunDone: false,
  clock: defaultClock(now),
  settings: defaultSettings(),
  ledger: { coins: 100, receipts: [], log: [] },
  inventory: {},
  characters: [],
  controlled: null,
});

/** Migration chain: each step upgrades doc.version by one. */
const MIGRATIONS: Record<number, (d: any) => any> = {
  // 4 is the first version of the rebuilt engine; future steps go here.
};

export function migrate(doc: any): SaveDoc {
  if (!doc || typeof doc !== 'object') return newDoc();
  let d = doc;
  while ((d.version ?? 0) < SAVE_VERSION) {
    const step = MIGRATIONS[d.version ?? 0];
    if (!step) {
      // Unknown old shape: keep it in legacy rather than dropping it.
      const fresh = newDoc();
      fresh.legacy = { importedAt: Date.now(), localStorage: { unknownDoc: d }, idb: {} };
      return fresh;
    }
    d = step(d);
  }
  // Fill any fields added since the doc was written.
  const base = newDoc(d.createdAt);
  return {
    ...base,
    ...d,
    settings: { ...base.settings, ...d.settings, custom: { ...base.settings.custom, ...d.settings?.custom } },
    ledger: { ...base.ledger, ...d.ledger },
    clock: { ...base.clock, ...d.clock },
  };
}

// ---------------------------------------------------------------- IndexedDB

function openDB(idb: IDBFactory = indexedDB): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = idb.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('doc')) db.createObjectStore('doc');
      if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets');
      if (!db.objectStoreNames.contains('backups')) db.createObjectStore('backups');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export class SaveStore {
  private db?: Promise<IDBDatabase>;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private pending?: SaveDoc;

  constructor(private idb: IDBFactory = indexedDB) {}

  private get conn() {
    return (this.db ??= openDB(this.idb));
  }

  async load(): Promise<SaveDoc | null> {
    const db = await this.conn;
    const raw = await new Promise<any>((res, rej) => {
      const t = db.transaction('doc', 'readonly').objectStore('doc').get(DOC_KEY);
      t.onsuccess = () => res(t.result);
      t.onerror = () => rej(t.error);
    });
    return raw ? migrate(raw) : null;
  }

  /** Atomic write of the entire document. */
  async write(doc: SaveDoc): Promise<void> {
    const db = await this.conn;
    doc.updatedAt = Date.now();
    const copy = JSON.parse(JSON.stringify(doc));
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('doc', 'readwrite');
      tx.objectStore('doc').put(copy, DOC_KEY);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  }

  /** Debounced save; call flush() on pagehide/visibilitychange. */
  schedule(doc: SaveDoc, ms = 400) {
    this.pending = doc;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  async flush() {
    clearTimeout(this.timer);
    const d = this.pending;
    this.pending = undefined;
    if (d) await this.write(d);
  }

  async putAsset(id: string, blob: Blob): Promise<void> {
    const db = await this.conn;
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('assets', 'readwrite');
      tx.objectStore('assets').put(blob, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async getAsset(id: string): Promise<Blob | undefined> {
    const db = await this.conn;
    return new Promise((res, rej) => {
      const r = db.transaction('assets', 'readonly').objectStore('assets').get(id);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }

  async deleteAsset(id: string): Promise<void> {
    const db = await this.conn;
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('assets', 'readwrite');
      tx.objectStore('assets').delete(id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }

  async backup(doc: SaveDoc, label: string) {
    const db = await this.conn;
    await new Promise<void>((res, rej) => {
      const tx = db.transaction('backups', 'readwrite');
      tx.objectStore('backups').put({ label, at: Date.now(), doc: JSON.parse(JSON.stringify(doc)) }, `${Date.now()}_${label}`);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }
}

// ---------------------------------------------------------------- Ledger

export type GrantResult = { ok: true } | { ok: false; reason: 'duplicate' | 'insufficient' | 'invalid' };

/**
 * Single entry point for every coin/item change. Mutates the doc in memory;
 * the caller schedules one save, so receipt + coins + items + quest flag
 * (set inside `also`) are persisted together.
 */
export function applyGrant(
  doc: SaveDoc,
  rid: string,
  src: string,
  coins: number,
  items: Record<string, number> = {},
  also?: (d: SaveDoc) => void,
): GrantResult {
  if (!rid || !Number.isFinite(coins)) return { ok: false, reason: 'invalid' };
  const L = doc.ledger;
  if (L.receipts.includes(rid)) return { ok: false, reason: 'duplicate' };
  if (coins < 0 && L.coins + coins < 0) return { ok: false, reason: 'insufficient' };
  for (const [id, n] of Object.entries(items)) {
    if (!Number.isInteger(n) || (doc.inventory[id] ?? 0) + n < 0) return { ok: false, reason: 'invalid' };
  }
  L.coins = Math.min(9_999_999, L.coins + Math.round(coins));
  for (const [id, n] of Object.entries(items)) doc.inventory[id] = Math.min(999, (doc.inventory[id] ?? 0) + n);
  L.receipts.push(rid);
  if (L.receipts.length > 5000) L.receipts.splice(0, L.receipts.length - 5000);
  L.log.unshift({ t: Date.now(), src, amount: coins, rid });
  L.log.length = Math.min(L.log.length, 200);
  also?.(doc);
  return { ok: true };
}
