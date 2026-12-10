/**
 * The v3.3 cat, animated. Layers come from the original SVG (catparts.ts);
 * motion comes from the v4 animation system: distance-driven gait, springs,
 * breathing/blink layers, eased turn, squash & stretch.
 *
 * Local units = SVG units × K, origin at the feet. The actor scales the whole
 * view by perspective × character scale.
 */
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { buildCatParts, type CatPart, type PartRole } from './legacy/catparts';
import { Spring, Turn, type Body, type Face, type Pose, type Rig } from './rig';
import { CHAR_SIZE } from '../world/space';

const K = CHAR_SIZE / 260; // svg viewBox height 260 → legacy character box
const FEET = { x: 120, y: 254 };

/** joint pivots in SVG units (from the v3.3 geometry) */
const PIVOT: Partial<Record<PartRole, [number, number]>> = {
  footL: [104, 221], footR: [134, 221], armL: [104, 183], armR: [136, 183], earL: [60, 84], earR: [180, 84],
};

const FACE_LAYERS: Record<Face, [PartRole, PartRole]> = {
  normal: ['eye-o', 'mouth-n'],
  happy: ['eye-h', 'mouth-h'],
  closed: ['eye-c', 'mouth-n'],
  surprised: ['eye-wow', 'mouth-o'],
  sad: ['eye-worry', 'mouth-pout'],
  grumpy: ['eye-tsun', 'mouth-pout'],
  shy: ['eye-soft', 'mouth-n'],
};

export class LegacyCatRig implements Rig {
  view = new Container();
  hit = { rx: 95 * K, ry: 122 * K, cy: -122 * K };
  /** height of the head top above the feet (local units) */
  top = 236 * K;
  bare = false;
  private shadow = new Graphics();
  private ring = new Graphics();
  private flip = new Container();
  private art = new Container();
  private bob = new Container();
  private bodyC = new Container();
  private head = new Container();
  private joints = new Map<PartRole, Container[]>();
  private faces = new Map<PartRole, Container[]>();
  private tailPivot: [number, number] = [146, 221];

  private t = Math.random() * 10;
  private phase = 0;
  private turn = new Turn();
  private amp = new Spring(0, 60, 15);
  private squash = new Spring(1, 220, 13);
  private sitS = new Spring(0, 60, 14);
  private sleepS = new Spring(0, 30, 11);
  /** lying on the side (sleep) */
  private lieS = new Spring(0, 26, 10);
  private shyS = new Spring(0, 40, 10);
  private blush = new Graphics();
  private headRot = new Spring(0, 80, 12);
  private headY = new Spring(0, 120, 14);
  private earS = new Spring(0, 160, 9);
  private tailS = new Spring(0, 40, 6);
  private lookS = new Spring(0, 50, 12);
  private hopY = 0;
  private hopV = 0;
  private hopDelay = 0;
  private blinkT = 2;
  private blinking = 0;
  private waveT = 0;
  private petGlow = 0;
  private gait = { bob: 1, stride: 1, swing: 1 };
  private last: Body = 'idle';
  private zzz: Text[] = [];

  static async create(look: Record<string, unknown>, res: number): Promise<LegacyCatRig> {
    const r = new LegacyCatRig();
    r.tailPivot = look.tailSide === 'left' ? [94, 221] : [146, 221];
    r.assemble(await buildCatParts(look, res));
    // a stronger blush for the shy face (over the drawn cheeks)
    for (const x of [53, 187]) r.blush.ellipse(x, 159, 17, 8).fill({ color: 0xf08c9a, alpha: 0.55 });
    for (const x of [53, 187]) for (const d of [-7, 0, 7]) r.blush.moveTo(x + d + 3, 154).lineTo(x + d - 1, 163).stroke({ color: 0xe07080, width: 2.2, alpha: 0.6, cap: 'round' });
    r.blush.alpha = 0;
    r.head.addChild(r.blush);
    return r;
  }

  private constructor() {
    this.shadow.ellipse(0, 0, 70 * K, 15 * K).fill({ color: 0x2c4a2e, alpha: 0.2 });
    this.ring.ellipse(0, 0, 82 * K, 20 * K).stroke({ color: 0xffffff, width: 3, alpha: 0.9 });
    this.ring.visible = false;
    this.view.addChild(this.shadow, this.ring, this.flip);
    this.flip.addChild(this.art);
    this.art.scale.set(K);
    this.art.addChild(this.bob);
    this.bob.position.set(FEET.x, FEET.y);
    this.bob.pivot.set(FEET.x, FEET.y);
    this.bob.addChild(this.bodyC, this.head);
    this.bodyC.position.set(FEET.x, FEET.y);
    this.bodyC.pivot.set(FEET.x, FEET.y);
    this.head.position.set(120, 176);
    this.head.pivot.set(120, 176);
    this.art.pivot.set(FEET.x, FEET.y);
  }

  private assemble(parts: CatPart[]) {
    for (const p of parts) {
      const s = new Sprite(p.tex);
      s.scale.set(1 / p.scale);
      const parent = p.region === 'head' ? this.head : this.bodyC;
      const pv = p.role === 'tail' ? this.tailPivot : PIVOT[p.role];
      const holder = new Container();
      if (pv) { holder.position.set(pv[0], pv[1]); holder.pivot.set(pv[0], pv[1]); }
      s.position.set(p.x, p.y);
      holder.addChild(s);
      parent.addChild(holder);
      if (p.role.startsWith('eye-') || p.role.startsWith('mouth-')) {
        const arr = this.faces.get(p.role) ?? [];
        arr.push(holder);
        this.faces.set(p.role, arr);
      } else if (p.role !== 'static') {
        const arr = this.joints.get(p.role) ?? [];
        arr.push(holder);
        this.joints.set(p.role, arr);
      }
    }
  }

  setGait(g: { bob: number; stride: number; swing: number }) { this.gait = g; }

  private rot(role: PartRole, r: number, dy = 0) {
    for (const h of this.joints.get(role) ?? []) { h.rotation = r; h.y = h.pivot.y + dy; }
  }

  update(dt: number, p: Pose) {
    this.t += dt;
    const t = this.t;
    const speed = Math.hypot(p.vx, p.vy);
    const walking = p.body === 'walk' && speed > 4;
    const seated = p.body === 'sit' || p.body === 'eat' || p.body === 'gaze' ? 1 : 0;
    const sleeping = p.body === 'sleep' ? 1 : 0;
    const petting = p.body === 'pet';
    const busy = p.body === 'busy';

    this.flip.scale.x = this.turn.step(p.facing, dt);

    // gait: phase advances with distance (no foot sliding)
    const STRIDE = 58 * this.gait.stride;
    const amp = this.amp.step(walking ? Math.min(1, speed / 120) : 0, dt);
    if (walking) this.phase += (speed / STRIDE) * dt;
    else this.phase += (Math.round(this.phase) - this.phase) * Math.min(1, dt * 8);
    const s = Math.sin(this.phase * Math.PI), c = Math.cos(this.phase * Math.PI);
    const sit = this.sitS.step(seated, dt);
    const sleep = this.sleepS.step(sleeping, dt);
    const sw = this.gait.swing;
    const lie = this.lieS.step(sleeping, dt);
    const shy = this.shyS.step(p.face === 'shy' && !sleeping ? 1 : 0, dt);
    // lying on the side: the whole cat tips over onto the ground (head towards `facing`)
    this.art.rotation = lie * 1.38;
    this.art.scale.set(K * (1 - lie * 0.12));
    this.art.position.set(-lie * 92 * K, -lie * 81 * K);

    this.rot('footL', s * 0.32 * amp * sw - sit * 0.5 - sleep * 0.5, -Math.max(0, s) * 7 * amp);
    this.rot('footR', -s * 0.32 * amp * sw + sit * 0.5 + sleep * 0.5, -Math.max(0, -s) * 7 * amp);

    // hop with squash & stretch
    if (p.body === 'hop' && this.last !== 'hop') { this.squash.x = 0.84; this.squash.v = 0; this.hopV = 0; this.hopDelay = 0.09; }
    if (this.hopDelay > 0 && (this.hopDelay -= dt) <= 0) { this.hopV = -520; this.squash.x = 1.16; }
    this.hopV += 2000 * dt;
    this.hopY = Math.min(0, this.hopY + this.hopV * dt);
    if (this.hopY >= 0 && this.hopV > 0) { if (this.hopV > 300) this.squash.x = 0.86; this.hopV = 0; }
    const sq = this.squash.step(1, dt);

    // breathing (additive)
    const br = Math.sin(t * (sleep > 0.5 ? 1.0 : 2.2)) * (sleep > 0.5 ? 0.028 : 0.014);
    const bob = -Math.abs(s) * 7 * amp * this.gait.bob;
    this.bob.y = FEET.y + bob + this.hopY / K + sit * 10 + sleep * 20 + (busy ? 6 : 0);
    this.bob.scale.set(1 / Math.sqrt(sq) * (1 + sit * 0.03), sq * (1 - sit * 0.05 - sleep * 0.08));
    this.bob.rotation = s * 0.03 * amp + (walking ? Math.sign(p.vx) * p.facing * 0.04 * Math.min(1, speed / 120) : 0) + sleep * 0.08 + (busy ? Math.sin(t * 3.5) * 0.03 : 0);
    this.bodyC.scale.set(1 - br * 0.4, 1 + br);

    // arms
    let aL = s * 0.3 * amp * sw + sit * 0.15, aR = -s * 0.3 * amp * sw - sit * 0.15;
    if (p.body === 'wave') { this.waveT += dt; aR = -2.3 + Math.sin(this.waveT * 12) * 0.35; } else this.waveT = 0;
    if (petting) { aL = 0.35; aR = -0.35; }
    if (p.body === 'eat') { aR = -1.9 + Math.max(0, Math.sin(t * 5)) * 0.45; aL = 0.25; }
    if (busy) { aL = 0.9 + Math.sin(t * 7) * 0.4; aR = -0.9 + Math.sin(t * 7 + 1.7) * 0.4; }
    if (p.body === 'gaze') { aL = 0.2; aR = -0.2; }
    // shy: paws drawn in to the chest
    if (shy > 0.01 && !busy && p.body !== 'eat' && p.body !== 'wave') { aL += (0.75 - aL) * shy; aR += (-0.75 - aR) * shy; }
    this.rot('armL', aL + sleep * 0.3);
    this.rot('armR', aR - sleep * 0.3);

    // head: lags the bob, looks around, tilts into pets, nods when eating
    const hy = this.headY.step(bob * 0.5 + this.hopY / K * 0.12, dt);
    const lk = this.lookS.step(p.look, dt);
    const petTilt = petting ? Math.sin(t * 5) * 0.08 + 0.08 : 0;
    const droop = p.face === 'sad' ? 0.06 : 0;
    const eatNod = p.body === 'eat' ? Math.max(0, Math.sin(t * 5)) * 0.05 : 0;
    // shy: head ducks and turns a little away
    this.head.rotation = this.headRot.step(lk * 0.07 + petTilt + c * 0.02 * amp + sleep * 0.22 * (1 - lie) - lie * 0.42 + droop + eatNod - shy * 0.16, dt);
    this.head.y = 176 - (bob - hy) * 0.6 - br * 60 + sleep * 6 + (p.body === 'gaze' ? -4 : 0) + (busy ? 8 : 0) + shy * 6;
    this.head.x = 120 + lk * 3 - shy * 5;
    this.blush.alpha = shy;

    if (p.stroke) { this.earS.kick(-p.stroke * 0.05); this.squash.kick(-Math.abs(p.stroke) * 0.008); this.petGlow = 1; }
    this.petGlow = Math.max(0, this.petGlow - dt * 0.8);
    if (Math.random() < dt * 0.25 && !sleeping) this.earS.kick((Math.random() - 0.5) * 5);
    const ear = this.earS.step(-(this.headRot.v * 0.02) - (petting ? 0.18 : 0) - sleep * 0.12, dt);
    this.rot('earL', -ear);
    this.rot('earR', ear);

    // tail: idle sway, walk counter-swing, happy wag
    const wag = petting || this.petGlow > 0.2 ? Math.sin(t * 9) * 0.22 : 0;
    this.rot('tail', this.tailS.step(Math.sin(t * 1.4) * 0.09 + s * 0.08 * amp + wag - sleep * 0.15, dt));

    // face layers
    this.blinkT -= dt;
    if (this.blinkT <= 0 && !this.blinking) { this.blinking = 0.13; this.blinkT = 2.4 + Math.random() * 3.5; }
    if (this.blinking) this.blinking = Math.max(0, this.blinking - dt);
    let face: Face = p.face;
    if (sleeping) face = 'closed';
    else if (petting && face !== 'shy') face = 'happy';
    let [eye, mouth] = FACE_LAYERS[face];
    if (this.blinking && (face === 'normal' || face === 'sad')) eye = 'eye-c';
    if (petting && Math.sin(t * 3) > 0.7) mouth = 'mouth-o';
    for (const [role, hs] of this.faces) for (const h of hs) h.visible = role === eye || role === mouth;

    // shadow & ring
    const lift = Math.min(1, -this.hopY / 140);
    this.shadow.scale.set(1 - lift * 0.35 + sleep * 0.2 + lie * 0.5, 1 - lift * 0.35);
    this.shadow.alpha = 1 - lift * 0.5;
    this.ring.visible = p.selected && !this.bare;
    this.shadow.visible = !this.bare;
    if (p.selected) this.ring.alpha = 0.7 + Math.sin(t * 3) * 0.2;

    // sleep z's
    if (sleeping && !this.bare && this.zzz.length < 3 && Math.random() < dt * 0.8) {
      const z = new Text({ text: 'z', style: { fontFamily: 'Nunito, sans-serif', fontSize: 30, fontWeight: '800', fill: 0x7d8fbf } });
      z.anchor.set(0.5);
      z.position.set((60 + lie * 30) * (p.facing || 1), (-this.top + 20) * (1 - lie * 0.45));
      (z as any).life = 0;
      this.view.addChild(z);
      this.zzz.push(z);
    }
    for (const z of this.zzz) {
      const l = ((z as any).life += dt);
      z.y = (-this.top + 20) * (1 - this.lieS.x * 0.45) - l * 34;
      z.x += Math.sin(l * 3) * 0.6;
      z.alpha = Math.max(0, 1 - l / 2.4);
      z.scale.set(0.8 + l * 0.25);
    }
    this.zzz = this.zzz.filter((z) => ((z as any).life > 2.4 || !sleeping ? (z.destroy(), false) : true));
    this.last = p.body;
  }

  destroy() { this.view.destroy({ children: true }); }
}
