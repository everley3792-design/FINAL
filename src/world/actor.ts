/**
 * Actor = a character living on the island: position, locomotion, an action
 * queue (player commands first), and a temporary P2 brain (wander / sit /
 * nap / look around). P3 replaces `think()` with the Utility AI; everything
 * else (locomotion, queue, rig driving) stays.
 */
import { Container, Graphics, Text } from 'pixi.js';
import type { CharacterRecord } from '../sim/character';
import { CatRig, type Body, type Face, type Pose, type Rig } from '../render/rig';
import { ISLAND } from '../render/island';

export interface ActorCtx {
  night: boolean;
  others: Actor[];
  /** Screen-space overlay for bubbles (above world and lighting). */
  overlay: Container;
  toScreen(x: number, y: number): { x: number; y: number };
  /** island scale (px per world unit) */
  scale: number;
  screenW: number;
}

export type Command =
  | { k: 'walk'; x: number; y: number }
  | { k: 'hop' }
  | { k: 'sit'; dur?: number }
  | { k: 'sleep'; dur?: number }
  | { k: 'wake' }
  | { k: 'wave' }
  | { k: 'pet' };

/** Static obstacles in island coords (ellipses). Filled by the world. */
export const OBSTACLES: { x: number; y: number; rx: number; ry: number }[] = [];

export function walkable(x: number, y: number, margin = 0): boolean {
  const ex = x / (ISLAND.rx * 0.86 - margin), ey = y / (ISLAND.ry * 0.8 - margin * 0.5);
  if (ex * ex + ey * ey > 1) return false;
  for (const o of OBSTACLES) {
    const dx = (x - o.x) / (o.rx + margin), dy = (y - o.y) / (o.ry + margin * 0.5);
    if (dx * dx + dy * dy < 1) return false;
  }
  return true;
}

/** Straight segment check, sampled. */
export function clearPath(x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
  for (let i = 1; i <= n; i++) if (!walkable(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false;
  return true;
}

export function randomSpot(rand = Math.random): { x: number; y: number } {
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.95;
    const x = Math.cos(a) * ISLAND.rx * 0.8 * r, y = Math.sin(a) * ISLAND.ry * 0.74 * r;
    if (walkable(x, y, 6)) return { x, y };
  }
  return { x: 0, y: 40 };
}

const slider = (c: CharacterRecord, k: string) => (c.persona.sliders[k] ?? 50) / 100;

export class Actor {
  view = new Container();
  rig: Rig;
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  facing = 1;
  body: Body = 'idle';
  face: Face = 'normal';
  look = 0;
  selected = false;
  controlled = false;

  private queue: Command[] = [];
  private cur: Command | null = null;
  private timer = 0;
  private thinkIn = 1 + Math.random() * 2;
  private stroke = 0;
  private petMeter = 0;
  private bubble?: Container;
  private bubbleLife = 0;
  private lookT = 0;
  /** Simple affect for P2 (P3 replaces with needs + moodlets). */
  mood = 0.6;

  constructor(public rec: CharacterRecord, rig?: Rig) {
    this.rig = rig ?? new CatRig(rec.look);
    this.view.addChild(this.rig.view);
    const p = rec.pos && walkable(rec.pos.x, rec.pos.y) ? rec.pos : randomSpot();
    this.x = p.x;
    this.y = p.y;
    this.view.scale.set(rec.scale || 1);
    this.syncView();
  }

  /** Personality-scaled walking speed (units/s). */
  get speed() {
    return 38 + slider(this.rec, 'pace') * 30 + slider(this.rec, 'lively') * 12;
  }

  // ------------------------------------------------------------ commands

  command(c: Command, replace = true) {
    if (replace) {
      this.queue = [c];
      this.end();
    } else this.queue.push(c);
  }

  private end() {
    this.cur = null;
    this.timer = 0;
    if (this.body !== 'sleep') this.body = 'idle';
  }

  get busy() {
    return !!this.cur || this.queue.length > 0;
  }

  /** Called by input while the player strokes the character. */
  petStroke(dy: number) {
    this.stroke += dy;
    this.petMeter += Math.abs(dy);
    if (this.body === 'sleep') {
      if (this.petMeter > 160) { this.wake(); this.say(this.line('wake')); }
      return;
    }
    if (this.cur?.k !== 'pet') this.command({ k: 'pet' });
    this.timer = 0; // keep the pet action alive while strokes continue
    if (this.petMeter > 260) {
      this.petMeter = 0;
      this.mood = Math.min(1, this.mood + 0.08);
      this.say(this.line('pet'));
    }
  }

  private wake() {
    this.body = 'idle';
    this.face = 'surprised';
    this.timer = 0;
    this.cur = null;
    this.thinkIn = 1.2;
  }

  line(kind: string): string {
    const pool = this.rec.lines[kind] ?? [];
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : kind === 'pet' ? '嘿嘿～' : '……';
  }

  /** Only one bubble on screen at a time keeps the island readable (P3 adds a proper dialogue queue). */
  static speaking: Actor | null = null;

  say(text: string, life = 3.2) {
    const prev = Actor.speaking;
    if (prev && prev !== this && prev.bubble) { prev.bubble.destroy({ children: true }); prev.bubble = undefined; }
    Actor.speaking = this;
    this.bubble?.destroy({ children: true });
    const b = new Container();
    const t = new Text({ text, style: { fontFamily: 'Nunito, "Noto Sans TC", sans-serif', fontSize: 13, fontWeight: '700', fill: 0x3b352c, wordWrap: true, wordWrapWidth: 196, breakWords: true, lineHeight: 18 } });
    t.resolution = 2;
    const w = t.width + 20, h = t.height + 12;
    const g = new Graphics()
      .roundRect(-w / 2, -h, w, h, 12).fill({ color: 0xfffcf4, alpha: 0.96 })
      .poly([-6, -1, 6, -1, 0, 7]).fill({ color: 0xfffcf4, alpha: 0.96 });
    t.position.set(-t.width / 2, -h + 6);
    b.addChild(g, t);
    (b as any).w = w;
    (b as any).h = h;
    b.alpha = 0;
    this.bubble = b; // parented to the overlay on the next update
    this.bubbleLife = life;
  }

  // ------------------------------------------------------------ simulation

  update(dt: number, ctx: ActorCtx) {
    let tvx = 0, tvy = 0;
    if (!this.cur && this.queue.length) {
      this.cur = this.queue.shift()!;
      this.timer = 0;
      if (this.cur.k === 'wake') { this.wake(); this.cur = null; }
    }
    const c = this.cur;
    this.timer += dt;

    if (c) {
      switch (c.k) {
        case 'walk': {
          const dx = c.x - this.x, dy = c.y - this.y, d = Math.hypot(dx, dy);
          if (d < 3 || this.timer > 25) { this.end(); break; }
          // arrive: ease out over the last 30 units
          const sp = this.speed * Math.min(1, d / 30 + 0.25);
          tvx = (dx / d) * sp;
          tvy = (dy / d) * sp;
          this.body = 'walk';
          break;
        }
        case 'hop': this.body = 'hop'; if (this.timer > 0.75) this.end(); break;
        case 'wave': this.body = 'wave'; this.face = 'happy'; if (this.timer > 1.6) { this.face = 'normal'; this.end(); } break;
        case 'sit': this.body = 'sit'; if (this.timer > (c.dur ?? 8)) this.end(); break;
        case 'sleep': this.body = 'sleep'; if (this.timer > (c.dur ?? 40)) { this.wake(); } break;
        case 'pet': this.body = 'pet'; if (this.timer > 1.1) { this.end(); this.face = 'happy'; this.thinkIn = 1.5; } break;
      }
    } else if (this.body !== 'sleep') {
      if (this.body !== 'sit') this.body = 'idle';
      if (!this.controlled) {
        this.thinkIn -= dt;
        if (this.thinkIn <= 0) this.think(ctx);
      }
    }
    if (this.face !== 'normal' && !c && this.timer > 2) this.face = 'normal';

    // separation from other actors (soft)
    for (const o of ctx.others) {
      if (o === this) continue;
      const dx = this.x - o.x, dy = (this.y - o.y) * 1.6, d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 26) { tvx += (dx / d) * (26 - d) * 2.2; tvy += (dy / d) * (26 - d) * 1.2; }
    }

    // acceleration → anticipation on start, glide on stop
    const acc = Math.min(1, dt * 7);
    this.vx += (tvx - this.vx) * acc;
    this.vy += (tvy - this.vy) * acc;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt;
    if (walkable(nx, ny)) { this.x = nx; this.y = ny; }
    else if (walkable(nx, this.y)) { this.x = nx; this.vy = 0; }
    else if (walkable(this.x, ny)) { this.y = ny; this.vx = 0; }
    else { this.vx = this.vy = 0; if (c?.k === 'walk') this.end(); }
    // turn only while really walking, with hysteresis, so separation nudges never flip-flop
    if (this.body === 'walk' && Math.abs(this.vx) > 12 && Math.abs(this.vx) > Math.abs(this.vy) * 0.35) this.facing = Math.sign(this.vx);

    // idle glances
    this.lookT -= dt;
    if (this.lookT <= 0) { this.look = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2; this.lookT = 1.5 + Math.random() * 3; }

    const pose: Pose = { body: this.body, face: this.face, vx: this.vx, vy: this.vy, facing: this.facing, look: this.body === 'walk' ? 0 : this.look, stroke: this.stroke, selected: this.selected };
    this.stroke = 0;
    this.petMeter = Math.max(0, this.petMeter - dt * 60);
    this.rig.update(dt, pose);

    if (this.bubble) {
      this.bubbleLife -= dt;
      const b = this.bubble;
      b.alpha = Math.min(1, b.alpha + dt * 6, this.bubbleLife * 2);
      if (!b.parent) ctx.overlay.addChild(b);
      // screen space: constant size, above the head, clamped inside the screen
      const head = ctx.toScreen(this.x, this.y - 84 * (this.rec.scale || 1));
      const half = (b as any).w / 2 + 8;
      b.x = Math.max(half, Math.min(ctx.screenW - half, head.x));
      b.y = Math.max((b as any).h + 70, head.y) - Math.min(1, b.alpha) * 4;
      b.visible = this.view.visible;
      if (this.bubbleLife <= 0) { b.destroy({ children: true }); this.bubble = undefined; if (Actor.speaking === this) Actor.speaking = null; }
    }
    this.syncView();
  }

  private think(ctx: { night: boolean }) {
    const lively = slider(this.rec, 'lively'), social = slider(this.rec, 'social');
    const sleepy = this.rec.persona.traits.includes('sleepy');
    const r = Math.random();
    const napChance = (ctx.night ? 0.55 : 0.04) + (sleepy ? 0.12 : 0);
    if (r < napChance) this.command({ k: 'sleep', dur: ctx.night ? 120 : 30 + Math.random() * 30 });
    else if (r < napChance + 0.12 * (1 - lively)) this.command({ k: 'sit', dur: 5 + Math.random() * 8 });
    else if (r < napChance + 0.18 && lively > 0.5) this.command({ k: 'hop' });
    else {
      const p = randomSpot();
      if (clearPath(this.x, this.y, p.x, p.y)) this.command({ k: 'walk', x: p.x, y: p.y });
    }
    if (Math.random() < 0.08 + social * 0.06) this.say(this.line('idle'));
    this.thinkIn = 2 + Math.random() * 4 * (1.2 - lively);
  }

  private syncView() {
    this.view.position.set(this.x, this.y);
    this.view.zIndex = this.y;
  }

  /** Point test in island coords. */
  hitTest(x: number, y: number): boolean {
    const s = this.rec.scale || 1, h = this.rig.hit;
    const dx = (x - this.x) / (h.rx * s), dy = (y - (this.y + h.cy * s)) / (h.ry * s);
    return dx * dx + dy * dy <= 1;
  }

  persist() {
    this.rec.pos = { x: Math.round(this.x), y: Math.round(this.y) };
  }
}
