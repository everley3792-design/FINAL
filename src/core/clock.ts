/**
 * GameClock — the ONLY source of "now", "today", weather and season.
 *
 * Game time = anchorGame + (realNow - anchorReal) * speed   (when not paused)
 * Every change of speed/time/pause re-anchors, so game time is continuous and
 * never jumps backwards by accident. Daily systems key off `dayIndex`, which is
 * derived from game time, so the time controller can never create duplicate or
 * lost daily rewards (legacy bug B5).
 */
export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'wind' | 'fog';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Phase = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'dusk' | 'night' | 'midnight';

export interface ClockState {
  anchorReal: number;
  anchorGame: number;
  speed: number; // 0 = paused is represented by `paused`, speed stays for resume
  paused: boolean;
  weather: Weather | 'auto';
  season: Season | 'auto';
}

export const DAY_MS = 86_400_000;

export const defaultClock = (realNow = Date.now()): ClockState => ({
  anchorReal: realNow,
  anchorGame: realNow,
  speed: 1,
  paused: false,
  weather: 'auto',
  season: 'auto',
});

export class GameClock {
  constructor(public s: ClockState, private real: () => number = Date.now) {}

  /** Game time in epoch ms. */
  now(): number {
    const { anchorReal, anchorGame, speed, paused } = this.s;
    if (paused) return anchorGame;
    return anchorGame + (this.real() - anchorReal) * speed;
  }

  private reanchor() {
    this.s.anchorGame = this.now();
    this.s.anchorReal = this.real();
  }

  setSpeed(speed: number) {
    this.reanchor();
    this.s.speed = Math.max(0.25, Math.min(64, speed));
  }

  setPaused(p: boolean) {
    this.reanchor();
    this.s.paused = p;
  }

  /** Jump to a clock time today (hour 0-24 float), staying on the same game day. */
  setTimeOfDay(hour: number) {
    const d = new Date(this.now());
    d.setHours(0, 0, 0, 0);
    this.s.anchorGame = d.getTime() + Math.max(0, Math.min(23.99, hour)) * 3_600_000;
    this.s.anchorReal = this.real();
  }

  /** Re-sync game time with the real clock (speed 1, unpaused). */
  resetToReal() {
    this.s.anchorReal = this.real();
    this.s.anchorGame = this.s.anchorReal;
    this.s.speed = 1;
    this.s.paused = false;
  }

  date(): Date {
    return new Date(this.now());
  }

  /** Local calendar day index of game time — use this for all daily systems. */
  dayIndex(): number {
    return dayOf(this.now());
  }

  hour(): number {
    const d = this.date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }

  phase(h = this.hour()): Phase {
    if (h < 4) return 'midnight';
    if (h < 6.5) return 'dawn';
    if (h < 11) return 'morning';
    if (h < 14) return 'noon';
    if (h < 17) return 'afternoon';
    if (h < 19.5) return 'dusk';
    return 'night';
  }

  season(): Season {
    if (this.s.season !== 'auto') return this.s.season;
    const m = this.date().getMonth();
    return m >= 2 && m <= 4 ? 'spring' : m >= 5 && m <= 7 ? 'summer' : m >= 8 && m <= 10 ? 'autumn' : 'winter';
  }

  /** Deterministic auto-weather: stable within a 3-hour block of game time. */
  weather(at = this.now()): Weather {
    if (this.s.weather !== 'auto') return this.s.weather;
    const block = Math.floor(at / (3 * 3_600_000));
    const r = hash01(block);
    const season = this.season();
    const table: [Weather, number][] =
      season === 'winter'
        ? [['clear', 0.4], ['cloudy', 0.25], ['snow', 0.25], ['fog', 0.1]]
        : season === 'summer'
          ? [['clear', 0.55], ['cloudy', 0.15], ['rain', 0.15], ['storm', 0.08], ['wind', 0.07]]
          : [['clear', 0.45], ['cloudy', 0.25], ['rain', 0.18], ['wind', 0.07], ['fog', 0.05]];
    let acc = 0;
    for (const [w, p] of table) if ((acc += p) >= r) return w;
    return 'clear';
  }
}

export function hash01(n: number): number {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Local calendar day index of any game timestamp (same scale as `dayIndex`). */
export function dayOf(t: number): number {
  const d = new Date(t);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}
