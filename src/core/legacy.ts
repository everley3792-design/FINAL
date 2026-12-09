/**
 * Reads every piece of v3.x data that is visible from this origin and
 * snapshots it into SaveDoc.legacy. Nothing is deleted from the old stores,
 * so the legacy HTML keeps working side by side.
 *
 * Later phases map the snapshot onto new systems (characters, items, ...);
 * the raw snapshot stays for anything not yet mapped.
 */
import type { SaveDoc } from './save';
import { charactersFromLegacy } from '../sim/character';

const LS_PREFIX = 'ocs.';
const LEGACY_DBS: [name: string, stores: string[]][] = [
  ['oc-shimeji', ['chars', 'assets']],
  ['oc-shimeji-anim', ['frames', 'anims']],
  ['oc-shimeji-art', ['art']],
];

export function readLegacyLocalStorage(ls: Storage | undefined = globalThis.localStorage): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!ls) return out;
  for (let i = 0; i < ls.length; i++) {
    const k = ls.key(i);
    if (!k || !k.startsWith(LS_PREFIX)) continue;
    const v = ls.getItem(k);
    try {
      out[k] = v == null ? null : JSON.parse(v);
    } catch {
      out[k] = v;
    }
  }
  return out;
}

async function dbExists(idb: IDBFactory, name: string): Promise<boolean> {
  const anyIdb = idb as IDBFactory & { databases?: () => Promise<{ name?: string }[]> };
  if (anyIdb.databases) {
    try {
      return (await anyIdb.databases()).some((d) => d.name === name);
    } catch {
      /* fall through */
    }
  }
  return true; // cannot tell; opening a missing DB is handled below
}

function readStore(db: IDBDatabase, store: string): Promise<unknown[]> {
  return new Promise((res) => {
    if (!db.objectStoreNames.contains(store)) return res([]);
    const r = db.transaction(store, 'readonly').objectStore(store).getAll();
    r.onsuccess = () => res(r.result ?? []);
    r.onerror = () => res([]);
  });
}

export async function readLegacyIDB(idb: IDBFactory = indexedDB): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const [name, stores] of LEGACY_DBS) {
    if (!(await dbExists(idb, name))) continue;
    const db = await new Promise<IDBDatabase | null>((res) => {
      const r = idb.open(name);
      // If the DB didn't exist, abort creation so we leave no empty DB behind.
      r.onupgradeneeded = () => {
        r.transaction?.abort();
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    });
    if (!db) continue;
    for (const s of stores) {
      const rows = await readStore(db, s);
      if (rows.length) out[`${name}/${s}`] = rows;
    }
    db.close();
  }
  return out;
}

/**
 * Blobs cannot live in the JSON save document. Move every Blob found in the
 * legacy rows into the asset store and leave `{ $asset: id }` in its place.
 */
export async function extractBlobs(
  idb: Record<string, unknown[]>,
  put: (id: string, b: Blob) => Promise<void>,
): Promise<number> {
  let n = 0;
  const walk = async (v: any, path: string): Promise<any> => {
    if (typeof Blob !== 'undefined' && v instanceof Blob) {
      const id = 'legacy/' + path;
      await put(id, v);
      n++;
      return { $asset: id, type: v.type, size: v.size };
    }
    if (Array.isArray(v)) return Promise.all(v.map((x, i) => walk(x, `${path}/${i}`)));
    if (v && typeof v === 'object') {
      const o: any = {};
      for (const [k, x] of Object.entries(v)) o[k] = await walk(x, `${path}/${k}`);
      return o;
    }
    return v;
  };
  for (const [store, rows] of Object.entries(idb)) {
    idb[store] = await Promise.all(rows.map((r: any, i) => walk(r, `${store}/${r && typeof r.id === 'string' ? r.id : i}`)));
  }
  return n;
}

export function hasLegacyData(ls: Record<string, unknown>, idb: Record<string, unknown[]>) {
  return Object.keys(ls).length > 0 || Object.keys(idb).length > 0;
}

/** Map the parts of legacy data the current phase understands. */
export function applyLegacy(doc: SaveDoc, ls: Record<string, unknown>, idb: Record<string, unknown[]>) {
  doc.legacy = { importedAt: Date.now(), localStorage: ls, idb };
  const eco = ls['ocs.eco.v1'] as { coins?: unknown } | undefined;
  const coins = Math.floor(Number(eco?.coins));
  if (Number.isFinite(coins) && coins >= 0) doc.ledger.coins = Math.min(9_999_999, coins);
  const cfg = ls['ocs.v1'] as { theme?: string; haptics?: boolean } | undefined;
  if (cfg?.theme === 'light' || cfg?.theme === 'dark' || cfg?.theme === 'system') doc.settings.theme = cfg.theme;
  if (typeof cfg?.haptics === 'boolean') doc.settings.haptics = cfg.haptics;
  doc.characters = charactersFromLegacy(ls as any, idb as any);
  // A legacy player has already been through onboarding.
  doc.firstRunDone = true;
}
