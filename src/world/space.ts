/**
 * World space, matching the v3.3 home stage so the original layout carries
 * over 1:1. One "frame" is a portrait phone screen: 1000 units wide and
 * FRAME_H tall. Legacy positions (x in screen widths, y in screen heights) map
 * via X()/Y(). The island spans x −1…2 frames; the ground plane starts at
 * y = .54 frame and characters walk on y .55–1.10.
 *
 * Places: 'out' (the island), 'home' (inside the house) and the town places
 * of world/locations.ts, each with its own floor.
 */
import { LAND_GRASS } from '../render/legacy/oc-art.js';
import { isOutdoor, LOC, LOCS, type Place } from './locations';

export const FRAME_W = 1000;
export const FRAME_H = 2180;
export const X = (v: number) => v * FRAME_W;
export const Y = (v: number) => v * FRAME_H;

export type { Place } from './locations';

/** Depth scale: things further back (smaller y) are drawn smaller. Same curve as v3.3. */
export const persp = (y: number, place: Place = 'out') => {
  const v = y / FRAME_H;
  if (!isOutdoor(place)) return 0.74 + 0.24 * Math.max(0, Math.min(1, (v - 0.5) / 0.32));
  return 0.78 + 0.36 * Math.max(0, Math.min(1.3, (v - 0.55) / 0.325));
};

/** Legacy character box size (px of a 412-wide screen → world units). */
export const CHAR_SIZE = 290;

/** Ground layer placement (the land SVG is 3000×1000 over x −1…2, y .54…1.274). */
export const LAND = { x: X(-1), y: Y(0.54), sx: 1, sy: Y(0.736) / 1000 };

// --- walkable outline: sample the grass path once into a polygon (world units)
function samplePath(d: string): [number, number][] {
  const tok = d.match(/[MHVCLZ]|-?\d*\.?\d+/g) ?? [];
  const pts: [number, number][] = [];
  let i = 0, cx = 0, cy = 0, cmd = '';
  const num = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) cmd = tok[i++];
    switch (cmd) {
      case 'M': case 'L': cx = num(); cy = num(); pts.push([cx, cy]); break;
      case 'H': cx = num(); pts.push([cx, cy]); break;
      case 'V': cy = num(); pts.push([cx, cy]); break;
      case 'C': {
        const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x3 = num(), y3 = num();
        for (let k = 1; k <= 8; k++) {
          const t = k / 8, u = 1 - t;
          pts.push([u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]);
        }
        cx = x3; cy = y3;
        break;
      }
      case 'Z': i++; break;
      default: i++;
    }
  }
  return pts.map(([x, y]) => [LAND.x + x * LAND.sx, LAND.y + y * LAND.sy]);
}

export const GRASS_POLY = samplePath(LAND_GRASS);

function inPoly(x: number, y: number, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Walk bounds per place (island v3.3: left −.6, right 1.6, y .55…1.10). */
export const BOUNDS = Object.fromEntries(LOCS.map((l) => [l.id, l.bounds])) as Record<Place, { l: number; r: number; t: number; b: number }>;

/** Room floor (inside the house): a trapezoid in perspective. */
export const ROOM_FLOOR: [number, number][] = [[200, 1130], [800, 1130], [905, 1730], [95, 1730]];

export interface Obstacle { x: number; y: number; rx: number; ry: number; place: Place }
export const OBSTACLES: Obstacle[] = [];

export function walkable(x: number, y: number, place: Place = 'out', margin = 0): boolean {
  const b = BOUNDS[place];
  if (x < b.l + margin || x > b.r - margin || y < b.t || y > b.b) return false;
  if (!b) return false;
  if (place === 'out' ? !inPoly(x, y + 30 + margin * 0.3, GRASS_POLY) : !inPoly(x, y, place === 'home' ? ROOM_FLOOR : LOC.get(place)!.floor)) return false;
  for (const o of OBSTACLES) {
    if (o.place !== place) continue;
    const dx = (x - o.x) / (o.rx + margin), dy = (y - o.y) / (o.ry + margin * 0.4);
    if (dx * dx + dy * dy < 1) return false;
  }
  return true;
}

/**
 * One waypoint around whatever blocks the straight line (no full
 * pathfinding: in these rooms and streets one turn is always enough).
 * Candidates on a coarse grid, nearest total distance first.
 */
export function detour(x0: number, y0: number, x1: number, y1: number, place: Place = 'out'): { x: number; y: number } | null {
  const b = BOUNDS[place];
  if (!b || !walkable(x1, y1, place)) return null;
  const pts: [number, number, number][] = [];
  const N = 12, M = 8;
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const x = b.l + ((b.r - b.l) * i) / N, y = b.t + ((b.b - b.t) * j) / M;
    pts.push([x, y, Math.hypot(x - x0, y - y0) + Math.hypot(x1 - x, y1 - y)]);
  }
  pts.sort((p, q) => p[2] - q[2]);
  // the nearest few dozen are plenty, and keep a blocked walk from costing a frame
  for (const [x, y] of pts.slice(0, 40)) if (walkable(x, y, place, 16) && clearPath(x0, y0, x, y, place, 10, 16) && clearPath(x, y, x1, y1, place, 10)) return { x, y };
  return null;
}

export function clearPath(x0: number, y0: number, x1: number, y1: number, place: Place = 'out', margin = 0, skip = 0): boolean {
  // fine enough not to step over a thin obstacle (a wardrobe is ~28 units deep)
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(L / 10));
  for (let i = 1; i <= n; i++) {
    if ((L * i) / n < skip) continue; // where we stand now may already be close to something
    if (!walkable(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, place, i === n ? 0 : margin)) return false;
  }
  return true;
}

export function randomSpot(place: Place = 'out', rand = Math.random): { x: number; y: number } {
  const b = BOUNDS[place];
  for (let i = 0; i < 60; i++) {
    const x = b.l + rand() * (b.r - b.l), y = b.t + rand() * (b.b - b.t);
    if (walkable(x, y, place, 40)) return { x, y };
  }
  return place === 'out' ? { x: 500, y: Y(0.82) } : { x: (b.l + b.r) / 2, y: isOutdoor(place) ? Y(0.86) : 1450 };
}
