/**
 * Persistent raster cache: rasterised SVG layers (scene art, cat parts) saved
 * as PNGs in IndexedDB, so later launches decode them off the main thread
 * (createImageBitmap) instead of rasterising and pixel-scanning every layer.
 *
 * Keyed by a hash of (version, scale, svg): identical input → identical
 * pixels. Everything is best-effort; any failure just falls back to
 * rasterising.
 */
const DB = 'ocs-raster';
const STORE = 'r';
/** bump when the rasteriser changes what it produces */
const VER = 1;
const MAX = 900;
const DAY = 86_400_000;

export interface CachedRaster { k: string; blob: Blob; x: number; y: number; w: number; h: number; scale: number; u: number }

let db: IDBDatabase | null = null;
let rows = new Map<string, CachedRaster>();
const used = new Set<string>();
const pending: CachedRaster[] = [];
let flushT: ReturnType<typeof setTimeout> | undefined;

/** 53-bit FNV-1a-ish string hash (cheap; collisions are practically impossible at this size) */
export function rasterKey(scale: number, svg: string): string {
  let h1 = 0x811c9dc5 ^ VER, h2 = 0x01000193;
  const s = scale.toFixed(3) + '|' + svg;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
  }
  return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36) + s.length.toString(36);
}

/** Load the whole cache index once at boot (one transaction). */
export async function openRasterCache(): Promise<number> {
  if (db || typeof indexedDB === 'undefined') return rows.size;
  try {
    db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'k' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const all = await new Promise<CachedRaster[]>((res) => {
      const q = db!.transaction(STORE, 'readonly').objectStore(STORE).getAll();
      q.onsuccess = () => res(q.result ?? []);
      q.onerror = () => res([]);
    });
    rows = new Map(all.map((r) => [r.k, r]));
  } catch { db = null; }
  return rows.size;
}

export function cachedRaster(key: string): CachedRaster | undefined {
  const r = rows.get(key);
  if (r) used.add(key);
  return r;
}

/** Queue a freshly rasterised layer for saving (batched, off the critical path). */
export function storeRaster(key: string, canvas: HTMLCanvasElement, meta: { x: number; y: number; w: number; h: number; scale: number }) {
  if (!db) return;
  used.add(key);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const r = { k: key, blob, ...meta, u: Date.now() };
    rows.set(key, r);
    pending.push(r);
    clearTimeout(flushT);
    flushT = setTimeout(flush, 1500);
  }, 'image/png');
}

function flush() {
  if (!db || !pending.length) return;
  try {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
    for (const r of pending.splice(0)) st.put(r);
  } catch { /* quota etc.: the next launch just rasterises again */ }
}

/**
 * After boot: refresh "last used" on hits (at most once a day) and drop
 * layers that nothing has used for two weeks, or the oldest beyond MAX.
 */
export function pruneRasterCache(now = Date.now()) {
  if (!db) return;
  try {
    const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
    for (const k of used) { const r = rows.get(k); if (r && now - r.u > DAY) { r.u = now; st.put(r); } }
    const old = [...rows.values()].filter((r) => !used.has(r.k)).sort((a, b) => a.u - b.u);
    let extra = rows.size - MAX;
    for (const r of old) {
      if (now - r.u > 14 * DAY || extra-- > 0) { st.delete(r.k); rows.delete(r.k); }
    }
  } catch { /* ignore */ }
}
