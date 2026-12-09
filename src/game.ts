/**
 * Game root: owns the save document, the clock, the store and the stage.
 * UI reads from signals; signals are refreshed at most once per game-minute
 * (clock) or on explicit change (settings, ledger) — never per frame.
 */
import { signal } from '@preact/signals';
import { GameClock, type Weather, type Season } from './core/clock';
import { SaveStore, newDoc, type SaveDoc, type Settings } from './core/save';
import { applyLegacy, hasLegacyData, readLegacyIDB, readLegacyLocalStorage } from './core/legacy';
import { budgetFor } from './core/quality';
import { Stage } from './render/stage';

export interface ClockView { hm: string; date: string; phase: string; weather: Weather; season: Season; speed: number; paused: boolean; hour: number }

const PHASE_ZH: Record<string, string> = { dawn: '清晨', morning: '早上', noon: '中午', afternoon: '下午', dusk: '黃昏', night: '夜晚', midnight: '深夜' };
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];

export class Game {
  store = new SaveStore();
  doc: SaveDoc = newDoc();
  clock = new GameClock(this.doc.clock);
  stage = new Stage(this.clock);

  clockView = signal<ClockView>(this.readClock());
  settings = signal<Settings>(this.doc.settings);
  coins = signal(0);
  migrated = signal<string | null>(null);

  async boot(worldHost: HTMLElement) {
    let doc = await this.store.load().catch(() => null);
    if (!doc) {
      doc = newDoc();
      const ls = readLegacyLocalStorage();
      const idb = await readLegacyIDB().catch(() => ({}));
      if (hasLegacyData(ls, idb)) {
        applyLegacy(doc, ls, idb);
        await this.store.backup(doc, 'legacy-import').catch(() => {});
        this.migrated.value = `已從舊版匯入 ${Object.keys(ls).length} 組設定、${Object.values(idb).reduce((a, r) => a + r.length, 0)} 筆資料（原資料保留未動）`;
      }
      await this.store.write(doc);
    }
    this.doc = doc;
    this.clock.s = doc.clock;
    this.settings.value = { ...doc.settings };
    this.coins.value = doc.ledger.coins;
    this.applyTheme();

    const budget = budgetFor(doc.settings);
    await this.stage.init(worldHost, budget);
    this.stage.setReducedMotion(this.reducedMotion());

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
    }, 1000);

    const flush = () => void this.store.flush();
    document.addEventListener('visibilitychange', () => document.hidden && flush());
    window.addEventListener('pagehide', flush);
  }

  save() {
    this.store.schedule(this.doc);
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
