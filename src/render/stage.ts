/**
 * World stage — the ONE render loop. Owns every per-frame visual write.
 * Simulation and UI never touch the canvas; they change data, and this loop
 * reads it. Static layers are built once; per frame only ambient motion,
 * light grading (lerped) and particles update.
 */
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { GameClock, Weather } from '../core/clock';
import type { RenderBudget } from '../core/quality';
import { gradeAt, lerpColor, type Grade } from './palette';
import { cloudTex, dotTex, glowTex, rampTex, streakTex } from './textures';
import { buildHouse, buildIsland, buildProp, buildTree, ISLAND } from './island';
import { SPOTS } from '../world/spots';
import { hash01 } from '../core/clock';
import { Actor, OBSTACLES } from '../world/actor';

interface Particle { s: Sprite; vx: number; vy: number }

export class Stage {
  app = new Application();
  private sky = new Container();
  private skyTop!: Sprite;
  private skyBottom!: Sprite;
  private sun!: Sprite;
  private moon!: Sprite;
  private stars = new Container();
  private clouds: { s: Sprite; v: number }[] = [];
  private sea!: Sprite;
  private waves: Graphics[] = [];
  /** Depth-sorted world layer (props + characters). */
  world = new Container();
  private island = new Container();
  private trees: Container[] = [];
  private house!: Container;
  private props: (Container & { anim?: (t: number) => void })[] = [];
  /** someone is home (house windows glow at night) */
  homeCount = 0;
  private ambient!: Sprite;
  private fx = new Container();
  /** Screen-space overlay (speech bubbles, markers): not zoomed, not tinted. */
  overlay = new Container();
  private particles: Particle[] = [];
  private grade?: Grade;
  private budget!: RenderBudget;
  private weather: Weather = 'clear';
  private t = 0;
  private reduced = false;
  actors: Actor[] = [];
  /** Camera: zoom over the fit scale, pan in screen px. */
  cam = { zoom: 1.6, px: 0, py: 0, fit: 1, followId: null as string | null, userAt: 0 };
  onTick?: (dt: number) => void;

  constructor(private clock: GameClock) {}

  async init(host: HTMLElement, budget: RenderBudget) {
    this.budget = budget;
    await this.app.init({
      resizeTo: host,
      antialias: true,
      backgroundAlpha: 0,
      resolution: Math.min(2, (window.devicePixelRatio || 1) * budget.resolution),
      autoDensity: true,
      powerPreference: 'low-power',
    });
    host.appendChild(this.app.canvas);
    this.build();
    this.applyBudget(budget);
    this.app.ticker.add((tk) => this.frame(tk.deltaMS / 1000));
    window.addEventListener('resize', () => this.layout());
    document.addEventListener('visibilitychange', () => {
      document.hidden ? this.app.ticker.stop() : this.app.ticker.start();
    });
    this.layout();
  }

  setReducedMotion(r: boolean) {
    this.reduced = r;
  }

  applyBudget(b: RenderBudget) {
    this.budget = b;
    this.app.ticker.maxFPS = b.fps;
    const res = Math.min(2, (window.devicePixelRatio || 1) * b.resolution);
    if (this.app.renderer.resolution !== res) {
      this.app.renderer.resolution = res;
      this.layout();
    }
    this.setWeather(this.weather, true);
  }

  private build() {
    const W = Texture.WHITE;
    this.skyTop = new Sprite(W);
    this.skyBottom = new Sprite(rampTex());
    this.sky.addChild(this.skyTop, this.skyBottom);

    for (let i = 0; i < 40; i++) {
      const s = new Sprite(dotTex());
      s.anchor.set(0.5);
      s.scale.set(0.25 + hash01(i * 7) * 0.35);
      (s as any).fx = hash01(i * 3);
      (s as any).fy = hash01(i * 5) * 0.55;
      this.stars.addChild(s);
    }
    this.sky.addChild(this.stars);

    this.sun = new Sprite(glowTex());
    this.sun.anchor.set(0.5);
    this.sun.tint = 0xfff1c9;
    this.moon = new Sprite(glowTex());
    this.moon.anchor.set(0.5);
    this.moon.tint = 0xe6ecff;
    this.sky.addChild(this.sun, this.moon);

    for (let i = 0; i < 5; i++) {
      const s = new Sprite(cloudTex(i));
      s.anchor.set(0.5);
      s.alpha = 0.92;
      this.clouds.push({ s, v: 4 + hash01(i * 11) * 6 });
      this.sky.addChild(s);
    }

    this.sea = new Sprite(W);
    for (let i = 0; i < 6; i++) {
      const g = new Graphics();
      for (let k = 0; k < 8; k++) g.moveTo(k * 90, 0).quadraticCurveTo(k * 90 + 22, -4, k * 90 + 44, 0);
      g.stroke({ color: 0xffffff, width: 2.5, alpha: 0.5 });
      this.waves.push(g);
    }

    this.island.addChild(buildIsland());
    this.house = buildHouse(1);
    this.house.position.set(-60, -40);
    const spots: [number, number, 'pine' | 'round', number][] = [
      [-230, -30, 'pine', 1.05], [-180, 40, 'round', 0.9], [190, -50, 'pine', 0.95],
      [240, 20, 'round', 1], [120, -95, 'round', 0.8], [-110, -100, 'pine', 0.8],
    ];
    for (const [x, y, k, s] of spots) {
      const t = buildTree(k, s, x);
      t.position.set(x, y);
      this.trees.push(t);
    }
    OBSTACLES.length = 0;
    OBSTACLES.push({ x: -60, y: -46, rx: 58, ry: 20 });
    for (const t of this.trees) OBSTACLES.push({ x: t.x, y: t.y, rx: 12, ry: 6 });
    for (const sp of SPOTS) {
      if (sp.id === 'door' || sp.id === 'fruit') continue;
      const p = buildProp(sp.id);
      p.position.set(sp.x, sp.y);
      this.props.push(p);
      if (sp.block) OBSTACLES.push({ x: sp.x, y: sp.y + (sp.block.dy ?? 0), rx: sp.block.rx, ry: sp.block.ry });
    }
    this.world.sortableChildren = true;
    for (const o of [this.house, ...this.trees, ...this.props]) {
      if (o.zIndex !== -1000) o.zIndex = o.y;
      this.world.addChild(o);
    }
    this.island.addChild(this.world);

    this.ambient = new Sprite(W);
    this.ambient.blendMode = 'multiply';

    const stage = this.app.stage;
    stage.addChild(this.sky, this.sea, ...this.waves, this.island, this.ambient, this.fx, this.overlay);
  }

  private layout() {
    const w = this.app.screen.width, h = this.app.screen.height;
    this.skyTop.width = w;
    this.skyTop.height = h;
    this.skyBottom.width = w;
    this.skyBottom.height = h * 0.62;
    const horizon = h * 0.4;
    this.sea.position.set(0, horizon);
    this.sea.width = w;
    this.sea.height = h - horizon;
    this.waves.forEach((g, i) => g.position.set(-90 + (i % 2) * 45, horizon + 20 + i * ((h - horizon) / 6)));
    this.cam.fit = Math.min(1.25, (w * 0.94) / (ISLAND.rx * 2.14));
    this.applyCamera();
    this.ambient.width = w;
    this.ambient.height = h;
    this.clouds.forEach((c, i) => c.s.position.set(hash01(i * 19) * w, h * (0.07 + hash01(i * 23) * 0.22)));
    this.stars.children.forEach((s: any) => s.position.set(s.fx * w, s.fy * h));
  }

  /** Island-local base anchor (where the island centre sits at zoom 1, pan 0). */
  private anchor() {
    const w = this.app.screen.width, h = this.app.screen.height;
    return { x: w / 2, y: Math.max(h * 0.4 + ISLAND.ry * this.cam.fit * 1.1, h * 0.56) };
  }

  applyCamera() {
    const c = this.cam, a = this.anchor();
    c.zoom = Math.max(1, Math.min(3, c.zoom));
    const s = c.fit * c.zoom;
    // clamp pan so the island can't be thrown off-screen
    const maxX = ISLAND.rx * s * 0.9, maxY = ISLAND.ry * s * 1.2;
    c.px = Math.max(-maxX, Math.min(maxX, c.px));
    c.py = Math.max(-maxY, Math.min(maxY, c.py));
    this.island.scale.set(s);
    this.island.position.set(a.x + c.px, a.y + c.py);
  }

  pan(dx: number, dy: number) {
    this.cam.px += dx;
    this.cam.py += dy;
    this.cam.userAt = performance.now();
    this.applyCamera();
  }

  zoomAt(f: number, sx: number, sy: number) {
    const before = this.toIsland(sx, sy);
    this.cam.zoom *= f;
    this.applyCamera();
    const after = this.toScreen(before.x, before.y);
    this.cam.px += sx - after.x;
    this.cam.py += sy - after.y;
    this.cam.userAt = performance.now();
    this.applyCamera();
  }

  toIsland(sx: number, sy: number) {
    const s = this.island.scale.x;
    return { x: (sx - this.island.x) / s, y: (sy - this.island.y) / s };
  }

  toScreen(x: number, y: number) {
    const s = this.island.scale.x;
    return { x: this.island.x + x * s, y: this.island.y + y * s };
  }

  addActor(a: Actor) {
    this.actors.push(a);
    this.world.addChild(a.view);
  }

  removeActor(a: Actor) {
    this.actors = this.actors.filter((x) => x !== a);
    a.view.destroy({ children: true });
  }

  pickActor(sx: number, sy: number): Actor | null {
    const p = this.toIsland(sx, sy);
    // Among overlapping hits prefer the one nearest the finger, with a small bias to the front-most.
    let best: Actor | null = null, bestScore = -Infinity;
    for (const a of this.actors) {
      if (!a.view.visible || !a.hitTest(p.x, p.y)) continue;
      const cy = a.y + a.rig.hit.cy * (a.rec.scale || 1);
      const score = -Math.hypot(p.x - a.x, (p.y - cy) * 0.8) + a.y * 0.15;
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  setWeather(w: Weather, force = false) {
    if (w === this.weather && !force) return;
    this.weather = w;
    for (const p of this.particles) p.s.destroy();
    this.particles = [];
    const rainy = w === 'rain' || w === 'storm';
    const snowy = w === 'snow';
    if (!rainy && !snowy) return;
    const n = Math.round((rainy ? (w === 'storm' ? 160 : 110) : 90) * this.budget.particles * (this.reduced ? 0.3 : 1));
    const W = this.app.screen.width, H = this.app.screen.height;
    for (let i = 0; i < n; i++) {
      const s = new Sprite(rainy ? streakTex() : dotTex());
      s.alpha = rainy ? 0.45 : 0.85;
      s.tint = rainy ? 0xdfe9f5 : 0xffffff;
      if (snowy) s.scale.set(0.4 + hash01(i) * 0.6);
      s.rotation = rainy ? 0.18 : 0;
      s.position.set(hash01(i * 13) * W, hash01(i * 29) * H);
      this.fx.addChild(s);
      this.particles.push({ s, vx: rainy ? -110 : 8 + hash01(i) * 14, vy: rainy ? 620 + hash01(i * 3) * 160 : 30 + hash01(i * 5) * 30 });
    }
  }

  private frame(dt: number) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const W = this.app.screen.width, H = this.app.screen.height;
    const hour = this.clock.hour();
    const target = gradeAt(hour, this.clock.weather());
    // Ease towards target so manual time jumps fade instead of popping.
    const k = this.grade ? Math.min(1, dt * 3) : 1;
    const g = (this.grade = this.grade ? blend(this.grade, target, k) : target);
    this.skyTop.tint = g.skyTop;
    this.skyBottom.tint = g.skyBottom;
    this.sea.tint = g.water;
    this.ambient.tint = g.ambient;
    this.ambient.alpha = g.ambientAlpha;
    this.stars.alpha = g.starAlpha;

    // Sun/moon arc across the sky
    const day = (hour - 6) / 13; // 0..1 across daylight
    this.sun.alpha = g.sunAlpha;
    this.sun.scale.set(1.5);
    this.sun.position.set(W * (0.1 + 0.8 * day), H * (0.36 - Math.sin(Math.PI * Math.max(0, Math.min(1, day))) * 0.26));
    const night = ((hour + 24 - 19) % 24) / 11;
    this.moon.alpha = g.moonAlpha;
    this.moon.scale.set(0.9);
    this.moon.position.set(W * (0.1 + 0.8 * night), H * (0.3 - Math.sin(Math.PI * Math.max(0, Math.min(1, night))) * 0.2));

    this.onTick?.(dt);
    const isNight = hour < 6 || hour > 21;
    const limit = this.budget.maxActors;
    const ctx = { night: isNight, others: this.actors, overlay: this.overlay, toScreen: (x: number, y: number) => this.toScreen(x, y), scale: this.island.scale.x, screenW: W };
    this.actors.forEach((a, i) => {
      a.culled = i >= limit;
      if (i < limit) a.update(dt, ctx);
      else a.view.visible = false;
    });
    // soft camera follow of the controlled character (pauses 3s after manual pan)
    const fa = this.cam.followId && this.actors.find((a) => a.rec.id === this.cam.followId);
    if (fa && performance.now() - this.cam.userAt > 3000) {
      const sp = this.toScreen(fa.x, fa.y - 40);
      const k = Math.min(1, dt * 1.6);
      this.cam.px += (W / 2 - sp.x) * k;
      this.cam.py += (H * 0.55 - sp.y) * k;
      this.applyCamera();
    }

    const lit = Math.max(0, Math.min(1, (g.ambientAlpha - 0.2) * 3));
    (this.house as any).windows.alpha = lit * (this.homeCount > 0 ? 1 : 0.35);

    const amb = this.budget.ambient && !this.reduced;
    if (amb) {
      for (const c of this.clouds) {
        c.s.x += c.v * dt;
        if (c.s.x > W + 140) c.s.x = -140;
      }
      this.waves.forEach((w, i) => {
        w.x = -90 + (i % 2) * 45 + Math.sin(this.t * 0.5 + i) * 18;
      });
      const wind = this.weather === 'wind' || this.weather === 'storm' ? 2.2 : 1;
      this.trees.forEach((t, i) => {
        (t as any).crown.skew.x = Math.sin(this.t * 1.3 + i * 1.7) * 0.025 * wind;
      });
      for (const p of this.props) p.anim?.(this.t);
    }
    for (const p of this.particles) {
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      if (this.weather === 'snow') p.s.x += Math.sin(this.t * 1.5 + p.s.y * 0.02) * 0.4;
      if (p.s.y > H) { p.s.y = -20; p.s.x = Math.random() * (W + 100); }
      if (p.s.x < -30) p.s.x = W + 20;
    }
  }
}

function blend(a: Grade, b: Grade, k: number): Grade {
  const l = (x: number, y: number) => x + (y - x) * k;
  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, k),
    skyBottom: lerpColor(a.skyBottom, b.skyBottom, k),
    ambient: lerpColor(a.ambient, b.ambient, k),
    ambientAlpha: l(a.ambientAlpha, b.ambientAlpha),
    sunAlpha: l(a.sunAlpha, b.sunAlpha),
    moonAlpha: l(a.moonAlpha, b.moonAlpha),
    starAlpha: l(a.starAlpha, b.starAlpha),
    water: lerpColor(a.water, b.water, k),
  };
}
