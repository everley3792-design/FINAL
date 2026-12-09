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
import { LAND, OBSTACLES, persp, walkable, X, Y, GRASS_POLY, type Place } from '../world/space';
import { HOUSE, HOUSE_ANCHOR, HOUSE_K, HOUSES, themed, type HomeState, type RoomTheme } from '../world/houses';

export type Anim = (t: number, night: number) => void;
export interface SceneItem extends Container { anim?: Anim }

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

const ROOM_BG = `<svg viewBox="0 520 1000 1260">
<defs>
 <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E9D6"/><stop offset="1" stop-color="#EEDCC3"/></linearGradient>
 <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D9B48C"/><stop offset="1" stop-color="#C79C72"/></linearGradient>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BFE0E6"/><stop offset="1" stop-color="#EAF1DC"/></linearGradient>
 <pattern id="dots" width="44" height="44" patternUnits="userSpaceOnUse"><circle cx="11" cy="11" r="3.2" fill="#E7CDB0"/><circle cx="33" cy="33" r="3.2" fill="#E9D3B9"/></pattern>
</defs>
<!-- side walls -->
<path d="M60 520H200V1130L95 1730H60Z" fill="#E6D2B6"/>
<path d="M940 520H800V1130L905 1730H940Z" fill="#E2CDAF"/>
<!-- back wall + wallpaper -->
<rect x="200" y="520" width="600" height="610" fill="url(#wall)"/>
<rect x="200" y="520" width="600" height="610" fill="url(#dots)" opacity=".55"/>
<rect x="200" y="960" width="600" height="170" fill="#D9BE9A"/>
<rect x="200" y="956" width="600" height="10" rx="4" fill="#C9A882"/>
<path d="M200 1126H800" stroke="#B48E69" stroke-width="6"/>
<!-- floor planks -->
<path d="M200 1130H800L905 1730H95Z" fill="url(#floor)"/>
${Array.from({ length: 9 }, (_, i) => { const t = (i + 1) / 10, y = 1130 + 600 * (t * t * 0.6 + t * 0.4), f = (y - 1130) / 600; return `<path d="M${(200 - 105 * f).toFixed(0)} ${y.toFixed(0)}H${(800 + 105 * f).toFixed(0)}" stroke="#B88B62" stroke-width="2.4" opacity=".45"/>`; }).join('')}
${Array.from({ length: 7 }, (_, i) => { const x0 = 200 + (i + 1) * 75, x1 = 95 + (i + 1) * 101.25; return `<path d="M${x0} 1130L${x1} 1730" stroke="#B88B62" stroke-width="2" opacity=".28"/>`; }).join('')}
<path d="M200 1130H800L815 1215H185Z" fill="#8A6648" opacity=".10"/>
<!-- door (back-left) -->
<rect x="222" y="900" width="92" height="230" rx="10" fill="#9C7552"/>
<rect x="232" y="912" width="72" height="210" rx="7" fill="#B98D60"/>
<rect x="244" y="930" width="48" height="70" rx="6" fill="#D9AE78" opacity=".7"/>
<circle cx="292" cy="1030" r="5" fill="#F2D287"/>
<rect x="216" y="1120" width="104" height="10" rx="3" fill="#7A5A3F"/>
<!-- window (centre) -->
<rect x="410" y="640" width="190" height="200" rx="14" fill="#9C7552"/>
<rect x="422" y="652" width="166" height="176" rx="9" fill="url(#sky)"/>
<path d="M505 652V828M422 740H588" stroke="#9C7552" stroke-width="7"/>
<path d="M432 662L480 662L432 720Z" fill="#FFFFFF" opacity=".45"/>
<path d="M398 628Q430 760 410 860L380 860Q400 740 372 628Z" fill="#E7A9A0"/>
<path d="M612 628Q580 760 600 860L630 860Q610 740 638 628Z" fill="#E7A9A0"/>
<rect x="366" y="618" width="278" height="12" rx="6" fill="#8A6648"/>
<rect x="404" y="842" width="202" height="14" rx="5" fill="#C99A6C"/>
<!-- picture frame -->
<rect x="660" y="660" width="92" height="74" rx="6" fill="#C49A6C"/><rect x="668" y="668" width="76" height="58" rx="3" fill="#CFE3C4"/>
<path d="M668 716L694 690L712 708L726 694L744 716V726H668Z" fill="#8FB88A"/><circle cx="730" cy="682" r="6" fill="#F7DB98"/>
<!-- kitchen counter (back-right) -->
<rect x="640" y="960" width="160" height="170" fill="#E9DCC6"/>
<rect x="630" y="946" width="176" height="20" rx="6" fill="#C49A6C"/>
<rect x="652" y="986" width="62" height="120" rx="6" fill="#DCCBB0"/><rect x="726" y="986" width="62" height="120" rx="6" fill="#DCCBB0"/>
<circle cx="704" cy="1046" r="4" fill="#9C7552"/><circle cx="736" cy="1046" r="4" fill="#9C7552"/>
<rect x="660" y="930" width="58" height="16" rx="5" fill="#5E6A72"/>
<path d="M738 946C738 916 788 916 788 946Z" fill="#E88A74"/><path d="M786 928Q800 922 802 934" stroke="#E88A74" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="650" y="820" width="140" height="10" rx="4" fill="#B98D60"/>
<circle cx="672" cy="808" r="12" fill="#F2B9B9"/><rect x="700" y="794" width="20" height="26" rx="4" fill="#B9CFDF"/><rect x="730" y="800" width="26" height="20" rx="4" fill="#F7DB98"/>
<!-- rug (flat) -->
<ellipse cx="505" cy="1460" rx="250" ry="92" fill="#E7B9A8"/>
<ellipse cx="505" cy="1460" rx="222" ry="78" fill="none" stroke="#FFF4E6" stroke-width="6" stroke-dasharray="14 12" opacity=".8"/>
<ellipse cx="505" cy="1460" rx="150" ry="50" fill="#F2CFC0"/>
</svg>`;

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
<ellipse cx="84" cy="44" rx="20" ry="7" fill="#FFFFFF"/><ellipse cx="84" cy="42" rx="13" ry="4" fill="#F2B9B9"/>
<path d="M126 44C126 30 156 30 156 44Z" fill="#F7DB98"/><rect x="124" y="42" width="34" height="6" rx="3" fill="#E5C27A"/>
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

export interface Interior { bg: Container; items: SceneItem[]; lampGlow: Sprite; windowGlow: Sprite; nightGlass: Graphics }

export async function buildInterior(px: number, theme?: RoomTheme): Promise<Interior> {
  const bg = new Container();
  const items: SceneItem[] = [];
  const room = (svg: string) => (theme ? themed(svg, theme) : svg);
  const bgR = await rasterSvg(room(ROOM_BG), Math.min(3, px));
  if (bgR) {
    const s = new Sprite(bgR.tex);
    s.scale.set(1 / bgR.scale);
    s.position.set(bgR.x, bgR.y);
    bg.addChild(s);
  }
  const at = async (svg: string, x: number, y: number, w: number, z?: number) => {
    const it = await svgObject(room(svg), x, y, w, px, {});
    if (z !== undefined) it.zIndex = z;
    items.push(it);
    return it;
  };
  await Promise.all([
    at(BED, 470, 1205, 370, 1190),
    at(TABLE, 505, 1440, 250),
    at(TUB_BACK, 770, 1600, 290, 1590),
    at(TUB_FRONT, 770, 1600, 290, 1640),
    at(SHELF, 165, 1425, 120),
    at(LAMP, 140, 1690, 80),
    at(PLANT, 860, 1330, 90),
    at(CUSHION, 690, 1362, 190, -100000 + 1362),
  ]);
  OBSTACLES.push(
    { x: 505, y: 1430, rx: 95, ry: 26, place: 'home' },
    { x: 165, y: 1418, rx: 52, ry: 14, place: 'home' },
    { x: 860, y: 1324, rx: 34, ry: 12, place: 'home' },
    { x: 140, y: 1686, rx: 22, ry: 8, place: 'home' },
  );
  const lampGlow = new Sprite(glowTex());
  lampGlow.anchor.set(0.5);
  lampGlow.tint = 0xffd890;
  lampGlow.blendMode = 'add';
  lampGlow.scale.set(2.6);
  lampGlow.position.set(150, 1505);
  bg.addChild(lampGlow);
  const windowGlow = new Sprite(glowTex());
  windowGlow.anchor.set(0.5);
  windowGlow.tint = 0xfff4d8;
  windowGlow.blendMode = 'add';
  windowGlow.scale.set(7, 5);
  windowGlow.position.set(505, 760);
  bg.addChild(windowGlow);
  // the window glass goes deep blue at night (with a few stars)
  const nightGlass = new Graphics().roundRect(422, 652, 166, 176, 9).fill(0x26345a);
  for (const [sx, sy] of [[446, 680], [540, 700], [470, 790], [565, 770], [520, 672]]) nightGlass.circle(sx, sy, 2.2).fill({ color: 0xfff4d0, alpha: 0.9 });
  nightGlass.moveTo(505, 652).lineTo(505, 828).moveTo(422, 740).lineTo(588, 740).stroke({ color: 0x9c7552, width: 7 });
  nightGlass.alpha = 0;
  bg.addChildAt(nightGlass, 1);
  return { bg, items, lampGlow, windowGlow, nightGlass };
}

export { walkable };
export type { Place };
