/**
 * Furniture database (P8): what each piece of the house is, how much floor
 * it takes, which use-spots (slots) it offers, and the state it carries —
 * 開／關 (lamp), 髒 (used things get dirty, plants get thirsty) and 壞
 * (worn things sometimes break). State lives in the save; the sim wears
 * furniture as it is used, the brain avoids broken things and leans toward
 * cleaning, the stage draws the state, and a long-press opens its menu.
 */
import type { Furn } from './rooms';
import type { LifeDoc } from '../sim/life';

/** stateful pieces are keyed by role (a house has one of each) */
export type FurnKey = 'bed' | 'table' | 'tub' | 'kitchen' | 'shelf' | 'lamp' | 'plant';

export interface FurnDef {
  key: FurnKey | null;
  name: string;
  /** floor footprint as a fraction of the drawn width: [across, depth] */
  footprint: [number, number];
  /** drawn flat on the floor (others may stand on/over it) */
  flat?: boolean;
  /** the use-spot whose points are this piece's slots */
  slot?: 'bed' | 'table' | 'tub' | 'kitchen' | 'shelf';
  /** 開／關 */
  toggle?: { on: string; off: string };
  /** dirt per use (1 = dirty after one use); `dirtyName` for what dirt means here */
  dirt?: number;
  dirtyName?: string;
  /** chance per use of breaking */
  breaks?: number;
  brokenName?: string;
  /** what using it does when dirty (gain multiplier) */
  dirtyMul?: number;
}

export const FURN: Record<Furn | 'kitchen', FurnDef> = {
  bed: { key: 'bed', name: '床', footprint: [0.92, 0.3], slot: 'bed', dirt: 0.12, dirtyName: '床單該洗了', dirtyMul: 0.8 },
  table: { key: 'table', name: '餐桌', footprint: [0.78, 0.22], slot: 'table', dirt: 0.25, dirtyName: '桌上都是碗盤', dirtyMul: 0.85 },
  tub: { key: 'tub', name: '浴缸', footprint: [0.85, 0.24], slot: 'tub', dirt: 0.3, dirtyName: '浴缸有一圈水垢', dirtyMul: 0.6, breaks: 0.02, brokenName: '水龍頭在漏水' },
  barrel: { key: 'tub', name: '木桶浴缸', footprint: [0.8, 0.26], slot: 'tub', dirt: 0.3, dirtyName: '桶底積了水垢', dirtyMul: 0.6, breaks: 0.02, brokenName: '木桶在滲水' },
  kitchen: { key: 'kitchen', name: '廚房', footprint: [1, 0.2], slot: 'kitchen', dirt: 0.34, dirtyName: '流理台堆滿了鍋子', dirtyMul: 0.75, breaks: 0.015, brokenName: '爐子點不著火' },
  shelf: { key: 'shelf', name: '書櫃', footprint: [0.9, 0.25], slot: 'shelf', toggle: { on: '打開櫃門', off: '關上櫃門' } },
  lamp: { key: 'lamp', name: '立燈', footprint: [0.5, 0.2], toggle: { on: '開燈', off: '關燈' }, breaks: 0.004, brokenName: '燈泡燒壞了' },
  plant: { key: 'plant', name: '盆栽', footprint: [0.7, 0.25], dirt: 0.5, dirtyName: '葉子垂下來了，缺水' },
  cushion: { key: null, name: '坐墊', footprint: [0.9, 0.3], flat: true },
};

export interface FurnState { on: boolean; dirt: number; broken: boolean }
export const FURN_KEYS: FurnKey[] = ['bed', 'table', 'tub', 'kitchen', 'shelf', 'lamp', 'plant'];
const fresh = (k: FurnKey): FurnState => ({ on: k === 'lamp', dirt: 0, broken: false });

export function furn(doc: LifeDoc, k: FurnKey): FurnState {
  const all = (doc.furn ??= {} as Record<FurnKey, FurnState>);
  return (all[k] ??= fresh(k));
}
const DEF_OF: Record<FurnKey, FurnDef> = { bed: FURN.bed, table: FURN.table, tub: FURN.tub, kitchen: FURN.kitchen, shelf: FURN.shelf, lamp: FURN.lamp, plant: FURN.plant };
export const defOf = (k: FurnKey) => DEF_OF[k];
export const isDirty = (s: FurnState) => s.dirt >= 1;

/** Which furniture an action's spot belongs to. */
export const keyOfSpot = (spot: string): FurnKey | null => (['bed', 'table', 'tub', 'kitchen', 'shelf'].includes(spot) ? (spot as FurnKey) : null);

/** Someone used it: it gets dirtier and may break. Returns what changed. */
export function wear(doc: LifeDoc, k: FurnKey, traits: string[], rand: () => number): 'dirty' | 'broken' | null {
  const d = defOf(k), s = furn(doc, k);
  if (s.broken) return null;
  const was = isDirty(s);
  const mul = traits.includes('messy') ? 1.6 : traits.includes('neat') ? 0.6 : 1;
  const kd = k === 'kitchen' && traits.includes('kitchendisaster') ? 2 : 1;
  if (d.dirt) s.dirt = Math.min(1.5, s.dirt + d.dirt * mul * kd);
  if (d.breaks && rand() < d.breaks * kd) { s.broken = true; return 'broken'; }
  return !was && isDirty(s) ? 'dirty' : null;
}

/** Time passes: plants dry out a little every game hour. */
export function age(doc: LifeDoc, hours: number) {
  const p = furn(doc, 'plant');
  p.dirt = Math.min(1.5, p.dirt + hours / 30);
}

export type FurnAct = 'toggle' | 'clean' | 'fix' | 'water';
export interface FurnOption { act: FurnAct; label: string }

/** What the player (long-press) or a tidy-minded character can do with it right now. */
export function options(doc: LifeDoc, k: FurnKey): FurnOption[] {
  const d = defOf(k), s = furn(doc, k), out: FurnOption[] = [];
  if (s.broken) out.push({ act: 'fix', label: '修理' });
  if (d.toggle && !s.broken) out.push({ act: 'toggle', label: s.on ? d.toggle.off : d.toggle.on });
  if (k === 'plant' && s.dirt > 0.25) out.push({ act: 'water', label: '澆水' });
  else if (d.dirt && s.dirt > 0.25) out.push({ act: 'clean', label: '打掃' });
  return out;
}

export function apply(doc: LifeDoc, k: FurnKey, act: FurnAct) {
  const s = furn(doc, k);
  if (act === 'toggle' && !s.broken) s.on = !s.on;
  if (act === 'clean' || act === 'water') s.dirt = 0;
  if (act === 'fix') s.broken = false;
}

/** A word on its state for menus and the status sheet. */
export function stateText(doc: LifeDoc, k: FurnKey): string {
  const d = defOf(k), s = furn(doc, k);
  if (s.broken) return d.brokenName ?? '壞了';
  if (isDirty(s)) return d.dirtyName ?? '髒了';
  if (d.toggle) return s.on ? (k === 'lamp' ? '亮著' : '開著') : (k === 'lamp' ? '關著' : '關著');
  return s.dirt > 0.5 ? '有點亂' : '乾乾淨淨';
}

/** The tidy action: fix what's broken (handy-ish chance), else clean the dirtiest, else water the plant. */
export function tidyUp(doc: LifeDoc, traits: string[], rand: () => number): { k: FurnKey; act: FurnAct } | null {
  const broken = FURN_KEYS.find((k) => furn(doc, k).broken);
  if (broken && rand() < (traits.includes('neat') || traits.includes('workaholic') ? 0.8 : 0.4)) { apply(doc, broken, 'fix'); return { k: broken, act: 'fix' }; }
  const dirty = FURN_KEYS.filter((k) => defOf(k).dirt && furn(doc, k).dirt > 0.25).sort((a, b) => furn(doc, b).dirt - furn(doc, a).dirt)[0];
  if (!dirty) return null;
  const act: FurnAct = dirty === 'plant' ? 'water' : 'clean';
  apply(doc, dirty, act);
  return { k: dirty, act };
}
