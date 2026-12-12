/**
 * Weather you can see on the ground (V5). Rain leaves puddles that fill up
 * while it pours and dry slowly after, with rings where the drops land;
 * snow settles into a white cover with drifts and melts away when it stops;
 * fog rolls past in soft bands; a storm lights the sky now and then.
 *
 * The ground layers live in each outdoor place's world coordinates, between
 * the ground art and the props (so trees and characters stand on the snow);
 * the mist and the lightning are screen-space, above the day/night tint.
 * Wetness and snow cover are one island-wide state that rises and falls with
 * the weather, so walking from the island to the plaza in the rain finds the
 * plaza just as wet. Nothing is allocated per frame.
 */
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { hash01, type Weather } from '../core/clock';
import { LOC, type LocId } from '../world/locations';
import { GRASS_POLY, type Place } from '../world/space';
import { flakeTex, mistTex, ringTex } from './textures';

type Pt = [number, number];
interface Ground { root: Container; puddles: Graphics; damp: Graphics; snow: Container; rings: Ring[]; spots: { x: number; y: number; rx: number }[]; box: { l: number; r: number; t: number; b: number } }
interface Ring { s: Sprite; t: number; life: number }

function inPoly(x: number, y: number, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** where weather can lie: the island's grass, or a town place's ground band */
function areaOf(place: Place): { poly: Pt[]; walk: { l: number; r: number; t: number; b: number } } {
  if (place === 'out') {
    const xs = GRASS_POLY.map((p) => p[0]), ys = GRASS_POLY.map((p) => p[1]);
    return { poly: GRASS_POLY, walk: { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) } };
  }
  const top = place === 'beach' ? 1425 : 1250;
  return { poly: [[-1000, top], [2900, top], [2900, 2900], [-1000, 2900]], walk: LOC.get(place as LocId)!.bounds };
}

function buildGround(place: Place): Ground {
  const { poly, walk } = areaOf(place);
  const seed = [...place].reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
  const r = (i: number) => hash01(seed * 977 + i * 7919);
  const root = new Container();
  root.label = 'weather';
  root.eventMode = 'none';

  // snow: a soft white cover, brighter drifts and blue-grey hollows, so the ground still reads under it
  const snow = new Container();
  const cover = new Graphics().poly(poly.flat()).fill({ color: 0xf2f6fa, alpha: 0.72 });
  const drifts = new Graphics();
  for (let i = 0; i < 70; i++) {
    const x = walk.l - 200 + r(i) * (walk.r - walk.l + 400), y = walk.t - 40 + r(i + 500) * (walk.b - walk.t + 260);
    if (!inPoly(x, y, poly)) continue;
    const rx = 40 + r(i + 900) * 140;
    drifts.ellipse(x, y, rx, rx * 0.22).fill({ color: i % 4 ? 0xffffff : 0xdbe4ee, alpha: i % 4 ? 0.75 : 0.55 });
  }
  snow.addChild(cover, drifts);
  snow.alpha = 0;
  snow.visible = false;

  // wet ground reads darker: light paving and sand most of all
  const light = place !== 'out' && place !== 'forest';
  const damp = new Graphics().poly(poly.flat()).fill({ color: light ? 0x5a4a3c : 0x1f3a33, alpha: light ? 0.2 : 0.14 });
  damp.alpha = 0;
  damp.visible = false;

  // puddles in the walkable ground, darker water with a pale sky glint
  const puddles = new Graphics();
  const spots: Ground['spots'] = [];
  for (let i = 0; spots.length < (place === 'out' ? 10 : 8) && i < 200; i++) {
    const x = walk.l + 60 + r(i + 1300) * (walk.r - walk.l - 120), y = walk.t + 60 + r(i + 1700) * (walk.b - walk.t - 100);
    if (!inPoly(x, y, poly) || spots.some((s) => Math.hypot(s.x - x, (s.y - y) * 2.5) < 260)) continue;
    const rx = 46 + r(i + 2100) * 80;
    spots.push({ x, y, rx });
    puddles.ellipse(x, y, rx, rx * 0.3).fill({ color: 0x6f8798, alpha: 0.38 });
    puddles.ellipse(x - rx * 0.18, y - rx * 0.06, rx * 0.55, rx * 0.12).fill({ color: 0xd4e3ec, alpha: 0.34 });
  }
  puddles.alpha = 0;
  puddles.visible = false;

  const rings: Ring[] = [];
  const tex = ringTex();
  for (let i = 0; i < 26; i++) {
    const s = new Sprite(tex);
    s.anchor.set(0.5);
    s.alpha = 0;
    s.visible = false;
    s.tint = 0xe6f0f6;
    rings.push({ s, t: r(i + 3000) * 0.8, life: 0.55 + r(i + 3100) * 0.35 });
    root.addChild(s);
  }
  root.addChildAt(damp, 0);
  root.addChildAt(snow, 1);
  root.addChildAt(puddles, 2);
  return { root, puddles, damp, snow, rings, spots, box: walk };
}

/**
 * How the ground follows the sky: puddles fill in about ten seconds of rain
 * and take a minute to dry; snow settles a little slower and melts slower
 * still; fog rolls in over six seconds and lifts over eight.
 */
export function weatherStep(l: { wet: number; cover: number; fog: number }, w: Weather, dt: number) {
  const rainy = w === 'rain' || w === 'storm';
  l.wet = rainy ? Math.min(1, l.wet + dt / 10) : Math.max(0, l.wet - dt / 60);
  l.cover = w === 'snow' ? Math.min(1, l.cover + dt / 14) : Math.max(0, l.cover - dt / 90);
  l.fog = w === 'fog' ? Math.min(1, l.fog + dt / 6) : Math.max(0, l.fog - dt / 8);
  return l;
}

export class WeatherFx {
  /** 0 dry … 1 soaked; 0 … 1 snow cover; 0 … 1 fog */
  wet = 0;
  cover = 0;
  fog = 0;
  private grounds = new Map<Place, Ground>();
  /** screen space: mist bands and the lightning flash */
  readonly screen = new Container();
  private mist: { s: Sprite; v: number; y: number }[] = [];
  private flash = new Sprite(Texture.WHITE);
  private bolt = { next: 4, t: -1 };
  private n = 0;

  constructor() {
    this.screen.eventMode = 'none';
    const tex = mistTex();
    for (let i = 0; i < 6; i++) {
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.alpha = 0;
      this.mist.push({ s, v: 6 + hash01(i * 37) * 10, y: 0.42 + i * 0.09 + hash01(i * 41) * 0.05 });
      this.screen.addChild(s);
    }
    this.flash.alpha = 0;
    this.flash.visible = false;
    this.flash.tint = 0xf4f6ff;
    this.screen.addChild(this.flash);
  }

  /** The ground layer for an outdoor place (made once). */
  layer(place: Place): Container {
    let g = this.grounds.get(place);
    if (!g) { g = buildGround(place); this.grounds.set(place, g); }
    return g.root;
  }

  /** Jump straight to the weather (loading a save mid-storm should not wait for the puddles). */
  settle(w: Weather) {
    this.wet = w === 'rain' || w === 'storm' ? 1 : 0;
    this.cover = w === 'snow' ? 1 : 0;
    this.fog = w === 'fog' ? 1 : 0;
  }

  /**
   * One frame. `motion` is false with reduced motion or in saver mode: the
   * puddles and the snow still show, nothing moves and nothing flashes.
   */
  update(dt: number, t: number, place: Place, outdoor: boolean, w: Weather, motion: boolean, amount: number, W: number, H: number) {
    const rainy = w === 'rain' || w === 'storm';
    weatherStep(this, w, dt);
    const g = outdoor ? this.grounds.get(place) : undefined;
    for (const [p, x] of this.grounds) x.root.visible = p === place;
    if (g) {
      g.puddles.alpha = this.wet * (1 - this.cover * 0.8);
      g.damp.alpha = this.wet * (1 - this.cover);
      g.snow.alpha = this.cover;
      // a fill at alpha 0 still costs a full draw of the ground: skip what cannot be seen
      g.puddles.visible = g.puddles.alpha > 0.004;
      g.damp.visible = g.damp.alpha > 0.004;
      g.snow.visible = g.snow.alpha > 0.004;
      const live = motion && rainy && this.wet > 0.25 && g.spots.length > 0;
      const max = Math.round(g.rings.length * Math.min(1, amount) * (w === 'storm' ? 1 : 0.7));
      g.rings.forEach((rg, i) => {
        rg.s.visible = live && i < max;
        if (!rg.s.visible) return;
        rg.t += dt;
        if (rg.t >= rg.life) {
          // land again: mostly in a puddle, sometimes on the open ground
          rg.t = 0;
          const k = this.n++;
          const inPuddle = hash01(k * 13 + i) < (place === 'out' || place === 'forest' ? 0.75 : 0.9);
          if (inPuddle) {
            const sp = g.spots[Math.floor(hash01(k * 17 + i) * g.spots.length)];
            rg.s.position.set(sp.x + (hash01(k * 19) - 0.5) * sp.rx * 1.4, sp.y + (hash01(k * 23) - 0.5) * sp.rx * 0.36);
          } else {
            rg.s.position.set(g.box.l + hash01(k * 29) * (g.box.r - g.box.l), g.box.t + hash01(k * 31) * (g.box.b - g.box.t));
          }
        }
        const f = rg.t / rg.life;
        rg.s.scale.set((0.25 + f * 0.75) * 0.7);
        rg.s.alpha = (1 - f) * 0.75 * this.wet;
      });
    }
    // mist bands drift across the lower half of the view
    const fogOn = outdoor && this.fog > 0.01;
    this.mist.forEach((m, i) => {
      m.s.visible = fogOn;
      if (!fogOn) return;
      if (motion) m.s.x += m.v * dt * (i % 2 ? 1 : -1);
      const span = W * 1.6;
      if (m.s.x > W + span / 2) m.s.x = -span / 2;
      if (m.s.x < -span / 2) m.s.x = W + span / 2;
      if (!m.s.x) m.s.x = hash01(i * 53) * W;
      m.s.width = span;
      m.s.height = H * 0.16;
      m.s.y = H * m.y;
      m.s.alpha = this.fog * (0.38 + 0.1 * Math.sin(t * 0.3 + i));
    });
    // a storm lights up the sky now and then: a bright flicker and a softer echo (gentle, never strobing)
    this.flash.width = W;
    this.flash.height = H;
    if (outdoor && w === 'storm' && motion) {
      this.bolt.next -= dt;
      if (this.bolt.next <= 0) { this.bolt.t = 0; this.bolt.next = 7 + hash01(this.n++ * 41) * 9; }
    }
    if (this.bolt.t >= 0) {
      const b = (this.bolt.t += dt);
      this.flash.alpha = b < 0.16 ? 0.3 * Math.exp(-b / 0.05) : b < 0.6 ? 0.18 * Math.exp(-(b - 0.22) / 0.12) * (b > 0.22 ? 1 : 0) : 0;
      if (b > 0.6 || !outdoor) { this.bolt.t = -1; this.flash.alpha = 0; }
    }
    this.flash.visible = this.flash.alpha > 0.004;
  }

  /** a flash is on screen right now (tests) */
  get flashing() { return this.flash.alpha > 0.01; }
}

/** Snowflakes: near ones big and quick, far ones small and slow (index 0…1 picks the depth). */
export function flakeLook(i: number): { tex: Texture; scale: number; alpha: number; vy: number; vx: number } {
  const near = hash01(i * 71) < 0.35;
  return near
    ? { tex: flakeTex(), scale: 0.55 + hash01(i * 3) * 0.4, alpha: 0.95, vy: 55 + hash01(i * 5) * 30, vx: 10 + hash01(i) * 16 }
    : { tex: flakeTex(), scale: 0.22 + hash01(i * 3) * 0.2, alpha: 0.75, vy: 22 + hash01(i * 5) * 16, vx: 4 + hash01(i) * 8 };
}
