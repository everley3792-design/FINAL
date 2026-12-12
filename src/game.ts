/**
 * Game root: owns the save document, the clock, the store and the stage.
 * UI reads from signals; signals are refreshed at most once per game-minute
 * (clock) or on explicit change (settings, ledger) — never per frame.
 */
import { signal } from '@preact/signals';
import { GameClock, type Weather, type Season } from './core/clock';
import { SaveStore, SAVE_VERSION, migrate, newDoc, type SaveDoc, type Settings } from './core/save';
import { applyLegacy, extractBlobs, hasLegacyData, readLegacyIDB, readLegacyLocalStorage } from './core/legacy';
import { applyLegacyLife, legacyItems } from './core/legacyLife';
import { openRasterCache, pruneRasterCache } from './render/rastercache';
import { demoCharacters, type CharacterRecord } from './sim/character';
import { Actor, clearPath, walkable, type Command } from './world/actor';
import { detour } from './world/space';
import { SpriteRig, type Rig } from './render/rig';
import { LegacyCatRig } from './render/catrig';
import type { Place } from './world/space';
import { apply as applyFurn, type FurnAct, type FurnKey } from './world/furniture';
import { SPOT } from './world/spots';
import type { HomeState } from './world/houses';
import { attachInput } from './render/input';
import { Rectangle, Texture } from 'pixi.js';
import { budgetFor } from './core/quality';
import { Stage, type CamMode } from './render/stage';
import { bashful, Sim } from './sim/sim';
import { nameFor } from './sim/social';
import { Theater } from './theater';
import { newLifeDoc } from './sim/life';
import { native, parseEvents, summarize } from './bridge/native';
import { bakeAtlas, type PetAtlas } from './bridge/atlas';
import { buy as shopBuy, buyDeco, sell as shopSell, sellWork, transact, nameOf, iconOf, type TxResult } from './econ/econ';
import { adoptArt, artId, showOverlay, syncArt } from './world/workart';
import { lend, onShow, tune, worksOf, type Work } from './sim/works';
import { LETTER_ZH, mailOf, queueThanks, reply as replyLetter, unread, type Letter } from './sim/mail';
import { clear as clearSlot, decoOf, DECO_BY, decoSpot, freeSlot, place as placeIn, SLOT_ZH, type SlotId } from './world/decor';
import { board, claim as claimQuest } from './econ/quests';
import { giftable, giftEffect, taste, TASTE_ICON, WISH_REWARD, type Taste } from './econ/gifts';
import { listItem, tickStall, unlist } from './econ/workshop';
import { JOB } from './econ/jobs';
import { GOAL } from './sim/mind';

/** coins a finished life goal brings the player */
const GOAL_REWARD = 80;
import { lv } from './econ/skills';
import { festivalOn, gathering, nextFestival } from './econ/festivals';
import { GOOD } from './econ/goods';
import { RECIPE, stuff, CROPS } from './sim/items';
import { see, track } from './econ/tally';
import { addMoodlet, remember } from './sim/life';
import { DEFAULT_VOLUMES, sound, type Sfx } from './audio/sound';
import { isOpen, isOutdoor } from './world/locations';

export interface ClockView { hm: string; date: string; phase: string; weather: Weather; season: Season; speed: number; paused: boolean; hour: number }

const PHASE_ZH: Record<string, string> = { dawn: '清晨', morning: '早上', noon: '中午', afternoon: '下午', dusk: '黃昏', night: '夜晚', midnight: '深夜' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
/** what each tutorial step waits for */
export const GUIDE_EVENTS = ['control', 'pet', 'walk', 'camera', 'inside', 'daily'] as const;

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });

export class Game {
  store = new SaveStore();
  doc: SaveDoc = newDoc();
  clock = new GameClock(this.doc.clock);
  stage = new Stage(this.clock);
  sim = new Sim(this.clock, () => this.stage.actors, () => this.doc.characters);
  /** 小劇場: big relationship moments staged live */
  theater = new Theater({
    actors: () => this.stage.actors,
    name: (id) => this.sim.name(id),
    nameFor: (by, of) => nameFor(this.sim.social(), by, of),
    hold: (ids, on) => this.sim.hold(ids, on),
    camera: (t) => this.stage.setCine(t),
    reduced: () => this.reducedMotion(),
    rand: Math.random,
    snap: (title, ids) => { if (this.doc.settings.autoPhoto !== false) void this.photo(title, ids); },
    cue: () => sound.play('chime'),
  });
  /** procedural sound (P10) */
  sound = sound;

  clockView = signal<ClockView>(this.readClock());
  settings = signal<Settings>(this.doc.settings);
  coins = signal(0);
  migrated = signal<string | null>(null);
  /** Roster snapshot for UI (refreshed on change, not per frame). */
  roster = signal<CharacterRecord[]>([]);
  controlled = signal<string | null>(null);
  /** Open pie menu: which character, anchored at which screen point. */
  menu = signal<{ id: string; x: number; y: number } | null>(null);
  /** Long-press furniture menu (house view). */
  furnMenu = signal<{ k: FurnKey; x: number; y: number } | null>(null);
  /** Character whose quick status sheet is open. */
  statusOf = signal<string | null>(null);
  /** Bumped when sim state worth showing changes (≤ 1×/s). UI reads it to re-render. */
  lifeVer = signal(0);
  away = signal<string | null>(null);
  /** world built and every character spawned */
  ready = false;
  /** onboarding (new players) or normal play */
  phase = signal<'loading' | 'onboard' | 'play'>('loading');
  /** in-world tutorial: current step, or null when finished / never started */
  guide = signal<{ step: number; done: boolean } | null>(null);
  /** what the camera shows: place on screen + camera mode */
  view = signal<{ place: Place; mode: CamMode }>({ place: 'out', mode: 'follow' });
  /** short message at the bottom (transactions, rewards, refusals with the reason) */
  toast = signal<{ text: string; kind: 'ok' | 'warn' | 'gift'; id: number } | null>(null);
  /** open the 世界 sheet straight on a shop tab (set before opening it) */
  shopAt = signal<'furn' | null>(null);
  /** camera shutter (bumped per photo; the UI flashes) */
  flash = signal(0);
  /** finished, unclaimed quests (nav badge) */
  questReady = signal(0);
  /** V4: letters not yet opened */
  mailUnread = signal(0);
  /** Android shell state (desktop pets); `available` is false in a browser. */
  nativeState = signal({ available: native.available, overlay: false, running: false });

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
      // a brand-new player goes through onboarding; imported v3 players don't
      doc.onboarded = doc.characters.length > 0;
      // test / demo shortcut: ?quick skips onboarding with the three demo cats
      if (!doc.onboarded && new URLSearchParams(location.search).has('quick')) { doc.characters = demoCharacters(); doc.onboarded = true; }
      await this.store.write(doc);
    }
    // saves written before onboarding existed belong to existing players: never re-run it
    doc.onboarded ??= true;
    if (doc.onboarded && !doc.characters.length) doc.characters = demoCharacters();
    this.doc = doc;
    this.clock.s = doc.clock;
    this.settings.value = { ...doc.settings };
    this.coins.value = doc.ledger.coins;
    this.applyTheme();

    const budget = budgetFor(doc.settings);
    const t0 = performance.now();
    await openRasterCache();
    // the household's own paintings must be known before the room is first drawn
    if (doc.life) syncArt(doc.life, (id) => this.whoName(id), (id) => this.lookOf(id));
    await this.stage.init(worldHost, budget, doc.home, doc.life?.deco?.set ?? null);
    this.stage.showSvg = () => showOverlay(this.doc.life ? onShow(this.doc.life) : [], (id) => this.lookOf(id));
    const t1 = performance.now();
    this.stage.setReducedMotion(this.reducedMotion());
    for (const rec of doc.characters) if (rec.onIsland) await this.spawn(rec);
    performance.measure('ocs:stage', { start: t0, end: t1 });
    performance.measure('ocs:cats', { start: t1, end: performance.now() });
    doc.life ??= newLifeDoc(this.clock.now());
    this.sim.romanceOn = () => this.doc.settings.romance !== false;
    this.sim.attach(doc.life);
    // v3 relationships, shared memories, item likes and items: mapped once, raw snapshot kept
    if (doc.legacy && !doc.legacy.lifeMapped) {
      const d = doc;
      const r = applyLegacyLife(d.life!, d.characters, (id) => { const rec = d.characters.find((c) => c.id === id); return rec ? this.sim.ensure(rec) : null; }, d.legacy!.localStorage);
      const it = legacyItems(d.legacy!.localStorage);
      if (it.items.length && !d.items?.length) {
        d.items = it.items;
        for (const [k, n] of Object.entries(it.inventory)) d.inventory[k] = Math.max(d.inventory[k] ?? 0, n);
      }
      d.legacy!.lifeMapped = true;
      if (r.rels || r.memories || it.items.length) this.migrated.value = `已從舊版帶入 ${r.rels} 段關係、${r.memories} 則共同回憶、${it.items.length} 樣物品`;
    }
    for (const a of this.stage.actors) this.sim.bind(a);
    this.away.value = this.sim.awaySummary;
    this.sim.onChange = () => { this.lifeVer.value++; };
    this.sim.onFurn = () => { this.stage.paintFurn(doc.life); this.lifeVer.value++; };
    this.stage.paintFurn(doc.life);
    this.sim.onWork = (id, job, day, at) => this.payWage(id, job, day, at);
    this.sim.onGoal = (id, goal, day, at) => this.goalReward(id, goal, day, at);
    this.sim.onMail = (ls) => {
      this.mailUnread.value = unread(this.sim.doc);
      if (this.phase.value === 'play' && !document.hidden) { this.say(`📮 ${ls.length > 1 ? `${ls.length} 封新信` : `${ls[0].fromName}寄來的${LETTER_ZH[ls[0].kind]}`}`, 'gift'); sound.play('chime', { gain: 0.6 }); }
      this.save();
    };
    this.mailUnread.value = unread(doc.life);
    this.sim.onCreate = (w) => {
      // a fresh song plays softly when its maker is on screen
      if (w.kind !== 'song' || this.phase.value !== 'play' || document.hidden) return;
      const a = this.actor(w.by);
      if (!a || a.place !== this.stage.viewPlace) return;
      const t = tune(w);
      sound.melody(t.notes, t.root, t.bpm, { gain: 0.6 });
    };
    this.sim.onScene = (kind, a, b) => { if (this.phase.value === 'play' && !document.hidden) this.theater.request(kind, a, b); };
    this.stage.onTick = (dt) => {
      this.sim.frame(dt);
      this.theater.update(dt);
      let home = 0;
      for (const a of this.stage.actors) if (a.hidden) home++;
      this.stage.homeCount = home;
    };
    this.roster.value = [...doc.characters];
    this.stage.onView = (place, mode) => {
      this.view.value = { place, mode };
      if (place === 'home') this.guideEvent('inside');
      if (this.doc.settings.camMode !== mode) { this.doc.settings.camMode = mode; this.save(); }
    };
    this.setControlled(doc.controlled, false);
    this.stage.setCamMode(doc.settings.camMode ?? 'follow');
    this.bindInput();
    this.ready = true;
    setTimeout(() => pruneRasterCache(), 12_000);
    if (native.available) {
      this.ingestPetEvents();
      document.addEventListener('visibilitychange', () => { if (!document.hidden) this.ingestPetEvents(); });
    }
    this.guide.value = doc.guide ?? null;
    this.phase.value = doc.onboarded ? 'play' : 'onboard';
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
      this.econTick();
      if (++persistTick % 15 === 0) {
        this.stage.actors.forEach((a) => a.persist());
        this.save();
      }
    }, 1000);

    // sound: the context may only start from a user gesture
    sound.setVolumes(this.doc.settings.sound ?? DEFAULT_VOLUMES);
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    document.addEventListener('click', (e) => { if ((e.target as Element | null)?.closest?.('button')) sound.play('tap'); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => sound.setHidden(document.hidden));
    this.stage.onFirework = (x) => sound.play('boom', { pan: x * 1.6 - 0.8, gain: 0.55 + Math.random() * 0.3 });

    const flush = () => this.flushNow();
    document.addEventListener('visibilitychange', () => document.hidden && flush());
    window.addEventListener('pagehide', flush);
  }

  // ---------------------------------------------------------- characters

  /** `px` = output pixels per rig-local unit; `spriteH` = local height of imported art. */
  private async makeRig(rec: CharacterRecord, px: number, spriteH?: number): Promise<Rig> {
    if (rec.art) {
      try {
        const blob = await this.store.getAsset(rec.art.asset);
        if (blob) return new SpriteRig(Texture.from(await createImageBitmap(blob)), rec.art.w, rec.art.h, spriteH);
      } catch { /* fall back to the cat rig */ }
    }
    // the original v3 cat art, sliced into animatable layers
    return LegacyCatRig.create(rec.look as unknown as Record<string, unknown>, px * (290 / 260) * 1.25);
  }

  private async spawn(rec: CharacterRecord) {
    const rig = await this.makeRig(rec, this.stage.texPx);
    const a = new Actor(rec, rig);
    this.stage.addActor(a);
    return a;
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
        this.guideEvent('control');
      },
      onPet: (id, dy) => {
        this.menu.value = null;
        this.actor(id)?.petStroke(dy);
        this.guideEvent('pet');
        if (Math.random() < 0.15) this.haptic(4);
      },
      onPetEnd: () => {},
      onGroundLong: (x, y) => {
        const k = st.furnAt(x, y);
        if (!k) return false;
        this.menu.value = null;
        this.furnMenu.value = { k, x, y };
        this.haptic(10);
        return true;
      },
      onGroundTap: (x, y) => {
        if (this.furnMenu.value) { this.furnMenu.value = null; return; }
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
        this.guideEvent('walk');
        if (!clearPath(a.x, a.y, p.x, p.y, place) && !detour(a.x, a.y, p.x, p.y, place)) a.say('嗯……那邊好像過不去？', 2);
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

  // ---------------------------------------------------------- onboarding / roster

  /** Add new companions to the island: they step out of the house door and say hello. */
  async welcome(recs: CharacterRecord[]) {
    const door = SPOT.get('door')!.use[0];
    const added: Actor[] = [];
    for (const rec of recs) {
      rec.place = 'out';
      rec.pos = { x: door.x, y: door.y };
      this.doc.characters.push(rec);
      const a = await this.spawn(rec);
      this.sim.bind(a);
      added.push(a);
    }
    this.roster.value = [...this.doc.characters];
    added.forEach((a, i) => setTimeout(() => this.debut(a, i), 500 + i * 1300));
    this.save();
    return added;
  }

  /** First appearance: walk out a little and greet the player in their own way. */
  private debut(a: Actor, i: number) {
    const c = this.sim.life(a.rec.id);
    const q = c?.pers.quirks;
    const door = SPOT.get('door')!.use[0];
    const x = door.x + (i % 2 ? 1 : -1) * (60 + i * 50), y = door.y + 130 + (i % 3) * 40;
    const greet: Command = q?.greet === 'hop' ? { k: 'hop' } : q?.greet === 'nod' ? { k: 'act', body: 'idle', face: c && bashful(c) ? 'shy' : 'happy', dur: 1.4 } : { k: 'wave' };
    a.plan([{ k: 'walk', x: walkable(x, y, 'out') ? x : door.x, y: walkable(x, y, 'out') ? y : door.y + 60 }, greet]);
    setTimeout(() => {
      a.say(a.line('hello'), 4);
      if (c && c.pers.dims.outgoing < 0.35) a.emote('😳');
    }, 1200);
  }

  /** Finish the new-player flow. */
  async completeOnboarding(o: { demos: boolean; custom: CharacterRecord[]; home: HomeState }) {
    this.doc.home = { ...o.home };
    if (o.home.kind !== this.stage.home.kind || o.home.x !== this.stage.home.x || o.home.y !== this.stage.home.y) await this.stage.setHome(o.home);
    const recs = [...o.custom, ...(o.demos ? demoCharacters() : [])];
    if (!recs.length) recs.push(...demoCharacters());
    this.doc.onboarded = true;
    this.doc.guide = { step: 0, done: false };
    this.guide.value = this.doc.guide;
    this.phase.value = 'play';
    const added = await this.welcome(recs);
    this.setControlled(added[0]?.rec.id ?? null, false);
    this.stage.setCamMode('follow', added[0]?.rec.id);
    this.save();
  }

  /** Move or swap the house after onboarding. */
  async moveHome(home: HomeState) {
    await this.stage.setHome(home);
    this.doc.home = { ...home };
    // anyone standing where the house now is steps aside
    for (const a of this.stage.actors) if (a.place === 'out' && !walkable(a.x, a.y, 'out')) { const d = SPOT.get('door')!.use[0]; a.x = d.x; a.y = d.y; }
    // a new house kind means new furniture: whoever is inside starts over from the door
    for (const a of this.stage.actors) {
      if (a.place !== 'home') continue;
      const d = SPOT.get('idoor')!.use[0];
      a.x = d.x; a.y = d.y + 40;
      a.command({ k: 'hop' });
    }
    this.save();
  }

  // ---------------------------------------------------------- tutorial

  /** Tutorial events: each step waits for one thing; anything else is ignored. */
  guideEvent(kind: 'control' | 'pet' | 'walk' | 'camera' | 'inside' | 'daily') {
    const g = this.doc.guide;
    if (!g || g.done || GUIDE_EVENTS[g.step] !== kind) return;
    this.guideNext();
  }
  guideNext() {
    const g = this.doc.guide;
    if (!g) return;
    g.step++;
    if (g.step >= GUIDE_EVENTS.length) g.done = true;
    this.guide.value = { ...g };
    this.save();
  }
  guideSkip() {
    this.doc.guide = { step: GUIDE_EVENTS.length, done: true };
    this.guide.value = this.doc.guide;
    this.save();
  }
  guideReplay() {
    this.doc.guide = { step: 0, done: false };
    this.guide.value = this.doc.guide;
    this.save();
  }

  // ---------------------------------------------------------- backup

  /** Full backup as a JSON file (save document + imported art). */
  async exportBackup(): Promise<Blob> {
    this.stage.actors.forEach((a) => a.persist());
    const assets: Record<string, string> = {};
    for (const c of this.doc.characters) {
      if (!c.art) continue;
      const b = await this.store.getAsset(c.art.asset).catch(() => undefined);
      if (b) assets[c.art.asset] = await blobToDataUrl(b);
    }
    for (const p of this.doc.life?.album ?? []) {
      const b = await this.store.getAsset('photo:' + p.id).catch(() => undefined);
      if (b) assets['photo:' + p.id] = await blobToDataUrl(b);
    }
    return new Blob([JSON.stringify({ format: 'ocs4-backup', exportedAt: Date.now(), doc: this.doc, assets })], { type: 'application/json' });
  }

  /**
   * Restore from a backup file. Validated first; the current save is backed
   * up before anything is written; on any failure nothing changes.
   */
  async importBackup(text: string): Promise<string | null> {
    let data: any;
    try { data = JSON.parse(text); } catch { return '檔案不是有效的 JSON。'; }
    const raw = data?.format === 'ocs4-backup' ? data.doc : data;
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.characters)) return '這不是 OC Shimeji 的備份檔（找不到角色資料）。';
    if ((raw.version ?? 0) > SAVE_VERSION) return '這個備份來自較新的版本，請先更新遊戲。';
    const doc = migrate(raw);
    if (!doc.characters.every((c: any) => c && typeof c.id === 'string' && typeof c.name === 'string')) return '備份裡的角色資料不完整，已取消匯入。';
    doc.onboarded = true;
    try {
      await this.store.backup(this.doc, 'before-import');
      for (const [id, url] of Object.entries((data?.assets ?? {}) as Record<string, string>)) {
        if (typeof url === 'string' && url.startsWith('data:')) await this.store.putAsset(id, await (await fetch(url)).blob());
      }
      await this.store.write(doc);
    } catch {
      return '寫入時發生錯誤，原本的存檔沒有被改動。';
    }
    return null;
  }

  // ---------------------------------------------------------- camera / places

  setCamMode(mode: CamMode) {
    const id = this.controlled.value ?? this.stage.cam.followId;
    this.stage.setCamMode(mode, mode === 'follow' ? id : undefined);
    this.haptic(6);
    this.guideEvent('camera');
  }

  /** Look inside the house; with `walk`, the controlled character goes in too. */
  goInside(walk = false) {
    const a = this.actor(this.controlled.value);
    // from the island or from town: routing crosses places on the way home
    if (walk && a && a.place !== 'home') this.sim.goTo(a, 'home');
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

  /** Look at any place (world map); with `who`, that character walks there too. */
  visit(place: Place, who?: string) {
    const a = who ? this.actor(who) : undefined;
    if (a && a.place !== place) this.sim.goTo(a, place);
    if (a && this.stage.cam.mode === 'follow' && this.stage.cam.followId === a.rec.id) return; // the camera walks with them
    if (this.stage.cam.mode === 'follow' || this.stage.cam.mode === 'auto') this.stage.setCamMode('free');
    this.stage.setView(place);
  }

  /** Player uses a furniture option (long-press menu). */
  furnDo(k: FurnKey, act: FurnAct) {
    applyFurn(this.sim.doc, k, act);
    this.stage.paintFurn(this.sim.doc);
    this.lifeVer.value++;
    this.save();
  }

  // ---------------------------------------------------------- decoration (V2)

  /** The household's decoration: what is owned and what stands where. */
  deco() { return decoOf(this.sim.doc); }

  /** Decorating: the whole room in view above the dock (`inset`: the dock's height on screen). */
  decorView(on: boolean, inset = 0) {
    if (!on) { this.stage.inset = 0; return; }
    this.stage.setView('home');
    this.stage.frameAt(500, 1160, 0.9, inset);
  }

  /** Buy a piece; it goes straight into an empty spot when there is one. */
  buyDeco(id: string) {
    const def = DECO_BY.get(id);
    if (!this.settle(buyDeco(this.doc, id, this.day(), this.clock.now()), undefined, 'spend') || !def) return false;
    const slot = freeSlot(this.sim.doc, id);
    if (slot && this.placeDeco(slot, id, true)) this.say(`買了${def.name}，已經放進家裡（${SLOT_ZH(slot)}）`);
    else this.say(`買了${def.name}，打開「佈置」把它換上吧`);
    return true;
  }

  /** Put an owned piece in a slot (moving it if it stood elsewhere). */
  placeDeco(slot: SlotId, id: string, quiet = false) {
    const before = { ...decoOf(this.sim.doc).set };
    const r = placeIn(this.sim.doc, slot, id, this.day());
    if (!r.ok) { if (!quiet) { this.say(r.msg ?? '放不下', 'warn'); sound.play('warn'); } return false; }
    this.decoChanged(before);
    // only a piece that just came into the room gets everyone talking (moving one around doesn't)
    if (!Object.values(before).includes(id)) this.sim.decoPlaced(id);
    if (!quiet) { sound.play('pop'); this.haptic(8); }
    return true;
  }

  /** Take whatever is in a slot back out (it stays owned). */
  clearDeco(slot: SlotId) {
    const before = { ...decoOf(this.sim.doc).set };
    if (!clearSlot(this.sim.doc, slot)) return false;
    this.decoChanged(before);
    sound.play('pop');
    this.haptic(6);
    return true;
  }

  /** Redraw the room; anyone busy with a piece that moved or left stops what they were doing there. */
  private decoChanged(before: Partial<Record<SlotId, string>>) {
    const now = decoOf(this.sim.doc).set;
    const moved = new Set<string>();
    for (const [slot, id] of Object.entries(before)) if (id && now[slot as SlotId] !== id) moved.add(decoSpot(id));
    for (const a of this.stage.actors) {
      const spot = this.sim.life(a.rec.id)?.act?.spot;
      if (spot && moved.has(spot)) a.command({ k: 'wave' });
    }
    void this.stage.setDeco(now);
    this.lifeVer.value++;
    this.save();
  }

  // ---------------------------------------------------------- creations (V4)

  whoName(id: string) { return this.doc.characters.find((c) => c.id === id)?.name ?? '?'; }
  lookOf(id: string) { const r = this.doc.characters.find((c) => c.id === id); return r ? { body: r.look.body, accent: r.look.accent } : undefined; }
  works(): Work[] { return worksOf(this.sim.doc).list; }

  /** Hang a painting: it becomes the household's wall decoration and goes into a free wall spot when there is one. */
  hangWork(id: string) {
    const w = this.works().find((x) => x.id === id);
    if (!w || w.kind !== 'paint') return false;
    adoptArt(this.sim.doc, w, (x) => this.whoName(x), (x) => this.lookOf(x));
    const slot = freeSlot(this.sim.doc, artId(w));
    if (slot && this.placeDeco(slot, artId(w), true)) this.say(`把〈${w.title}〉掛上牆了（${SLOT_ZH(slot)}）`);
    else { this.say(`〈${w.title}〉收進家具了，牆上滿了，打開「佈置」換上它吧`); this.lifeVer.value++; this.save(); }
    sound.play('pop');
    return true;
  }

  favWork(id: string) {
    const w = this.works().find((x) => x.id === id);
    if (!w) return;
    w.fav = !w.fav || undefined;
    this.lifeVer.value++;
    this.save();
  }

  sellWork(id: string) {
    const w = this.works().find((x) => x.id === id);
    return this.settle(sellWork(this.doc, id, this.day(), this.clock.now()), w ? `賣掉了〈${w.title}〉` : undefined, 'coin');
  }

  /** Lend a work to the library's wall, or bring it home. */
  lendWork(id: string, on: boolean) {
    const w = this.works().find((x) => x.id === id);
    const r = lend(this.sim.doc, id, on, this.day(), this.clock.now());
    if (!r.ok) { this.say(r.msg, 'warn'); sound.play('warn'); return false; }
    sound.play('pop');
    if (w) this.say(on ? `〈${w.title}〉送到圖書館的作品牆了，大家去鎮上時會看到` : `把〈${w.title}〉從圖書館帶回家了`);
    this.lifeVer.value++;
    this.refreshQuests();
    this.save();
    void this.stage.refreshShow();
    return true;
  }

  /** Play a song on the music box. Returns its length in seconds. */
  playWork(id: string) {
    const w = this.works().find((x) => x.id === id);
    if (!w || w.kind !== 'song') return 0;
    sound.unlock();
    const t = tune(w);
    return sound.melody(t.notes, t.root, t.bpm);
  }

  // ---------------------------------------------------------- mailbox (V4)

  letters(): Letter[] { return mailOf(this.sim.doc).box; }

  readLetter(id: string) {
    const l = this.letters().find((x) => x.id === id);
    if (!l || l.read) return;
    l.read = true;
    this.mailUnread.value = unread(this.sim.doc);
    this.lifeVer.value++;
    this.save();
  }

  /** Take what came with a letter (once: the receipt is the letter). */
  claimLetter(id: string) {
    const l = this.letters().find((x) => x.id === id);
    if (!l?.gift || l.claimed) return false;
    const g = l.gift;
    const what = [g.coins ? `${g.coins} 金幣` : '', ...Object.entries(g.items ?? {}).map(([k, n]) => `${nameOf(k)}×${n}`)].filter(Boolean).join('、');
    return this.settle(transact(this.doc, `mail:${l.id}:${l.t}`, `${l.fromName}的信`, { coins: g.coins ?? 0, items: g.items, by: l.from || 'mail', also: () => { l.claimed = true; } }, this.clock.now(), this.day()), `收下了${what}`, 'claim');
  }

  /** Answer a character's letter with one of its replies. */
  answerLetter(id: string, choice: number) {
    const l = this.letters().find((x) => x.id === id);
    const you = (this.doc.characters.find((c) => c.id === l?.from)?.persona.extra as { callMe?: string } | undefined)?.callMe || '你';
    if (!replyLetter(this.sim.doc, id, choice, this.clock.now(), you)) return false;
    const a = l?.from ? this.actor(l.from) : undefined;
    if (a && a.body !== 'sleep') { a.emote('💌'); a.command({ k: 'hop' }); }
    this.say(`回信寄出去了，${l?.fromName ?? ''}一定會很開心`, 'gift');
    sound.play('love', { gain: 0.7 });
    this.mailUnread.value = unread(this.sim.doc);
    this.lifeVer.value++;
    this.save();
    return true;
  }

  // ---------------------------------------------------------- economy (P9)

  /** One-line feedback; refusals always say why. */
  say(text: string, kind: 'ok' | 'warn' | 'gift' = 'ok') {
    const id = Date.now();
    this.toast.value = { text, kind, id };
    setTimeout(() => { if (this.toast.value?.id === id) this.toast.value = null; }, kind === 'warn' ? 3600 : 2600);
  }

  /** After any money/bag change: refresh what the UI shows and save (one write for everything). */
  private settle(r: TxResult, okText?: string, sfx?: Sfx) {
    if (!r.ok) { this.say(r.msg, 'warn'); this.haptic(20); sound.play('warn'); return false; }
    const was = this.coins.value;
    this.coins.value = this.doc.ledger.coins;
    sound.play(sfx ?? (this.coins.value > was ? 'coin' : this.coins.value < was ? 'spend' : 'pop'));
    this.lifeVer.value++;
    this.refreshQuests();
    this.save();
    if (okText) this.say(okText);
    this.haptic(8);
    return true;
  }

  day() { return this.clock.dayIndex(); }
  festival() { return festivalOn(this.clock.date()); }

  buy(id: string, n = 1) {
    const g = GOOD.get(id);
    return this.settle(shopBuy(this.doc, id, n, this.day(), this.clock.now(), this.festival()?.id), `買了${g?.name ?? id}${n > 1 ? ` ×${n}` : ''}`);
  }
  sell(id: string, n = 1) {
    return this.settle(shopSell(this.doc, id, n, this.day(), this.clock.now()), `賣掉了${nameOf(id)}${n > 1 ? ` ×${n}` : ''}`);
  }
  claim(key: string) {
    const b = this.quests();
    const q = [...b.daily, ...b.weekly, ...b.fest, ...b.ach].find((x) => x.key === key);
    const r = claimQuest(this.doc, key, this.clock.now(), this.day(), this.clock.date(), this.clock.season());
    const got = q ? [q.def.coins ? `${q.def.coins} 金幣` : '', ...Object.entries(q.def.items ?? {}).map(([k, n]) => `${iconOf(k)}${nameOf(k)}${n > 1 ? `×${n}` : ''}`)].filter(Boolean).join('、') : '';
    return this.settle(r, `領到了 ${got}`, 'claim');
  }
  quests() { return board(this.doc, this.day(), this.clock.date(), this.clock.season()); }
  refreshQuests() { this.questReady.value = this.quests().ready; }
  listItem(item: string, price: number) { return this.settle(listItem(this.doc, item, price, this.clock.now(), this.day()), `${nameOf(item)}上架了`); }
  unlist(id: string) { return this.settle(unlist(this.doc, id, this.clock.now(), this.day()), '下架了，東西放回包包'); }

  /** Fertilise a planted plot by hand (garden UI). */
  fertilize(i: number) {
    const p = stuff(this.sim.doc).garden[i];
    if (!p?.crop) return this.say('這塊地還沒種東西', 'warn');
    if (p.fert) return this.say('已經施過肥了', 'warn');
    this.settle(transact(this.doc, `fert:${i}:${this.clock.now()}`, '施肥', { items: { fertilizer: -1 }, also: () => { p.fert = true; } }, this.clock.now(), this.day()), `${CROPS.find((c) => c.id === p.crop)?.seed ?? '作物'}施了肥，會長得快一些`);
  }

  setJob(id: string, job: string | null) {
    const c = this.sim.life(id);
    if (!c) return;
    c.job = job ?? undefined;
    this.lifeVer.value++;
    this.save();
    const j = job ? JOB.get(job) : null;
    this.say(j ? `${this.sim.name(id)}開始當${j.name}了（${j.hours[0]}:00–${j.hours[1]}:00）` : `${this.sim.name(id)}辭掉了工作`);
  }

  private payWage(id: string, job: string, day: number, at: number) {
    const j = JOB.get(job), c = this.sim.life(id);
    if (!j || !c) return;
    const wage = Math.round(j.wage * (1 + 0.05 * lv(c, j.skill)));
    const r = transact(this.doc, `job:${id}:${day}`, `${this.sim.name(id)}的${j.name}薪水`, { coins: wage }, at, day);
    if (r.ok) {
      this.coins.value = this.doc.ledger.coins;
      this.refreshQuests();
      this.save();
      if (this.ready && !document.hidden) { this.say(`${this.sim.name(id)}下班了，帶回 ${wage} 金幣 ${j.icon}`); sound.play('coin', { gain: 0.6 }); }
    }
  }

  /** A life goal came true: a small gift to the player, paid once per goal and day (receipt). */
  private goalReward(id: string, goal: string, day: number, at: number) {
    const def = GOAL.get(goal);
    if (!def) return;
    const r = transact(this.doc, `goal:${id}:${goal}:${day}`, `${this.sim.name(id)}完成心願「${def.name}」`, { coins: GOAL_REWARD }, at, day);
    if (r.ok) {
      this.coins.value = this.doc.ledger.coins;
      this.refreshQuests();
      this.save();
      if (this.ready && !document.hidden) { this.say(`${def.icon} ${this.sim.name(id)}完成了心願「${def.name}」！ +${GOAL_REWARD} 金幣`); sound.play('claim'); }
    }
  }

  /**
   * Give something from the bag. The item, the reaction and any wish come
   * true in one step; the wish reward has its own receipt (`wish:<char>:<n>`).
   */
  give(id: string, item: string): Taste | null {
    const rec = this.doc.characters.find((c) => c.id === id), c = this.sim.life(id), a = this.actor(id);
    if (!rec || !c) return null;
    if (!giftable(item)) { this.say(`${nameOf(item)}不能送人`, 'warn'); return null; }
    const now = this.clock.now(), day = this.day(), name = rec.name;
    const t = taste(rec, c, item);
    const fx = giftEffect(t);
    const nm = nameOf(item);
    const hunger = GOOD.get(item)?.hunger ?? RECIPE.get(item)?.hunger;
    const r = transact(this.doc, `gift:${id}:${now}:${item}`, `送${name}${nm}`, { items: { [item]: -1 }, also: () => {
      (c.likesFound ??= {})[item] = t;
      addMoodlet(c, { id: 'gift', text: `收到${nm}`, emo: t >= 1 ? 'happy' : t < 0 ? 'grumpy' : 'content', v: fx.mood, hours: t === 2 ? 24 : 8 }, now);
      c.needs.fun = Math.min(1, c.needs.fun + fx.fun);
      if (hunger) c.needs.hunger = Math.min(1, c.needs.hunger + hunger * 0.6);
      track(this.sim.doc, day, 'gift');
      queueThanks(this.sim.doc, id, item, t, now);
      if (t === 2) { track(this.sim.doc, day, 'gift:love'); remember(c, { t: now, kind: 'gift', text: `收到超喜歡的${nm}`, with: [], emo: 'happy', importance: 0.5 }); }
      this.sim.journal({ t: now, who: [id], text: `你送了${nm}${iconOf(item)}給${name}——${GIFT_JOURNAL[t + 2]}`, star: t === 2 });
    } }, now, day);
    if (!this.settle(r, undefined, t === 2 ? 'love' : 'gift')) return null;
    a?.emote(TASTE_ICON[t]);
    if (a && a.body !== 'sleep') { a.say(giftLine(t, c), 3); a.command(t >= 1 ? { k: 'hop' } : { k: 'wave' }); }
    this.say(`${name}：${['討厭', '不太喜歡', '還可以', '喜歡', '超喜歡'][t + 2]}${nm} ${TASTE_ICON[t]}`, 'gift');
    // a wish come true
    if (c.wish?.item === item) {
      const w = c.wish;
      const rw = transact(this.doc, `wish:${id}:${w.n}`, `實現${name}的願望`, { coins: WISH_REWARD, also: () => {
        c.wish = undefined;
        c.counters.wishes = w.n;
        track(this.sim.doc, day, 'wish');
        addMoodlet(c, { id: 'wish', text: `願望實現了：${nm}`, emo: 'excited', v: 0.35, hours: 24 }, now);
        remember(c, { t: now, kind: 'wish', text: `一直想要的${nm}，終於得到了`, with: [], emo: 'excited', importance: 0.7 });
        this.sim.journal({ t: now, who: [id], text: `${name}一直想要的${nm}，終於實現了！`, star: true, sfx: '哇——！' });
      } }, now, day);
      if (this.settle(rw)) { a?.emote('🌠'); this.say(`實現了${name}的願望！+${WISH_REWARD} 金幣 🌠`, 'gift'); }
    }
    return t;
  }

  // ---------------------------------------------------------- photos (P9)

  /**
   * Take a photo of what's on screen (no UI): a downscaled JPEG in the asset
   * store and an album entry in the save. `auto` = a 小劇場 moment.
   */
  async photo(auto?: string, ids?: string[]): Promise<string | null> {
    if (!this.ready) return null;
    const st = this.stage, app = st.app;
    const W = app.screen.width, H = app.screen.height;
    let blob: Blob | null = null;
    // a 4:5 frame (a print, not a screenshot), centred on whoever is in the picture
    const inView = st.actors.filter((a) => a.place === st.viewPlace && !a.hidden && (!ids || ids.includes(a.rec.id))).map((a) => st.toScreen(a.x, a.y - 40)).filter((p) => p.x > -20 && p.x < W + 20 && p.y > 0 && p.y < H);
    const fw = Math.min(W, Math.round(H * 0.8)), fh = Math.min(H, Math.round(fw * 1.25));
    const cx = inView.length ? inView.reduce((s, p) => s + p.x, 0) / inView.length : W / 2;
    const cy = inView.length ? inView.reduce((s, p) => s + p.y, 0) / inView.length : H * 0.55;
    const fx = Math.max(0, Math.min(W - fw, Math.round(cx - fw / 2))), fy = Math.max(0, Math.min(H - fh, Math.round(cy - fh * 0.55)));
    try {
      const canvas = app.renderer.extract.canvas({ target: app.stage, frame: new Rectangle(fx, fy, fw, fh), resolution: Math.min(1.5, 1000 / Math.max(fw, fh)) }) as HTMLCanvasElement;
      blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.84));
    } catch { /* fall through */ }
    if (!blob) { this.say('這張沒拍成功，再試一次？', 'warn'); return null; }
    const id = 'ph' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    try { await this.store.putAsset('photo:' + id, blob); } catch { this.say('相簿空間不足，照片沒有存下來', 'warn'); return null; }
    const place = st.viewPlace, now = this.clock.now(), day = this.day();
    const who = ids ?? st.actors.filter((a) => a.place === place && !a.hidden).filter((a) => { const p = st.toScreen(a.x, a.y); return p.x > -40 && p.x < W + 40 && p.y > -40 && p.y < H + 80; }).map((a) => a.rec.id);
    const album = (this.sim.doc.album ??= []);
    album.unshift({ id, t: now, place, who, auto });
    track(this.sim.doc, day, 'photo');
    track(this.sim.doc, day, 'photo:' + place);
    // keep the album bounded: the oldest photos that aren't favourites go first
    const MAX = 150;
    while (album.length > MAX) {
      const i = album.map((p) => !p.fav).lastIndexOf(true);
      if (i < 0) break;
      const [old] = album.splice(i, 1);
      void this.store.deleteAsset('photo:' + old.id).catch(() => {});
    }
    this.flash.value++;
    sound.play('shutter', { gain: auto ? 0.5 : 1 });
    this.haptic(12);
    this.lifeVer.value++;
    this.refreshQuests();
    this.save();
    if (!auto) this.say('拍好了，收進相簿 📷');
    return id;
  }

  photoBlob(id: string) { return this.store.getAsset('photo:' + id); }

  editPhoto(id: string, patch: { cap?: string; fav?: boolean }) {
    const p = this.sim.doc.album?.find((x) => x.id === id);
    if (!p) return;
    if (patch.cap !== undefined) p.cap = patch.cap.slice(0, 60);
    if (patch.fav !== undefined) p.fav = patch.fav;
    this.lifeVer.value++;
    this.save();
  }

  /** Remove a photo (the UI asks first). The entry goes first, then the image. */
  async deletePhoto(id: string) {
    const l = this.sim.doc;
    if (!l.album?.some((x) => x.id === id)) return;
    l.album = l.album.filter((x) => x.id !== id);
    this.lifeVer.value++;
    this.save();
    await this.store.deleteAsset('photo:' + id).catch(() => {});
    this.say('照片刪掉了');
  }

  /** Mark today's festival as attended (achievements) — called while a festival is on. */
  private attend() {
    const f = this.festival();
    if (f && see(this.sim.doc, 'festday:' + f.id + ':' + this.clock.date().getFullYear(), this.clock.now())) {
      see(this.sim.doc, 'fest:' + f.id, this.clock.now());
      this.sim.journal({ t: this.clock.now(), who: [], text: `今天是${f.name}${f.icon}！${f.desc}`, star: true });
      this.lifeVer.value++;
    }
  }

  /** Once per real second: the workshop stall, festival attendance, quest badge. */
  private econTick() {
    if (!this.ready || !this.doc.life) return;
    const sold = tickStall(this.doc, this.clock.now(), this.day(), Math.random);
    if (sold.length) {
      this.coins.value = this.doc.ledger.coins;
      this.lifeVer.value++;
      this.save();
      this.say(`工坊賣出了${sold.map((l) => nameOf(l.item)).join('、')}（+${sold.reduce((s, l) => s + l.price, 0)} 金幣）`);
      sound.play('coin');
    }
    this.attend();
    this.refreshQuests();
    const f = this.festival(), h = this.clock.hour();
    const gather = gathering(f, h);
    this.stage.setFestival(f, gather && (h >= 19.3 || h < 1));
    const place = this.stage.viewPlace;
    sound.scene({ place, outdoor: isOutdoor(place), hour: h, weather: this.clock.weather(), season: this.clock.season(), gather, open: isOpen(place, h) });
  }

  /** "next festival in N days" for the clock sheet */
  nextFestival() { return nextFestival(this.clock.date()); }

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
    if (patch.sound) sound.setVolumes(patch.sound);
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
    if (!this.doc.settings.haptics) return;
    if (native.available) return native.vibrate(ms);
    if (navigator.vibrate) try { navigator.vibrate(ms); } catch { /* ignore */ }
  }

  /** Persist everything now (Android onPause, pagehide). */
  flushNow() {
    this.stage.actors.forEach((a) => a.persist());
    this.store.schedule(this.doc, 0);
    void this.store.flush();
  }

  /** Overlays above the sheets (the photo viewer…), top-most last. */
  private backLayers: Array<() => void> = [];

  /** Register an overlay that the back button closes before the sheet under it.
   *  Returns the unregister call. Ordering lives here, not in event-listener
   *  order: at the window target, Chromium runs listeners in registration order
   *  whatever their phase, so a later overlay could not pre-empt the App. */
  pushBack(close: () => void): () => void {
    this.backLayers.push(close);
    return () => { const i = this.backLayers.lastIndexOf(close); if (i >= 0) this.backLayers.splice(i, 1); };
  }

  /** Android back button: close the top-most UI layer. Returns false when there was none. */
  back(): boolean {
    const top = this.backLayers[this.backLayers.length - 1];
    if (top) { top(); return true; }
    const ev = new Event('ocs:back', { cancelable: true });
    window.dispatchEvent(ev);
    if (ev.defaultPrevented) return true;
    if (this.menu.value) { this.menu.value = null; return true; }
    if (this.statusOf.value) { this.statusOf.value = null; return true; }
    return false;
  }

  // ---------------------------------------------------------- Android desktop pets

  refreshNative() {
    if (!native.available) return;
    this.nativeState.value = { available: true, overlay: native.canOverlay(), running: native.petsRunning() };
  }

  /** Bake atlases for the chosen characters (max 3) into the pack the overlay plays. */
  async buildPetPack(ids: string[], size: 's' | 'm' | 'l' = 'm'): Promise<string> {
    const px = 150 / 263; // ≈150 px tall cat per frame; native scales by density
    const pets: PetAtlas[] = [];
    for (const id of ids.slice(0, 3)) {
      const rec = this.doc.characters.find((c) => c.id === id);
      if (!rec) continue;
      const rig = await this.makeRig(rec, px, 250);
      try {
        const life = this.doc.life?.chars[id];
        const d = life?.pers.dims;
        const baked = await bakeAtlas(this.stage.app.renderer, rig, px);
        pets.push({
          v: 1, id, name: rec.name.slice(0, 24), ...baked,
          traits: {
            energy: d ? Math.round(((d.outgoing + d.impulsive) / 2) * 100) / 100 : 0.5,
            social: d ? Math.round(d.outgoing * 100) / 100 : 0.5,
            shy: life ? bashful(life) : false,
          },
        });
      } finally { rig.destroy(); }
    }
    return JSON.stringify({ v: 1, size, pets });
  }

  /** Returns null on success or a message for the player. */
  async startDesktopPets(ids: string[], size: 's' | 'm' | 'l' = 'm'): Promise<string | null> {
    if (!native.available) return '桌面寵物只能在 Android App 裡使用。';
    if (!ids.length) return '先選一個要放到桌面上的角色。';
    if (!native.canOverlay()) {
      native.requestOverlay();
      return '請在系統設定裡允許「顯示在其他應用程式上層」，回來後再按一次。';
    }
    this.stage.actors.forEach((a) => a.persist());
    const err = native.startPets(await this.buildPetPack(ids, size));
    this.refreshNative();
    if (!err) { this.doc.desktopPets = { ids: ids.slice(0, 3), size }; this.save(); }
    return err === null ? null : err === 'no-permission' ? '還沒有取得懸浮視窗權限。' : `無法啟動桌面寵物（${err}）。`;
  }

  stopDesktopPets() {
    native.stopPets();
    this.ingestPetEvents();
    this.refreshNative();
  }

  /** Apply what happened on the desktop while the app was away (validated, merged, once). */
  ingestPetEvents() {
    if (!native.available || !this.ready) return;
    this.refreshNative();
    const known = new Set(this.doc.characters.map((c) => c.id));
    const ev = summarize(parseEvents(native.drainEvents(), known));
    if (!ev.length) return;
    for (const e of ev) this.sim.desktop(e);
    this.lifeVer.value++;
    this.save();
  }
}

const GIFT_JOURNAL = ['牠皺起眉頭，默默把它推了回來。', '牠收下了，表情有點複雜。', '牠點點頭收下了。', '牠開心地收下，還轉了一圈。', '牠眼睛整個亮起來，抱著不放！'];
function giftLine(t: Taste, c: { pers: { traits: string[]; dims: { outgoing: number } } }) {
  const shy = c.pers.traits.includes('shy') || c.pers.dims.outgoing < 0.3;
  const L: Record<number, string[]> = {
    2: shy ? ['欸、欸？給我的嗎……謝、謝謝……', '……我會好好珍惜的。'] : ['哇——！這個我超喜歡！', '你怎麼知道我想要這個？！'],
    1: shy ? ['……謝謝。', '嘿嘿……'] : ['謝謝你！', '好開心～'],
    0: ['喔，謝謝。', '嗯，收下了。'],
    [-1]: ['呃……謝謝？', '這個……嗯。'],
    [-2]: ['……我不太需要這個。', '欸——我不喜歡這個啦。'],
  };
  const arr = L[t];
  return arr[Math.floor(Math.random() * arr.length)];
}

export const game = new Game();
