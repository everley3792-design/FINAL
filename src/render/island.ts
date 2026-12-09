/**
 * Placeholder 2.5D island diorama, drawn procedurally in a faceted low-poly
 * style (lit from the upper-left). Real art replaces these builders in P8;
 * the layer structure and depth sorting stay.
 */
import { Container, Graphics } from 'pixi.js';
import { hash01 } from '../core/clock';

export const ISLAND = { rx: 330, ry: 150, cliff: 46 };

const shade = (c: number, k: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};

/** Ellipse as a polygon with n facets, slightly jittered for a hand-cut look. */
function ring(rx: number, ry: number, n: number, seed: number, jitter = 0.04) {
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const j = 1 + (hash01(seed * 131 + i) - 0.5) * 2 * jitter;
    pts.push(Math.cos(a) * rx * j, Math.sin(a) * ry * j);
  }
  return pts;
}

export function buildIsland(): Container {
  const root = new Container();
  const { rx, ry, cliff } = ISLAND;
  const n = 28;
  const top = ring(rx, ry, n, 7);

  // Shadow on the water
  const shadow = new Graphics().ellipse(14, cliff + 18, rx * 1.04, ry * 1.02).fill({ color: 0x1d4a5c, alpha: 0.18 });
  root.addChild(shadow);

  // Sand shelf
  const sand = new Graphics().poly(ring(rx * 1.07, ry * 1.1, n, 3, 0.03).map((v, i) => (i % 2 ? v + cliff * 0.75 : v))).fill(0xf0dcaa);
  root.addChild(sand);

  // Cliff faces: one quad per front-facing edge, shaded by facing direction.
  const cliffG = new Graphics();
  for (let i = 0; i < n; i++) {
    const x0 = top[i * 2], y0 = top[i * 2 + 1];
    const x1 = top[((i + 1) % n) * 2], y1 = top[((i + 1) % n) * 2 + 1];
    if (y0 < -ry * 0.15 && y1 < -ry * 0.15) continue; // back edges hidden
    const nx = (x0 + x1) / 2 / rx;
    const k = 0.78 + 0.16 * -nx; // left faces brighter
    cliffG.poly([x0, y0, x1, y1, x1, y1 + cliff, x0, y0 + cliff]).fill(shade(0xc9a27a, k));
    // grass lip
    cliffG.poly([x0, y0, x1, y1, x1, y1 + 9, x0, y0 + 9]).fill(shade(0x7fb069, k * 0.95));
  }
  root.addChild(cliffG);

  // Top surface: faceted triangles fanning from slightly off-centre for lighting.
  const surf = new Graphics();
  const cx = -rx * 0.08, cy = -ry * 0.1;
  for (let i = 0; i < n; i++) {
    const x0 = top[i * 2], y0 = top[i * 2 + 1];
    const x1 = top[((i + 1) % n) * 2], y1 = top[((i + 1) % n) * 2 + 1];
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const k = 1.0 + 0.07 * (-mx / rx) + 0.05 * (-my / ry) + (hash01(i * 17) - 0.5) * 0.04;
    surf.poly([cx, cy, x0, y0, x1, y1]).fill(shade(0x9ccc78, k));
  }
  root.addChild(surf);

  // Path stones
  const path = new Graphics();
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    path.ellipse(-40 + t * 120, -50 + t * 150, 13 - t * 2, 7 - t).fill({ color: 0xe9dfc8, alpha: 0.95 });
  }
  root.addChild(path);

  return root;
}

export function buildTree(kind: 'pine' | 'round', s = 1, seed = 1): Container {
  const c = new Container();
  const g = new Graphics();
  g.ellipse(0, 0, 26 * s, 9 * s).fill({ color: 0x2f5a3a, alpha: 0.22 });
  g.rect(-4 * s, -26 * s, 8 * s, 26 * s).fill(0x8a6446);
  g.rect(0, -26 * s, 4 * s, 26 * s).fill(0x6f4f37);
  c.addChild(g);
  const crown = new Graphics();
  if (kind === 'pine') {
    for (let k = 0; k < 3; k++) {
      const w = (34 - k * 8) * s, y = (-22 - k * 26) * s, h = 44 * s;
      crown.poly([0, y - h, -w, y, 0, y + 6 * s]).fill(0x6fae6a);
      crown.poly([0, y - h, w, y, 0, y + 6 * s]).fill(0x4f8c55);
    }
  } else {
    const r = (30 + hash01(seed) * 8) * s, y = -62 * s;
    const facets = 9;
    for (let i = 0; i < facets; i++) {
      const a0 = (i / facets) * Math.PI * 2, a1 = ((i + 1) / facets) * Math.PI * 2;
      const lit = 0.82 + 0.3 * Math.max(0, -Math.cos((a0 + a1) / 2 + 0.6));
      crown.poly([0, y, Math.cos(a0) * r, y + Math.sin(a0) * r * 0.92, Math.cos(a1) * r, y + Math.sin(a1) * r * 0.92]).fill(shade(0x78b46a, lit));
    }
  }
  c.addChild(crown);
  (c as any).crown = crown;
  return c;
}

export function buildHouse(s = 1): Container {
  const c = new Container();
  const g = new Graphics();
  const W = 92 * s, D = 44 * s, H = 58 * s, R = 46 * s;
  g.ellipse(6 * s, 4 * s, W * 0.75, 16 * s).fill({ color: 0x2f4a3a, alpha: 0.2 });
  // front wall
  g.rect(-W / 2, -H, W, H).fill(0xf2e2c4);
  // side wall
  g.poly([W / 2, -H, W / 2 + D * 0.6, -H - D * 0.4, W / 2 + D * 0.6, -D * 0.4, W / 2, 0]).fill(0xd9c3a0);
  // roof front + side
  g.poly([-W / 2 - 8 * s, -H, 0, -H - R, W / 2 + 8 * s, -H]).fill(0xe3826a);
  g.poly([0, -H - R, W / 2 + 8 * s, -H, W / 2 + 8 * s + D * 0.6, -H - D * 0.4, D * 0.6, -H - R - D * 0.4]).fill(0xc26a57);
  // chimney
  g.rect(18 * s, -H - R + 4 * s, 12 * s, 26 * s).fill(0x9b7a63);
  // door + windows (warm light added by the renderer at night)
  g.roundRect(-12 * s, -36 * s, 24 * s, 36 * s, 6 * s).fill(0x8a5e43);
  g.roundRect(-38 * s, -42 * s, 18 * s, 16 * s, 3 * s).fill(0xa8d4e6);
  g.roundRect(20 * s, -42 * s, 18 * s, 16 * s, 3 * s).fill(0xa8d4e6);
  c.addChild(g);
  const windows = new Graphics();
  windows.roundRect(-38 * s, -42 * s, 18 * s, 16 * s, 3 * s).fill(0xffd98a);
  windows.roundRect(20 * s, -42 * s, 18 * s, 16 * s, 3 * s).fill(0xffd98a);
  windows.alpha = 0;
  c.addChild(windows);
  (c as any).windows = windows;
  return c;
}
