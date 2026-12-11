/**
 * 小劇場 director. When a big relationship moment happens while the player is
 * watching, the two walk up to each other, the camera pushes in, letterbox
 * bars slide in and a short script plays (lines, poses, captions). Everything
 * the scene does is cosmetic: the sim already applied the outcome, so skipping
 * or never seeing a scene loses nothing.
 */
import { signal } from '@preact/signals';
import type { Actor } from './world/actor';
import { clearPath, walkable } from './world/actor';
import { fill, scriptsFor, type Beat, type SceneKind, type Script } from './content/theater';

export interface TheaterView { title: string; cap: string; sfx: string; who: string }

interface Host {
  actors(): Actor[];
  name(id: string): string;
  nameFor(by: string, of: string): string;
  /** stop the sim steering these characters (true) or give them back (false) */
  hold(ids: string[], on: boolean): void;
  camera(target: { x: number; y: number; z: number; place: Actor['place'] } | null): void;
  reduced(): boolean;
  rand(): number;
  /** the climax of a scene: a good moment for a photo */
  snap?: (title: string, ids: string[]) => void;
  /** a scene begins (a little chime) */
  cue?: () => void;
}

interface Running {
  s: Script;
  a: Actor;
  b: Actor;
  guests: Actor[];
  t: number;
  phase: 'gather' | 'play' | 'out';
  next: number;
  mid: { x: number; y: number };
  zoom: number;
  names: { a: string; b: string; na: string; nb: string };
  snapped?: boolean;
}

export class Theater {
  view = signal<TheaterView | null>(null);
  private queue: { kind: SceneKind; a: string; b: string }[] = [];
  private run: Running | null = null;
  /** scenes played this session (tests and the DEVLOG count on it) */
  played: SceneKind[] = [];

  constructor(private host: Host) {}

  get busy() { return !!this.run; }

  /** Ask for a scene; it plays when nothing else is on and both are on screen. */
  request(kind: SceneKind, a: string, b: string) {
    if (this.queue.length >= 3) return;
    this.queue.push({ kind, a, b });
  }

  skip() {
    if (this.run) this.finish();
  }

  update(dt: number) {
    if (!this.run) { this.start(); return; }
    const r = this.run;
    r.t += dt;
    if (r.phase === 'gather') {
      const there = !r.a.busy && !r.b.busy;
      if (there || r.t > 7) { r.phase = 'play'; r.t = 0; this.face(); }
      return;
    }
    if (r.phase === 'play') {
      while (r.next < r.s.beats.length && r.s.beats[r.next].t <= r.t) this.beat(r.s.beats[r.next++]);
      if (!r.snapped && r.t >= r.s.len * 0.62) { r.snapped = true; this.host.snap?.(r.s.title, [r.a.rec.id, r.b.rec.id]); }
      if (r.t >= r.s.len) this.finish();
    }
  }

  private start() {
    const q = this.queue.shift();
    if (!q) return;
    const A = this.host.actors();
    const a = A.find((x) => x.rec.id === q.a), b = A.find((x) => x.rec.id === q.b);
    // only when both are out and about together; otherwise the journal line is enough
    if (!a || !b || a.hidden || b.hidden || a.place !== b.place || a.body === 'sleep' || b.body === 'sleep' || a.controlled || b.controlled) return;
    const takes = scriptsFor(q.kind);
    if (!takes.length) return;
    const s = takes[Math.floor(this.host.rand() * takes.length)];
    const guests = s.guests ? A.filter((x) => x !== a && x !== b && x.place === a.place && !x.hidden && x.body !== 'sleep' && !x.controlled) : [];
    // a patch of open ground near them where both can stand `gap` apart, face to face
    const half = s.gap / 2;
    const left = a.x <= b.x ? a : b, right = left === a ? b : a;
    const mid = this.findStage(left, right, half);
    this.host.hold([a, b, ...guests].map((x) => x.rec.id), true);
    this.host.cue?.();
    for (const [x, tx] of [[left, mid.x - half], [right, mid.x + half]] as const) {
      x.plan(clearPath(x.x, x.y, tx, mid.y, x.place) ? [{ k: 'walk', x: tx, y: mid.y }] : []);
    }
    guests.forEach((g, i) => {
      const gx = mid.x + (i - (guests.length - 1) / 2) * 70, gy = mid.y - 70;
      g.plan(clearPath(g.x, g.y, gx, gy, g.place) ? [{ k: 'walk', x: gx, y: gy }] : []);
    });
    const names = { a: this.host.name(q.a), b: this.host.name(q.b), na: this.host.nameFor(q.b, q.a), nb: this.host.nameFor(q.a, q.b) };
    this.run = { s, a, b, guests, t: 0, phase: 'gather', next: 0, mid, zoom: s.zoom, names };
    this.played.push(q.kind);
    this.host.camera({ x: mid.x, y: mid.y - 50, z: this.host.reduced() ? 1.4 : s.zoom, place: a.place });
    this.view.value = { title: s.title, cap: '', sfx: '', who: `${names.a} × ${names.b}` };
    // the stage is the point: close any sheet covering it
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('ocs:scene'));
  }

  private findStage(l: Actor, r: Actor, half: number) {
    const cx = (l.x + r.x) / 2, cy = (l.y + r.y) / 2;
    const offs = [[0, 0], [0, 60], [0, -60], [80, 0], [-80, 0], [0, 120], [110, 60], [-110, 60], [0, -120], [160, 0], [-160, 0]];
    for (const [dx, dy] of offs) {
      const x = cx + dx, y = cy + dy;
      if (!walkable(x - half, y, l.place, 24) || !walkable(x + half, y, l.place, 24) || !walkable(x, y, l.place, 24)) continue;
      if (clearPath(l.x, l.y, x - half, y, l.place) && clearPath(r.x, r.y, x + half, y, r.place)) return { x, y };
    }
    return { x: cx, y: cy };
  }

  /** both turn to each other */
  private face() {
    const r = this.run!;
    r.a.plan([{ k: 'act', body: 'idle', dur: 0.4, lookAt: r.b.rec.id }]);
    r.b.plan([{ k: 'act', body: 'idle', dur: 0.4, lookAt: r.a.rec.id }]);
    for (const g of r.guests) g.plan([{ k: 'act', body: 'idle', dur: 0.4, lookAt: r.a.rec.id }]);
  }

  private beat(bt: Beat) {
    const r = this.run!;
    const who = bt.who === 'both' ? [r.a, r.b] : bt.who === 'guests' ? r.guests : bt.who === 'b' ? [r.b] : bt.who === 'a' ? [r.a] : [];
    for (const x of who) {
      const other = x === r.a ? r.b : r.a;
      const cmds: Parameters<Actor['plan']>[0] = [];
      if (bt.step) {
        const dir = Math.sign(other.x - x.x) || 1;
        const tx = x.x + dir * bt.step;
        if (clearPath(x.x, x.y, tx, x.y, x.place)) cmds.push({ k: 'walk', x: tx, y: x.y });
      }
      if (bt.body === 'hop') cmds.push({ k: 'hop' });
      else if (bt.body === 'wave') cmds.push({ k: 'wave' });
      if (bt.body !== 'hop' && bt.body !== 'wave' && (bt.body || bt.face)) cmds.push({ k: 'act', body: bt.body ?? 'idle', face: bt.face, dur: bt.dur ?? 2, lookAt: other.rec.id });
      if (cmds.length) x.plan(cmds);
    }
    const text = (t: string) => fill(t, r.names);
    if (bt.say) {
      if (bt.who === 'guests') r.guests.forEach((g, i) => setTimeout(() => this.run && g.say(text(bt.say!), 2.2), i * 260));
      else who[0]?.say(text(bt.say), 2.8);
    } else if (bt.emote) {
      if (bt.who === 'both' || bt.who === 'guests') who.forEach((x, i) => setTimeout(() => this.run && x.say(bt.emote!, 1.8), i * 200));
      else who[0]?.say(bt.emote, 1.8);
    }
    if (bt.zoom && !this.host.reduced()) {
      r.zoom = Math.max(1.1, Math.min(2.8, r.zoom + bt.zoom));
      this.host.camera({ x: r.mid.x, y: r.mid.y - 50, z: r.zoom, place: r.a.place });
    }
    if (bt.cap || bt.sfx) {
      const v = this.view.value!;
      this.view.value = { ...v, cap: bt.cap ? text(bt.cap) : v.cap, sfx: bt.sfx ?? (bt.cap ? '' : v.sfx) };
    }
  }

  private finish() {
    const r = this.run!;
    this.run = null;
    this.host.camera(null);
    this.host.hold([r.a, r.b, ...r.guests].map((x) => x.rec.id), false);
    this.view.value = null;
  }
}
