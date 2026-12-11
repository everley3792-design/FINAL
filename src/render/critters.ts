/**
 * Ambient life (P10): butterflies over the grass by day, fireflies at night,
 * leaves (autumn) or petals (spring) drifting down, and now and then a flock
 * of birds crossing the sky. Purely decorative — the sim never sees them.
 *
 * Butterflies and fireflies live in the place's world coordinates (so they
 * stay put when the camera pans) and are drawn in a screen-space layer above
 * the night tint, which lets fireflies actually glow. Leaves and birds are
 * screen-space weather. One pool, sized by the quality budget; nothing is
 * allocated per frame after the first spawn, and everything is off in saver
 * mode or with reduced motion.
 */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Season, Weather } from '../core/clock';
import type { Place } from '../world/locations';
import { birdTex, glowTex, leafTex, petalTex, wingTex } from './textures';
import { Y } from '../world/space';

type Kind = 'butterfly' | 'firefly' | 'leaf' | 'petal' | 'bird';
interface Bug { s: Sprite; glow?: Sprite; kind: Kind; x: number; y: number; vx: number; vy: number; ph: number; k: number }

export interface CritterEnv {
  place: Place; outdoor: boolean; hour: number; season: Season; weather: Weather;
  /** 0 by day … 1 at night */
  dusk: number;
  /** 0…1 from the quality budget (0 = off) */
  amount: number;
  W: number; H: number;
  /** world → screen, and screen pixels per world unit */
  proj: (x: number, y: number) => { x: number; y: number };
  unproj: (x: number, y: number) => { x: number; y: number };
  px: number;
}

const BUTTERFLY = [0xf6d36b, 0xf3a6c8, 0xa9d4f5, 0xffffff, 0xf2a65a];
const LEAF = [0xd9822b, 0xe0a23a, 0xb5532d, 0xc9a13b];

/** How many of each kind a scene has at full budget. Pure (tests read it). */
export function crittersFor(e: Pick<CritterEnv, 'place' | 'outdoor' | 'hour' | 'season' | 'weather'>): Record<Kind, number> {
  const n: Record<Kind, number> = { butterfly: 0, firefly: 0, leaf: 0, petal: 0, bird: 0 };
  if (!e.outdoor) return n;
  const wet = e.weather === 'rain' || e.weather === 'storm' || e.weather === 'snow';
  const day = e.hour >= 7 && e.hour < 18.5, night = e.hour >= 20 || e.hour < 4;
  const green = e.place === 'out' || e.place === 'forest' || e.place === 'plaza';
  if (!wet && day && green && e.season !== 'winter') n.butterfly = e.place === 'plaza' ? 2 : e.season === 'autumn' ? 2 : 5;
  if (!wet && night && (e.place === 'out' || e.place === 'forest') && (e.season === 'summer' || e.season === 'spring')) n.firefly = e.place === 'forest' ? 18 : 12;
  if (e.weather !== 'rain' && e.weather !== 'storm') {
    if (e.season === 'autumn' && (green || e.place === 'street')) n.leaf = e.weather === 'wind' ? 22 : 12;
    if (e.season === 'spring' && (e.place === 'out' || e.place === 'plaza')) n.petal = e.weather === 'wind' ? 22 : 12;
  }
  if (!wet && day && e.place !== 'forest') n.bird = 1;
  return n;
}

export class Critters {
  root = new Container();
  private bugs: Bug[] = [];
  private pool = new Map<Texture, Sprite[]>();
  private key = '';
  private birdAt = 6;
  private recheck = 0;
  private lastPlace: Place | null = null;
  private want: Record<Kind, number> = { butterfly: 0, firefly: 0, leaf: 0, petal: 0, bird: 0 };
  private t = 0;

  private sprite(tex: Texture): Sprite {
    const s = this.pool.get(tex)?.pop() ?? this.root.addChild(new Sprite(tex));
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 1;
    s.rotation = 0;
    s.blendMode = 'normal';
    return s;
  }

  private free(b: Bug) {
    for (const s of [b.s, b.glow]) if (s) { s.visible = false; const l = this.pool.get(s.texture) ?? []; l.push(s); this.pool.set(s.texture, l); }
  }

  get count() { return this.bugs.length; }
  kinds() { const r: Partial<Record<Kind, number>> = {}; for (const b of this.bugs) r[b.kind] = (r[b.kind] ?? 0) + 1; return r; }

  clear() { for (const b of this.bugs) this.free(b); this.bugs = []; this.key = ''; this.recheck = 0; }

  update(dt: number, e: CritterEnv) {
    this.t += dt;
    this.root.visible = e.amount > 0 && e.outdoor;
    if (!this.root.visible) { if (this.bugs.length) this.clear(); return; }
    // what the scene calls for changes slowly: look twice a second, not every frame
    this.recheck -= dt;
    if (this.recheck <= 0 || e.place !== this.lastPlace) {
      this.recheck = 0.5;
      this.lastPlace = e.place;
      this.want = crittersFor(e);
      const key = `${e.place}|${Object.values(this.want).join(',')}|${e.amount.toFixed(2)}`;
      if (key !== this.key) this.respawn(this.want, e, key);
    }
    // a flock of birds now and then
    if (this.want.bird) {
      this.birdAt -= dt;
      if (this.birdAt <= 0) { this.flock(e); this.birdAt = 18 + Math.random() * 30; }
    }
    const view0 = e.unproj(-40, -40), view1 = e.unproj(e.W + 40, e.H + 40);
    const ground = e.unproj(0, e.H * 0.42).y;
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const b = this.bugs[i];
      b.ph += dt;
      switch (b.kind) {
        case 'butterfly': {
          // wander: a slowly turning heading, bobbing flight, wings flapping
          const turn = Math.sin(b.ph * 0.7 + b.k * 10) * 1.4 + Math.sin(b.ph * 1.9 + b.k * 3) * 0.6;
          const sp = 70 + b.k * 40;
          b.vx += (Math.cos(turn) * sp - b.vx) * dt * 1.5;
          b.vy += (Math.sin(turn * 1.3) * sp * 0.5 - b.vy) * dt * 1.5;
          b.x += b.vx * dt;
          b.y += b.vy * dt + Math.sin(b.ph * 6 + b.k) * 30 * dt;
          if (b.x < view0.x || b.x > view1.x || b.y < ground || b.y > view1.y) this.place(b, e, true);
          const p = e.proj(b.x, b.y - 120);
          b.s.position.set(p.x, p.y);
          const flap = Math.abs(Math.sin(b.ph * (14 + b.k * 6)));
          const sc = Math.max(0.45, e.px * 1.6);
          b.s.scale.set(sc * (0.25 + 0.75 * flap) * (b.vx < 0 ? -1 : 1), sc);
          b.s.alpha = 1 - e.dusk * 0.5;
          break;
        }
        case 'firefly': {
          b.x += Math.sin(b.ph * 0.5 + b.k * 7) * 22 * dt;
          b.y += Math.cos(b.ph * 0.37 + b.k * 5) * 16 * dt;
          if (b.x < view0.x || b.x > view1.x || b.y < ground || b.y > view1.y) this.place(b, e, false);
          const p = e.proj(b.x, b.y - 80);
          const on = Math.max(0, Math.sin(b.ph * (1.2 + b.k) + b.k * 20)) ** 2 * e.dusk;
          b.s.position.set(p.x, p.y);
          b.glow!.position.set(p.x, p.y);
          b.s.alpha = on;
          b.glow!.alpha = on * 0.55;
          break;
        }
        case 'leaf': case 'petal': {
          b.y += b.vy * dt;
          b.x += (b.vx + Math.sin(b.ph * 1.3 + b.k * 9) * 30) * dt;
          b.s.rotation += (b.k - 0.5) * 3 * dt;
          b.s.scale.y = Math.cos(b.ph * 2.2 + b.k * 4) * (b.kind === 'leaf' ? 1 : 0.9);
          if (b.y > e.H + 20 || b.x < -30 || b.x > e.W + 30) { b.y = -10 - Math.random() * 40; b.x = Math.random() * e.W; }
          b.s.position.set(b.x, b.y);
          break;
        }
        case 'bird': {
          b.x += b.vx * dt;
          b.y += Math.sin(b.ph * 1.1 + b.k * 5) * 6 * dt;
          b.s.position.set(b.x, b.y);
          b.s.scale.y = 0.55 + 0.45 * Math.abs(Math.sin(b.ph * 7 + b.k * 3));
          if (b.x < -40 || b.x > e.W + 40) { this.free(b); this.bugs.splice(i, 1); }
          break;
        }
      }
    }
  }

  private respawn(want: Record<Kind, number>, e: CritterEnv, key: string) {
    for (const b of this.bugs) if (b.kind !== 'bird') this.free(b);
    this.bugs = this.bugs.filter((b) => b.kind === 'bird');
    this.key = key;
    const n = (k: Kind) => Math.round(want[k] * e.amount);
    for (let i = 0; i < n('butterfly'); i++) {
      const b: Bug = { s: this.sprite(wingTex()), kind: 'butterfly', x: 0, y: 0, vx: 0, vy: 0, ph: Math.random() * 10, k: Math.random() };
      b.s.tint = BUTTERFLY[i % BUTTERFLY.length];
      this.place(b, e, false);
      this.bugs.push(b);
    }
    for (let i = 0; i < n('firefly'); i++) {
      const glow = this.sprite(glowTex());
      glow.blendMode = 'add';
      glow.tint = 0xd8ff7a;
      glow.width = glow.height = 30;
      const s = this.sprite(glowTex());
      s.blendMode = 'add';
      s.tint = 0xf4ffb0;
      s.width = s.height = 7;
      const b: Bug = { s, glow, kind: 'firefly', x: 0, y: 0, vx: 0, vy: 0, ph: Math.random() * 10, k: Math.random() };
      this.place(b, e, false);
      this.bugs.push(b);
    }
    for (const kind of ['leaf', 'petal'] as const) for (let i = 0; i < n(kind); i++) {
      const s = this.sprite(kind === 'leaf' ? leafTex() : petalTex());
      s.tint = kind === 'leaf' ? LEAF[i % LEAF.length] : i % 3 ? 0xf7c3d3 : 0xfbe3ec;
      s.scale.set(kind === 'leaf' ? 1.1 : 1);
      s.rotation = Math.random() * 6;
      this.bugs.push({ s, kind, x: Math.random() * e.W, y: Math.random() * e.H, vx: 12 + Math.random() * 18, vy: 28 + Math.random() * 30, ph: Math.random() * 10, k: Math.random() });
    }
  }

  /** a spot inside the visible ground (or just off one side, to fly in) */
  private place(b: Bug, e: CritterEnv, edge: boolean) {
    const a = e.unproj(0, e.H * 0.5), z = e.unproj(e.W, e.H * 0.92);
    const fromLeft = Math.random() < 0.5;
    b.x = edge ? (fromLeft ? a.x - 20 : z.x + 20) : a.x + Math.random() * (z.x - a.x);
    b.y = Math.max(a.y, Y(0.6)) + Math.random() * Math.max(10, z.y - Math.max(a.y, Y(0.6)));
    b.vx = edge ? (fromLeft ? 60 : -60) : 0;
    b.vy = 0;
  }

  private flock(e: CritterEnv) {
    const n = 3 + Math.floor(Math.random() * 4), dir = Math.random() < 0.5 ? 1 : -1;
    const y0 = e.H * (0.06 + Math.random() * 0.14), v = (45 + Math.random() * 30) * dir;
    for (let i = 0; i < n; i++) {
      const s = this.sprite(birdTex());
      s.tint = e.dusk > 0.4 ? 0x2b2d3a : 0x4a4f5e;
      s.scale.x = 0.7 + Math.random() * 0.3;
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      this.bugs.push({ s, kind: 'bird', x: (dir > 0 ? -20 : e.W + 20) - dir * row * 22, y: y0 + row * 10 * side, vx: v, vy: 0, ph: Math.random() * 5, k: Math.random() });
    }
  }
}
