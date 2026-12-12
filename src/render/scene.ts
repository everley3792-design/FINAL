/**
 * Scene builders.
 *  - Outdoor: the v3.3 home island, rebuilt from its original art: sea,
 *    sand + grass land with foam, stepping-stone path, grass tufts, flower
 *    clusters, lily pads, layered hills, cottage, trees, bushes, campfire,
 *    bench, well, picnic mat, rocks and signs — same positions and sizes.
 *  - Interior: the cottage's inside, drawn in the same flat-shaded style.
 *
 * Big shapes are vector (crisp at any zoom); detailed art is rasterised once
 * from the original SVG at a resolution matched to the max zoom.
 */
import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import {
  BENCH_SVG, FC, FIRE_SVG, FLOWER_SVG, HILLS_SVG, LAND_COAST, LAND_GRASS, LAND_SAND, LILY_SVG, PICNIC, PLANT,
  ROCK_SVG, SCENE_BUSH, SCENE_TREE, SIGN_SVG, STONE_PATH, TUFT_SVG, WELL,
} from './legacy/oc-art.js';
import { rasterSvg, resolveColor, viewBoxOf, type Raster } from './svgtex';
import { glowTex } from './textures';
import { FURN, type FurnKey } from '../world/furniture';
import { LAND, OBSTACLES, persp, walkable, X, Y, GRASS_POLY, type Place } from '../world/space';
import { HOUSE, HOUSE_ANCHOR, HOUSE_K, HOUSES, themed, type HomeState, type HouseKind } from '../world/houses';
import { roomOf, type RoomLayout, type RoomWall } from '../world/rooms';
import { arrange, decoTheme, roomLook, STARTER, type RoomLook, type SlotId } from '../world/decor';
import { ART_TABLE_DEFAULT } from '../world/decorart';
import { applyDecoSpots } from '../world/spots';
import { SPOT, type SpotId } from '../world/spots';
import { Text } from 'pixi.js';
import { BACKDROP, PROP, roomSvg, type PropKind } from './locart';
import { LINKS, LOC, type LocId } from '../world/locations';
import { SHOW_AT, TOWN } from '../world/townspots';

export type Anim = (t: number, night: number) => void;
export interface SceneItem extends Container {
  anim?: Anim;
  light?: (night: number) => void;
  /** a lamp's or a lit window's light, in world coordinates: the stage draws it above the night tint so it stays warm */
  glow?: Container;
}

const col = (v: string) => parseInt(resolveColor(v).replace('#', ''), 16);

/** Seeded RNG (mulberry32), same idea as the original's mul(2611). */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sprite from a raster, placed so `anchor` (svg units) sits at the container origin. */
function spriteOf(r: Raster, unit: number, ax: number, ay: number): Sprite {
  const s = new Sprite(r.tex);
  s.scale.set(unit / r.scale);
  s.position.set((r.x - ax) * unit, (r.y - ay) * unit);
  return s;
}

/** Object from an SVG: `w` = world width of the full viewBox; anchored bottom-centre (or `ay` fraction). */
async function svgObject(svg: string, x: number, y: number, w: number, px: number, opts: { ay?: number; flat?: boolean; flip?: boolean } = {}): Promise<SceneItem> {
  const [vx, vy, vw, vh] = viewBoxOf(svg);
  const unit = w / vw;
  const r = await rasterSvg(svg, Math.min(8, unit * px));
  const c = new Container() as SceneItem;
  if (r) c.addChild(spriteOf(r, unit, vx + vw / 2, vy + vh * (opts.ay ?? 1)));
  if (opts.flip) c.scale.x = -1;
  c.position.set(x, y);
  c.zIndex = opts.flat ? -100000 + y : y;
  return c;
}

// ---------------------------------------------------------------- path → Graphics

function tracePath(g: Graphics, d: string, tx: (x: number, y: number) => [number, number]) {
  const tok = d.match(/[MHVCLZ]|-?\d*\.?\d+/g) ?? [];
  let i = 0, cx = 0, cy = 0, cmd = '';
  const n = () => parseFloat(tok[i++]);
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'M') { cx = n(); cy = n(); g.moveTo(...tx(cx, cy)); }
    else if (cmd === 'L') { cx = n(); cy = n(); g.lineTo(...tx(cx, cy)); }
    else if (cmd === 'H') { cx = n(); g.lineTo(...tx(cx, cy)); }
    else if (cmd === 'V') { cy = n(); g.lineTo(...tx(cx, cy)); }
    else if (cmd === 'C') { const a = tx(n(), n()), b = tx(n(), n()); cx = n(); cy = n(); g.bezierCurveTo(a[0], a[1], b[0], b[1], ...tx(cx, cy)); }
    else if (cmd === 'Z') { g.closePath(); i++; }
    else i++;
  }
}

const landTx = (x: number, y: number): [number, number] => [LAND.x + x * LAND.sx, LAND.y + y * LAND.sy];

function gradient(x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) {
  const f = new FillGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) f.addColorStop(o, col(c));
  return f;
}

// ---------------------------------------------------------------- outdoor

export interface Outdoor {
  far: Container;
  /** static ground art (baked into textures by the stage) */
  ground: Container;
  /** animated ground bits (swaying tufts, sea glints), drawn above the baked ground */
  live: Container;
  items: SceneItem[];
  /** the stepping-stone path (shown while the house sits at its original spot) */
  path: Graphics;
}

export async function buildOutdoor(px: number): Promise<Outdoor> {
  const far = new Container();
  const ground = new Container();
  const live = new Container();
  const items: SceneItem[] = [];

  // sea (behind everything on the plane)
  const sea = new Graphics().rect(X(-2.6), Y(0.5), X(6.2), Y(1.6)).fill(gradient(0, Y(0.5), 0, Y(1.5), [[0, 'var(--isle-sea1)'], [0.55, 'var(--isle-sea1)'], [1, 'var(--isle-sea2)']]));
  far.addChild(sea);

  // hills (three tiles; the side ones mirrored so the ridge never repeats visibly)
  const hillW = 1000, [hvx, hvy, hvw, hvh] = viewBoxOf(HILLS_SVG);
  const hillRaster = await rasterSvg(HILLS_SVG, Math.min(6, (hillW / hvw) * px));
  if (hillRaster) {
    for (const k of [-1, 0, 1, 2]) {
      const t = spriteOf(hillRaster, hillW / hvw, hvx, hvy + hvh);
      const holder = new Container();
      holder.addChild(t);
      if (k % 2 !== 0) { holder.scale.x = -1; holder.x = X(k) + hillW; } else holder.x = X(k);
      holder.y = Y(0.556);
      far.addChild(holder);
    }
  }

  // land: sand, foam, grass (vertical gradient), outline
  const land = new Graphics();
  tracePath(land, LAND_SAND, landTx);
  land.fill(col('var(--isle-sand)'));
  tracePath(land, LAND_COAST, landTx);
  land.stroke({ color: 0xffffff, width: 5, alpha: 0.85, cap: 'round' });
  tracePath(land, LAND_COAST, (x, y) => landTx(x, y + 16));
  land.stroke({ color: 0xffffff, width: 3, alpha: 0.5, cap: 'round' });
  tracePath(land, LAND_GRASS, landTx);
  land.fill(gradient(0, LAND.y, 0, LAND.y + 850 * LAND.sy, [[0, 'var(--isle-g1)'], [0.55, 'var(--isle-g2)'], [1, 'var(--isle-g3)']]));
  tracePath(land, LAND_GRASS, landTx);
  land.stroke({ color: col('color-mix(in oklab,#4E9443 70%,var(--isle-tint))'), width: 4, alpha: 0.45 });
  ground.addChild(land);

  // soft mottling on the grass (from the original pattern)
  const mott = new Graphics();
  const r = rng(2611);
  for (let i = 0; i < 70; i++) {
    const x = X(-0.9) + r() * X(2.8), y = Y(0.57) + r() * Y(0.55);
    if (!inGrass(x, y)) continue;
    mott.ellipse(x, y, 60 + r() * 50, 16 + r() * 8).fill({ color: r() < 0.5 ? 0xffffff : 0x2c5a20, alpha: 0.06 });
  }
  ground.addChild(mott);

  // stepping-stone path from the cottage door to the plaza
  const stones = new Graphics();
  STONE_PATH.forEach(([sx, sy], i) => {
    const x = X(sx + (i % 2 ? 0.008 : -0.006)), y = Y(sy), s = (0.85 + (i % 3) * 0.12) * persp(y) * 2.4;
    stones.ellipse(x, y + 5 * s, 13 * s, 5.5 * s).fill(col('color-mix(in oklab,#9E8C6B 60%,var(--isle-tint))'));
    stones.ellipse(x, y, 13 * s, 5.5 * s).fill(col('color-mix(in oklab,#E4D7BC 70%,var(--isle-tint))'));
    stones.ellipse(x - 3 * s, y - 1.5 * s, 7 * s, 2.5 * s).fill({ color: 0xffffff, alpha: 0.28 });
  });
  live.addChild(stones);
  const nearPath = (x: number, y: number) => STONE_PATH.some(([a, b]) => Math.hypot((X(a) - x) * 1.6 / 1000, (Y(b) - y) / FRAME_Hf) < 0.035);

  // grass tufts (every third one sways) and flower clusters
  const tuftR = await rasterSvg(TUFT_SVG.replace('<svg', '<svg fill="' + resolveColor('var(--isle-tuft)') + '"'), 4 * px);
  const sway: Container[] = [];
  if (tuftR) {
    let n = 0;
    for (let k = 0; k < 1600 && n < 230; k++) {
      const x = X(-0.85 + r() * 2.7), y = Y(0.56 + r() * 0.62);
      if (!inGrass(x, y + 10) || nearPath(x, y)) continue;
      n++;
      const s = (0.8 + r() * 0.5) * persp(y);
      const t = new Sprite(tuftR.tex);
      t.anchor.set(0.5, 1);
      t.scale.set((15 * PXW * s) / tuftR.tex.width);
      t.position.set(x, y);
      if (n % 3 === 0) { (t as any).ph = r() * 6; (t as any).sp = 1.3 + r(); sway.push(t); live.addChild(t); }
      else ground.addChild(t);
    }
  }
  const flowers = await Promise.all(FC.map((f) => rasterSvg(FLOWER_SVG(f), 3 * px)));
  {
    let n = 0;
    for (let k = 0; k < 1400 && n < 56; k++) {
      const x = X(-0.8 + r() * 2.6), y = Y(0.565 + r() * 0.58);
      if (!inGrass(x, y + 10) || nearPath(x, y)) continue;
      n++;
      const fr = flowers[Math.floor(r() * flowers.length)];
      if (!fr) continue;
      for (let j = 0; j < 3; j++) {
        const f = new Sprite(fr.tex);
        f.anchor.set(0.5);
        f.scale.set((12 * PXW * (0.75 + r() * 0.4) * persp(y)) / fr.tex.width);
        f.position.set(x + (j - 1) * 9 + r() * 3, y + (j % 2) * 10);
        ground.addChild(f);
      }
    }
  }
  // a denser flowerbed for gardening
  {
    const fx = X(1.11), fy = Y(0.79);
    const bed = new Graphics().ellipse(fx, fy, 120, 34).fill({ color: 0x7a5a3f, alpha: 0.55 }).ellipse(fx, fy - 4, 112, 28).fill({ color: 0x6e4f39, alpha: 0.6 });
    ground.addChild(bed);
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, rr = 25 + r() * 70;
      const fr = flowers[i % flowers.length];
      if (!fr) continue;
      const f = new Sprite(fr.tex);
      f.anchor.set(0.5);
      f.scale.set((15 * PXW * (0.85 + r() * 0.35) * persp(fy)) / fr.tex.width);
      f.position.set(fx + Math.cos(a) * rr, fy + Math.sin(a) * rr * 0.26 - 6);
      ground.addChild(f);
    }
  }
  // lily pads on the sea near the shore
  const lilyR = await rasterSvg(LILY_SVG.replace('<svg', '<svg fill="#6DBB6A"'), 3 * px);
  if (lilyR) {
    let n = 0;
    for (let k = 0; k < 400 && n < 14; k++) {
      const x = X(-0.95 + r() * 2.9), y = Y(1.16 + r() * 0.1);
      if (inSand(x, y - 40)) continue;
      n++;
      const l = new Sprite(lilyR.tex);
      l.anchor.set(0.5);
      l.scale.set((24 * PXW * persp(y)) / lilyR.tex.width);
      l.rotation = (r() * 80 - 40) * (Math.PI / 180);
      l.position.set(x, y);
      ground.addChild(l);
      if (n % 2 === 0) ground.addChild(new Graphics().circle(x + 2, y - 6, 6).fill(0xf8c7d3));
    }
  }
  // sea glints
  const glints: Graphics[] = [];
  for (let i = 0; i < 26; i++) {
    const g = new Graphics().ellipse(0, 0, 10, 2.4).fill({ color: 0xffffff, alpha: 0.75 });
    g.position.set(X(-0.95 + r() * 2.9), Y(1.21 + r() * 0.07));
    (g as any).ph = r() * 6;
    (g as any).sp = 1.2 + r() * 1.6;
    live.addChild(g);
    glints.push(g);
  }
  const groundAnim = new Container() as SceneItem;
  groundAnim.anim = (t) => {
    for (const s of sway) s.skew.x = Math.sin(t * (s as any).sp + (s as any).ph) * 0.08;
    for (const g of glints) g.alpha = Math.max(0, Math.sin(t * (g as any).sp + (g as any).ph));
  };
  items.push(groundAnim);

  // ---- objects (same positions / sizes as v3.3; w = fraction of a frame × perspective)
  const P = (lx: number, ly: number, lw: number) => ({ x: X(lx), y: Y(ly), w: X(lw) * persp(Y(ly)) });
  const add = async (svg: string, lx: number, ly: number, lw: number, o: { flat?: boolean; flip?: boolean; block?: [number, number] } = {}) => {
    const p = P(lx, ly, lw);
    const it = await svgObject(svg, p.x, p.y, p.w, px, o);
    items.push(it);
    if (o.block) OBSTACLES.push({ x: p.x, y: p.y - 6, rx: X(o.block[0]) * persp(p.y), ry: Y(o.block[1]) * persp(p.y), place: 'out' });
    return it;
  };
  OBSTACLES.length = 0;
  for (const l of LINKS) if (l.from === 'out') items.push(await signpost(l, 'out', px));
  const TREE = `<svg viewBox="-36 -106 72 112">${SCENE_TREE(0, 0, 1)}</svg>`;
  const BUSH = `<svg viewBox="-34 -32 68 38">${SCENE_BUSH(0, 0, 1)}</svg>`;
  const trees = await Promise.all([
    add(TREE, 1.3, 0.625, 0.46, { block: [0.026, 0.012] }),
    add(TREE, -0.48, 0.6, 0.32, { block: [0.02, 0.01] }),
    add(TREE, 1.6, 0.72, 0.3, { block: [0.02, 0.01] }),
    add(TREE, -0.62, 0.86, 0.26, { block: [0.018, 0.009] }),
    add(TREE, 0.58, 0.575, 0.2, { block: [0.014, 0.007] }),
  ]);
  await Promise.all([
    add(BUSH, -0.25, 0.575, 0.12), add(BUSH, 0.42, 0.568, 0.1), add(BUSH, 0.86, 0.58, 0.13), add(BUSH, 1.48, 0.6, 0.12),
    add(FIRE_SVG, 0.22, 1.0, 0.17, { block: [0.05, 0.02] }),
    add(BENCH_SVG, 0.66, 1.035, 0.21),
    add(ROCK_SVG('#B8B3A6', '#8E897D'), 1.5, 0.95, 0.15, { block: [0.045, 0.014] }),
    add(ROCK_SVG('#C3BCA9', '#958E7E'), -0.5, 0.98, 0.11, { block: [0.032, 0.011] }),
    add(ROCK_SVG('#ADA899', '#8E897D'), 1.56, 0.97, 0.07, { block: [0.018, 0.008] }),
    add(SIGN_SVG, -0.2, 0.6, 0.075, { block: [0.008, 0.005] }),
    add(WELL, -0.06, 0.625, 0.13, { block: [0.03, 0.01] }),
    add(PICNIC, 0.42, 0.9, 0.22, { flat: true }),
    add(PLANT, 0.93, 0.7, 0.1, { block: [0.02, 0.008] }),
  ]);
  // tree sway + campfire flicker
  trees.forEach((t, i) => { t.anim = (tt) => { t.skew.x = Math.sin(tt * 1.1 + i * 1.7) * 0.012; }; });
  const fire = items.find((it) => Math.abs(it.x - X(0.22)) < 1 && Math.abs(it.y - Y(1.0)) < 1)!;
  const fireGlow = new Sprite(glowTex());
  fireGlow.anchor.set(0.5);
  fireGlow.tint = 0xffb45a;
  fireGlow.scale.set(5, 3);
  fireGlow.y = -40;
  fireGlow.blendMode = 'add';
  fire.addChildAt(fireGlow, 0);
  fire.anim = (t, night) => {
    const f = Math.sin(t * 9) * 0.5 + Math.sin(t * 13.7) * 0.5;
    fire.scale.y = 1 + f * 0.025;
    fireGlow.alpha = (0.25 + night * 0.55) * (0.85 + f * 0.15);
  };

  return { far, ground, live, items, path: stones };
}

const FRAME_Hf = 2180;
/** world units per v3.3 CSS pixel (412-px-wide reference screen) */
const PXW = 1000 / 412;

function inGrass(x: number, y: number) { return pip(x, y, GRASS_POLY); }
let sandPoly: [number, number][] | null = null;
function inSand(x: number, y: number) {
  if (!sandPoly) {
    // coarse sand outline = grass outline pushed down by 50 units
    sandPoly = GRASS_POLY.map(([px, py]) => [px, py + 50 * LAND.sy]);
  }
  return pip(x, y, sandPoly);
}
function pip(x: number, y: number, poly: [number, number][]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}


// ---------------------------------------------------------------- houses

export interface HouseView {
  item: SceneItem;
  rect: { x: number; y: number; w: number; h: number };
  windows: Sprite[];
}

/** Scale of a house placed at world y. */
export const houseScale = (y: number) => HOUSE_K * persp(y);

/** Build a house sprite at (x, y) = the middle of its ground shadow. */
export async function buildHouse(home: HomeState, px: number): Promise<HouseView> {
  const def = HOUSE.get(home.kind) ?? HOUSES[0];
  const k = houseScale(home.y);
  const [vx, vy, vw, vh] = viewBoxOf(def.svg);
  const item = await svgObject(def.svg, home.x, home.y, vw * k, px, {});
  item.children[0].x += (vx + vw / 2 - HOUSE_ANCHOR[0]) * k;
  item.children[0].y += (vy + vh - HOUSE_ANCHOR[1]) * k;
  const windows: Sprite[] = [];
  for (const [wx, wy] of def.windows) {
    const w = new Sprite(glowTex());
    w.anchor.set(0.5);
    w.tint = 0xffd27a;
    w.blendMode = 'add';
    w.scale.set(1.5);
    w.position.set((wx - HOUSE_ANCHOR[0]) * k, (wy - HOUSE_ANCHOR[1]) * k);
    w.alpha = 0;
    item.addChild(w);
    windows.push(w);
  }
  const [x0, y0, x1, y1] = def.rect;
  const rect = { x: home.x + (x0 - HOUSE_ANCHOR[0]) * k, y: home.y + (y0 - HOUSE_ANCHOR[1]) * k, w: (x1 - x0) * k, h: (y1 - y0) * k };
  return { item, rect, windows };
}

/** World-space footprint obstacle and outside door spot of a placed house. */
export function houseGeometry(home: HomeState) {
  const def = HOUSE.get(home.kind) ?? HOUSES[0];
  const k = houseScale(home.y);
  const [fx, fy, frx, fry] = def.foot;
  return {
    foot: { x: home.x + (fx - HOUSE_ANCHOR[0]) * k, y: home.y + (fy - HOUSE_ANCHOR[1]) * k, rx: frx * k, ry: fry * k },
    door: { x: home.x + (def.door[0] - HOUSE_ANCHOR[0]) * k, y: home.y + (def.door[1] - HOUSE_ANCHOR[1]) * k + 26 },
  };
}

/** The original cottage spot on the v3 island. */
export const DEFAULT_HOME: HomeState = { kind: 'cottage', x: X(0.17) + 0, y: Y(0.598) };

// ---------------------------------------------------------------- interior


// ---------------------------------------------------------------- finishes (V2)
// All drawn in the cottage palette; `themed()` recolours them into the
// house theme with the placed wallpaper / flooring / rug laid over it.

function wallPattern(p: RoomLook['wall']): string {
  const A = '#E7CDB0', B = '#E9D3B9';
  switch (p) {
    case 'stripes': return `<pattern id="wp" width="60" height="60" patternUnits="userSpaceOnUse"><rect x="0" y="0" width="24" height="60" fill="${A}"/><rect x="38" y="0" width="5" height="60" fill="${B}"/></pattern>`;
    case 'checks': return `<pattern id="wp" width="56" height="56" patternUnits="userSpaceOnUse"><rect x="0" y="0" width="56" height="22" fill="${A}" opacity=".6"/><rect x="0" y="0" width="22" height="56" fill="${A}" opacity=".6"/><rect x="0" y="0" width="22" height="22" fill="${B}"/></pattern>`;
    case 'stars': return `<pattern id="wp" width="96" height="96" patternUnits="userSpaceOnUse"><path d="M24 14L27 22L35 22L29 27L31 35L24 30L17 35L19 27L13 22L21 22Z" fill="${A}"/><path d="M72 62L74 67L79 67L75 70L76 75L72 72L68 75L69 70L65 67L70 67Z" fill="${A}"/><circle cx="70" cy="20" r="2.2" fill="${B}"/><circle cx="20" cy="70" r="1.8" fill="${B}"/><circle cx="48" cy="46" r="1.4" fill="${B}"/></pattern>`;
    case 'leaves': return `<pattern id="wp" width="84" height="84" patternUnits="userSpaceOnUse"><path d="M20 40Q8 24 20 8Q32 24 20 40Z" fill="${A}"/><path d="M20 40V12" stroke="${B}" stroke-width="2"/><path d="M62 80Q50 64 62 48Q74 64 62 80Z" fill="${A}" transform="rotate(40 62 64)"/><path d="M62 80V52" stroke="${B}" stroke-width="2" transform="rotate(40 62 64)"/></pattern>`;
    case 'diamonds': return `<pattern id="wp" width="60" height="80" patternUnits="userSpaceOnUse"><path d="M30 0L60 40L30 80L0 40Z" fill="none" stroke="${A}" stroke-width="5"/><path d="M30 30L37 40L30 50L23 40Z" fill="${B}"/></pattern>`;
    case 'plain': return `<pattern id="wp" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 3H12M0 9H12" stroke="${A}" stroke-width="1.4"/><path d="M4 0V12" stroke="${B}" stroke-width="1"/></pattern>`;
    default: return `<pattern id="wp" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="3.2" fill="${A}"/><circle cx="33" cy="33" r="3.2" fill="${B}"/></pattern>`;
  }
}

/** row lines of the perspective floor: y of row edge i (0…10) and its half-width factor */
const rowY = (i: number) => { const t = i / 10; return 1130 + 600 * (t * t * 0.6 + t * 0.4); };
const xAt = (y: number, c: number) => { const f = (y - 1130) / 600, l = 200 - 105 * f, r = 800 + 105 * f; return l + ((r - l) * c) / 8; };

function floorPattern(p: RoomLook['floor']): string {
  const P = '#B88B62';
  if (p === 'checker') {
    const cells: string[] = [];
    for (let i = 0; i < 10; i++) for (let c = 0; c < 8; c++) {
      if ((i + c) % 2) continue;
      const y0 = rowY(i), y1 = rowY(i + 1);
      cells.push(`<path d="M${xAt(y0, c).toFixed(0)} ${y0.toFixed(0)}L${xAt(y0, c + 1).toFixed(0)} ${y0.toFixed(0)}L${xAt(y1, c + 1).toFixed(0)} ${y1.toFixed(0)}L${xAt(y1, c).toFixed(0)} ${y1.toFixed(0)}Z" fill="${P}"/>`);
    }
    return cells.join('');
  }
  if (p === 'carpet') {
    const dots: string[] = [];
    for (let i = 0; i < 90; i++) { const y = rowY((i * 7) % 10 + ((i * 0.37) % 1)), c = ((i * 3.7) % 8); dots.push(`<circle cx="${xAt(y, c).toFixed(0)}" cy="${y.toFixed(0)}" r="${2 + (i % 3)}" fill="${P}" opacity=".35"/>`); }
    return dots.join('');
  }
  return `${Array.from({ length: 9 }, (_, i) => { const y = rowY(i + 1), f = (y - 1130) / 600; return `<path d="M${(200 - 105 * f).toFixed(0)} ${y.toFixed(0)}H${(800 + 105 * f).toFixed(0)}" stroke="${P}" stroke-width="2.4" opacity=".45"/>`; }).join('')}
${Array.from({ length: 7 }, (_, i) => { const x0 = 200 + (i + 1) * 75, x1 = 95 + (i + 1) * 101.25; return `<path d="M${x0} 1130L${x1} 1730" stroke="${P}" stroke-width="2" opacity=".28"/>`; }).join('')}`;
}

function rugArt(p: RoomLook['rug'], rx: number, ry: number, rw: number): string {
  const A = '#E7B9A8', B = '#F2CFC0', rh = rw * 0.37;
  const clip = `<clipPath id="rugc"><ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}"/></clipPath>`;
  switch (p) {
    case 'stripes': return `<defs>${clip}</defs><ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}" fill="${A}"/>
<g clip-path="url(#rugc)">${Array.from({ length: 7 }, (_, i) => `<rect x="${rx - rw}" y="${(ry - rh + (i * 2 + 1) * (rh / 7)).toFixed(0)}" width="${rw * 2}" height="${(rh / 7).toFixed(0)}" fill="${B}"/>`).join('')}</g>
<ellipse cx="${rx}" cy="${ry}" rx="${rw - 6}" ry="${(rh - 4).toFixed(0)}" fill="none" stroke="${B}" stroke-width="4" opacity=".7"/>`;
    case 'medallion': return `<ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}" fill="${A}"/>
<ellipse cx="${rx}" cy="${ry}" rx="${rw - 18}" ry="${(rh - 10).toFixed(0)}" fill="none" stroke="${B}" stroke-width="7"/>
<ellipse cx="${rx}" cy="${ry}" rx="${rw - 34}" ry="${(rh - 20).toFixed(0)}" fill="none" stroke="${B}" stroke-width="2" stroke-dasharray="6 8"/>
${Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return `<ellipse cx="${(rx + Math.cos(a) * rw * 0.3).toFixed(0)}" cy="${(ry + Math.sin(a) * rh * 0.3).toFixed(0)}" rx="${(rw * 0.09).toFixed(0)}" ry="${(rh * 0.12).toFixed(0)}" fill="${B}"/>`; }).join('')}
<ellipse cx="${rx}" cy="${ry}" rx="${(rw * 0.16).toFixed(0)}" ry="${(rh * 0.2).toFixed(0)}" fill="${B}"/><ellipse cx="${rx}" cy="${ry}" rx="${(rw * 0.07).toFixed(0)}" ry="${(rh * 0.09).toFixed(0)}" fill="${A}"/>`;
    case 'rainbow': return ['#C7B5EC', '#B9CFDF', '#BFE3C0', '#F7DB98', '#F2B9B9'].map((c, i) => `<ellipse cx="${rx}" cy="${ry}" rx="${(rw * (1 - i * 0.18)).toFixed(0)}" ry="${(rh * (1 - i * 0.18)).toFixed(0)}" fill="${c}"/>`).join('') + `<ellipse cx="${rx}" cy="${ry}" rx="${(rw * 0.16).toFixed(0)}" ry="${(rh * 0.16).toFixed(0)}" fill="#FFF7EA"/>`;
    case 'plaid': return `<defs>${clip}</defs><ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}" fill="${A}"/>
<g clip-path="url(#rugc)" opacity=".75">${Array.from({ length: 6 }, (_, i) => `<rect x="${(rx - rw + (i + 0.5) * (rw / 3)).toFixed(0)}" y="${ry - rh}" width="${(rw / 10).toFixed(0)}" height="${(rh * 2).toFixed(0)}" fill="${B}"/>`).join('')}${Array.from({ length: 4 }, (_, i) => `<rect x="${rx - rw}" y="${(ry - rh + (i + 0.5) * (rh / 2)).toFixed(0)}" width="${rw * 2}" height="${(rh / 9).toFixed(0)}" fill="${B}"/>`).join('')}</g>
<ellipse cx="${rx}" cy="${ry}" rx="${rw - 3}" ry="${(rh - 2).toFixed(0)}" fill="none" stroke="#8A6648" stroke-width="3" opacity=".35"/>`;
    case 'fluffy': return `${Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return `<circle cx="${(rx + Math.cos(a) * rw * 0.97).toFixed(0)}" cy="${(ry + Math.sin(a) * rh * 0.97).toFixed(0)}" r="${(rw * 0.07).toFixed(0)}" fill="${A}"/>`; }).join('')}
<ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}" fill="${A}"/><ellipse cx="${rx - rw * 0.15}" cy="${ry - rh * 0.2}" rx="${(rw * 0.55).toFixed(0)}" ry="${(rh * 0.4).toFixed(0)}" fill="${B}" opacity=".9"/>`;
    default: return `<ellipse cx="${rx}" cy="${ry}" rx="${rw}" ry="${rh.toFixed(0)}" fill="${A}"/>
<ellipse cx="${rx}" cy="${ry}" rx="${rw - 28}" ry="${(rh - 14).toFixed(0)}" fill="none" stroke="#FFF4E6" stroke-width="6" stroke-dasharray="14 12" opacity=".8"/>
<ellipse cx="${rx}" cy="${ry}" rx="${(rw * 0.6).toFixed(0)}" ry="${(rw * 0.2).toFixed(0)}" fill="${B}"/>`;
  }
}

/** The room shell for a layout: walls, floor, door, windows, kitchen (and stairs / dome ceiling). */
function roomBg(w: RoomWall, look: RoomLook = { wall: 'dots', floor: 'planks', rug: 'ring' }): string {
  const win = w.windows.map(({ x, round }) => round
    ? `<circle cx="${x}" cy="760" r="74" fill="#9C7552"/><circle cx="${x}" cy="760" r="62" fill="url(#sky)"/>
<path d="M${x} 698V822M${x - 62} 760H${x + 62}" stroke="#9C7552" stroke-width="7"/><path d="M${x - 40} 716Q${x - 30} 704 ${x - 12} 702L${x - 44} 740Z" fill="#FFFFFF" opacity=".45"/>
<rect x="${x - 70}" y="836" width="140" height="12" rx="5" fill="#C99A6C"/>`
    : `<rect x="${x - 95}" y="640" width="190" height="200" rx="14" fill="#9C7552"/>
<rect x="${x - 83}" y="652" width="166" height="176" rx="9" fill="url(#sky)"/>
<path d="M${x} 652V828M${x - 83} 740H${x + 83}" stroke="#9C7552" stroke-width="7"/>
<path d="M${x - 73} 662L${x - 25} 662L${x - 73} 720Z" fill="#FFFFFF" opacity=".45"/>
<path d="M${x - 107} 628Q${x - 75} 760 ${x - 95} 860L${x - 125} 860Q${x - 105} 740 ${x - 133} 628Z" fill="#E7A9A0"/>
<path d="M${x + 107} 628Q${x + 75} 760 ${x + 95} 860L${x + 125} 860Q${x + 105} 740 ${x + 133} 628Z" fill="#E7A9A0"/>
<rect x="${x - 139}" y="618" width="278" height="12" rx="6" fill="#8A6648"/>
<rect x="${x - 101}" y="842" width="202" height="14" rx="5" fill="#C99A6C"/>`).join('\n');
  const d = w.door;
  const k = w.kitchen.x - 630;
  const kitchen = w.kitchen.hearth
    ? `<g transform="translate(${k} 0)">
<path d="M640 1130V940Q640 900 680 900H760Q800 900 800 940V1130Z" fill="#A89C8E"/>
${[[648, 1100], [700, 1104], [752, 1098], [652, 1050], [744, 1046], [660, 998], [736, 992], [690, 912], [740, 914]].map(([x, y], i) => `<rect x="${x}" y="${y}" width="${40 + (i % 3) * 6}" height="24" rx="9" fill="${i % 2 ? '#B9AE9F' : '#9A8E80'}"/>`).join('')}
<path d="M672 1130V1012Q672 980 720 980Q768 980 768 1012V1130Z" fill="#3E2E24"/>
<path d="M690 1130Q700 1080 720 1060Q740 1080 750 1130Z" fill="#F2A65A"/><path d="M704 1130Q710 1098 720 1088Q730 1098 736 1130Z" fill="#FBD98A"/>
<path d="M694 1030H746V1050Q746 1070 720 1070Q694 1070 694 1050Z" fill="#4A4F55"/><rect x="690" y="1024" width="60" height="8" rx="4" fill="#5E6A72"/>
<rect x="632" y="890" width="176" height="14" rx="6" fill="#8A6648"/>
<circle cx="664" cy="878" r="11" fill="#F2B9B9"/><rect x="690" y="866" width="18" height="24" rx="4" fill="#B9CFDF"/><rect x="740" y="870" width="24" height="20" rx="4" fill="#F7DB98"/>
</g>`
    : `<g transform="translate(${k} 0)">
<rect x="640" y="960" width="160" height="170" fill="#E9DCC6"/>
<rect x="630" y="946" width="176" height="20" rx="6" fill="#C49A6C"/>
<rect x="652" y="986" width="62" height="120" rx="6" fill="#DCCBB0"/><rect x="726" y="986" width="62" height="120" rx="6" fill="#DCCBB0"/>
<circle cx="704" cy="1046" r="4" fill="#9C7552"/><circle cx="736" cy="1046" r="4" fill="#9C7552"/>
<rect x="660" y="930" width="58" height="16" rx="5" fill="#5E6A72"/>
<path d="M738 946C738 916 788 916 788 946Z" fill="#E88A74"/><path d="M786 928Q800 922 802 934" stroke="#E88A74" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="650" y="880" width="140" height="10" rx="4" fill="#B98D60"/>
<circle cx="672" cy="868" r="12" fill="#F2B9B9"/><rect x="700" y="854" width="20" height="26" rx="4" fill="#B9CFDF"/><rect x="730" y="860" width="26" height="20" rx="4" fill="#F7DB98"/>
</g>`;
  // stairs up the back-right wall to a little landing
  const stairs = !w.stairs ? '' : `<rect x="720" y="690" width="80" height="150" rx="8" fill="#9C7552"/><rect x="730" y="702" width="64" height="138" rx="5" fill="#6E5139"/>
<rect x="640" y="836" width="160" height="14" rx="4" fill="#8A6648"/>
${Array.from({ length: 7 }, (_, i) => { const y = 1130 - (i + 1) * 40, x = 640 + i * 22; return `<rect x="${x}" y="${y}" width="${800 - x}" height="40" fill="${i % 2 ? '#C9A27A' : '#BE966E'}"/><rect x="${x}" y="${y}" width="${800 - x}" height="7" fill="#D9B48C"/>`; }).join('')}
<path d="M636 1130L790 850" stroke="#8A6648" stroke-width="7" stroke-linecap="round"/>
${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${644 + i * 26} ${1116 - i * 47}V${1076 - i * 47}" stroke="#8A6648" stroke-width="4"/>`).join('')}`;
  // the moss dome: everything outside an arch is the dark roof
  const dome = !w.dome ? '' : `<path d="M30 500H970V1140H944Q944 560 500 560Q56 560 56 1140H30Z" fill="#3A2C22"/>
<path d="M56 1140Q56 560 500 560Q944 560 944 1140" fill="none" stroke="#8A6648" stroke-width="16"/>
<path d="M500 560V600" stroke="#8A6648" stroke-width="10"/><circle cx="500" cy="616" r="16" fill="#F7E3B5"/>`;
  const [rx, ry, rw] = w.rug;
  return `<svg viewBox="0 520 1000 1260">
<defs>
 <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E9D6"/><stop offset="1" stop-color="#EEDCC3"/></linearGradient>
 <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9B48C"/><stop offset="1" stop-color="#C79C72"/></linearGradient>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE0E6"/><stop offset="1" stop-color="#EAF1DC"/></linearGradient>
 ${wallPattern(look.wall)}
</defs>
<path d="M60 520H200V1130L95 1730H60Z" fill="#E6D2B6"/>
<path d="M940 520H800V1130L905 1730H940Z" fill="#E2CDAF"/>
<rect x="200" y="520" width="600" height="610" fill="url(#wall)"/>
<rect x="200" y="520" width="600" height="440" fill="url(#wp)" opacity="${look.wall === 'plain' ? 0.35 : look.wall === 'dots' ? 0.55 : 0.7}"/>
<rect x="200" y="960" width="600" height="170" fill="#D9BE9A"/>
<rect x="200" y="956" width="600" height="10" rx="4" fill="#C9A882"/>
<path d="M200 1126H800" stroke="#B48E69" stroke-width="6"/>
<path d="M200 1130H800L905 1730H95Z" fill="url(#floor)"/>
${floorPattern(look.floor)}
<path d="M200 1130H800L815 1215H185Z" fill="#8A6648" opacity=".10"/>
<rect x="${d}" y="900" width="92" height="230" rx="10" fill="#9C7552"/>
<rect x="${d + 10}" y="912" width="72" height="210" rx="7" fill="#B98D60"/>
<rect x="${d + 22}" y="930" width="48" height="70" rx="6" fill="#D9AE78" opacity=".7"/>
<circle cx="${d + 70}" cy="1030" r="5" fill="#F2D287"/>
<rect x="${d - 6}" y="1120" width="104" height="10" rx="3" fill="#7A5A3F"/>
${win}
${kitchen}
${stairs}
${dome}
${rugArt(look.rug, rx, ry, rw)}
</svg>`;
}

const BED = `<svg viewBox="0 0 300 170">
<ellipse cx="150" cy="160" rx="140" ry="12" fill="#5B4632" opacity=".16"/>
<rect x="14" y="20" width="26" height="140" rx="10" fill="#9C7552"/><rect x="18" y="20" width="10" height="140" rx="5" fill="#B98D60"/>
<rect x="30" y="92" width="256" height="56" rx="14" fill="#FFF7EA"/>
<rect x="30" y="116" width="256" height="34" rx="10" fill="#E9DCC6"/>
<path d="M120 86H286V140Q200 152 120 140Z" fill="#B9AACD"/>
<path d="M120 86H286V104Q200 112 120 104Z" fill="#CFC3E3"/>
${[0, 1, 2, 3].map((i) => `<circle cx="${150 + i * 36}" cy="122" r="5" fill="#FFF4E6" opacity=".7"/>`).join('')}
<ellipse cx="74" cy="88" rx="40" ry="20" fill="#FFFFFF"/><ellipse cx="66" cy="84" rx="18" ry="7" fill="#F2EADF"/>
<rect x="270" y="80" width="22" height="80" rx="9" fill="#9C7552"/>
</svg>`;

const TABLE = `<svg viewBox="0 0 220 150">
<ellipse cx="110" cy="142" rx="96" ry="9" fill="#5B4632" opacity=".16"/>
<rect x="100" y="62" width="20" height="80" rx="6" fill="#8A6648"/>
<ellipse cx="110" cy="140" rx="40" ry="8" fill="#7A5A3F"/>
<ellipse cx="110" cy="58" rx="104" ry="34" fill="#C49A6C"/>
<ellipse cx="110" cy="52" rx="104" ry="32" fill="#D9AE78"/>
<ellipse cx="150" cy="60" rx="10" ry="4" fill="#FFFFFF" opacity=".6"/>
</svg>`;

const TUB_BACK = `<svg viewBox="0 0 230 190">
<rect x="150" y="0" width="8" height="120" rx="3" fill="#B9C3C8"/>
<path d="M158 6Q206 30 214 120L176 120Q180 50 158 22Z" fill="#B3DBD5" opacity=".9"/>
<ellipse cx="110" cy="112" rx="100" ry="30" fill="#F7FBFC"/>
<ellipse cx="110" cy="114" rx="86" ry="22" fill="#BFE6F0"/>
</svg>`;
const TUB_FRONT = `<svg viewBox="0 0 230 190">
<ellipse cx="112" cy="178" rx="104" ry="10" fill="#4C5C64" opacity=".16"/>
<path d="M10 112H210V140Q206 174 160 176H60Q14 174 10 140Z" fill="#FFFFFF"/>
<path d="M10 112H210V124H10Z" fill="#EEF4F6"/>
<path d="M150 118H210V140Q206 172 166 176" fill="#DDE8EC"/>
<rect x="34" y="172" width="14" height="12" rx="4" fill="#D9AE78"/><rect x="172" y="172" width="14" height="12" rx="4" fill="#D9AE78"/>
${[[40, 106], [62, 100], [84, 108], [150, 104], [172, 98], [126, 110]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${9 + (i % 3) * 3}" fill="#FFFFFF" opacity=".95"/>`).join('')}
</svg>`;

const SHELF = `<svg viewBox="0 0 120 240">
<ellipse cx="60" cy="234" rx="54" ry="6" fill="#5B4632" opacity=".16"/>
<rect x="8" y="10" width="104" height="224" rx="8" fill="#9C7552"/>
<rect x="16" y="18" width="88" height="208" rx="5" fill="#B98D60"/>
${[70, 130, 190].map((y) => `<rect x="16" y="${y}" width="88" height="8" fill="#8A6648"/>`).join('')}
${[[22, 30, '#E7A9A0'], [36, 34, '#B9CFDF'], [50, 28, '#F7DB98'], [64, 36, '#C7B5EC'], [22, 92, '#BDCFB4'], [36, 96, '#F2B9B9'], [72, 150, '#B9CFDF'], [86, 146, '#E7A9A0']].map(([x, y, c]) => `<rect x="${x}" y="${y}" width="12" height="${70 - ((y as number) % 60) - 10 + 30}" rx="2" fill="${c}"/>`).join('')}
<circle cx="78" cy="112" r="14" fill="#A3C6AC"/><rect x="70" y="112" width="16" height="16" rx="3" fill="#D4AB91"/>
</svg>`;

/** round floor cushion: the third sleeping place */
const CUSHION = `<svg viewBox="0 0 200 90">
<ellipse cx="100" cy="62" rx="94" ry="24" fill="#5B4632" opacity=".14"/>
<ellipse cx="100" cy="52" rx="92" ry="30" fill="#B9AACD"/>
<ellipse cx="100" cy="46" rx="80" ry="22" fill="#CFC3E3"/>
<ellipse cx="100" cy="44" rx="54" ry="13" fill="#DCD3EC"/>
${[0, 1, 2, 3, 4, 5].map((i) => `<circle cx="${100 + Math.cos(i * 1.05) * 66}" cy="${48 + Math.sin(i * 1.05) * 17}" r="3.5" fill="#FFF4E6" opacity=".7"/>`).join('')}
</svg>`;

const LAMP = `<svg viewBox="0 0 80 230">
<ellipse cx="40" cy="224" rx="30" ry="6" fill="#5B4632" opacity=".16"/>
<rect x="37" y="60" width="6" height="162" rx="3" fill="#8A6648"/>
<ellipse cx="40" cy="222" rx="22" ry="6" fill="#7A5A3F"/>
<path d="M12 64L24 10H56L68 64Z" fill="#F7E3B5"/><path d="M40 10H56L68 64H40Z" fill="#EBCF94"/>
</svg>`;

/** wooden bath barrel (dome house): back half + water, front half drawn over the bather */
const BARREL_BACK = `<svg viewBox="0 0 220 190">
<ellipse cx="110" cy="92" rx="92" ry="26" fill="#8A6648"/>
<ellipse cx="110" cy="96" rx="80" ry="19" fill="#BFE6F0"/>
<path d="M60 18Q78 8 92 20" stroke="#B9C3C8" stroke-width="6" fill="none" stroke-linecap="round"/>
</svg>`;
const BARREL_FRONT = `<svg viewBox="0 0 220 190">
<ellipse cx="110" cy="180" rx="96" ry="9" fill="#4C5C64" opacity=".16"/>
<path d="M18 96H202L194 160Q190 178 160 178H60Q30 178 26 160Z" fill="#B98D60"/>
${[46, 82, 118, 154].map((x) => `<path d="M${x} 98L${x + 2} 176" stroke="#9C7552" stroke-width="3" opacity=".7"/>`).join('')}
<path d="M22 118H198M24 150H196" stroke="#5E6A72" stroke-width="7"/>
<path d="M18 96H202" stroke="#9C7552" stroke-width="8" stroke-linecap="round"/>
${[[48, 92], [74, 86], [140, 90], [166, 86], [110, 94]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${8 + (i % 3) * 3}" fill="#FFFFFF" opacity=".95"/>`).join('')}
</svg>`;

export interface FurnPart { item: SceneItem; x: number; y: number; w: number }
export interface Interior { bg: Container; items: SceneItem[]; lampGlow: Sprite; windowGlow: Sprite[]; nightGlass: Graphics; parts: Partial<Record<FurnKey, FurnPart[]>>; overlay: Container;
  /** V2: warm glows of lit decoration (night) */
  decoGlow: Sprite[] }

/** Point the indoor use-spots at a layout (spots are shared objects the sim reads live). */
export function applyRoomSpots(layout: RoomLayout) {
  for (const [id, uses] of Object.entries(layout.spots)) {
    const sp = SPOT.get(id as SpotId);
    if (sp && uses) sp.use.splice(0, sp.use.length, ...uses.map((x) => ({ ...x })));
  }
}

export async function buildInterior(px: number, kind: HouseKind = 'cottage', set: Partial<Record<SlotId, string>> | null = null): Promise<Interior> {
  const layout = roomOf(kind), w = layout.wall;
  const deco = set ?? STARTER;
  const base = HOUSE.get(kind)?.theme;
  const theme = base ? decoTheme(base, deco) : undefined;
  const bg = new Container();
  const items: SceneItem[] = [];
  const room = (svg: string) => (theme ? themed(svg, theme) : svg);
  const bgR = await rasterSvg(room(roomBg(w, roomLook(deco))), Math.min(3, px));
  if (bgR) {
    const s = new Sprite(bgR.tex);
    s.scale.set(1 / bgR.scale);
    s.position.set(bgR.x, bgR.y);
    bg.addChild(s);
  }
  const at = async (svg: string, x: number, y: number, wd: number, z?: number, flip?: boolean) => {
    const it = await svgObject(room(svg), x, y, wd, px, { flip });
    if (z !== undefined) it.zIndex = z;
    items.push(it);
    return it;
  };
  const parts: Interior['parts'] = {};
  const part = async (k: FurnKey | null, p: Promise<SceneItem | SceneItem[]>, x: number, y: number, w: number) => {
    const r = await p;
    if (k) for (const item of Array.isArray(r) ? r : [r]) (parts[k] ??= []).push({ item, x, y, w });
    return r;
  };
  await Promise.all(layout.furniture.map(([f, x, y, wd, flip]) => part(FURN[f].key, (() => { switch (f) {
      // the bed sits a little behind its sleepers
      case 'bed': return at(BED, x, y, wd, y - 15, flip);
      case 'table': return at(TABLE, x, y, wd);
      case 'tub': return Promise.all([at(TUB_BACK, x, y, wd, y - 10, flip), at(TUB_FRONT, x, y, wd, y + 40, flip)]);
      case 'barrel': return Promise.all([at(BARREL_BACK, x, y, wd, y - 10), at(BARREL_FRONT, x, y, wd, y + 40)]);
      case 'shelf': return at(SHELF, x, y, wd, undefined, flip);
      case 'lamp': return at(LAMP, x, y, wd);
      case 'plant': return at(PLANT, x, y, wd);
      // flat on the floor: under whoever sleeps on it
      case 'cushion': return at(CUSHION, x, y, wd, -100000 + y);
    } })(), x, y, wd)));
  // state overlays (dishes, pots, warning badges…) live in one depth-sorted container
  const overlay = new Container() as SceneItem;
  const kit = layout.spots.kitchen?.[0] ?? { x: 700, y: 1195 };
  overlay.position.set(kit.x + 40, kit.y - 40);
  overlay.zIndex = kit.y - 40;
  items.push(overlay);
  parts.kitchen = [{ item: overlay, x: kit.x, y: kit.y, w: 176 }];
  for (const o of layout.obstacles) OBSTACLES.push({ ...o, place: 'home' });
  applyRoomSpots(layout);

  // V2 decoration: wall hooks, corners, table top
  const placedDeco = arrange(layout, deco);
  const decoGlow: Sprite[] = [];
  await Promise.all(placedDeco.map(async (pl) => {
    const it = await svgObject(pl.def.art!, pl.x, pl.y, pl.w, px, { flip: pl.flip, flat: pl.def.flat });
    it.zIndex = pl.z;
    items.push(it);
    if (pl.def.glow) {
      const [, , vw] = viewBoxOf(pl.def.art!);
      const g = new Sprite(glowTex());
      g.anchor.set(0.5);
      g.tint = 0xffd890;
      g.blendMode = 'add';
      g.scale.set(pl.def.glow.r * (pl.w / (pl.def.w ?? vw)));
      g.position.set(pl.x + pl.def.glow.dx * (pl.w / vw) * (pl.flip ? -1 : 1), pl.y + pl.def.glow.dy * (pl.w / vw));
      g.alpha = 0;
      bg.addChild(g);
      decoGlow.push(g);
    }
  }));
  if (!deco.t0) {
    const t = layout.furniture.find((f) => f[0] === 'table');
    if (t) { const it = await svgObject(ART_TABLE_DEFAULT, t[1] + t[3] * 0.04, t[2] - t[3] * 0.43 + 6, 90 * (t[3] / 250), px); it.zIndex = t[2] + 1; items.push(it); }
  }
  applyDecoSpots(layout, deco);

  const lamp = layout.furniture.find((f) => f[0] === 'lamp');
  const lampGlow = new Sprite(glowTex());
  lampGlow.anchor.set(0.5);
  lampGlow.tint = 0xffd890;
  lampGlow.blendMode = 'add';
  lampGlow.scale.set(2.6);
  lampGlow.position.set(lamp ? lamp[1] + 10 : 150, lamp ? lamp[2] - 185 : 1505);
  bg.addChild(lampGlow);
  const windowGlow = w.windows.map(({ x, round }) => {
    const g = new Sprite(glowTex());
    g.anchor.set(0.5);
    g.tint = 0xfff4d8;
    g.blendMode = 'add';
    g.scale.set(round ? 4.4 : 7, round ? 4.4 : 5);
    g.position.set(x, 760);
    bg.addChild(g);
    return g;
  });
  // window glass goes deep blue at night (with a few stars)
  const nightGlass = new Graphics();
  for (const { x, round } of w.windows) {
    if (round) nightGlass.circle(x, 760, 62).fill(0x26345a);
    else nightGlass.roundRect(x - 83, 652, 166, 176, 9).fill(0x26345a);
    for (const [sx, sy] of [[-50, -70], [35, -50], [-25, 30], [50, 10], [10, -80]]) {
      if (round && Math.hypot(sx, sy) > 56) continue;
      nightGlass.circle(x + sx, 750 + sy, 2.2).fill({ color: 0xfff4d0, alpha: 0.9 });
    }
    if (round) nightGlass.moveTo(x, 698).lineTo(x, 822).moveTo(x - 62, 760).lineTo(x + 62, 760).stroke({ color: 0x9c7552, width: 7 });
    else nightGlass.moveTo(x, 652).lineTo(x, 828).moveTo(x - 83, 740).lineTo(x + 83, 740).stroke({ color: 0x9c7552, width: 7 });
  }
  nightGlass.alpha = 0;
  bg.addChildAt(nightGlass, 1);
  return { bg, items, lampGlow, windowGlow, nightGlass, parts, overlay, decoGlow };
}

export { walkable };
export type { Place };


// ---------------------------------------------------------------- town places

export interface Town { far: Container; ground: Container; items: SceneItem[] }

/** Rasterise a big SVG in 1000-unit tiles over a world rectangle. */
async function tiles(svg: string, into: Container, scale: number, area: { l: number; t: number; r: number; b: number }) {
  const T = 1000;
  const jobs: Promise<void>[] = [];
  for (let y = area.t; y < area.b; y += T) for (let x = area.l; x < area.r; x += T) {
    const w = Math.min(T, area.r - x), h = Math.min(T, area.b - y);
    const tile = svg.replace(/viewBox="[^"]*"/, `viewBox="${x} ${y} ${w} ${h}"`);
    jobs.push(rasterSvg(tile, scale).then((r) => {
      if (!r) return;
      const sp = new Sprite(r.tex);
      sp.scale.set(1 / r.scale);
      sp.position.set(r.x, r.y);
      into.addChild(sp);
    }));
  }
  await Promise.all(jobs);
}

const SIGN_W = 90;

/** A wooden signpost with the destination's name, standing at a gate. */
async function signpost(l: (typeof LINKS)[number], place: Place, px: number): Promise<SceneItem> {
  const k = persp(l.gate.y, place);
  const it = await svgObject(PROP.sign, l.gate.x, l.gate.y - 30, SIGN_W * k, px);
  const t = new Text({ text: l.label, style: { fontSize: 20, fill: 0x5e4434, fontWeight: '700', fontFamily: 'system-ui, sans-serif' }, resolution: 3 });
  t.anchor.set(0.5);
  t.scale.set(k);
  t.position.set(-3 * k, (-(90 - 22) / 90) * SIGN_W * 1.5 * k);
  it.addChild(t);
  return it;
}

export async function buildTown(id: LocId, px: number): Promise<Town> {
  const loc = LOC.get(id)!;
  const far = new Container(), ground = new Container(), items: SceneItem[] = [];
  if (loc.outdoor) {
    const bd = BACKDROP[id as 'plaza' | 'street' | 'beach' | 'forest'];
    await Promise.all([
      tiles(bd.far, far, Math.min(px, 0.8), { l: -1000, t: 300, r: 2000, b: 1500 }),
      tiles(bd.ground, ground, Math.min(px, 1.0), { l: -1000, t: 1240, r: 2000, b: 2900 }),
    ]);
  } else {
    ground.addChild(new Graphics().rect(-1000, -500, 3600, 3600).fill(id === 'cafe' ? 0x3a2c22 : 0x2e2a22));
    await tiles(roomSvg(id as 'cafe' | 'library'), ground, Math.min(px, 1.4), { l: 0, t: 0, r: 1600, b: 2400 });
  }
  const layout = TOWN[id];
  await Promise.all(layout.props.map(async (p, i) => {
    const k = persp(p.y, id);
    const it = await svgObject(PROP[p.k], p.x, p.y, p.w * k, px, { flat: p.flat, flip: p.flip });
    // drawn higher than it stands (spray over the fountain, steam over the counter): same depth, raised art
    if (p.lift) it.y -= p.lift * k;
    propLife(it, p.k, p.w * k, i);
    items.push(it);
    if (p.block) OBSTACLES.push({ x: p.x, y: p.y - 6, rx: p.block[0] * k, ry: p.block[1] * k, place: id });
  }));
  // signposts at the gates that lead to other outdoor places
  if (loc.outdoor) {
    items.push(...await Promise.all(LINKS.filter((l) => l.from === id && LOC.get(l.to)!.outdoor).map((l) => signpost(l, id, px))));
  }
  return { far, ground, items };
}

/**
 * Small life in the town (V5): palms and grass sway, the crab sidles, the
 * rabbit hops now and then, waves lap, the fountain sprays, the coffee
 * steams, sunbeams breathe; street and floor lamps light up at dusk. All
 * of it is a few transform writes per frame on items already drawn.
 */
function propLife(it: SceneItem, k: PropKind, w: number, i: number) {
  const x0 = it.x, y0 = it.y, ph = i * 1.37, sx = it.scale.x;
  const sway = ({ palm: 0.022, bush: 0.007, dunegrass: 0.035, pine: 0.009, wildflowers: 0.02, flowerbed: 0.012 } as Partial<Record<PropKind, number>>)[k];
  if (sway) it.anim = (t) => { it.skew.x = Math.sin(t * 1.1 + ph) * sway; };
  else if (k === 'crab') it.anim = (t) => { it.x = x0 + Math.sin(t * 0.45 + ph) * 46; it.y = y0 - Math.abs(Math.sin(t * 6)) * 1.5; };
  else if (k === 'bunny') it.anim = (t) => { const c = (t * 0.22 + ph) % 1; it.y = y0 - (c < 0.1 ? Math.sin((c / 0.1) * Math.PI) * 16 : 0); };
  else if (k === 'wave') it.anim = (t) => { it.alpha = 0.45 + 0.45 * Math.sin(t * 0.8 + ph); it.x = x0 + Math.sin(t * 0.4 + ph) * 22; };
  else if (k === 'spray') it.anim = (t) => { it.scale.y = 1 + Math.sin(t * 5 + ph) * 0.07; it.alpha = 0.8 + 0.2 * Math.sin(t * 8.3); };
  else if (k === 'steam') it.anim = (t) => { const c = (t * 0.32 + ph) % 1; it.y = y0 - c * 34; it.alpha = Math.sin(c * Math.PI) * 0.85; };
  else if (k === 'beam') it.anim = (t, night) => { it.alpha = (0.5 + 0.22 * Math.sin(t * 0.35 + ph)) * (1 - night); };
  else if (k === 'cat') it.anim = (t) => { it.scale.set(sx, 1 + Math.sin(t * 1.5 + ph) * 0.03); };
  // lights at dusk: lamp heads with a pool on the ground under them, shop windows lit from inside
  const SHOPS: PropKind[] = ['bakery', 'grocer', 'florist', 'toyshop', 'cafefront', 'libfront', 'tailor'];
  let parts: [number, number, number, number, number][] = [];
  if (k === 'lamp' || k === 'flamp') {
    // the head of the lamp: 20 of 160 (street lamp) or 40 of 230 (floor lamp) units from the top
    const [vw, vh, hy] = k === 'lamp' ? [40, 160, 20] : [80, 230, 40];
    const u = w / vw;
    parts = k === 'lamp'
      ? [[0, -(vh - hy) * u, 3.5 * vw * u, 3.5 * vw * u, 0.7], [0, -2 * u, 5 * vw * u, 1.4 * vw * u, 0.32]]
      : [[0, -(vh - hy) * u, 2.5 * vw * u, 2.5 * vw * u, 0.7], [0, -2 * u, 3 * vw * u, 0.8 * vw * u, 0.28]];
  } else if (SHOPS.includes(k)) {
    const u = w / 240, big = k === 'cafefront' || k === 'libfront';
    parts = [[((big ? 90 : 105) - 120) * u, -115 * u, 190 * u, 104 * u, 0.5]];
  }
  if (parts.length) {
    const g = new Container();
    for (const [dx, dy, gw, gh, a] of parts) {
      const sp = new Sprite(glowTex());
      sp.anchor.set(0.5);
      sp.tint = 0xffc978;
      sp.blendMode = 'add';
      sp.width = gw;
      sp.height = gh;
      sp.alpha = a;
      sp.position.set(x0 + dx, y0 + dy);
      g.addChild(sp);
    }
    g.alpha = 0;
    it.glow = g;
    it.light = (night) => { g.alpha = night > 0.05 ? Math.min(1, night * 1.2) : 0; };
  }
}

/** The works lent to the library, drawn over its board (same frame as the `showboard` prop). */
export async function showItem(svg: string, px: number): Promise<SceneItem> {
  const it = await svgObject(svg, SHOW_AT.x, SHOW_AT.y, SHOW_AT.w * persp(SHOW_AT.y, 'library'), px);
  it.zIndex = SHOW_AT.y + 0.5;
  it.label = 'show';
  return it;
}

// ---------------------------------------------------------------- furniture state (P8)

/** Draw a piece's state on it: tint, droop, dishes, pots, shelf doors, a warning badge. */
export function decorate(p: FurnPart, k: FurnKey, st: { on: boolean; dirt: number; broken: boolean }, tintOnly = false) {
  const it = p.item;
  const old = it.getChildByLabel('state');
  if (old) old.destroy({ children: true });
  const dirty = st.dirt >= 1, thirsty = k === 'plant' && st.dirt >= 1;
  const flipX = it.scale.x < 0 ? -1 : 1;
  it.tint = st.broken ? 0x9c9c9c : k === 'lamp' && !st.on ? 0x8a8a8a : thirsty ? 0xcdb877 : dirty && k !== 'kitchen' ? 0xdccfb6 : 0xffffff;
  if (k === 'plant') it.scale.y = thirsty ? 0.86 : 1;
  if (tintOnly) return; // second sprite of a two-part piece (tub front): no second badge
  const b = k === 'kitchen' ? { x: -60, y: -60, width: 120, height: 60 } : it.getLocalBounds();
  const g = new Container();
  g.label = 'state';
  const art = new Graphics();
  g.addChild(art);
  if (k === 'table' && dirty) {
    for (const dx of [-0.22, 0.02, 0.24]) {
      const cx = b.x + b.width * (0.5 + dx), cy = b.y + b.height * 0.16;
      art.ellipse(cx, cy, b.width * 0.08, b.width * 0.03).fill(0xfbf7ee).stroke({ color: 0xc9bca2, width: 2 });
      art.circle(cx + 4, cy, b.width * 0.018).fill({ color: 0x9c6b3e, alpha: 0.7 });
    }
  }
  if (k === 'kitchen' && dirty) {
    art.ellipse(-26, -6, 30, 10).fill(0x7d8790).ellipse(-26, -14, 30, 10).fill(0x9aa4ad);
    art.ellipse(20, -4, 24, 8).fill(0x6d5b4b).ellipse(16, -16, 20, 7).fill(0xb8c0c6);
    art.circle(30, -30, 4).fill({ color: 0xffffff, alpha: 0.5 }).circle(36, -42, 6).fill({ color: 0xffffff, alpha: 0.35 });
  }
  if ((k === 'tub' || k === 'bed') && dirty) {
    for (let i = 0; i < 6; i++) art.circle(b.x + b.width * (0.2 + (i * 0.137) % 0.6), b.y + b.height * (0.35 + ((i * 0.29) % 0.4)), 5 + (i % 3) * 2).fill({ color: 0x8a6a46, alpha: 0.28 });
  }
  if (k === 'shelf' && !st.on) {
    const x0 = b.x + b.width * 0.08, w = b.width * 0.84, y0 = b.y + b.height * 0.06, h = b.height * 0.8;
    art.roundRect(x0, y0, w / 2 - 2, h, 6).fill(0xa47a52).roundRect(x0 + w / 2 + 2, y0, w / 2 - 2, h, 6).fill(0xa47a52);
    art.circle(x0 + w / 2 - 10, y0 + h / 2, 4).fill(0xe8c66a).circle(x0 + w / 2 + 10, y0 + h / 2, 4).fill(0xe8c66a);
  }
  if (st.broken) {
    const t = new Text({ text: '⚠', style: { fontSize: 34, fill: 0xe0a030, fontWeight: '900' }, resolution: 2 });
    t.anchor.set(0.5, 1);
    t.scale.x = flipX;
    t.position.set(b.x + b.width / 2, b.y - 4);
    g.addChild(t);
  }
  it.addChild(g);
}
