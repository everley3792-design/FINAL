/**
 * Festival dressing (P9): bunting and paper lanterns across the plaza, one
 * centerpiece per festival, and fireworks in the night sky. Everything is
 * drawn once when a festival starts; per frame only lantern glow and the
 * pooled firework sparks change (and nothing at all on ordinary days).
 */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { FestDef } from '../econ/festivals';
import { X, Y } from '../world/space';
import { glowTex } from './textures';

/** `parts` go straight into a depth-sorted world (back: behind everyone, front: before the plaza's front row). */
export interface FestDeco { parts: Container[]; glow: Container[] }

/** a soft additive light (nothing by day, a warm pool at night) */
function halo(x: number, y: number, r: number, color: number) {
  const s = new Sprite(glowTex());
  s.anchor.set(0.5);
  s.position.set(x, y);
  s.width = s.height = r * 2;
  s.tint = color;
  s.blendMode = 'add';
  s.alpha = 0;
  return s;
}

const lighten = (c: number, k: number) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  const f = (v: number) => Math.round(v + (255 - v) * k);
  return (f(r) << 16) | (f(g) << 8) | f(b);
};

/** a string of triangle flags hanging between two posts */
function bunting(x0: number, x1: number, y: number, sag: number, colors: number[]) {
  const g = new Graphics();
  const pts: [number, number][] = [];
  const n = 18;
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, y + Math.sin(Math.PI * t) * sag]); }
  g.moveTo(pts[0][0], pts[0][1]);
  for (const [x, yy] of pts.slice(1)) g.lineTo(x, yy);
  g.stroke({ width: 3, color: 0x5a4a3a, alpha: 0.7 });
  for (let i = 0; i < n; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    g.poly([ax + 3, ay, bx - 3, by, mx, my + 34]).fill(colors[i % colors.length]);
  }
  return g;
}

function post(x: number, y: number, h: number) {
  return new Graphics().roundRect(x - 6, y - h, 12, h, 4).fill(0x6b4f38).circle(x, y - h, 9).fill(0x8a6a4c);
}

/** a round paper lantern; its glow is returned to animate at night */
function lantern(c: Container, x: number, y: number, r: number, color: number, glow: Container[]) {
  const h = halo(x, y, r * 3.4, lighten(color, 0.35));
  const core = halo(x, y + r * 0.1, r * 1.3, 0xfff2c8);
  glow.push(h);
  c.addChild(h);
  c.addChild(new Graphics()
    .moveTo(x, y - r - 26).lineTo(x, y - r).stroke({ width: 2, color: 0x4a3a2a })
    .ellipse(x, y, r, r * 1.15).fill(color)
    .ellipse(x, y, r * 0.55, r * 1.12).stroke({ width: 2, color: lighten(color, 0.35), alpha: 0.8 })
    .rect(x - r * 0.45, y - r * 1.2, r * 0.9, 6).fill(0x3a2e24)
    .rect(x - r * 0.45, y + r * 1.1, r * 0.9, 6).fill(0x3a2e24));
  glow.push(core);
  c.addChild(core);
}

function pumpkin(c: Container, x: number, y: number, s: number, glow: Container[]) {
  const h = halo(x, y - 20 * s, 80 * s, 0xffa040);
  glow.push(h);
  c.addChild(h, new Graphics()
    .ellipse(x - 14 * s, y - 22 * s, 20 * s, 22 * s).fill(0xe0782a)
    .ellipse(x + 14 * s, y - 22 * s, 20 * s, 22 * s).fill(0xe0782a)
    .ellipse(x, y - 24 * s, 22 * s, 25 * s).fill(0xef8a34)
    .rect(x - 3 * s, y - 52 * s, 6 * s, 10 * s).fill(0x4d6b2f)
    .poly([x - 14 * s, y - 30 * s, x - 6 * s, y - 30 * s, x - 10 * s, y - 38 * s]).fill(0x3a2410)
    .poly([x + 6 * s, y - 30 * s, x + 14 * s, y - 30 * s, x + 10 * s, y - 38 * s]).fill(0x3a2410)
    .poly([x - 12 * s, y - 16 * s, x + 12 * s, y - 16 * s, x + 6 * s, y - 10 * s, x, y - 14 * s, x - 6 * s, y - 10 * s]).fill(0x3a2410));
}

function tree(c: Container, x: number, y: number, glow: Container[], colors: number[]) {
  const t = new Graphics().rect(x - 12, y - 40, 24, 40).fill(0x6b4a30);
  for (let i = 0; i < 4; i++) {
    const w = 150 - i * 32, top = y - 40 - i * 70;
    t.poly([x - w, top, x + w, top, x, top - 130]).fill(i % 2 ? 0x2f7a4c : 0x3a8a58);
  }
  t.star(x, y - 40 - 4 * 70 - 50, 5, 26, 11).fill(0xf6d25a);
  c.addChild(t);
  for (let i = 0; i < 26; i++) {
    const row = i % 4, k = ((i * 37) % 11) / 10 - 0.5;
    const w = 140 - row * 32, top = y - 40 - row * 70;
    const px = x + k * w * 1.4, py = top - 20 - ((i * 13) % 50);
    c.addChild(new Graphics().circle(px, py, 6).fill(lighten(colors[i % colors.length], 0.2)));
    const dot = halo(px, py, 22, colors[i % colors.length]);
    glow.push(dot);
    c.addChild(dot);
  }
}

function moonLantern(c: Container, x: number, y: number, glow: Container[]) {
  const h = halo(x, y, 230, 0xffe8a0);
  glow.push(h);
  c.addChild(h, new Graphics()
    .moveTo(x, y - 200).lineTo(x, y - 90).stroke({ width: 3, color: 0x4a3a2a })
    .circle(x, y, 90).fill(0xf7d77a)
    .circle(x - 26, y - 18, 16).fill({ color: 0xe6c160 })
    .circle(x + 30, y + 22, 11).fill({ color: 0xe6c160 })
    .circle(x + 8, y - 40, 8).fill({ color: 0xe6c160 }));
}

function stall(c: Container, x: number, y: number, color: number) {
  c.addChild(new Graphics()
    .rect(x - 90, y - 110, 8, 110).fill(0x6b4f38).rect(x + 82, y - 110, 8, 110).fill(0x6b4f38)
    .roundRect(x - 100, y - 60, 200, 50, 6).fill(0xb98b5e)
    .poly([x - 110, y - 110, x + 110, y - 110, x + 96, y - 150, x - 96, y - 150]).fill(color)
    .rect(x - 110, y - 112, 220, 12).fill(lighten(color, 0.4)));
}

/** Build the plaza dressing for one festival (plaza world coordinates). */
export function buildFestDeco(f: FestDef): FestDeco {
  const glow: Container[] = [];
  const back = new Container(), front = new Container();
  back.zIndex = Y(0.64);
  front.zIndex = Y(1.0);
  const top = Y(0.6);
  // two strings of bunting from post to post
  for (const [x0, x1, y, sag] of [[X(-0.34), X(0.5), top, 60], [X(0.5), X(1.34), top + 10, 70]] as const) {
    back.addChild(post(x0, y + 240, 280), post(x1, y + 240, 280));
    back.addChild(bunting(x0, x1, y - 30, sag, f.colors));
    for (let i = 1; i <= 3; i++) lantern(back, x0 + ((x1 - x0) * i) / 4, y - 30 + Math.sin((Math.PI * i) / 4) * sag + 60, 22, f.colors[i % f.colors.length] === 0x2e2a33 ? 0xe88a2e : f.colors[0], glow);
  }
  switch (f.id) {
    case 'newyear':
      for (let i = 0; i < 5; i++) lantern(back, X(0.1) + i * X(0.2), top + 150, 30, 0xd94f45, glow);
      break;
    case 'spring':
      for (let i = 0; i < 14; i++) back.addChild(new Graphics().circle(X(-0.3) + ((i * 131) % 1600), top + 40 + ((i * 53) % 90), 16 + (i % 3) * 6).fill({ color: i % 2 ? 0xf7c3d3 : 0xfbe0e9, alpha: 0.9 }));
      break;
    case 'summer':
      stall(back, X(-0.12), Y(0.7), 0x4f8fd9);
      stall(back, X(1.12), Y(0.7), 0xe8584d);
      break;
    case 'moon':
      moonLantern(back, X(1.15), top + 150, glow);
      break;
    case 'harvest':
      for (let i = 0; i < 6; i++) pumpkin(front, X(-0.25) + i * X(0.3), Y(1.06) + (i % 2) * 20, 1 + (i % 3) * 0.2, glow);
      break;
    case 'winter':
      tree(back, X(1.2), Y(0.7), glow, f.colors);
      break;
  }
  return { parts: [back, front], glow };
}

/** Night glow for lanterns / pumpkins / tree lights (0 by day, 1 at night). */
export function glowFestDeco(d: FestDeco, dusk: number, t: number) {
  if (dusk <= 0.02) { if (d.glow[0]?.alpha) for (const g of d.glow) g.alpha = 0; return; }
  d.glow.forEach((g, i) => { g.alpha = dusk * 0.75 * (0.82 + Math.sin(t * 2.3 + i * 1.7) * 0.12 + Math.sin(t * 7.1 + i) * 0.06); });
}

interface Spark { s: Sprite; vx: number; vy: number; life: number; max: number; drag: number; crackle: boolean }
interface Shell { s: Sprite; vy: number; top: number; color: number; trail: number; big: boolean }
interface Flash { s: Sprite; life: number }

/**
 * Pooled fireworks in screen space: a shell climbs with a little ember trail,
 * bursts with a soft flash into one or two rings of sparks that droop, slow
 * and crackle out. All additive, all from one pool — nothing is created per
 * frame once the pool has warmed up.
 */
export class Fireworks {
  root = new Container();
  private live: Spark[] = [];
  private shells: Shell[] = [];
  private flashes: Flash[] = [];
  private pool: Sprite[] = [];
  private glowPool: Sprite[] = [];
  private next = 0.4;
  onBurst?: (x: number) => void;
  constructor(private tex: Texture, private colors: number[] = [0xffd36e, 0xff8aa8, 0x8fd3ff, 0xb6f08a, 0xffffff]) {}

  setColors(c: number[]) { this.colors = c.length ? c.filter((x) => x !== 0x2e2a33) : this.colors; }

  private sprite(): Sprite {
    const s = this.pool.pop() ?? this.root.addChild(new Sprite(this.tex));
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.visible = true;
    s.alpha = 1;
    return s;
  }

  private spark(x: number, y: number, vx: number, vy: number, tint: number, size: number, max: number, drag: number, crackle: boolean) {
    const s = this.sprite();
    s.position.set(x, y);
    s.tint = tint;
    s.scale.set(size);
    this.live.push({ s, vx, vy, life: max, max, drag, crackle });
  }

  /** `amount` 0…1 from the quality budget; off = let what is in the air finish. */
  update(dt: number, W: number, H: number, on: boolean, amount: number) {
    if (on && amount > 0) {
      this.next -= dt;
      if (this.next <= 0) { this.launch(W, H); this.next = (0.6 + Math.random() * 1.4) / (0.6 + amount * 0.4); }
    }
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.s.y += sh.vy * dt;
      sh.vy *= 1 - dt * 0.6;
      sh.trail -= dt;
      if (sh.trail <= 0) { sh.trail = 0.035; this.spark(sh.s.x + (Math.random() - 0.5) * 2, sh.s.y + 4, (Math.random() - 0.5) * 14, 20 + Math.random() * 20, 0xffd9a0, 0.5, 0.45, 2.5, false); }
      if (sh.s.y <= sh.top || sh.vy > -60) {
        this.burst(sh.s.x, sh.s.y, sh.color, sh.big, amount);
        sh.s.visible = false;
        this.pool.push(sh.s);
        this.shells.splice(i, 1);
      }
    }
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.life -= dt;
      f.s.alpha = Math.max(0, f.life / 0.35) * 0.55;
      if (f.life <= 0) { f.s.visible = false; this.glowPool.push(f.s); this.flashes.splice(i, 1); }
    }
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.life -= dt;
      p.vy += 55 * dt;
      const k = 1 - Math.min(0.9, dt * p.drag);
      p.vx *= k;
      p.vy *= k;
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      const f = Math.max(0, p.life / p.max);
      p.s.alpha = p.crackle && f < 0.35 ? (Math.random() < 0.45 ? f * 2.4 : 0.05) : Math.min(1, f * 1.6);
      if (p.life <= 0) { p.s.visible = false; this.pool.push(p.s); this.live.splice(i, 1); }
    }
  }

  get active() { return this.live.length + this.shells.length; }

  private launch(W: number, H: number) {
    const s = this.sprite();
    s.position.set(W * (0.15 + Math.random() * 0.7), H * 0.62);
    s.tint = 0xfff0d0;
    s.scale.set(0.8);
    this.shells.push({ s, vy: -(H * 0.55 + Math.random() * H * 0.15), top: H * (0.12 + Math.random() * 0.16), color: this.colors[Math.floor(Math.random() * this.colors.length)], trail: 0, big: Math.random() < 0.35 });
  }

  private burst(cx: number, cy: number, color: number, big: boolean, amount: number) {
    this.onBurst?.(cx);
    const g = this.glowPool.pop() ?? this.root.addChild(new Sprite(glowTex()));
    g.anchor.set(0.5);
    g.blendMode = 'add';
    g.visible = true;
    g.position.set(cx, cy);
    g.tint = color;
    g.width = g.height = big ? 320 : 220;
    this.flashes.push({ s: g, life: 0.35 });
    const n = Math.round((big ? 40 : 26) * (0.45 + amount * 0.55));
    const speed = (big ? 150 : 115) + Math.random() * 40;
    const second = this.colors[Math.floor(Math.random() * this.colors.length)];
    const crackle = Math.random() < 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.08;
      const v = speed * (0.88 + Math.random() * 0.12);
      this.spark(cx, cy, Math.cos(a) * v, Math.sin(a) * v, Math.random() < 0.15 ? 0xffffff : color, 0.9 + Math.random() * 0.4, 1.3 + Math.random() * 0.5, 1.1, crackle);
    }
    if (big) {
      const m = Math.round(n * 0.5);
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2 + 0.2;
        const v = speed * 0.5;
        this.spark(cx, cy, Math.cos(a) * v, Math.sin(a) * v, second, 0.8, 1.1 + Math.random() * 0.3, 1.2, false);
      }
    }
  }
}
