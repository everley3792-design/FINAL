/**
 * Interaction spots ("smart objects"). Outdoor positions follow the v3.3 home
 * island layout; indoor spots belong to the house interior. The Utility AI
 * reads these, the scene draws the matching props, obstacles derive from them.
 *
 * Coordinates are world units (see world/space.ts).
 */
import { X, Y, type Place } from './space';
import { LINKS, LOC_IDS } from './locations';
import { TOWN } from './townspots';
import { arrange, DECO, DECO_BY, decoSpot, inUse, type SlotId } from './decor';
import type { LifeDoc } from '../sim/life';

/** island & house spots by name; town spots are `place.name` (see townspots.ts) */
export type SpotId = string;

export interface Spot {
  id: SpotId;
  name: string;
  place: Place;
  /** where a character stands/sits to use it (several = capacity) */
  use: { x: number; y: number; face: 1 | -1; elev?: number }[];
}

export const SPOTS: Spot[] = [
  // ---- island (v3.3 layout)
  { id: 'door', name: '小屋', place: 'out', use: [{ x: 150, y: Y(0.612), face: 1 }] },
  { id: 'bench', name: '長椅', place: 'out', use: [{ x: X(0.62), y: Y(1.04), face: 1 }, { x: X(0.71), y: Y(1.04), face: -1 }] },
  { id: 'campfire', name: '營火', place: 'out', use: [{ x: X(0.1), y: Y(1.01), face: 1 }, { x: X(0.34), y: Y(1.01), face: -1 }, { x: X(0.22), y: Y(1.065), face: 1 }] },
  { id: 'flowerbed', name: '花圃', place: 'out', use: [{ x: X(1.05), y: Y(0.81), face: 1 }, { x: X(1.17), y: Y(0.815), face: -1 }] },
  { id: 'pond', name: '小海灘', place: 'out', use: [{ x: X(0.86), y: Y(1.09), face: 1 }, { x: X(1.0), y: Y(1.09), face: -1 }] },
  { id: 'lookout', name: '海邊', place: 'out', use: [{ x: X(-0.42), y: Y(1.06), face: -1 }, { x: X(-0.3), y: Y(1.075), face: -1 }] },
  { id: 'picnic', name: '野餐墊', place: 'out', use: [{ x: X(0.37), y: Y(0.905), face: 1 }, { x: X(0.47), y: Y(0.905), face: -1 }] },
  { id: 'fruit', name: '大樹', place: 'out', use: [{ x: X(1.24), y: Y(0.645), face: 1 }] },
  { id: 'well', name: '水井', place: 'out', use: [{ x: X(0.0), y: Y(0.645), face: -1 }] },
  // ---- inside the house
  { id: 'idoor', name: '門口', place: 'home', use: [{ x: 262, y: 1185, face: 1 }] },
  { id: 'bed', name: '床', place: 'home', use: [{ x: 400, y: 1220, face: 1 }, { x: 545, y: 1224, face: -1 }, { x: 690, y: 1352, face: -1 }] },
  { id: 'table', name: '餐桌', place: 'home', use: [{ x: 405, y: 1450, face: 1 }, { x: 600, y: 1450, face: -1 }] },
  { id: 'kitchen', name: '廚房', place: 'home', use: [{ x: 700, y: 1195, face: 1 }] },
  { id: 'tub', name: '浴缸', place: 'home', use: [{ x: 770, y: 1612, face: -1 }] },
  { id: 'shelf', name: '書架', place: 'home', use: [{ x: 230, y: 1430, face: -1 }] },
  // ---- usable decoration (V2): positions are set when the piece is placed
  ...DECO.filter((d) => d.act && d.kind !== 'table').map((d) => ({ id: decoSpot(d.id), name: d.name, place: 'home' as Place, use: [] })),
  // ---- the town
  ...LOC_IDS.flatMap((p) => TOWN[p].spots.map((s) => ({ ...s, place: p as Place, use: s.use.map((x) => ({ ...x })) }))),
];
/** gates as walk targets (not smart objects) */
export const GATES = LINKS;

export const SPOT = new Map(SPOTS.map((s) => [s.id, s]));

/**
 * Point the usable decoration spots at where the pieces stand in this room
 * (pieces not in place get no use point, so nothing walks to them).
 */
export function applyDecoSpots(layout: Parameters<typeof arrange>[0], set: Partial<Record<SlotId, string>>) {
  for (const d of DECO) { const sp = SPOT.get(decoSpot(d.id)); if (sp) sp.use.length = 0; }
  for (const p of arrange(layout, set)) {
    const sp = p.use && SPOT.get(decoSpot(p.def.id));
    if (sp && p.use) sp.use.push({ ...p.use });
  }
}

/** Usable pieces that are in the room and have a place to stand (table pieces use the table). */
export function usableDeco(doc: LifeDoc): Set<string> {
  const out = new Set<string>();
  for (const id of inUse(doc)) {
    if (DECO_BY.get(id)?.kind === 'table' || (SPOT.get(decoSpot(id))?.use.length ?? 0) > 0) out.add(id);
  }
  return out;
}
