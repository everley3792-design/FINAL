/**
 * Game root: owns the save document, the clock, the store and the stage.
 * UI reads from signals; signals are refreshed at most once per game-minute
 * (clock) or on explicit change (settings, ledger) — never per frame.
 */
import { signal } from '@preact/signals';
import { GameClock, type Weather, type Season } from './core/clock';
import { SaveStore, newDoc, type SaveDoc, type Settings } from './core/save';
import { applyLegacy, extractBlobs, hasLegacyData, readLegacyIDB, readLegacyLocalStorage } from './core/legacy';
import { demoCharacters, type CharacterRecord } from './sim/character';
import { Actor, clearPath, walkable, type Command } from './world/actor';
import { SpriteRig, type Rig } from './render/rig';
import { LegacyCatRig } from './render/catrig';
import type { Place } from './world/space';
import { attachInput } from './render/input';
import { Texture } from 'pixi.js';
import { budgetFor } from './core/quality';
import { Stage, type CamMode } from './render/stage';
import { Sim } from './sim/sim';
import { newLifeDoc } from './sim/life';

export interface ClockView { hm: string; date: string; phase: string; weather: Weather; season: Season; speed: number; paused: boolean; hour: number }

const PHASE_ZH: Record<string, string> = { dawn: '清晨', morning: '早上', noon: '中午', afternoon: '下午', dusk: '黃昏', night: '夜晚', midnight: '深夜' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export class Game {
  store = new SaveStore();
  doc: SaveDoc = newDoc();
  clock = new GameClock(this.doc.clock);
  stage = new Stage(this.clock);
  sim = new Sim(this.clock, () => this.stage.actors, () => this.doc.characters);

  clockView = signal<ClockView>(this.readClock());
  settings = signal<Settings>(this.doc.settings);
  coins = signal(0);
  migrated = signal<string | null>(null);
  /** Roster snapshot for UI (refreshed on change, not per frame). */
  roster = signal<CharacterRecord[]>([]);
  controlled = signal<string | null>(null);
  /** Open pie menu: which character, anchored at which screen point. */
  menu = signal<{ id: string; x: number; y: number } | null>(null);
  /** Character whose quick status sheet is open. */
  statusOf = signal<string | null>(null);
  /** Bumped when sim state worth showing changes (≤ 1×/s). UI reads it to re-render. */
  lifeVer = signal(0);
  away = signal<string | null>(null);
  /** world built and every character spawned */
  ready = false;
  /** what the camera shows: place on screen + camera mode */
  view = signal<{ place: Place; mode: CamMode }>({ place: 'out', mode: 'follow' });

  async boot(worldHost: HTMLElement) {
    let doc = await this.store.load().catch(() => null);
    if (!doc) {
      doc = newDoc();
      const ls = readLegacyLocalStorage();
      const idb = await readLegacyIDB().catch(() => ({}));
      if (hasLegacyData(ls, idb)) {
        await extractBlobs(idb, (id, b) => this.store.putAsset(id, b)).catch(() => 0);
        applyLegacy(doc, ls, idb);
        await this.store.backup(doc, 'legacy-import').catch(() => {});
        this.migrated.value = `已從舊版匯入 ${Object.keys(ls).length} 組設定、${Object.values(idb).reduce((a, r) => a + r.length, 0)} 筆資料（原資料保留未動）`;
      }
      // P4 replaces this with the onboarding flow (choose demo / create / import).
      if (!doc.characters.length) doc.characters = demoCharacters();
      await this.store.write(doc);
    }
    if (!doc.characters.length) doc.characters = demoCharacters();
    this.doc = doc;
    this.clock.s = doc.clock;
    this.settings.value = { ...doc.settings };
    this.coins.value = doc.ledger.coins;
    this.applyTheme();

    const budget = budgetFor(doc.settings);
    await this.stage.init(worldHost, budget);
    this.stage.setReducedMotion(this.reducedMotion());
    for (const rec of doc.characters) if (rec.onIsland) await this.spawn(rec);
    doc.life ??= newLifeDoc(this.clock.now());
    this.sim.attach(doc.life);
    for (const a of this.stage.actors) this.sim.bind(a);
    this.away.value = this.sim.awaySummary;
    this.sim.onChange = () => { this.lifeVer.value++; };
    this.stage.onTick = (dt) => {
      this.sim.frame(dt);
      let home = 0;
      for (const a of this.stage.actors) if (a.hidden) home++;
      this.stage.homeCount = home;
    };
    this.roster.value = [...doc.characters];
    this.stage.onView = (place, mode) => {
      this.view.value = { place, mode };
      if (this.doc.settings.camMode !== mode) { this.doc.settings.camMode = mode; this.save(); }
    };
    this.setControlled(doc.controlled, false);
    this.stage.setCamMode(doc.settings.camMode ?? 'follow');
    this.bindInput();
    this.ready = true;
    let persistTick = 0;

    // UI clock refresh: once per real second is enough (text changes once per game minute).
    let lastKey = '';
    setInterval(() => {
      const v = this.readClock();
      const key = v.hm + v.weather + v.season + v.speed + v.paused;
      if (key !== lastKey) {
        lastKey = key;
        this.clockView.value = v;
        this.stage.setWeather(v.weather);
      }
      if (++persistTick % 15 === 0) {
        this.stage.actors.forEach((a) => a.persist());
        this.save();
      }
    }, 1000);

    const flush = () => {
      this.stage.actors.forEach((a) => a.persist());
      this.store.schedule(this.doc, 0);
      void this.store.flush();
    };
    document.addEventListener('visibilitychange', () => document.hidden && flush());
    window.addEventListener('pagehide', flush);
  }

  // ---------------------------------------------------------- characters

  private async spawn(rec: CharacterRecord) {
    let rig: Rig | undefined;
    if (rec.art) {
      try {
        const blob = await this.store.getAsset(rec.art.asset);
        if (blob) rig = new SpriteRig(Texture.from(await createImageBitmap(blob)), rec.art.w, rec.art.h);
      } catch { /* fall back to the cat rig */ }
    }
    // the original v3 cat art, sliced into animatable layers
    rig ??= await LegacyCatRig.create(rec.look as unknown as Record<string, unknown>, this.stage.texPx * (290 / 260) * 1.25);
    this.stage.addActor(new Actor(rec, rig));
  }

  actor(id: string | null) {
    return id ? this.stage.actors.find((a) => a.rec.id === id) ?? null : null;
  }

  setControlled(id: string | null, haptic = true) {
    if (id && !this.actor(id)) id = null;
    this.doc.controlled = id;
    this.controlled.value = id;
    for (const a of this.stage.actors) {
      a.controlled = a.rec.id === id;
      a.selected = a.controlled;
    }
    if (id) this.stage.cam.followId = id;
    if (haptic) this.haptic(10);
    this.save();
  }

  /** Ask a character to do an autonomous-style action (status sheet "想做的事"). */
  doAction(id: string, actionId: string) {
    this.menu.value = null;
    this.statusOf.value = null;
    if (this.sim.doAction(id, actionId)) this.haptic(8);
  }

  command(id: string, c: Command) {
    const a = this.actor(id);
    if (a) a.command(c);
    this.menu.value = null;
  }

  private bindInput() {
    const st = this.stage;
    attachInput(st.app.canvas, {
      pickActor: (x, y) => st.pickActor(x, y)?.rec.id ?? null,
      onActorTap: (id, x, y) => {
        // Sims-style: tap = select & take control + open the pie menu.
        if (this.controlled.value !== id) this.setControlled(id);
        const a = this.actor(id);
        if (a && a.body !== 'sleep') { a.command({ k: 'wave' }); }
        const p = a ? st.toScreen(a.x, a.y - 40 * (a.rec.scale || 1)) : { x, y };
        this.menu.value = { id, x: p.x, y: p.y };
        this.haptic(8);
      },
      onPet: (id, dy) => {
        this.menu.value = null;
        this.actor(id)?.petStroke(dy);
        if (Math.random() < 0.15) this.haptic(4);
      },
      onPetEnd: () => {},
      onGroundTap: (x, y) => {
        if (this.menu.value) { this.menu.value = null; return; }
        const a = this.actor(this.controlled.value);
        if (st.hitHouse(x, y)) { this.goInside(true); return; }
        if (!a) return;
        const place = st.viewPlace;
        const p = st.toWorld(x, y);
        if (a.place !== place) {
          // controlled character is on the other side of the door: walk them over first
          this.sim.goTo(a, place, walkable(p.x, p.y, place) ? p : undefined);
          return;
        }
        if (!walkable(p.x, p.y, place)) { a.command({ k: 'hop' }); return; }
        a.command({ k: 'walk', x: p.x, y: p.y });
        if (!clearPath(a.x, a.y, p.x, p.y, place)) a.say('嗯……那邊好像過不去？', 2);
      },
      pan: (dx, dy) => { this.menu.value = null; st.pan(dx, dy); },
      zoom: (f, x, y) => { this.menu.value = null; st.zoomAt(f, x, y); },
      // Never move the camera under the player's finger.
      onAnyPointer: () => { st.cam.userAt = performance.now(); },
    });
  }

  save() {
    this.store.schedule(this.doc);
  }

  // ---------------------------------------------------------- camera / places

  setCamMode(mode: CamMode) {
    const id = this.controlled.value ?? this.stage.cam.followId;
    this.stage.setCamMode(mode, mode === 'follow' ? id : undefined);
    this.haptic(6);
  }

  /** Look inside the house; with `walk`, the controlled character goes in too. */
  goInside(walk = false) {
    const a = this.actor(this.controlled.value);
    if (walk && a && a.place === 'out') this.sim.goTo(a, 'home');
    if (this.stage.cam.mode === 'follow' && a && walk) return; // the camera follows them through the door
    if (this.stage.cam.mode === 'follow' || this.stage.cam.mode === 'auto') this.stage.setCamMode('free');
    this.stage.setView('home');
  }

  goOutside(walk = false) {
    const a = this.actor(this.controlled.value);
    if (walk && a && a.place === 'home') this.sim.goTo(a, 'out');
    if (this.stage.cam.mode === 'follow' && a && walk) return;
    if (this.stage.cam.mode === 'follow' || this.stage.cam.mode === 'auto') this.stage.setCamMode('free');
    this.stage.setView('out');
  }

  readClock(): ClockView {
    const c = this.clock, d = c.date();
    return {
      hm: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
      date: `${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`,
      phase: PHASE_ZH[c.phase()],
      weather: c.weather(),
      season: c.season(),
      speed: c.s.speed,
      paused: c.s.paused,
      hour: c.hour(),
    };
  }

  private touchClock() {
    this.save();
    this.clockView.value = this.readClock();
    this.stage.setWeather(this.clock.weather());
  }

  setHour(h: number) { this.clock.setTimeOfDay(h); this.touchClock(); }
  setSpeed(s: number) { this.clock.setSpeed(s); this.touchClock(); }
  setPaused(p: boolean) { this.clock.setPaused(p); this.touchClock(); }
  setWeather(w: Weather | 'auto') { this.clock.s.weather = w; this.touchClock(); }
  setSeason(s: Season | 'auto') { this.clock.s.season = s; this.touchClock(); }
  resetClock() { this.clock.resetToReal(); this.clock.s.weather = 'auto'; this.clock.s.season = 'auto'; this.touchClock(); }

  updateSettings(patch: Partial<Settings>) {
    Object.assign(this.doc.settings, patch);
    this.settings.value = { ...this.doc.settings };
    this.applyTheme();
    this.stage.applyBudget(budgetFor(this.doc.settings));
    this.stage.setReducedMotion(this.reducedMotion());
    this.save();
  }

  reducedMotion() {
    const r = this.doc.settings.reducedMotion;
    return r === 'on' || (r === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  applyTheme() {
    const t = this.doc.settings.theme;
    const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.motion = this.reducedMotion() ? 'reduce' : 'full';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1E2530' : '#F3EEE2');
  }

  haptic(ms = 8) {
    if (this.doc.settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ }
  }
}

export const game = new Game();
