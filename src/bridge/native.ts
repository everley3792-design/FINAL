/**
 * Android bridge. The APK injects `window.OCNative` (a @JavascriptInterface
 * object); in a browser it is absent and every call is a harmless no-op.
 *
 * Both directions are untrusted at the boundary:
 *  - web → native: only the whitelisted methods below are ever called, with
 *    size-capped string payloads (native validates again).
 *  - native → web: everything coming back is parsed and validated here
 *    (event kinds whitelisted, ids must be known characters, counts clamped).
 */

export interface NativeApi {
  version(): string;
  canOverlay(): boolean;
  requestOverlay(): void;
  startPets(json: string): string;
  stopPets(): void;
  petsRunning(): boolean;
  drainEvents(): string;
  saveFile(name: string, mime: string, base64: string): void;
  vibrate(ms: number): void;
}

const METHODS: (keyof NativeApi)[] = ['version', 'canOverlay', 'requestOverlay', 'startPets', 'stopPets', 'petsRunning', 'drainEvents', 'saveFile', 'vibrate'];
/** Pack size the native side accepts (keep in sync with Bridge.kt). */
export const MAX_PACK = 12 * 1024 * 1024;

function api(): Partial<NativeApi> | null {
  const o = (globalThis as any).OCNative;
  return o && typeof o.version === 'function' ? o : null;
}

function call<K extends keyof NativeApi>(k: K, ...args: Parameters<NativeApi[K]>): ReturnType<NativeApi[K]> | undefined {
  if (!METHODS.includes(k)) return undefined;
  const o = api();
  const f = o?.[k] as ((...a: unknown[]) => unknown) | undefined;
  if (typeof f !== 'function') return undefined;
  try { return f.apply(o, args) as ReturnType<NativeApi[K]>; } catch { return undefined; }
}

export interface NativeInfo { app: string; api: number; sdk: number }

export const native = {
  get available() { return api() !== null; },
  info(): NativeInfo | null {
    const raw = call('version');
    if (typeof raw !== 'string') return null;
    try {
      const j = JSON.parse(raw);
      return { app: String(j.app ?? '').slice(0, 32), api: Number(j.api) | 0, sdk: Number(j.sdk) | 0 };
    } catch { return null; }
  },
  canOverlay: () => call('canOverlay') === true,
  requestOverlay: () => void call('requestOverlay'),
  /** Returns null on success, or an error code. */
  startPets(pack: string): string | null {
    if (pack.length > MAX_PACK) return 'too-big';
    const r = call('startPets', pack);
    return r === 'ok' ? null : typeof r === 'string' ? r.slice(0, 40) : 'unavailable';
  },
  stopPets: () => void call('stopPets'),
  petsRunning: () => call('petsRunning') === true,
  drainEvents: () => call('drainEvents') ?? '[]',
  saveFile(name: string, mime: string, base64: string) {
    if (!api() || !/^[\w.\- ]{1,80}$/.test(name)) return false;
    call('saveFile', name, mime, base64);
    return true;
  },
  vibrate: (ms: number) => void call('vibrate', Math.max(1, Math.min(200, ms | 0))),
};

// ------------------------------------------------------------ events

export type PetEventKind = 'pet' | 'toss' | 'wake' | 'drop';
export interface PetEvent { kind: PetEventKind; id: string; n: number; t: number }
const KINDS = new Set<PetEventKind>(['pet', 'toss', 'wake', 'drop']);

/** Validate the native event log. Unknown kinds/ids are dropped, counts clamped, times bounded. */
export function parseEvents(raw: unknown, known: Set<string>, now = Date.now()): PetEvent[] {
  let arr: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 512 * 1024) return [];
    try { arr = JSON.parse(raw); } catch { return []; }
  }
  if (!Array.isArray(arr)) return [];
  const out: PetEvent[] = [];
  for (const e of arr.slice(0, 500)) {
    if (!e || typeof e !== 'object') continue;
    const { kind, id, n, t } = e as Record<string, unknown>;
    if (typeof kind !== 'string' || !KINDS.has(kind as PetEventKind)) continue;
    if (typeof id !== 'string' || !known.has(id)) continue;
    const count = Math.max(1, Math.min(500, Math.floor(Number(n) || 1)));
    let time = Number(t);
    if (!Number.isFinite(time) || time > now + 60_000 || time < now - 30 * 86_400_000) time = now;
    out.push({ kind: kind as PetEventKind, id, n: count, t: time });
  }
  return out;
}

/** Merge per (id, kind): the sim reacts to a session of petting, not to each stroke. */
export function summarize(ev: PetEvent[]) {
  const m = new Map<string, PetEvent>();
  for (const e of ev) {
    const k = e.id + '|' + e.kind;
    const p = m.get(k);
    if (p) { p.n += e.n; p.t = Math.max(p.t, e.t); } else m.set(k, { ...e });
  }
  return [...m.values()];
}
