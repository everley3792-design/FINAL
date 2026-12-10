/**
 * Second stage of the v3.x import: the parts of the legacy snapshot that map
 * onto the life sim (relationships, shared memories, item preferences, the
 * player bond) and the player's item collection.
 *
 * Runs once per save, after the sim knows every character, and never touches
 * the raw snapshot (doc.legacy keeps everything as it was).
 */
import type { CharacterRecord } from '../sim/character';
import { relKey, remember, type CharLife, type LifeDoc } from '../sim/life';

/** A v3 item, normalised (the item system arrives in P9; nothing is dropped meanwhile). */
export interface ItemDef {
  id: string;
  name: string;
  emoji: string;
  img?: string;
  cat: 'food' | 'drink' | 'toy' | 'gift' | 'wear' | 'acc' | 'furn' | 'custom';
  tags: string[];
  desc: string;
  fav: boolean;
  /** came from the legacy app */
  legacy: true;
}

const CATS = new Set(['food', 'drink', 'toy', 'gift', 'wear', 'acc', 'furn', 'custom']);
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v: unknown, lo: number, hi: number, d = 0) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };

/** ocs.items.v1 → item definitions + inventory counts (keyed `legacy:<id>`). */
export function legacyItems(ls: Record<string, unknown>): { items: ItemDef[]; inventory: Record<string, number> } {
  const raw = ls['ocs.items.v1'] as { items?: unknown[] } | undefined;
  const items: ItemDef[] = [];
  const inventory: Record<string, number> = {};
  for (const r of (Array.isArray(raw?.items) ? raw!.items : []).slice(0, 500)) {
    if (!r || typeof r !== 'object') continue;
    const i = r as Record<string, unknown>;
    const id = str(i.id, 40);
    if (!id || items.some((x) => x.id === id)) continue;
    const img = typeof i.img === 'string' && /^data:image\/(png|jpeg|webp);base64,/.test(i.img) && i.img.length < 400_000 ? i.img : undefined;
    items.push({
      id, name: str(i.name, 16) || '未命名物品', emoji: str(i.emoji, 4) || '✨', img,
      cat: (CATS.has(i.cat as string) ? i.cat : 'custom') as ItemDef['cat'],
      tags: (Array.isArray(i.tags) ? i.tags : []).filter((t): t is string => typeof t === 'string').map((t) => t.trim().slice(0, 10)).filter(Boolean).slice(0, 10),
      desc: str(i.desc, 120), fav: !!i.fav, legacy: true,
    });
    const q = Math.round(num(i.qty, 0, 999));
    if (q > 0) inventory['legacy:' + id] = q;
  }
  return { items, inventory };
}

/**
 * Relationships, shared memories, item likes and the player bond.
 * `ensure(id)` returns the character's life (creating it), or null for an unknown id.
 */
export function applyLegacyLife(
  life: LifeDoc,
  chars: CharacterRecord[],
  ensure: (id: string) => CharLife | null,
  ls: Record<string, unknown>,
): { rels: number; memories: number; prefs: number } {
  const known = new Set(chars.map((c) => c.id));
  const cfg = (ls['ocs.v1'] ?? {}) as { community?: { pairs?: Record<string, unknown>; memories?: unknown[] } };
  const out = { rels: 0, memories: 0, prefs: 0 };

  // pairs: score −30…100, count of interactions, tension 0…10
  for (const p of Object.values(cfg.community?.pairs ?? {}).slice(0, 1000)) {
    const q = p as { ids?: unknown[]; score?: unknown; count?: unknown; last?: unknown; tension?: unknown };
    const ids = Array.isArray(q?.ids) ? q.ids.filter((x): x is string => typeof x === 'string') : [];
    if (ids.length !== 2 || ids[0] === ids[1] || !ids.every((x) => known.has(x))) continue;
    const score = num(q.score, -30, 100), count = Math.round(num(q.count, 0, 1e6)), tension = num(q.tension, 0, 10);
    let aff = score < 0 ? score / 30 : score / 100;
    if (tension > 5) aff -= 0.1;
    const fam = Math.min(1, count / 60 + Math.max(0, score) / 200);
    const k = relKey(ids[0], ids[1]);
    const cur = life.rels[k];
    // never overwrite a relationship the new sim already grew further
    if (cur && cur.chats >= count) continue;
    life.rels[k] = { fam, aff: Math.max(-1, Math.min(1, aff)), last: num(q.last, 0, 1e15), chats: count };
    out.rels++;
  }

  // shared memories → each participant remembers them (important, so they stay)
  for (const m of (Array.isArray(cfg.community?.memories) ? cfg.community!.memories! : []).slice(0, 160)) {
    const q = m as { ids?: unknown[]; t?: unknown; type?: unknown; title?: unknown; text?: unknown };
    const ids = Array.isArray(q?.ids) ? q.ids.filter((x): x is string => typeof x === 'string' && known.has(x)).slice(0, 3) : [];
    if (!ids.length) continue;
    const title = str(q.title, 80) || '共同回憶', text = str(q.text, 300);
    for (const id of ids) {
      const c = ensure(id);
      if (!c) continue;
      remember(c, { t: num(q.t, 0, 1e15), kind: 'legacy', text: text ? `${title}：${text}` : title, with: ids.filter((x) => x !== id), emo: 'content', importance: 0.7 });
      out.memories++;
    }
  }

  // item reactions (ocs.items.v1 mem[char][item] = {n, love, no}) → likes / dislikes
  const itemsRaw = ls['ocs.items.v1'] as { items?: { id?: string; name?: string }[]; mem?: Record<string, Record<string, { love?: number; no?: number }>> } | undefined;
  const nameOf = new Map<string, string>();
  for (const i of Array.isArray(itemsRaw?.items) ? itemsRaw!.items : []) if (i && typeof i.id === 'string' && !nameOf.has(i.id)) nameOf.set(i.id, str(i.name, 16));
  for (const [cid, per] of Object.entries(itemsRaw?.mem ?? {})) {
    const rec = chars.find((c) => c.id === cid);
    if (!rec || !per || typeof per !== 'object') continue;
    for (const [iid, r] of Object.entries(per)) {
      const name = nameOf.get(iid);
      if (!name || !r) continue;
      const love = num(r.love, 0, 1e6), no = num(r.no, 0, 1e6);
      const p = rec.persona;
      if (love >= 2 && love > no && !p.likes.includes(name) && !p.dislikes.includes(name) && p.likes.length < 10) { p.likes.push(name); out.prefs++; }
      else if (no >= 2 && no > love && !p.likes.includes(name) && !p.dislikes.includes(name) && p.dislikes.length < 10) { p.dislikes.push(name); out.prefs++; }
    }
  }

  // bond XP with the player (ocs.eco.v1 bond[id]) → kept as a counter for the P6 player bond
  const bond = (ls['ocs.eco.v1'] as { bond?: Record<string, unknown> } | undefined)?.bond ?? {};
  for (const [id, xp] of Object.entries(bond)) {
    const c = known.has(id) ? ensure(id) : null;
    const v = Math.round(num(xp, 0, 1e7));
    if (c && v > 0) c.counters.bondXp = Math.max(c.counters.bondXp ?? 0, v);
  }
  return out;
}
