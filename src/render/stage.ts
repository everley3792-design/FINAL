/**
 * World stage — the ONE render loop. Owns every per-frame visual write.
 * Simulation and UI never touch the canvas; they change data, and this loop
 * reads it.
 *
 * Two places, each its own world plane:
 *   out  — the home island (sky → far sea/hills → ground → depth-sorted world)
 *   home — the cottage interior (room backdrop → depth-sorted world)
 * Only the plane being viewed is drawn. Characters live in their place's plane
 * and are re-parented when they go through the door.
 *
 * Camera: centre (x, y) + zoom z in world units, on top of a fit scale
 * s0 = min(W/1000, H/1300). Modes:
 *   follow   — keeps one character centred, and follows them indoors/outdoors
 *   free     — the player pans/zooms; nothing moves the camera
 *   overview — the whole place in one view
 *   auto     — a gentle "director" that cuts between characters
 */
import { Application, Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import type { GameClock, Weather } from '../core/clock';
import type { RenderBudget } from '../core/quality';
import { gradeAt, lerpColor, type Grade } from './palette';
import { cloudTex, dotTex, glowTex, rampTex, sparkTex, streakTex } from './textures';
import { flakeLook, WeatherFx } from './weatherfx';
import { decorate } from './scene';
import { buildFestDeco, Fireworks, glowFestDeco, type FestDeco } from './festive';
import { Critters } from './critters';
import type { FestDef } from '../econ/festivals';
import { FURN_KEYS, furn, type FurnKey } from '../world/furniture';
import type { LifeDoc } from '../sim/life';
import { buildHouse, buildInterior, buildOutdoor, buildTown, showItem, DEFAULT_HOME, houseGeometry, houseScale, type HouseView, type Interior, type Outdoor, type SceneItem, type Town } from './scene';
import { arrival, isOutdoor, LOC, LOCS, PLACES, type LocId } from '../world/locations';
import { type HomeState } from '../world/houses';
import type { SlotId } from '../world/decor';
import { SPOT, SPOTS } from '../world/spots';
import { hash01 } from '../core/clock';
import { Actor } from '../world/actor';
import { OBSTACLES, persp, walkable, X, Y, type Obstacle, type Place } from '../world/space';

interface Particle { s: Sprite; vx: number; vy: number }
const CLOUD_TINT: Partial<Record<Weather, number>> = { cloudy: 0xe4e8ee, rain: 0xc3cad3, storm: 0x8c95a3, snow: 0xf1f4f8, fog: 0xe8ecf0 };
export type CamMode = 'follow' | 'free' | 'overview' | 'auto';

const ZOOM = (p: Place) => LOC.get(p)!.zoom;
const CLAMP = (p: Place) => LOC.get(p)!.clamp;
const OVERVIEW = (p: Place) => LOC.get(p)!.overview;

interface Plane { root: Container; world: Container; items: SceneItem[]; town?: Town; loading?: Promise<void> }

export class Stage {
  app = new Application();
  private sky = new Container();
  private skyTop!: Sprite;
  private skyBottom!: Sprite;
  private sun!: Sprite;
  private moon!: Sprite;
  private stars = new Container();
  private clouds: { s: Sprite; v: number }[] = [];
  private cloudRGB = [255, 255, 255];
  private planes!: Record<Place, Plane>;
  outdoor!: Outdoor;
  private interior!: Interior;
  /** the placed house (outdoors) */
  home: HomeState = { ...DEFAULT_HOME };
  private interiorKind: HomeState['kind'] | null = null;
  private lampOn = true;
  private furnDoc: LifeDoc | null = null;
  /** V2: what stands in each decoration slot (null = the starter pieces) */
  private decoSet: Partial<Record<SlotId, string>> | null = null;
  private decoBusy: Promise<void> = Promise.resolve();

  /** Redraw the room with new decoration (one rebuild at a time; the last call wins). */
  setDeco(set: Partial<Record<SlotId, string>>): Promise<void> {
    this.decoSet = { ...set };
    this.decoBusy = this.decoBusy.then(() => (this.interior ? this.rebuildInterior() : undefined));
    return this.decoBusy;
  }

  /** Show furniture state (P8): call when it changes or the interior is rebuilt. */
  paintFurn(doc: LifeDoc | null = this.furnDoc) {
    this.furnDoc = doc;
    if (!doc || !this.interior) return;
    const l = furn(doc, 'lamp');
    this.lampOn = l.on && !l.broken;
    for (const k of FURN_KEYS) (this.interior.parts[k] ?? []).forEach((p, i) => decorate(p, k, furn(doc, k), i > 0));
  }

  /** Which piece of furniture is under a screen point (house view only). */
  furnAt(sx: number, sy: number): FurnKey | null {
    if (this.viewPlace !== 'home' || !this.interior) return null;
    const p = this.toWorld(sx, sy);
    let best: FurnKey | null = null, bd = Infinity;
    for (const k of FURN_KEYS) for (const f of this.interior.parts[k] ?? []) {
      const b = f.item.getBounds(), r = this.planes.home.root, s = r.scale.x;
      // bounds are in screen space; compare in world units around the piece
      const x0 = (b.x - r.x) / s, y0 = (b.y - r.y) / s, x1 = x0 + b.width / s, y1 = y0 + b.height / s;
      if (p.x < x0 || p.x > x1 || p.y < y0 - 20 || p.y > y1 + 20) continue;
      const d = Math.hypot(p.x - (x0 + x1) / 2, p.y - y1);
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }
  private house?: HouseView;
  private houseObs?: Obstacle;
  private px = 1;
  /** someone is home (house windows glow at night) */
  homeCount = 0;
  private ambient!: Sprite;
  private curtain!: Sprite;
  private fx = new Container();
  /** V5: puddles, snow cover, mist and lightning */
  readonly wfx = new WeatherFx();
  /** Screen-space overlay (speech bubbles, markers): not zoomed, not tinted. */
  overlay = new Container();
  /** lamp light per place, above the night tint, moved with the place's world plane */
  private lights = new Container();
  private lightsOf: Partial<Record<Place, Container>> = {};
  private particles: Particle[] = [];
  /** P9 festivals: plaza dressing + night fireworks */
  private fest: FestDef | null = null;
  private festDeco: FestDeco | null = null;
  private fireworks!: Fireworks;
  /** butterflies, fireflies, leaves, birds (P10) */
  critters = new Critters();
  private proj = (x: number, y: number) => this.toScreen(x, y);
  private unproj = (x: number, y: number) => this.toWorld(x, y);
  /** a firework burst at screen x (0…1) — for the boom */
  onFirework?: (x: number) => void;
  private fireOn = false;
  private grade?: Grade;
  private budget!: RenderBudget;
  private weather: Weather = 'clear';
  private weatherSeen = false;
  private t = 0;
  private reduced = false;
  actors: Actor[] = [];
  /** place currently on screen */
  viewPlace: Place = 'out';
  private pendingView: Place | null = null;
  /** camera (world units); target values are eased towards */
  cam = { mode: 'follow' as CamMode, x: X(0.5), y: Y(0.85), z: 1.4, tx: X(0.5), ty: Y(0.85), tz: 1.4, followId: null as string | null, userAt: 0, autoAt: 0, autoId: null as string | null };
  /** remembered zoom per place, so going in/out restores the framing */
  private zoomOf = Object.fromEntries(LOCS.map((l) => [l.id, l.zoomIn])) as Record<Place, number>;
  /** texture px per world unit at the zoom we keep crisp (for rigs) */
  texPx = 1;
  onTick?: (dt: number) => void;
  /** UI hook: view place or camera mode changed */
  onView?: (place: Place, mode: CamMode) => void;

  constructor(private clock: GameClock) {}

  async init(host: HTMLElement, budget: RenderBudget, home?: HomeState, deco?: Partial<Record<SlotId, string>> | null) {
    if (deco) this.decoSet = { ...deco };
    this.budget = budget;
    const ti = performance.now();
    await this.app.init({
      resizeTo: host,
      antialias: true,
      background: 0x9fd6d6,
      backgroundAlpha: 1,
      resolution: Math.min(2, (window.devicePixelRatio || 1) * budget.resolution),
      autoDensity: true,
      powerPreference: 'low-power',
    });
    host.appendChild(this.app.canvas);
    performance.measure('ocs:gl-init', { start: ti, end: performance.now() });
    if (home) this.home = { ...home };
    await this.build();
    await this.setHome(home ?? DEFAULT_HOME);
    this.applyBudget(budget);
    this.app.ticker.add((tk) => this.frame(tk.deltaMS / 1000));
    window.addEventListener('resize', () => this.layout());
    document.addEventListener('visibilitychange', () => {
      document.hidden ? this.app.ticker.stop() : this.app.ticker.start();
    });
    this.layout();
    this.snap();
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

  private get s0() {
    return Math.min(this.app.screen.width / 1000, this.app.screen.height / 1300);
  }

  private async build() {
    const W = Texture.WHITE;
    this.skyTop = new Sprite(W);
    this.skyBottom = new Sprite(rampTex());
    this.sky.addChild(this.skyTop, this.skyBottom);
    for (let i = 0; i < 40; i++) {
      const s = new Sprite(dotTex());
      s.anchor.set(0.5);
      s.scale.set(0.25 + hash01(i * 7) * 0.35);
      (s as any).fx = hash01(i * 3);
      (s as any).fy = hash01(i * 5) * 0.4;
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
    this.fireworks = new Fireworks(sparkTex());
    this.fireworks.onBurst = (x) => this.onFirework?.(x / Math.max(1, this.app.screen.width));

    // texture resolution: fit scale × the zoom we want to stay crisp at × dpr
    const zq = this.budget.resolution >= 1 ? 2.2 : this.budget.resolution >= 0.85 ? 1.6 : 1.1;
    const px = this.s0 * zq * Math.min(2, window.devicePixelRatio || 1);
    this.texPx = px;
    this.px = px;
    OBSTACLES.length = 0;
    const tb = performance.now();
    const [out, home] = await Promise.all([buildOutdoor(px), buildInterior(px, this.home.kind, this.decoSet)]);
    performance.measure('ocs:scene-art', { start: tb, end: performance.now() });
    this.interiorKind = this.home.kind;
    this.outdoor = out;
    this.interior = home;
    this.paintFurn();

    const mk = (items: SceneItem[]): Plane => {
      const root = new Container();
      const world = new Container();
      world.sortableChildren = true;
      for (const it of items) world.addChild(it);
      return { root, world, items };
    };
    const po = mk(out.items);
    const tk = performance.now();
    po.root.addChild(out.far, this.bake(out.ground, px), out.live, this.wfx.layer('out'), po.world);
    performance.measure('ocs:bake', { start: tk, end: performance.now() });
    const ph = mk(home.items);
    // warm dark surround so zooming out inside never shows the sky
    const surround = new Graphics().rect(-2000, -1000, 5000, 5000).fill(0x3a2c22);
    ph.root.addChild(surround, home.bg, ph.world);
    const town = Object.fromEntries(PLACES.filter((p) => p !== 'out' && p !== 'home').map((p) => {
      const pl = mk([]);
      pl.root.addChild(pl.world);
      pl.root.visible = false;
      return [p, pl];
    }));
    this.planes = { out: po, home: ph, ...town } as Record<Place, Plane>;
    ph.root.visible = false;

    this.ambient = new Sprite(W);
    this.ambient.blendMode = 'multiply';
    this.curtain = new Sprite(W);
    this.curtain.tint = 0x2a211a;
    this.curtain.alpha = 0;
    this.app.stage.addChild(this.sky, po.root, ph.root, ...Object.values(town).map((p) => p.root), this.ambient, this.lights, this.critters.root, this.fireworks.root, this.fx, this.wfx.screen, this.overlay, this.curtain);
  }

  /**
   * Static ground art (land, ~150 tufts, ~200 flowers, stones, lilies) is
   * rendered once into a few tile textures: hundreds of display objects
   * become six sprites.
   */
  private bake(src: Container, px: number): Container {
    const b = src.getLocalBounds();
    const TW = 1000, TH = 900, res = Math.min(px * 1.15, 2);
    const out = new Container();
    for (let y = Math.floor(b.minY); y < b.maxY; y += TH) {
      for (let x = Math.floor(b.minX); x < b.maxX; x += TW) {
        const w = Math.min(TW, Math.ceil(b.maxX - x)), h = Math.min(TH, Math.ceil(b.maxY - y));
        const tex = this.app.renderer.generateTexture({ target: src, frame: new Rectangle(x, y, w, h), resolution: res, antialias: true });
        const sp = new Sprite(tex);
        sp.position.set(x, y);
        out.addChild(sp);
      }
    }
    src.destroy({ children: true, texture: false });
    return out;
  }

  private layout() {
    if (!this.planes) return;
    const w = this.app.screen.width, h = this.app.screen.height;
    this.skyTop.width = w;
    this.skyTop.height = h;
    this.skyBottom.width = w;
    this.skyBottom.height = h * 0.62;
    for (const s of [this.ambient, this.curtain]) { s.width = w; s.height = h; }
    this.clouds.forEach((c, i) => c.s.position.set(hash01(i * 19) * w, h * (0.05 + hash01(i * 23) * 0.16)));
    this.stars.children.forEach((s: any) => s.position.set(s.fx * w, s.fy * h));
    this.applyCamera();
  }

  // ------------------------------------------------------------ camera

  private clampCam(place: Place, x: number, y: number, z: number) {
    const [z0, z1] = ZOOM(place);
    z = Math.max(z0, Math.min(z1, z));
    const s = this.s0 * z, W = this.app.screen.width, H = this.app.screen.height;
    const c = CLAMP(place);
    const hw = W / 2 / s, hh = H / 2 / s;
    const fit = (v: number, lo: number, hi: number) => (hi - lo < 0 ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    // a panel covering the bottom of the screen lets the camera run further down
    return { x: fit(x, c.l + hw, c.r - hw), y: fit(y, c.t + hh, c.b + this.inset / s - hh), z };
  }

  /** Screen pixels covered by a bottom panel (onboarding cards). */
  inset = 0;

  /** Free camera on (x, y) at zoom z, centred in the part of the screen above `inset`. */
  frameAt(x: number, y: number, z: number, inset = this.inset) {
    this.inset = inset;
    const c = this.cam, s = this.s0 * z;
    c.mode = 'free';
    c.tx = x; c.ty = y + inset / 2 / s; c.tz = z;
    this.onView?.(this.viewPlace, 'free');
  }

  applyCamera() {
    if (!this.planes) return;
    const c = this.cam, p = this.clampCam(this.viewPlace, c.x, c.y, c.z);
    c.x = p.x; c.y = p.y; c.z = p.z;
    const s = this.s0 * c.z, W = this.app.screen.width, H = this.app.screen.height;
    const root = this.planes[this.viewPlace].root;
    root.scale.set(s);
    root.position.set(W / 2 - c.x * s, H / 2 - c.y * s);
    this.lights.scale.set(s);
    this.lights.position.copyFrom(root.position);
    const far = this.viewPlace === 'out' ? this.outdoor.far : this.planes[this.viewPlace].town?.far;
    if (far && isOutdoor(this.viewPlace)) {
      // the far layer (sea + hills) drifts a little slower than the ground: depth
      const k = 0.18;
      far.position.set((c.x - X(0.5)) * k, (c.y - Y(0.85)) * k * 0.5);
    }
  }

  /** jump to the target with no easing */
  private snap() {
    this.updateTarget(0);
    const c = this.cam;
    c.x = c.tx; c.y = c.ty; c.z = c.tz;
    this.applyCamera();
  }

  setCamMode(mode: CamMode, followId?: string | null) {
    const c = this.cam;
    c.mode = mode;
    if (followId !== undefined) c.followId = followId;
    if (mode === 'follow' && !c.followId) c.followId = this.actors[0]?.rec.id ?? null;
    if (mode === 'overview') { const o = this.overviewOf(this.viewPlace); c.tx = o.x; c.ty = o.y; c.tz = o.z; }
    if (mode === 'auto') c.autoAt = 0;
    if (mode === 'follow' || mode === 'auto') c.tz = this.zoomOf[this.viewPlace];
    this.onView?.(this.viewPlace, mode);
  }

  /**
   * The overview framing. On a tall phone the town places (laid out two
   * screens wide) would sit as a band in a column of sky, or of dark around a
   * room: there the overview comes in closer and sits lower, and you pan for
   * the edges. The island keeps its own framing.
   */
  private overviewOf(place: Place) {
    const o = OVERVIEW(place), W = this.app.screen.width, H = this.app.screen.height;
    if (place === 'out' || place === 'home' || H / W < 1.45) return o;
    return isOutdoor(place) ? { x: o.x, y: Y(0.635), z: 0.8 } : { x: o.x, y: 1200, z: 0.92 };
  }

  /** Switch the visible place (fades through a curtain). */
  setView(place: Place) {
    if (place === this.viewPlace && !this.pendingView) return;
    this.pendingView = place;
    this.loadPlace(place);
  }

  /** Town art is built the first time a place is looked at. */
  loadPlace(place: Place): Promise<void> {
    const pl = this.planes[place];
    if (place === 'out' || place === 'home' || pl.town) return Promise.resolve();
    return (pl.loading ??= buildTown(place as LocId, this.px).then((t) => {
      pl.town = t;
      pl.root.addChildAt(t.far, 0);
      pl.root.addChildAt(t.ground, 1);
      if (isOutdoor(place)) pl.root.addChildAt(this.wfx.layer(place), 2);
      pl.items = t.items;
      const lc = new Container();
      for (const it of t.items) if (it.glow) lc.addChild(it.glow);
      lc.visible = this.viewPlace === place;
      this.lightsOf[place] = lc;
      this.lights.addChild(lc);
      for (const it of t.items) pl.world.addChild(it);
      if (place === 'library') void this.refreshShow();
    }));
  }

  /** V4: what the islanders lent to the library (an SVG over its board); the game sets it */
  showSvg?: () => string;
  private showSeq = 0;
  /** Redraw the library's board (after lending or taking back a work); a no-op until the library has been looked at. */
  async refreshShow() {
    const pl = this.planes?.library;
    if (!pl?.town || !this.showSvg) return;
    const seq = ++this.showSeq;
    const it = await showItem(this.showSvg(), this.px);
    if (seq !== this.showSeq) { it.destroy({ children: true }); return; }
    const old = pl.items.find((x) => x.label === 'show');
    if (old) { pl.items.splice(pl.items.indexOf(old), 1); old.destroy({ children: true }); }
    pl.items.push(it);
    pl.world.addChild(it);
  }
  private ready(place: Place) { return place === 'out' || place === 'home' || !!this.planes[place].town; }

  private lastView: Place = 'out';
  private swapView(place: Place) {
    for (const [p, lc] of Object.entries(this.lightsOf)) lc!.visible = p === place;
    this.lastView = this.viewPlace;
    this.zoomOf[this.viewPlace] = this.cam.mode === 'overview' ? this.zoomOf[this.viewPlace] : this.cam.z;
    this.planes[this.viewPlace].root.visible = false;
    this.viewPlace = place;
    this.planes[place].root.visible = true;
    const c = this.cam;
    if (c.mode === 'free') {
      // free camera: start from the door (house) or the gate you came through (town)
      const prev = this.lastView;
      let d: { x: number; y: number };
      if ((place === 'home' && prev === 'out') || (place === 'out' && prev === 'home')) {
        const door = SPOT.get(place === 'home' ? 'idoor' : 'door')!.use[0];
        d = { x: door.x + (place === 'home' ? 120 : 0), y: door.y + (place === 'home' ? 110 : 120) };
      } else {
        const a = arrival(place, prev);
        d = { x: a.x, y: a.y - 120 };
      }
      c.tx = c.x = d.x; c.ty = c.y = d.y;
    }
    c.z = c.tz = this.zoomOf[place];
    if (c.mode === 'overview') { const o = this.overviewOf(place); c.tx = o.x; c.ty = o.y; c.tz = o.z; }
    this.fx.visible = isOutdoor(place);
    this.snap();
    this.onView?.(place, c.mode);
  }

  pan(dx: number, dy: number) {
    const c = this.cam, s = this.s0 * c.z;
    if (c.mode !== 'free') { c.mode = 'free'; this.onView?.(this.viewPlace, 'free'); }
    c.x -= dx / s; c.y -= dy / s;
    const p = this.clampCam(this.viewPlace, c.x, c.y, c.z);
    c.tx = c.x = p.x; c.ty = c.y = p.y;
    c.userAt = performance.now();
    this.applyCamera();
  }

  zoomAt(f: number, sx: number, sy: number) {
    const c = this.cam;
    const before = this.toWorld(sx, sy);
    c.z *= f;
    const p = this.clampCam(this.viewPlace, c.x, c.y, c.z);
    c.z = c.tz = p.z;
    if (c.mode === 'free' || c.mode === 'overview') {
      // keep the point under the fingers fixed
      const s = this.s0 * c.z, W = this.app.screen.width, H = this.app.screen.height;
      c.x = before.x - (sx - W / 2) / s;
      c.y = before.y - (sy - H / 2) / s;
      c.tx = c.x; c.ty = c.y;
      if (c.mode === 'overview') { c.mode = 'free'; this.onView?.(this.viewPlace, 'free'); }
    } else this.zoomOf[this.viewPlace] = c.z;
    c.userAt = performance.now();
    this.applyCamera();
  }

  toWorld(sx: number, sy: number) {
    const r = this.planes[this.viewPlace].root, s = r.scale.x;
    return { x: (sx - r.x) / s, y: (sy - r.y) / s };
  }

  toScreen(x: number, y: number) {
    const r = this.planes[this.viewPlace].root, s = r.scale.x;
    return { x: r.x + x * s, y: r.y + y * s };
  }

  private target(): Actor | null {
    const c = this.cam;
    const id = c.mode === 'follow' ? c.followId : c.mode === 'auto' ? c.autoId : null;
    return id ? this.actors.find((a) => a.rec.id === id) ?? null : null;
  }

  /** 小劇場 framing: while set, it overrides every camera mode. */
  cine: { x: number; y: number; z: number } | null = null;
  setCine(t: { x: number; y: number; z: number; place: Place } | null) {
    if (t && t.place !== this.viewPlace && !this.pendingView) this.setView(t.place);
    this.cine = t ? { x: t.x, y: t.y, z: t.z } : null;
  }

  private updateTarget(dt: number) {
    const c = this.cam;
    if (this.cine) { c.tx = this.cine.x; c.ty = this.cine.y; c.tz = this.cine.z; return; }
    if (c.mode === 'auto') {
      c.autoAt -= dt;
      const sp = Actor.speaking;
      if (sp && sp.rec.id !== c.autoId && c.autoAt < 7) { c.autoId = sp.rec.id; c.autoAt = 9; }
      if (c.autoAt <= 0 && this.actors.length) {
        // cut to someone else; outdoors a bit more often (more to see)
        const pool = this.actors.filter((a) => a.rec.id !== c.autoId);
        const from = pool.length ? pool : this.actors;
        const w = from.map((a) => (a.place === 'out' ? 2 : 1) * (a.body === 'sleep' ? 0.4 : 1));
        let r = Math.random() * w.reduce((s, v) => s + v, 0), i = 0;
        while (i < w.length - 1 && (r -= w[i]) > 0) i++;
        c.autoId = from[i].rec.id;
        c.autoAt = 10 + Math.random() * 6;
      }
    }
    const a = this.target();
    if (a) {
      if (a.place !== this.viewPlace && !this.pendingView) this.setView(a.place);
      if (a.place === this.viewPlace) {
        c.tx = a.x;
        c.ty = a.y - 110 * persp(a.y, a.place) * (a.rec.scale || 1);
      }
    }
  }

  // ------------------------------------------------------------ actors / picking

  addActor(a: Actor) {
    this.actors.push(a);
    this.planes[a.place].world.addChild(a.view);
    a.onPlace = (x) => this.planes[x.place].world.addChild(x.view);
  }

  removeActor(a: Actor) {
    this.actors = this.actors.filter((x) => x !== a);
    a.view.destroy({ children: true });
  }

  pickActor(sx: number, sy: number): Actor | null {
    const p = this.toWorld(sx, sy);
    let best: Actor | null = null, bestScore = -Infinity;
    for (const a of this.actors) {
      if (a.place !== this.viewPlace || !a.view.visible || !a.hitTest(p.x, p.y)) continue;
      const cy = a.y + a.rig.hit.cy * a.view.scale.y;
      const score = -Math.hypot(p.x - a.x, (p.y - cy) * 0.8) + a.y * 0.15;
      if (score > bestScore) { bestScore = score; best = a; }
    }
    return best;
  }

  // ------------------------------------------------------------ house

  /** Place (or replace) the house; rebuilds the interior when the kind changes. */
  async setHome(home: HomeState) {
    const kindChanged = home.kind !== this.interiorKind;
    const view = await buildHouse(home, this.px);
    const world = this.planes.out.world;
    if (this.house) { this.planes.out.items = this.planes.out.items.filter((i) => i !== this.house!.item); this.house.item.destroy({ children: true }); }
    this.house = view;
    world.addChild(view.item);
    this.planes.out.items.push(view.item);
    this.home = { ...home };
    this.commitHouseGeometry();
    if (kindChanged && this.interior) await this.rebuildInterior();
  }

  private commitHouseGeometry() {
    const g = houseGeometry(this.home);
    if (this.houseObs) { const i = OBSTACLES.indexOf(this.houseObs); if (i >= 0) OBSTACLES.splice(i, 1); }
    this.houseObs = { ...g.foot, place: 'out' };
    OBSTACLES.push(this.houseObs);
    const door = SPOT.get('door')!.use[0];
    door.x = g.door.x; door.y = g.door.y;
    // the v3 stepping-stone path leads to the original cottage door only
    this.outdoor.path.visible = Math.hypot(this.home.x - DEFAULT_HOME.x, this.home.y - DEFAULT_HOME.y) < 140;
  }

  private async rebuildInterior() {
    const plane = this.planes.home;
    for (let i = OBSTACLES.length - 1; i >= 0; i--) if (OBSTACLES[i].place === 'home') OBSTACLES.splice(i, 1);
    const next = await buildInterior(this.px, this.home.kind, this.decoSet);
    this.interiorKind = this.home.kind;
    const old = this.interior;
    plane.root.addChildAt(next.bg, plane.root.getChildIndex(old.bg));
    old.bg.destroy({ children: true });
    for (const it of plane.items) it.destroy({ children: true });
    plane.items = next.items;
    for (const it of next.items) plane.world.addChild(it);
    this.interior = next;
    this.paintFurn();
  }

  /** Live preview while dragging the house around (no rebuild; just moves/scales). */
  previewHouse(x: number, y: number, valid: boolean) {
    const h = this.house;
    if (!h) return;
    h.item.position.set(x, y);
    h.item.zIndex = y;
    h.item.scale.set(houseScale(y) / houseScale(this.home.y));
    h.item.alpha = valid ? 0.95 : 0.55;
    h.item.children[0].tint = valid ? 0xffffff : 0xff9a8a;
  }

  /** Can a house of this kind stand here? (on grass, clear of props and spots, door reachable) */
  canPlace(home: HomeState): boolean {
    const own = this.houseObs, idx = own ? OBSTACLES.indexOf(own) : -1;
    if (idx >= 0) OBSTACLES.splice(idx, 1);
    try {
      const g = houseGeometry(home), f = g.foot;
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2, r = i === 12 ? 0 : 1;
        if (!walkable(f.x + Math.cos(a) * f.rx * 1.1 * r, f.y + Math.sin(a) * f.ry * 1.6 * r, 'out')) return false;
      }
      if (!walkable(g.door.x, g.door.y, 'out', 10)) return false;
      for (const sp of SPOTS) {
        if (sp.place !== 'out' || sp.id === 'door') continue;
        for (const u of sp.use) {
          const dx = (u.x - f.x) / (f.rx + 70), dy = (u.y - f.y) / (f.ry + 160);
          if (dx * dx + dy * dy < 1) return false;
        }
      }
      return true;
    } finally {
      if (idx >= 0) OBSTACLES.splice(idx, 0, own!);
    }
  }

  /** Did a tap land on the house (outdoors)? */
  hitHouse(sx: number, sy: number): boolean {
    if (this.viewPlace !== 'out') return false;
    if (!this.house) return false;
    const p = this.toWorld(sx, sy), r = this.house.rect;
    return p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;
  }

  /** Festival day (or null) and whether it's fireworks time now. Cheap to call every second. */
  setFestival(f: FestDef | null, fireworks: boolean) {
    this.fireOn = !!f?.fireworks && fireworks;
    if (f) this.fireworks.setColors(f.colors);
    if (f?.id === this.fest?.id) return;
    this.fest = f;
    if (this.festDeco) { for (const p of this.festDeco.parts) p.destroy({ children: true }); this.festDeco = null; }
    if (f) void this.loadPlace('plaza').then(() => {
      if (this.fest !== f || this.festDeco) return;
      this.festDeco = buildFestDeco(f);
      this.planes.plaza.world.addChild(...this.festDeco.parts);
    });
  }
  get festival() { return this.fest; }
  /** live firework sparks (tests) */
  get sparks() { return this.fireworks.active; }

  setWeather(w: Weather, force = false) {
    if (w === this.weather && !force) return;
    if (!this.weatherSeen) {
      // the first weather of a session is already there, not arriving
      if (!this.wfx.wet && !this.wfx.cover && !this.wfx.fog) this.wfx.settle(w);
      const ct = CLOUD_TINT[w] ?? 0xffffff;
      this.cloudRGB = [(ct >> 16) & 255, (ct >> 8) & 255, ct & 255];
    }
    this.weatherSeen = true;
    this.weather = w;
    for (const p of this.particles) p.s.destroy();
    this.particles = [];
    const rainy = w === 'rain' || w === 'storm';
    const snowy = w === 'snow';
    if (!rainy && !snowy) return;
    const n = Math.round((rainy ? (w === 'storm' ? 170 : 120) : 110) * this.budget.particles * (this.reduced ? 0.3 : 1));
    const W = this.app.screen.width, H = this.app.screen.height;
    const storm = w === 'storm';
    for (let i = 0; i < n; i++) {
      if (rainy) {
        const s = new Sprite(streakTex());
        // near drops longer and brighter, far ones faint: rain with some depth
        const near = hash01(i * 7) < 0.4;
        s.alpha = near ? 0.62 : 0.38;
        s.tint = 0xe3edf7;
        s.scale.set(near ? 1.1 : 0.8, near ? 1.5 : 1);
        s.rotation = storm ? 0.3 : 0.18;
        s.position.set(hash01(i * 13) * W, hash01(i * 29) * H);
        this.fx.addChild(s);
        const v = (near ? 760 : 560) + hash01(i * 3) * 160;
        this.particles.push({ s, vx: -v * Math.tan(s.rotation), vy: v });
      } else {
        const f = flakeLook(i);
        const s = new Sprite(f.tex);
        s.anchor.set(0.5);
        s.alpha = f.alpha;
        s.scale.set(f.scale);
        s.position.set(hash01(i * 13) * W, hash01(i * 29) * H);
        this.fx.addChild(s);
        this.particles.push({ s, vx: f.vx, vy: f.vy });
      }
    }
  }

  // ------------------------------------------------------------ frame

  private frame(dt: number) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const W = this.app.screen.width, H = this.app.screen.height;
    const hour = this.clock.hour();
    const target = gradeAt(hour, this.clock.weather());
    const kg = this.grade ? Math.min(1, dt * 3) : 1;
    const g = (this.grade = this.grade ? blend(this.grade, target, kg) : target);
    const out = isOutdoor(this.viewPlace);
    this.sky.visible = out;
    this.skyTop.tint = g.skyTop;
    this.skyBottom.tint = g.skyBottom;
    this.stars.alpha = g.starAlpha;
    // indoors the night is lamp-lit: warm, not blue
    this.ambient.tint = out ? g.ambient : lerpColor(g.ambient, 0xe9b98a, 0.65);
    // indoors is lit by lamps: the outside light only partly reaches in
    this.ambient.alpha = out ? g.ambientAlpha : g.ambientAlpha * 0.45;
    const day = (hour - 6) / 13;
    this.sun.alpha = g.sunAlpha;
    this.sun.scale.set(1.5);
    this.sun.position.set(W * (0.1 + 0.8 * day), H * (0.2 - Math.sin(Math.PI * Math.max(0, Math.min(1, day))) * 0.14));
    const nightT = ((hour + 24 - 19) % 24) / 11;
    this.moon.alpha = g.moonAlpha;
    this.moon.scale.set(0.9);
    this.moon.position.set(W * (0.1 + 0.8 * nightT), H * (0.18 - Math.sin(Math.PI * Math.max(0, Math.min(1, nightT))) * 0.12));

    this.onTick?.(dt);
    const isNight = hour < 6 || hour > 21;
    const dusk = Math.max(0, Math.min(1, (g.ambientAlpha - 0.2) * 3));
    const limit = this.budget.maxActors;
    const ctx = { night: isNight, others: this.actors, overlay: this.overlay, toScreen: (x: number, y: number) => this.toScreen(x, y), screenW: W, viewPlace: this.viewPlace };
    this.actors.forEach((a, i) => {
      a.culled = i >= limit;
      a.update(dt, ctx);
      a.view.visible = !a.culled;
    });

    // view switching through a short curtain fade
    if (this.pendingView) {
      this.curtain.alpha = Math.min(1, this.curtain.alpha + dt * 7);
      if (this.curtain.alpha >= 1 && this.ready(this.pendingView)) { const p = this.pendingView; this.pendingView = null; this.swapView(p); }
    } else if (this.curtain.alpha > 0) this.curtain.alpha = Math.max(0, this.curtain.alpha - dt * 5);

    // camera easing
    this.updateTarget(dt);
    const c = this.cam;
    {
      // free mode keeps tx = x while the user drags, so this only eases a frameAt()
      const k = 1 - Math.exp(-dt * (c.mode === 'auto' ? 2.2 : 5));
      c.x += (c.tx - c.x) * k;
      c.y += (c.ty - c.y) * k;
      c.z += (c.tz - c.z) * k;
    }
    this.applyCamera();

    // lights
    if (this.house) for (const w of this.house.windows) w.alpha = dusk * (this.homeCount > 0 ? 1 : 0.3);
    this.interior.lampGlow.alpha = this.lampOn ? 0.15 + dusk * 0.6 : 0;
    for (const g of this.interior.windowGlow) g.alpha = (1 - dusk) * 0.22;
    this.interior.decoGlow.forEach((g, i) => { g.alpha = dusk * (0.55 + 0.12 * Math.sin(this.t * 1.7 + i * 2.1)); });
    this.interior.nightGlass.alpha = Math.min(1, dusk * 1.3);

    const amb = this.budget.ambient && !this.reduced;
    if (amb) {
      const gust = this.weather === 'wind' ? 4 : this.weather === 'storm' ? 3 : 1;
      if (out) for (const cl of this.clouds) { cl.s.x += cl.v * gust * dt; if (cl.s.x > W + 140) cl.s.x = -140; }
      for (const it of this.planes[this.viewPlace].items) it.anim?.(this.t, dusk);
    }
    // lamps light up at dusk whatever the motion setting
    for (const it of this.planes[this.viewPlace].items) it.light?.(dusk);
    if (this.festDeco && this.viewPlace === 'plaza') glowFestDeco(this.festDeco, dusk, this.t);
    if (out) {
      // rain clouds are grey, storm clouds heavy; the tint eases so a change of weather drifts in
      const ct = CLOUD_TINT[this.weather] ?? 0xffffff, c3 = this.cloudRGB;
      const k = Math.min(1, dt * 0.8);
      c3[0] += (((ct >> 16) & 255) - c3[0]) * k;
      c3[1] += (((ct >> 8) & 255) - c3[1]) * k;
      c3[2] += ((ct & 255) - c3[2]) * k;
      const tint = (Math.round(c3[0]) << 16) | (Math.round(c3[1]) << 8) | Math.round(c3[2]);
      for (const cl of this.clouds) cl.s.tint = tint;
    }
    this.wfx.update(dt, this.t, this.viewPlace, out, this.weather, amb, this.budget.particles, W, H);
    this.critters.update(dt, {
      place: this.viewPlace, outdoor: out, hour, season: this.clock.season(), weather: this.weather, dusk,
      amount: amb && !this.pendingView ? this.budget.particles : 0, W, H, proj: this.proj, unproj: this.unproj, px: this.planes[this.viewPlace].root.scale.x,
    });
    this.fireworks.root.visible = out;
    this.fireworks.update(dt, W, H, this.fireOn && out && !this.reduced && this.weather !== 'rain' && this.weather !== 'storm', this.budget.particles);
    if (out) {
      for (const p of this.particles) {
        p.s.x += p.vx * dt;
        p.s.y += p.vy * dt;
        if (this.weather === 'snow') p.s.x += Math.sin(this.t * 1.2 + p.s.y * 0.015 + p.vy) * 0.5;
        if (p.s.y > H) { p.s.y = -20; p.s.x = Math.random() * (W + 100); }
        if (p.s.x < -30) p.s.x = W + 20;
      }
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
