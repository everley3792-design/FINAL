/**
 * Location registry (LOC). Pure data: every place a character can be, how it
 * is shaped (walk floor, camera frame), how places connect, and where the
 * gates are. The island ('out') and the house ('home') keep their original
 * geometry in space.ts; the town places are defined here.
 *
 *   home ⇄ out (house door)
 *   out  ⇄ plaza (the path on the island's east side)
 *   plaza ⇄ street, beach, forest
 *   street ⇄ cafe, library (shop doors)
 */
// same frame as space.ts (kept here so space.ts can depend on this file)
const FRAME_W = 1000, FRAME_H = 2180;
const X = (v: number) => v * FRAME_W;
const Y = (v: number) => v * FRAME_H;

export type LocId = 'plaza' | 'street' | 'beach' | 'forest' | 'cafe' | 'library';
export type Place = 'out' | 'home' | LocId;
export const LOC_IDS: LocId[] = ['plaza', 'street', 'beach', 'forest', 'cafe', 'library'];
export const PLACES: Place[] = ['out', 'home', ...LOC_IDS];

export interface Rect { l: number; r: number; t: number; b: number }

export interface LocDef {
  id: Place;
  name: string;
  /** outdoor places show the sky, weather and daylight; indoor ones are lamp-lit */
  outdoor: boolean;
  blurb: string;
  /** walk bounds (world units) */
  bounds: Rect;
  /** walk floor polygon (inside bounds) */
  floor: [number, number][];
  /** camera clamp, zoom range, overview framing */
  clamp: Rect;
  zoom: [number, number];
  overview: { x: number; y: number; z: number };
  /** default zoom when arriving */
  zoomIn: number;
  /** open hours (game hours); outdoor places are always open */
  hours?: [number, number];
}

/** Outdoor town places share one frame: two screens wide, the island's ground band. */
const OUT_B: Rect = { l: X(-0.45), r: X(1.45), t: Y(0.6), b: Y(1.08) };
const OUT_FLOOR: [number, number][] = [[OUT_B.l, OUT_B.t], [OUT_B.r, OUT_B.t], [OUT_B.r, OUT_B.b], [OUT_B.l, OUT_B.b]];
const OUT_CLAMP: Rect = { l: X(-0.85), r: X(1.85), t: 0, b: Y(1.3) };
/** Indoor town places: a wide room (1600 units) on the house's floor heights. */
const IN_B: Rect = { l: 140, r: 1460, t: 1150, b: 1700 };
const IN_FLOOR: [number, number][] = [[200, 1130], [1400, 1130], [1505, 1730], [95, 1730]];

const outdoor = (id: LocId, name: string, blurb: string): LocDef => ({
  id, name, blurb, outdoor: true, bounds: OUT_B, floor: OUT_FLOOR, clamp: OUT_CLAMP, zoom: [0.45, 2.6],
  overview: { x: X(0.5), y: Y(0.84), z: 0.62 }, zoomIn: 1.2,
});
const indoor = (id: LocId, name: string, blurb: string, hours: [number, number]): LocDef => ({
  id, name, blurb, outdoor: false, bounds: IN_B, floor: IN_FLOOR, clamp: { l: 0, r: 1600, t: 480, b: 1800 }, zoom: [0.75, 2.4],
  overview: { x: 800, y: 1330, z: 0.78 }, zoomIn: 1.15, hours,
});

export const LOCS: LocDef[] = [
  { id: 'out', name: '家園小島', outdoor: true, blurb: '大家的家。小屋、花圃、營火和看得到海的長椅。', bounds: { l: X(-0.6), r: X(1.6), t: Y(0.555), b: Y(1.1) }, floor: [], clamp: { l: X(-1.05), r: X(2.05), t: 0, b: Y(1.32) }, zoom: [0.45, 2.6], overview: { x: X(0.5), y: Y(0.84), z: 0.62 }, zoomIn: 1.4 },
  { id: 'home', name: '小屋裡', outdoor: false, blurb: '暖暖的室內。', bounds: { l: 150, r: 850, t: 1150, b: 1700 }, floor: [[200, 1130], [800, 1130], [905, 1730], [95, 1730]], clamp: { l: 0, r: 1000, t: 480, b: 1800 }, zoom: [0.9, 2.4], overview: { x: 500, y: 1330, z: 0.95 }, zoomIn: 1.25 },
  outdoor('plaza', '中央廣場', '噴水池、布告欄和一棵大鐘樹。島上的路都從這裡出發。'),
  outdoor('street', '商店街', '麵包店、雜貨店、花店和扭蛋機，盡頭是咖啡館和圖書館。'),
  outdoor('beach', '海灘', '白沙、潮池、棧橋和一把大陽傘。退潮時可以撿貝殼。'),
  outdoor('forest', '森林', '大樹、小溪、蘑菇圈和一根長滿苔蘚的倒木。'),
  indoor('cafe', '咖啡館', '吧台、窗邊座位、一台舊鋼琴和桌遊架。', [7, 22]),
  indoor('library', '圖書館', '高高的書架、閱讀桌、地球儀和兒童繪本角。', [8, 21]),
];
export const LOC = new Map<Place, LocDef>(LOCS.map((l) => [l.id, l]));
export const isOutdoor = (p: Place) => LOC.get(p)?.outdoor ?? true;
export const isOpen = (p: Place, hour: number) => {
  const h = LOC.get(p)?.hours;
  return !h || (hour >= h[0] && hour < h[1]);
};

// ---------------------------------------------------------------- links

export interface Link {
  from: Place;
  to: Place;
  /** where to walk to leave `from` towards `to` */
  gate: { x: number; y: number };
  /** label on the sign */
  label: string;
}

/** Gates on the outdoor town frame: left edge, right edge, back corners, and shop doors. */
const L_EDGE = { x: X(-0.38), y: Y(0.86) };
const R_EDGE = { x: X(1.38), y: Y(0.86) };
const IN_DOOR = { x: 260, y: 1190 };

export const LINKS: Link[] = [
  { from: 'out', to: 'plaza', gate: { x: X(1.48), y: Y(0.88) }, label: '往廣場' },
  { from: 'plaza', to: 'out', gate: L_EDGE, label: '回小島' },
  { from: 'plaza', to: 'street', gate: R_EDGE, label: '商店街' },
  { from: 'plaza', to: 'beach', gate: { x: X(0.12), y: Y(0.64) }, label: '海灘' },
  { from: 'plaza', to: 'forest', gate: { x: X(0.9), y: Y(0.64) }, label: '森林' },
  { from: 'street', to: 'plaza', gate: L_EDGE, label: '廣場' },
  { from: 'street', to: 'cafe', gate: { x: X(0.85), y: Y(0.66) }, label: '咖啡館' },
  { from: 'street', to: 'library', gate: { x: X(1.37), y: Y(0.66) }, label: '圖書館' },
  { from: 'beach', to: 'plaza', gate: R_EDGE, label: '廣場' },
  { from: 'forest', to: 'plaza', gate: L_EDGE, label: '廣場' },
  { from: 'cafe', to: 'street', gate: IN_DOOR, label: '出口' },
  { from: 'library', to: 'street', gate: IN_DOOR, label: '出口' },
];

export const linkOf = (from: Place, to: Place) => LINKS.find((l) => l.from === from && l.to === to);

/** Where someone coming from `from` appears in `to`: just inside the gate that leads back. */
export function arrival(to: Place, from: Place): { x: number; y: number } {
  const back = linkOf(to, from);
  if (!back) return { x: (LOC.get(to)!.bounds.l + LOC.get(to)!.bounds.r) / 2, y: LOC.get(to)!.bounds.b - 120 };
  const b = LOC.get(to)!.bounds;
  const cx = (b.l + b.r) / 2;
  const dx = back.gate.x < cx - 200 ? 110 : back.gate.x > cx + 200 ? -110 : 0;
  return { x: back.gate.x + dx, y: back.gate.y + 70 };
}

export const NEXT: Record<string, Place[]> = {};
for (const l of LINKS) (NEXT[l.from] ??= []).push(l.to);
NEXT.out = [...(NEXT.out ?? []), 'home'];
NEXT.home = ['out'];

const PATHS = new Map<string, Place[]>();
/** Shortest list of places from `from` to `to` (excluding `from`); the graph is fixed, so cached. */
export function pathTo(from: Place, to: Place): Place[] {
  const key = from + '>' + to;
  let p = PATHS.get(key);
  if (!p) PATHS.set(key, (p = bfs(from, to)));
  return p;
}
function bfs(from: Place, to: Place): Place[] {
  if (from === to) return [];
  const prev = new Map<Place, Place>([[from, from]]);
  const q: Place[] = [from];
  while (q.length) {
    const p = q.shift()!;
    for (const n of NEXT[p] ?? []) {
      if (prev.has(n)) continue;
      prev.set(n, p);
      if (n === to) {
        const out: Place[] = [];
        for (let c: Place = to; c !== from; c = prev.get(c)!) out.unshift(c);
        return out;
      }
      q.push(n);
    }
  }
  return [];
}

/** Hops between two places (for the AI's sense of distance). */
export const hops = (a: Place, b: Place) => pathTo(a, b).length;

