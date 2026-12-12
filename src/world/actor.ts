/**
 * Actor = a character's body in the world: place (island / inside the house),
 * position, locomotion, a command queue and rig driving. It has no opinions —
 * the Sim (Utility AI) decides via the `brain` hook and tags commands so it
 * can tell when its plan finished or was interrupted by the player.
 */
import { Container, Graphics, Text } from 'pixi.js';
import type { CharacterRecord } from '../sim/character';
import type { Body, Face, Pose, Rig } from '../render/rig';
import { clearPath, detour, persp, randomSpot, walkable, type Place } from './space';
import { SPOT } from './spots';
import { arrival, LOC } from './locations';

export { clearPath, randomSpot, walkable } from './space';

export interface ActorCtx {
  night: boolean;
  /** actors sharing this actor's place */
  others: Actor[];
  /** Screen-space overlay for bubbles (above world and lighting). */
  overlay: Container;
  toScreen(x: number, y: number): { x: number; y: number };
  screenW: number;
  /** place currently on screen */
  viewPlace: Place;
}

export type Command = (
  /** `via`: already routed (a detour leg, or the leg after one); `stuck`: rerouted once after getting stuck */
  | { k: 'walk'; x: number; y: number; via?: boolean; stuck?: boolean }
  | { k: 'hop' }
  | { k: 'sit'; dur?: number }
  | { k: 'sleep'; dur?: number }
  | { k: 'wake' }
  | { k: 'wave' }
  | { k: 'pet' }
  /** hold a body pose for `dur` seconds (Infinity = until replaced) */
  | { k: 'act'; body: Body; face?: Face; dur: number; facing?: 1 | -1; lookAt?: string; elev?: number }
  /** go through the house door (fade out at one side, appear at the other) */
  | { k: 'enter' }
  | { k: 'exit' }
  /** Leave through a town gate and appear at the linked place. */
  | { k: 'travel'; to: Place }
) & { tag?: string };

const slider = (c: CharacterRecord, k: string) => (c.persona.sliders[k] ?? 50) / 100;

/** Fallback brain (no sim attached): gentle wandering. */
function wander(a: Actor) {
  const p = randomSpot(a.place);
  if (clearPath(a.x, a.y, p.x, p.y, a.place)) a.command({ k: 'walk', x: p.x, y: p.y });
}

export class Actor {
  view = new Container();
  rig: Rig;
  place: Place = 'out';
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
  /** Utility-AI hook, called when idle and autonomous. */
  brain?: (a: Actor) => void;
  /** Called when the player strokes the character (sim: moodlets / bonding). */
  onPetted?: (a: Actor) => void;
  /** Called after the actor changes place (stage re-parents the view). */
  onPlace?: (a: Actor) => void;
  /** tag of the command that last ended, and whether it ran to completion */
  lastEnd: { tag?: string; ok: boolean } = { ok: true };
  culled = false;
  speedMul = 1;
  /** height above the floor (resting on a bed or cushion) */
  elev = 0;
  /** sticky expression set by the sim (sad, grumpy, …) when nothing else overrides */
  baseFace: Face = 'normal';
  /** face shown while being petted ('shy' for bashful characters) */
  petFace: Face = 'happy';
  private fade = 1;
  private stroke = 0;
  private petMeter = 0;
  private bubble?: Container;
  private bubbleLife = 0;
  private lookT = 0;

  constructor(public rec: CharacterRecord, rig: Rig) {
    this.rig = rig;
    this.view.addChild(this.rig.view);
    const pl: Place = rec.place && LOC.has(rec.place) ? rec.place : 'out';
    const ok = !!rec.pos && walkable(rec.pos.x, rec.pos.y, pl);
    const p = ok ? rec.pos! : randomSpot('out');
    this.place = ok ? pl : 'out';
    this.x = p.x;
    this.y = p.y;
    this.syncView();
  }

  /** True while inside the house (the island view doesn't show them). */
  get hidden() { return this.place === 'home'; }

  /** Personality-scaled walking speed (world units/s). */
  get speed() {
    return (105 + slider(this.rec, 'pace') * 80 + slider(this.rec, 'lively') * 35) * this.speedMul * persp(this.y, this.place);
  }

  /** seconds spent close to a walk target without getting closer */
  private stall = 0;

  /** Tag of the running or queued plan (undefined = idle / untagged). */
  get curTag(): string | undefined {
    return this.cur?.tag ?? this.queue[0]?.tag;
  }

  // ------------------------------------------------------------ commands

  command(c: Command, replace = true) {
    if (replace) this.plan([c]);
    else this.queue.push(c);
  }

  /** Replace everything with a sequence of commands (interrupts the current one). */
  plan(cs: Command[]) {
    if (this.cur) this.lastEnd = { tag: this.cur.tag, ok: false };
    this.queue = [...cs];
    this.cur = null;
    this.timer = 0;
    if (this.body !== 'sleep') this.body = 'idle';
  }

  private end(ok = true) {
    if (this.cur) this.lastEnd = { tag: this.cur.tag, ok };
    this.cur = null;
    this.timer = 0;
    this.stall = 0;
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
      this.onPetted?.(this);
      this.say(this.line('pet'));
    }
  }

  private wake() {
    if (this.cur) this.lastEnd = { tag: this.cur.tag, ok: this.cur.k === 'sleep' };
    this.body = 'idle';
    this.face = 'surprised';
    this.timer = 0;
    this.cur = null;
    this.thinkIn = 1.2;
  }

  /** Small emoji thought bubble; never steals the stage from a real line. */
  emote(e: string) {
    if (Actor.speaking && Actor.speaking !== this && Actor.speaking.bubble) return;
    this.say(e, 1.8);
  }

  line(kind: string): string {
    const pool = this.rec.lines[kind] ?? [];
    return pool.length ? pool[Math.floor(Math.random() * pool.length)] : kind === 'pet' ? '嘿嘿～' : '……';
  }

  /** Only one bubble on screen at a time keeps the scene readable. */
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

  /** Move to the other side of the house door. */
  private crossDoor(to: Place) {
    const d = SPOT.get(to === 'home' ? 'idoor' : 'door')!.use[0];
    this.place = to;
    this.x = d.x;
    this.y = d.y + (to === 'home' ? 30 : 20);
    this.vx = this.vy = 0;
    this.onPlace?.(this);
  }

  /** Appear at `to`, next to the gate that leads back to where we came from. */
  private crossGate(to: Place) {
    let p = arrival(to, this.place);
    if (!walkable(p.x, p.y, to)) {
      // nudge toward the place centre until we stand on its floor
      const c = randomSpot(to);
      for (let i = 1; i <= 10 && !walkable(p.x, p.y, to); i++) p = { x: p.x + (c.x - p.x) * 0.2, y: p.y + (c.y - p.y) * 0.2 };
      if (!walkable(p.x, p.y, to)) p = c;
    }
    this.place = to;
    this.x = p.x;
    this.y = p.y;
    this.vx = this.vy = 0;
    this.onPlace?.(this);
  }

  // ------------------------------------------------------------ simulation

  update(dt: number, ctx: ActorCtx) {
    let tvx = 0, tvy = 0;
    if (!this.cur && this.queue.length) {
      this.cur = this.queue.shift()!;
      this.timer = 0;
      if (this.cur.k === 'wake') { this.wake(); this.cur = null; }
      // something in the way (a wardrobe, a stall): go around it via one waypoint
      const w = this.cur;
      if (w?.k === 'walk' && !w.via && !clearPath(this.x, this.y, w.x, w.y, this.place, 6, 16)) {
        const p = detour(this.x, this.y, w.x, w.y, this.place);
        if (p) { this.queue.unshift({ ...w, via: true }); this.cur = { k: 'walk', x: p.x, y: p.y, tag: w.tag, via: true }; }
      }
    }
    const c = this.cur;
    this.timer += dt;
    let crossing = false;
    const elevTo = c?.k === 'act' ? c.elev ?? 0 : 0;
    this.elev += (elevTo - this.elev) * Math.min(1, dt * 5);

    if (c) {
      switch (c.k) {
        case 'walk': {
          const dx = c.x - this.x, dy = c.y - this.y, d = Math.hypot(dx, dy);
          if (d < 6 || this.timer > 30) { this.end(d < 40); break; }
          // nearly there but held off (someone else is standing on the spot): close enough
          this.stall = d < 44 && Math.hypot(this.vx, this.vy) < 30 ? this.stall + dt : 0;
          if (this.stall > 0.7) { this.end(true); break; }
          const sp = this.speed * Math.min(1, d / 70 + 0.25);
          tvx = (dx / d) * sp;
          tvy = (dy / d) * sp;
          this.body = 'walk';
          break;
        }
        case 'hop': this.body = 'hop'; if (this.timer > 0.75) this.end(); break;
        case 'wave': this.body = 'wave'; this.face = 'happy'; if (this.timer > 1.6) { this.face = this.baseFace; this.end(); } break;
        case 'sit': this.body = 'sit'; if (this.timer > (c.dur ?? 8)) this.end(); break;
        case 'sleep': this.body = 'sleep'; if (this.timer > (c.dur ?? 40)) { this.wake(); } break;
        case 'pet': this.body = 'pet'; this.face = this.petFace; if (this.timer > 1.1) { this.end(); this.thinkIn = 1.5; } break;
        case 'act': {
          this.body = c.body;
          if (c.face) this.face = c.face;
          if (c.facing) this.facing = c.facing;
          if (c.lookAt) { const o = ctx.others.find((x) => x.rec.id === c.lookAt); if (o && Math.abs(o.x - this.x) > 8) this.facing = Math.sign(o.x - this.x); }
          if (this.timer > c.dur) { this.face = this.baseFace; this.end(); }
          break;
        }
        case 'enter':
        case 'exit': {
          const to: Place = c.k === 'enter' ? 'home' : 'out';
          if (this.place === to) { this.end(); break; }
          crossing = true;
          this.body = 'idle';
          this.fade = Math.max(0, 1 - this.timer / 0.35);
          if (this.timer > 0.4) { this.crossDoor(to); this.fade = 0; this.end(); }
          break;
        }
        case 'travel': {
          if (this.place === c.to) { this.end(); break; }
          crossing = true;
          this.body = 'walk';
          this.fade = Math.max(0, 1 - this.timer / 0.35);
          if (this.timer > 0.4) { this.crossGate(c.to); this.fade = 0; this.end(); }
          break;
        }
      }
    } else if (this.body !== 'sleep') {
      if (this.body !== 'sit') this.body = 'idle';
      this.thinkIn -= dt;
      if (this.thinkIn <= 0) {
        this.thinkIn = 1.5 + Math.random() * 2.5;
        if (!this.controlled) (this.brain ?? wander)(this);
      }
    }
    if (!c && this.timer > 2) this.face = this.baseFace;
    if (!crossing && this.fade < 1) this.fade = Math.min(1, this.fade + dt * 4);

    // soft separation from others in the same place
    for (const o of ctx.others) {
      if (o === this || o.place !== this.place) continue;
      const dx = this.x - o.x, dy = (this.y - o.y) * 1.8, d = Math.hypot(dx, dy), R = 70 * persp(this.y, this.place);
      if (d > 0.01 && d < R) { tvx += (dx / d) * (R - d) * 2.2; tvy += (dy / d) * (R - d) * 1.1; }
    }

    const acc = Math.min(1, dt * 7);
    this.vx += (tvx - this.vx) * acc;
    this.vy += (tvy - this.vy) * acc;
    const nx = this.x + this.vx * dt, ny = this.y + this.vy * dt, pl = this.place;
    if (walkable(nx, ny, pl)) { this.x = nx; this.y = ny; }
    else if (walkable(nx, this.y, pl)) { this.x = nx; this.vy = 0; }
    else if (walkable(this.x, ny, pl)) { this.y = ny; this.vx = 0; }
    else {
      this.vx = this.vy = 0;
      if (c?.k === 'walk' && this.timer > 0.6) {
        // stuck against something: once per walk, look for a way around from here
        const p = !c.stuck ? detour(this.x, this.y, c.x, c.y, this.place) : null;
        if (p) { this.queue.unshift({ ...c, via: true, stuck: true }); this.cur = { k: 'walk', x: p.x, y: p.y, tag: c.tag, via: true, stuck: true }; this.timer = 0; }
        else this.end(false);
      }
    }
    if (this.body === 'walk' && Math.abs(this.vx) > 30 && Math.abs(this.vx) > Math.abs(this.vy) * 0.35) this.facing = Math.sign(this.vx);

    this.lookT -= dt;
    if (this.lookT <= 0) { this.look = Math.random() < 0.4 ? 0 : (Math.random() - 0.5) * 2; this.lookT = 1.5 + Math.random() * 3; }

    const pose: Pose = { body: this.body, face: this.face, vx: this.vx, vy: this.vy, facing: this.facing, look: this.body === 'walk' ? 0 : this.look, stroke: this.stroke, selected: this.selected };
    this.stroke = 0;
    this.petMeter = Math.max(0, this.petMeter - dt * 60);
    this.rig.update(dt, pose);
    this.view.alpha = this.fade;

    const onScreen = ctx.viewPlace === this.place && !this.culled;
    if (this.bubble) {
      this.bubbleLife -= dt;
      const b = this.bubble;
      b.alpha = Math.min(1, b.alpha + dt * 6, this.bubbleLife * 2);
      if (!b.parent) ctx.overlay.addChild(b);
      const head = ctx.toScreen(this.x, this.y - (this.rig.top ?? 84) * this.view.scale.y - 6);
      const half = (b as any).w / 2 + 8;
      b.x = Math.max(half, Math.min(ctx.screenW - half, head.x));
      b.y = Math.max((b as any).h + 70, head.y) - Math.min(1, b.alpha) * 4;
      b.visible = onScreen;
      if (this.bubbleLife <= 0) { b.destroy({ children: true }); this.bubble = undefined; if (Actor.speaking === this) Actor.speaking = null; }
    }
    this.syncView();
  }

  private syncView() {
    this.view.position.set(this.x, this.y - this.elev);
    this.view.scale.set((this.rec.scale || 1) * persp(this.y, this.place));
    this.view.zIndex = this.y;
  }

  /** Point test in world coords. */
  hitTest(x: number, y: number): boolean {
    const s = this.view.scale.x, h = this.rig.hit;
    const dx = (x - this.x) / (h.rx * s), dy = (y - (this.y + h.cy * s)) / (h.ry * s);
    return dx * dx + dy * dy <= 1;
  }

  persist() {
    this.rec.pos = { x: Math.round(this.x), y: Math.round(this.y) };
    this.rec.place = this.place;
  }
}
