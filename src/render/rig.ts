/**
 * Character rigs.
 *
 * CatRig: separate-part faceted low-poly cat (head, ears, torso, arms, legs,
 * multi-segment tail, face layers, accessory). Parts are drawn ONCE; per
 * frame only transforms change — the rig is the single writer of its visuals.
 *
 * Motion model:
 *  - Gait phase advances by distance travelled / stride, so feet never slide.
 *  - Ears, tail, head use damped springs → anticipation, follow-through, settle.
 *  - Breathing and blinking are additive layers that keep running under any
 *    action except sleep (which swaps to a slow sleep-breath).
 *
 * SpriteRig: player-imported 2D art (PNG/WebP). Same Pose interface, with a
 * tasteful fallback set (bob, sway, squash-stretch, breathing, flip-turn).
 */
import { Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { Look } from '../sim/character';

export type Body = 'idle' | 'walk' | 'sit' | 'sleep' | 'pet' | 'hop' | 'wave' | 'eat' | 'busy' | 'gaze';
export type Face = 'normal' | 'happy' | 'closed' | 'surprised' | 'sad' | 'grumpy' | 'shy';

export interface Pose {
  body: Body;
  face: Face;
  /** world-space velocity (units/s) */
  vx: number;
  vy: number;
  /** -1 left, 1 right */
  facing: number;
  /** -1..1 where the head looks (relative to facing) */
  look: number;
  /** pet stroke impulse this frame (signed px) */
  stroke: number;
  selected: boolean;
}

export interface Rig {
  view: Container;
  update(dt: number, p: Pose): void;
  /** head-top height above the feet in local units (bubbles, z's) */
  top?: number;
  /** Optional: personality quirks → gait shape. */
  setGait?(g: { bob: number; stride: number; swing: number }): void;
  /** Local hit radius (for input). */
  hit: { rx: number; ry: number; cy: number };
  /** Export mode: no ground shadow, selection ring or floating fx (sprite atlas capture). */
  bare?: boolean;
  destroy(): void;
}

// ---------------------------------------------------------------- helpers

const hex = (s: string) => parseInt(s.slice(1), 16);
const shade = (c: number, k: number) => {
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((c >> 16) & 255) << 16) | (f((c >> 8) & 255) << 8) | f(c & 255);
};
/** Soft outline colour: a darker, slightly cooler version of the fur. */
const OUTLINE = (c: number) => mixC(shade(c, 0.7), 0x5a5068, 0.3);
const mixC = (a: number, b: number, t: number) => {
  const l = (x: number, y: number) => Math.round(x + (y - x) * t);
  return (l((a >> 16) & 255, (b >> 16) & 255) << 16) | (l((a >> 8) & 255, (b >> 8) & 255) << 8) | l(a & 255, b & 255);
};

/** Critically-damped-ish spring. */
export class Spring {
  v = 0;
  constructor(public x = 0, public k = 120, public d = 14) {}
  step(target: number, dt: number) {
    const a = this.k * (target - this.x) - this.d * this.v;
    this.v += a * dt;
    this.x += this.v * dt;
    return this.x;
  }
  kick(v: number) { this.v += v; }
}

const INK = 0x3a3036;

/** Facing turn: eased over a fixed duration; never shrinks below a 3/4 squash. */
export class Turn {
  private from = 1;
  private to = 1;
  private k = 1;
  step(target: number, dt: number) {
    target = target < 0 ? -1 : 1;
    if (target !== this.to) { this.from = this.value(); this.to = target; this.k = 0; }
    this.k = Math.min(1, this.k + dt / 0.18);
    return this.value();
  }
  private value() {
    const e = this.k * this.k * (3 - 2 * this.k);
    const v = this.from + (this.to - this.from) * e;
    return Math.abs(v) < 0.38 ? 0.38 * (this.to < 0 ? -1 : 1) * (e < 0.5 ? -1 : 1) : v;
  }
}

// ---------------------------------------------------------------- CatRig

export class CatRig implements Rig {
  view = new Container();
  hit = { rx: 34, ry: 46, cy: -44 };

  private shadow = new Graphics();
  private ring = new Graphics();
  private flip = new Container();
  private bob = new Container();
  private torso = new Container();
  private head = new Container();
  private earL = new Container();
  private earR = new Container();
  private armB = new Graphics();
  private armF = new Graphics();
  private legB = new Graphics();
  private legF = new Graphics();
  private tail = new Container();
  private tailSegs: Container[] = [];
  private eyes = new Container();
  private eyesOpen = new Container();
  private eyesHappy = new Graphics();
  private eyesClosed = new Graphics();
  private eyesWow = new Graphics();
  private mouth = new Graphics();
  private mouthOpen = new Graphics();
  private mouthSad = new Graphics();
  private gait = { bob: 1, stride: 1, swing: 1 };
  private zzz: Text[] = [];

  // state
  private t = Math.random() * 10;
  private phase = 0;
  private gaitAmp = new Spring(0, 60, 15);
  private turn = new Turn();
  private headY = new Spring(0, 140, 12);
  private headRot = new Spring(0, 90, 11);
  private lookS = new Spring(0, 40, 10);
  private earS = new Spring(0, 160, 7);
  private tailS = new Spring(0, 50, 6);
  private sitS = new Spring(0, 60, 14);
  private sleepS = new Spring(0, 30, 11);
  private hopY = 0;
  private hopV = 0;
  private hopDelay = 0;
  private squash = new Spring(1, 220, 14);
  private blinkT = 2 + Math.random() * 3;
  private blinking = 0;
  private lastBody: Body = 'idle';
  private petGlow = 0;
  private lean = new Spring(0, 70, 12);
  private waveT = 0;

  constructor(private look: Look) {
    this.build();
  }

  private build() {
    const L = this.look;
    const body = hex(L.body), acc = hex(L.accent);
    const hs = L.headSize / 100;
    const es = L.earSize / 100;
    const lit = shade(body, 1.03), dim = shade(body, 0.92), dimmer = shade(body, 0.85);
    const paw = L.pattern === 'socks' ? 0xfbf8f4 : body;

    this.shadow.ellipse(0, 0, 26, 7).fill({ color: 0x1f3a2a, alpha: 0.24 });
    this.ring.ellipse(0, 0, 34, 11).stroke({ color: 0xffffff, width: 3, alpha: 0.9 });
    this.ring.ellipse(0, 0, 34, 11).fill({ color: 0x5cc9a5, alpha: 0.22 });
    this.ring.visible = false;
    this.view.addChild(this.ring, this.shadow, this.flip);
    this.flip.addChild(this.bob);

    // --- tail: 5 tapered segments chained, side chosen by look
    const tailW = L.tail === 'fluffy' ? 9 : L.tail === 'curl' ? 6 : 5;
    let parent: Container = this.tail;
    for (let i = 0; i < 5; i++) {
      const seg = new Container();
      const g = new Graphics();
      const w0 = tailW * (1 - i * 0.12) * (L.tail === 'fluffy' && i > 1 ? 1.25 : 1);
      const w1 = tailW * (1 - (i + 1) * 0.12) * (L.tail === 'fluffy' && i > 0 ? 1.25 : 1);
      const len = 8;
      g.poly([-w0 / 2, 0, w0 / 2, 0, w1 / 2, -len - 1, -w1 / 2, -len - 1]).fill(i % 2 ? dim : body);
      g.poly([0, 0, w0 / 2, 0, w1 / 2, -len - 1, 0, -len - 1]).fill({ color: 0x000000, alpha: 0.06 });
      if (i === 4) g.circle(0, -len, w1 * 0.55).fill(L.pattern === 'none' ? body : acc);
      seg.addChild(g);
      if (i > 0) seg.y = -len;
      parent.addChild(seg);
      this.tailSegs.push(seg);
      parent = seg;
    }
    this.tail.position.set(-12, -16);
    this.tail.rotation = -1.0;

    // --- legs (pivot at hip)
    const leg = (g: Graphics, c: number) => {
      g.roundRect(-4.5, 0, 9, 13, 4).fill(c);
      g.roundRect(-5, 9, 11, 5, 2.5).fill(paw === body ? shade(c, 0.95) : paw);
    };
    leg(this.legB, dimmer);
    leg(this.legF, dim);
    this.legB.position.set(-7, -13);
    this.legF.position.set(6, -13);

    // --- torso: faceted, lit from upper-left
    const tg = new Graphics();
    tg.poly([-13, -37, 13, -37, 17.5, -9.5, 14, -3, -14, -3, -17.5, -9.5]).fill(OUTLINE(body));
    tg.poly([-12, -36, 12, -36, 16, -10, -16, -10]).fill(body);
    tg.poly([0, -36, 12, -36, 16, -10, 0, -10]).fill(dim);
    tg.poly([-12, -36, 0, -36, 0, -10, -16, -10]).fill(lit);
    tg.poly([-16, -10, 16, -10, 13, -4, -13, -4]).fill(dimmer);
    if (L.pattern === 'tabby') for (const y of [-30, -23, -16]) tg.poly([-13, y, -4, y - 2, -4, y + 1, -13, y + 3]).fill({ color: acc, alpha: 0.55 });
    if (L.pattern === 'calico') tg.circle(8, -18, 6).fill({ color: 0xd99a5b, alpha: 0.7 });
    this.torso.addChild(tg);
    this.torso.addChild(this.buildOutfit(L.acc, acc));

    // --- arms (pivot at shoulder)
    const arm = (g: Graphics, c: number) => {
      g.roundRect(-3.5, 0, 7, 15, 3.5).fill(c);
      g.circle(0, 14, 4.2).fill(paw === body ? lit : paw);
    };
    arm(this.armB, dimmer);
    arm(this.armF, body);
    this.armB.position.set(-11, -33);
    this.armF.position.set(11, -33);

    // --- head
    const HW = 36 * hs * (L.head === 'wide' ? 1.08 : L.head === 'tall' ? 0.92 : 1);
    const HH = 27 * hs * (L.head === 'tall' ? 1.12 : L.head === 'puff' ? 1.05 : 1);
    const hg = new Graphics();
    hg.poly([
      -HW * 0.62 - 1, -HH - 1.6, HW * 0.62 + 1, -HH - 1.6, HW + 1.8, -HH * 0.35, HW * 0.93 + 1.6, HH * 0.42 + 1,
      HW * 0.52 + 1, HH * 0.86 + 1.8, -HW * 0.52 - 1, HH * 0.86 + 1.8, -HW * 0.93 - 1.6, HH * 0.42 + 1, -HW - 1.8, -HH * 0.35,
    ]).fill(OUTLINE(body));
    // octagonal low-poly head; facets shaded per quadrant
    const pts = [
      [-HW * 0.62, -HH], [HW * 0.62, -HH], [HW, -HH * 0.35], [HW * 0.93, HH * 0.42],
      [HW * 0.52, HH * 0.86], [-HW * 0.52, HH * 0.86], [-HW * 0.93, HH * 0.42], [-HW, -HH * 0.35],
    ];
    // gentle facet contrast: reads as low-poly without greying out pale fur
    const shades = [1.03, 0.99, 0.95, 0.93, 0.96, 1.0, 1.03, 1.04];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      hg.poly([0, -HH * 0.1, a[0], a[1], b[0], b[1]]).fill(shade(body, shades[i]));
    }
    if (L.pattern === 'cap') hg.poly([-HW * 0.4, -HH, HW * 0.4, -HH, HW * 0.18, -HH * 0.55, -HW * 0.18, -HH * 0.55]).fill({ color: acc, alpha: 0.75 });
    if (L.pattern === 'mask') hg.poly([-HW * 0.8, -HH * 0.25, HW * 0.8, -HH * 0.25, HW * 0.6, HH * 0.15, -HW * 0.6, HH * 0.15]).fill({ color: acc, alpha: 0.5 });
    if (L.pattern === 'patch') hg.circle(HW * 0.45, -HH * 0.35, HW * 0.32).fill({ color: acc, alpha: 0.6 });

    // ears (pivot at base)
    const ear = (c: Container, side: number) => {
      const g = new Graphics();
      const w0 = 14 * es * (L.ears === 'wide' ? 1.25 : 1), h0 = 20 * es * (L.ears === 'soft' ? 0.78 : 1);
      g.poly([-w0 / 2 - 1.5, 1, w0 / 2 + 1.5, 1, side * w0 * 0.1, -h0 - 2.2]).fill(OUTLINE(body));
      const w = 14 * es * (L.ears === 'wide' ? 1.25 : 1), h = 20 * es * (L.ears === 'soft' ? 0.78 : 1);
      g.poly([-w / 2, 0, w / 2, 0, side * w * 0.1, -h]).fill(side < 0 ? lit : dim);
      g.poly([-w * 0.26, -1, w * 0.26, -1, side * w * 0.08, -h * 0.68]).fill(mixC(acc, 0xf4b8c0, 0.55));
      if (L.ears === 'tuft') g.poly([side * w * 0.1 - 2, -h + 2, side * w * 0.1 + 2, -h + 2, side * w * 0.1, -h - 6]).fill(dim);
      c.addChild(g);
      c.position.set(side * HW * 0.55, -HH * 0.9);
      c.rotation = side * (L.ears === 'wide' ? 0.42 : 0.2);
    };
    ear(this.earL, -1);
    ear(this.earR, 1);

    // face
    const eS = (L.eyeSize / 100) * 1.0, sp = (L.eyeSpace / 100) * HW * 0.42, ey = L.eyeY * 0.6 + 2;
    for (const sx of [-1, 1]) {
      const g = new Graphics();
      const x = sx * sp;
      switch (L.eye) {
        case 'smile':
          g.moveTo(x - 5 * eS, ey + 1).quadraticCurveTo(x, ey - 5 * eS, x + 5 * eS, ey + 1).stroke({ color: INK, width: 2.4, cap: 'round' });
          break;
        case 'sleepy':
          g.moveTo(x - 5 * eS, ey).quadraticCurveTo(x, ey + 3.5 * eS, x + 5 * eS, ey).stroke({ color: INK, width: 2.4, cap: 'round' });
          break;
        case 'bean':
          g.ellipse(x, ey, 2.6 * eS, 3.4 * eS).fill(INK);
          break;
        default: {
          const rx = 4.6 * eS, ry = (L.eye === 'round' || L.eye === 'spark' ? 5.6 : 4.8) * eS;
          g.ellipse(x, ey, rx, ry).fill(INK);
          g.circle(x + sx * 1.2 - 1, ey - ry * 0.45, 1.5 * eS).fill(0xffffff);
          if (L.eye === 'spark') g.circle(x + 1.5, ey + ry * 0.3, 0.9 * eS).fill(0xffffff);
          if (L.eye === 'droop') g.rect(x - rx - 1, ey - ry - 1, rx * 2 + 2, ry * 0.75).fill(body);
        }
      }
      this.eyesOpen.addChild(g);
      this.eyesHappy.moveTo(x - 5, ey + 1).quadraticCurveTo(x, ey - 5, x + 5, ey + 1);
      this.eyesClosed.moveTo(x - 5, ey + 1).lineTo(x + 5, ey + 1);
      this.eyesWow.circle(x, ey, 4.2 * eS);
    }
    this.eyesHappy.stroke({ color: INK, width: 2.4, cap: 'round' });
    this.eyesClosed.stroke({ color: INK, width: 2.2, cap: 'round' });
    this.eyesWow.stroke({ color: INK, width: 2.2 });
    this.eyes.addChild(this.eyesOpen, this.eyesHappy, this.eyesClosed, this.eyesWow);
    this.eyes.pivot.set(0, ey);
    this.eyes.position.set(0, ey);

    // brows
    const brows = new Graphics();
    if (L.brow !== 'none') {
      for (const sx of [-1, 1]) {
        const x = sx * sp, y = ey - 9;
        const tilt = L.brow === 'sad' ? sx * 2 : L.brow === 'arched' ? -sx * 1.5 : 0;
        if (L.brow === 'soft' || L.brow === 'arched') brows.moveTo(x - 4, y + 1 + tilt).quadraticCurveTo(x, y - 2, x + 4, y + 1 - tilt);
        else brows.moveTo(x - 4, y + tilt).lineTo(x + 4, y - tilt);
      }
      brows.stroke({ color: shade(INK, 1.4), width: 1.6, cap: 'round' });
    }

    // cheeks
    const ck = new Graphics();
    const ca = (L.cheeks / 100) * 0.75;
    if (ca > 0.02 && L.cheekStyle !== 'none') {
      for (const sx of [-1, 1]) {
        const x = sx * (sp + 7), y = ey + 7;
        if (L.cheekStyle === 'stripes') for (const d of [-2, 1, 4]) ck.moveTo(x - 2 + d, y - 2).lineTo(x - 4 + d, y + 2);
        else if (L.cheekStyle === 'heart') ck.poly([x, y + 3, x - 3.5, y - 0.5, x - 1.8, y - 2.5, x, y - 1, x + 1.8, y - 2.5, x + 3.5, y - 0.5]);
        else ck.ellipse(x, y, 5, 3);
      }
      if (L.cheekStyle === 'stripes') ck.stroke({ color: 0xe58a90, width: 1.4, alpha: ca + 0.2 });
      else ck.fill({ color: 0xf29aa3, alpha: ca });
    }

    // mouth
    const my = ey + 8 + L.mouthY * 0.5;
    switch (L.mouth) {
      case 'w': this.mouth.moveTo(-4, my).quadraticCurveTo(-2, my + 3, 0, my).quadraticCurveTo(2, my + 3, 4, my); break;
      case 'smile': this.mouth.moveTo(-3.5, my).quadraticCurveTo(0, my + 3.5, 3.5, my); break;
      case 'tiny': this.mouth.circle(0, my + 1, 0.9); break;
      case 'open': this.mouth.ellipse(0, my + 1.5, 2.2, 2.6); break;
      default: this.mouth.moveTo(-2.6, my).lineTo(0, my + 2).lineTo(2.6, my); // small 'v' cat mouth
    }
    if (L.mouth === 'tiny' || L.mouth === 'open') this.mouth.fill(INK);
    else this.mouth.stroke({ color: INK, width: 1.7, cap: 'round', join: 'round' });
    this.mouthOpen.ellipse(0, my + 1.8, 2.8, 3.2).fill(0x8c4a55);
    this.mouthOpen.visible = false;
    this.mouthSad.moveTo(-3.2, my + 2.6).quadraticCurveTo(0, my - 0.6, 3.2, my + 2.6).stroke({ color: INK, width: 1.7, cap: 'round' });
    this.mouthSad.visible = false;

    const face = new Container();
    face.addChild(ck, this.eyes, brows, this.mouth, this.mouthOpen, this.mouthSad);
    face.y = 2;
    (this.head as any).face = face;

    this.head.addChild(this.earL, this.earR, hg, face, this.buildHeadAcc(L.acc, acc, HW, HH));
    this.head.pivot.set(0, HH * 0.75);
    this.head.position.set(0, -35);

    // assembly order (back → front)
    this.bob.addChild(this.tail, this.legB, this.armB, this.torso, this.legF, this.head, this.armF);
    if (L.tailSide === 'left') this.tail.x = 12;

    this.hit = { rx: Math.max(30, HW + 4), ry: 46 * hs, cy: -44 };
  }

  private buildOutfit(kind: string, acc: number): Container {
    const g = new Graphics();
    const dark = shade(acc, 0.82);
    switch (kind) {
      case 'starlet':
        g.poly([-14, -36, 14, -36, 19, -16, 0, -12, -19, -16]).fill(acc);
        g.poly([0, -36, 14, -36, 19, -16, 0, -12]).fill(dark);
        for (const [x, y] of [[-9, -24], [6, -20], [11, -30]]) this.star(g, x, y, 2.6, 0xffe08a);
        break;
      case 'leafy':
        for (const [x, r] of [[-12, -0.5], [-4, -0.15], [4, 0.15], [12, 0.5]]) {
          const lg = new Graphics().ellipse(0, 9, 5.5, 11).fill(x < 0 ? acc : dark);
          lg.position.set(x, -36);
          lg.rotation = r;
          g.addChild(lg);
        }
        break;
      case 'snoozy':
        g.roundRect(-14, -38, 28, 8, 4).fill(acc);
        g.roundRect(4, -33, 7, 14, 3).fill(dark);
        g.circle(7.5, -18, 3).fill(0xf6efe3);
        break;
      case 'collar': case 'bell':
        g.roundRect(-12, -37, 24, 4, 2).fill(acc);
        if (kind === 'bell') g.circle(0, -31.5, 3.2).fill(0xf2c94c);
        break;
      case 'bandana': case 'kerchief':
        g.poly([-13, -37, 13, -37, 0, -24]).fill(acc);
        g.poly([0, -37, 13, -37, 0, -24]).fill(dark);
        break;
      case 'satchel':
        g.moveTo(-11, -36).lineTo(10, -16).stroke({ color: dark, width: 2 });
        g.roundRect(6, -19, 10, 8, 2).fill(acc);
        break;
    }
    return g;
  }

  private buildHeadAcc(kind: string, acc: number, HW: number, HH: number): Container {
    const g = new Graphics();
    switch (kind) {
      case 'starlet': this.star(g, HW * 0.55, -HH * 0.75, 5, 0xffe08a); break;
      case 'leafy':
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          g.circle(-HW * 0.5 + Math.cos(a) * 3.6, -HH * 0.8 + Math.sin(a) * 3.6, 3.2).fill(0xfffaf0);
        }
        g.circle(-HW * 0.5, -HH * 0.8, 2.2).fill(0xf6c85f);
        break;
      case 'snoozy': case 'pom':
        g.poly([-HW * 0.62, -HH * 0.85, HW * 0.62, -HH * 0.85, HW * 0.2, -HH * 1.55]).fill(acc);
        g.circle(HW * 0.2, -HH * 1.55, 4.5).fill(0xf6efe3);
        break;
      case 'flower': case 'leaf':
        g.circle(HW * 0.5, -HH * 0.8, 4).fill(kind === 'leaf' ? 0x8fc07a : 0xf6a5b5);
        break;
      case 'ribbon':
        g.poly([HW * 0.4, -HH * 0.8, HW * 0.4 - 7, -HH * 0.8 - 5, HW * 0.4 - 7, -HH * 0.8 + 5]).fill(acc);
        g.poly([HW * 0.4, -HH * 0.8, HW * 0.4 + 7, -HH * 0.8 - 5, HW * 0.4 + 7, -HH * 0.8 + 5]).fill(acc);
        break;
      case 'crown':
        g.poly([-9, -HH * 0.95, 9, -HH * 0.95, 9, -HH * 0.95 - 9, 4.5, -HH * 0.95 - 4, 0, -HH * 0.95 - 10, -4.5, -HH * 0.95 - 4, -9, -HH * 0.95 - 9]).fill(0xf2c94c);
        break;
      case 'glasses':
        g.circle(-HW * 0.38, 4, 6).stroke({ color: INK, width: 1.4 });
        g.circle(HW * 0.38, 4, 6).stroke({ color: INK, width: 1.4 });
        break;
      case 'crescent':
        g.circle(HW * 0.5, -HH * 0.8, 5).fill(0xffe08a);
        g.circle(HW * 0.5 + 2.5, -HH * 0.8 - 1.5, 4.2).fill(acc);
        break;
    }
    return g;
  }

  private star(g: Graphics, x: number, y: number, r: number, c: number) {
    const p: number[] = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
      p.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.poly(p).fill(c);
  }

  setGait(g: { bob: number; stride: number; swing: number }) { this.gait = g; }

  update(dt: number, p: Pose) {
    this.t += dt;
    const t = this.t;
    const speed = Math.hypot(p.vx, p.vy);
    const walking = p.body === 'walk' && speed > 2;
    const sitting = p.body === 'sit' || p.body === 'eat' || p.body === 'gaze' ? 1 : 0;
    const busy = p.body === 'busy';
    const sleeping = p.body === 'sleep' ? 1 : 0;
    const petting = p.body === 'pet';

    // --- facing: a quick eased turn (≈0.18s) that squashes to a 3/4 view at mid-turn
    this.flip.scale.x = this.turn.step(p.facing, dt);

    // --- gait: phase advances with distance → no foot sliding
    const STRIDE = 20 * this.gait.stride;
    const amp = this.gaitAmp.step(walking ? Math.min(1, speed / 55) : 0, dt);
    this.phase += (speed / STRIDE) * dt * (walking ? 1 : 0);
    if (!walking) this.phase += (Math.round(this.phase / Math.PI) * Math.PI - this.phase) * Math.min(1, dt * 8); // settle feet
    const s = Math.sin(this.phase * Math.PI);
    const c = Math.cos(this.phase * Math.PI);
    const sit = this.sitS.step(sitting, dt);
    const sleep = this.sleepS.step(sleeping, dt);

    const crouch = busy ? 1 : 0;
    this.legF.rotation = s * 0.62 * amp * this.gait.swing - crouch * 0.35 - sit * 1.25 - sleep * 1.35;
    this.legB.rotation = -s * 0.62 * amp * this.gait.swing + crouch * 0.2 - sit * 1.1 - sleep * 1.35;
    this.legF.y = -13 - Math.max(0, -s) * 2.5 * amp;
    this.legB.y = -13 - Math.max(0, s) * 2.5 * amp;

    // --- hop with squash & stretch
    if (p.body === 'hop' && this.lastBody !== 'hop') {
      this.squash.x = 0.82;
      this.squash.v = 0;
      this.hopV = 0;
      this.hopDelay = 0.09;
    }
    if (this.hopDelay > 0 && (this.hopDelay -= dt) <= 0) { this.hopV = -230; this.squash.x = 1.18; }
    this.hopV += 900 * dt;
    this.hopY = Math.min(0, this.hopY + this.hopV * dt);
    if (this.hopY >= 0 && this.hopV > 0) {
      if (this.hopV > 120) this.squash.x = 0.85; // landing squash
      this.hopV = 0;
    }
    const sq = this.squash.step(1, dt);

    // --- breathing (additive), slower and deeper when asleep
    const breathRate = sleep > 0.5 ? 0.9 : 2.1;
    const breath = Math.sin(t * breathRate) * (sleep > 0.5 ? 0.035 : 0.018);

    const bob = -Math.abs(s) * 2.6 * amp * this.gait.bob;
    this.lean.step(walking ? Math.sign(p.vx * p.facing || 0) * Math.min(1, speed / 60) * 0.09 : 0, dt);
    this.bob.position.y = bob + this.hopY + sit * 7 + sleep * 11 + crouch * 3;
    this.bob.scale.set(1 / Math.sqrt(sq), sq);
    this.bob.rotation = s * 0.035 * amp + this.lean.x + sleep * 0.12 + crouch * 0.14;
    this.torso.scale.y = 1 + breath;
    this.torso.y = -breath * 36;

    // --- arms swing opposite to legs; wave / pet poses override
    let armF = -s * 0.55 * amp + sit * 0.4, armB = s * 0.55 * amp + sit * 0.3;
    if (p.body === 'wave') {
      this.waveT += dt;
      armF = -2.4 + Math.sin(this.waveT * 12) * 0.35;
    } else this.waveT = 0;
    if (petting) { armF = 0.5; armB = 0.4; }
    if (p.body === 'eat') { armF = -1.5 + Math.max(0, Math.sin(t * 5)) * 0.5; armB = -0.9; }
    if (busy) { armF = -0.9 + Math.sin(t * 7) * 0.45; armB = -0.7 + Math.sin(t * 7 + 1.6) * 0.4; }
    this.armF.rotation = armF + sleep * 1.2;
    this.armB.rotation = armB + sleep * 1.2;

    // --- head: lags the body bob (follow-through), looks around, tilts into pets
    const hy = this.headY.step(bob * 0.5 + this.hopY * 0.1, dt);
    this.head.y = -35 - (bob - hy) * 0.6 - breath * 28 + sleep * 3;
    const lk = this.lookS.step(p.look, dt);
    const petTilt = petting ? Math.sin(t * 5) * 0.12 + 0.12 : 0;
    const droop = p.face === 'sad' ? 0.1 : 0;
    const up = p.body === 'gaze' ? -0.3 : busy ? 0.2 : p.body === 'eat' ? Math.sin(t * 5) * 0.05 + 0.06 : 0;
    this.head.rotation = this.headRot.step(lk * 0.1 + petTilt + c * 0.03 * amp + sleep * 0.32 + droop + (p.body === 'gaze' ? -0.22 : 0), dt);
    this.head.y += up * 10 + droop * 12;
    const face = (this.head as any).face as Container;
    face.x = lk * 3.5 + 2;

    // stroke impulse → ears flatten, body squish, tail swish
    if (p.stroke) {
      this.earS.kick(-p.stroke * 0.06);
      this.squash.kick(-Math.abs(p.stroke) * 0.01);
      this.petGlow = 1;
    }
    this.petGlow = Math.max(0, this.petGlow - dt * 0.8);

    // ears: spring follows head motion + random flicks
    if (Math.random() < dt * 0.25 && !sleeping) this.earS.kick((Math.random() - 0.5) * 6);
    const ear = this.earS.step(-(this.headRot.v * 0.02) - this.hopV * 0.0008 - (petting ? 0.25 : 0) - sleep * 0.2, dt);
    this.earL.rotation = -0.2 + ear * -1;
    this.earR.rotation = 0.2 + ear;

    // tail: idle sway, walk counter-swing, happy wag when petted, curled when asleep/sitting
    const wag = petting || this.petGlow > 0.2 ? Math.sin(t * 9) * 0.35 : 0;
    const tailTarget = Math.sin(t * 1.4) * 0.18 + s * 0.15 * amp + wag;
    const ts = this.tailS.step(tailTarget, dt);
    const curl = (sleep + sit) * 0.35;
    this.tail.rotation = -1.0 + 0.6 * amp + sleep * 0.9;
    this.tailSegs.forEach((seg, i) => {
      if (i === 0) return;
      seg.rotation = ts * (0.25 + i * 0.08) + curl * (i > 2 ? 0.6 : 0.2) + Math.sin(t * 2 - i * 0.6) * 0.04;
    });

    // --- face layers
    this.blinkT -= dt;
    if (this.blinkT <= 0 && !this.blinking) { this.blinking = 0.14; this.blinkT = 2.2 + Math.random() * 3.5; }
    if (this.blinking) this.blinking = Math.max(0, this.blinking - dt);
    let mode: Face = p.face;
    if (sleeping) mode = 'closed';
    else if (petting) mode = 'happy';
    const lidded = mode === 'sad' || mode === 'grumpy';
    this.eyesOpen.visible = mode === 'normal' || lidded;
    this.eyesHappy.visible = mode === 'happy';
    this.eyesClosed.visible = mode === 'closed';
    this.eyesWow.visible = mode === 'surprised';
    this.eyes.scale.y = (mode === 'normal' || lidded) && this.blinking ? 0.12 : mode === 'grumpy' ? 0.5 : mode === 'sad' ? 0.75 : 1;
    this.mouthOpen.visible = mode === 'surprised' || (petting && Math.sin(t * 3) > 0.6);
    this.mouthSad.visible = !this.mouthOpen.visible && lidded;
    this.mouth.visible = !this.mouthOpen.visible && !lidded;

    // --- shadow follows hop height; selection ring pulses
    const lift = Math.min(1, -this.hopY / 60);
    this.shadow.scale.set(1 - lift * 0.35 + sleep * 0.25, 1 - lift * 0.35);
    this.shadow.alpha = 1 - lift * 0.5;
    this.ring.visible = p.selected;
    if (p.selected) this.ring.alpha = 0.75 + Math.sin(t * 3) * 0.2;

    // --- sleep z's
    if (sleeping && this.zzz.length < 3 && Math.random() < dt * 0.8) {
      const z = new Text({ text: 'z', style: { fontFamily: 'Nunito, sans-serif', fontSize: 13, fontWeight: '800', fill: 0x7d8fbf } });
      z.anchor.set(0.5);
      z.position.set(14 * Math.sign(p.facing || 1), -64);
      (z as any).life = 0;
      this.view.addChild(z);
      this.zzz.push(z);
    }
    for (const z of this.zzz) {
      (z as any).life += dt;
      const l = (z as any).life;
      z.y = -64 - l * 14;
      z.x += Math.sin(l * 3) * 0.3;
      z.alpha = Math.max(0, 1 - l / 2.4);
      z.scale.set(0.8 + l * 0.25);
    }
    this.zzz = this.zzz.filter((z) => {
      if ((z as any).life > 2.4 || !sleeping) { z.destroy(); return false; }
      return true;
    });

    this.lastBody = p.body;
  }

  destroy() {
    this.view.destroy({ children: true });
  }
}

// ---------------------------------------------------------------- SpriteRig

export class SpriteRig implements Rig {
  view = new Container();
  bare = false;
  hit = { rx: 36, ry: 48, cy: -46 };
  private flip = new Container();
  private sprite: Sprite;
  private shadow = new Graphics();
  private ring = new Graphics();
  private t = Math.random() * 5;
  private phase = 0;
  private turn = new Turn();
  private amp = new Spring(0, 60, 15);
  private squash = new Spring(1, 200, 13);
  private hopY = 0;
  private hopV = 0;
  private hopDelay = 0;
  private last: Body = 'idle';

  constructor(tex: Texture, w: number, h: number, height = 92) {
    const k = height / Math.max(1, h);
    this.sprite = new Sprite(tex);
    this.sprite.anchor.set(0.5, 1);
    this.sprite.scale.set(k);
    this.shadow.ellipse(0, 0, Math.min(40, (w * k) / 2.4), 7).fill({ color: 0x1f3a2a, alpha: 0.24 });
    this.ring.ellipse(0, 0, 36, 11).stroke({ color: 0xffffff, width: 3, alpha: 0.9 });
    this.ring.visible = false;
    this.flip.addChild(this.sprite);
    this.view.addChild(this.ring, this.shadow, this.flip);
    this.hit = { rx: Math.max(28, (w * k) / 2), ry: height / 2, cy: -height / 2 };
  }

  update(dt: number, p: Pose) {
    this.t += dt;
    const speed = Math.hypot(p.vx, p.vy);
    const walking = p.body === 'walk' && speed > 2;
    const a = this.amp.step(walking ? Math.min(1, speed / 55) : 0, dt);
    this.phase += (speed / 20) * dt * (walking ? 1 : 0);
    const s = Math.sin(this.phase * Math.PI);
    this.flip.scale.x = this.turn.step(p.facing, dt);
    if (p.body === 'hop' && this.last !== 'hop') { this.squash.x = 0.82; this.hopDelay = 0.09; }
    if (this.hopDelay > 0 && (this.hopDelay -= dt) <= 0) { this.hopV = -230; this.squash.x = 1.15; }
    this.hopV += 900 * dt;
    this.hopY = Math.min(0, this.hopY + this.hopV * dt);
    if (this.hopY >= 0 && this.hopV > 0) { if (this.hopV > 120) this.squash.x = 0.86; this.hopV = 0; }
    if (p.stroke) this.squash.kick(-Math.abs(p.stroke) * 0.012);
    const sq = this.squash.step(1, dt);
    const sleep = p.body === 'sleep';
    const breath = Math.sin(this.t * (sleep ? 0.9 : 2.1)) * (sleep ? 0.03 : 0.015);
    this.sprite.y = -Math.abs(s) * 3 * a + this.hopY + (p.body === 'sit' || p.body === 'eat' || p.body === 'gaze' ? 3 : 0);
    this.sprite.rotation = s * 0.06 * a + (sleep ? 0.12 : 0) + (p.body === 'pet' ? Math.sin(this.t * 6) * 0.05 : 0);
    this.flip.scale.y = sq * (1 + breath);
    this.flip.scale.x *= 1 / Math.sqrt(sq);
    this.ring.visible = p.selected && !this.bare;
    this.shadow.visible = !this.bare;
    this.last = p.body;
  }

  destroy() {
    this.view.destroy({ children: true });
  }
}
