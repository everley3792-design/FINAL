/**
 * Interaction spots on the island. Each spot "advertises" what it is good for
 * (Sims-style smart objects); the Utility AI reads these, the stage draws the
 * matching prop, and the obstacle list is derived from them.
 *
 * Coordinates are island units (origin = island centre, +y towards camera).
 */
export type SpotId = 'door' | 'bench' | 'flowerbed' | 'pond' | 'lookout' | 'picnic' | 'fruit';

export interface Spot {
  id: SpotId;
  name: string;
  /** where the prop is drawn */
  x: number;
  y: number;
  /** where a character stands/sits to use it (several = capacity) */
  use: { x: number; y: number; face: 1 | -1 }[];
  /** collision ellipse (0 = walk-through, e.g. a picnic mat) */
  block?: { rx: number; ry: number; dy?: number };
}

export const SPOTS: Spot[] = [
  { id: 'door', name: '小屋', x: -60, y: -40, use: [{ x: -60, y: -18, face: 1 }] },
  { id: 'bench', name: '長椅', x: 58, y: 26, use: [{ x: 48, y: 33, face: 1 }, { x: 70, y: 33, face: -1 }], block: { rx: 26, ry: 5, dy: -3 } },
  { id: 'flowerbed', name: '花圃', x: -150, y: 68, use: [{ x: -150, y: 86, face: 1 }, { x: -122, y: 80, face: -1 }], block: { rx: 28, ry: 10 } },
  { id: 'pond', name: '小池塘', x: 160, y: 60, use: [{ x: 114, y: 66, face: 1 }, { x: 160, y: 86, face: -1 }], block: { rx: 38, ry: 15 } },
  { id: 'lookout', name: '望遠鏡', x: -24, y: 104, use: [{ x: -6, y: 100, face: -1 }, { x: -44, y: 98, face: 1 }], block: { rx: 7, ry: 4 } },
  { id: 'picnic', name: '野餐墊', x: 44, y: -72, use: [{ x: 32, y: -70, face: 1 }, { x: 58, y: -70, face: -1 }] },
  { id: 'fruit', name: '果樹', x: -180, y: 40, use: [{ x: -164, y: 54, face: -1 }] },
];

export const SPOT = new Map(SPOTS.map((s) => [s.id, s]));
