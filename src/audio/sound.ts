/**
 * Sound (P10): everything is synthesised with WebAudio — no audio files, so
 * nothing to download and nothing to license. Two buses (effects, ambience)
 * under a master with a gentle compressor.
 *
 *  - Effects are tiny envelopes on oscillators / filtered noise (coin, gift,
 *    shutter, quest, warning, firework boom…), created per play and left to
 *    the garbage collector once they stop.
 *  - Ambience is a handful of always-running filtered-noise beds (wind, waves,
 *    rain, a café murmur, a stream, room tone) whose gains glide toward the
 *    mix for the current scene, plus little scheduled voices (birds, crickets,
 *    cup clinks, page turns, festival drums, thunder).
 *
 * `mixFor(scene)` is pure and decides what a place sounds like; the engine
 * just follows it. Without WebAudio (tests, old webviews) every call is a no-op.
 * The context starts suspended until the first touch (autoplay rules) and is
 * suspended again whenever the page is hidden or the master volume is 0.
 */
import type { Season, Weather } from '../core/clock';
import type { Place } from '../world/locations';

export type Sfx = 'tap' | 'pop' | 'coin' | 'spend' | 'gift' | 'claim' | 'warn' | 'shutter' | 'chime' | 'boom' | 'love' | 'melody';
export interface Volumes { master: number; sfx: number; amb: number }
export const DEFAULT_VOLUMES: Volumes = { master: 0.8, sfx: 0.8, amb: 0.6 };

export interface Scene {
  place: Place;
  outdoor: boolean;
  hour: number;
  weather: Weather;
  season: Season;
  /** a festival gathering is on right now */
  gather: boolean;
  /** shop / café open */
  open: boolean;
}

/** bed levels (continuous noise layers) and voice rates (scheduled sounds), all 0…1 */
export interface Mix {
  wind: number; waves: number; rain: number; murmur: number; stream: number; room: number;
  birds: number; gulls: number; crickets: number; clinks: number; pages: number; drums: number; thunder: number;
}
export const BEDS = ['wind', 'waves', 'rain', 'murmur', 'stream', 'room'] as const;
export const VOICES = ['birds', 'gulls', 'crickets', 'clinks', 'pages', 'drums', 'thunder'] as const;

/** What a scene sounds like. Pure: tests read it directly. */
export function mixFor(s: Scene): Mix {
  const m: Mix = { wind: 0, waves: 0, rain: 0, murmur: 0, stream: 0, room: 0, birds: 0, gulls: 0, crickets: 0, clinks: 0, pages: 0, drums: 0, thunder: 0 };
  const h = s.hour;
  const day = h >= 5.5 && h < 19;
  const night = h >= 20 || h < 4.5;
  const wet = s.weather === 'rain' || s.weather === 'storm';
  const storm = s.weather === 'storm';
  if (s.outdoor) {
    m.wind = 0.18 + (s.weather === 'wind' ? 0.5 : 0) + (storm ? 0.45 : 0) + (s.weather === 'snow' ? 0.12 : 0) + (s.place === 'forest' ? 0.1 : 0);
    m.waves = s.place === 'beach' ? 0.9 : s.place === 'out' ? 0.35 : 0;
    m.rain = storm ? 1 : wet ? 0.7 : 0;
    m.thunder = storm ? 1 : 0;
    if (!wet && s.weather !== 'snow') {
      const bird = { forest: 1, out: 0.75, plaza: 0.35, street: 0.25, beach: 0.1 } as Partial<Record<Place, number>>;
      if (day) m.birds = (bird[s.place] ?? 0) * (s.weather === 'fog' ? 0.5 : 1);
      if (day && s.place === 'beach') m.gulls = 0.8;
      const cricket = { forest: 1, out: 0.8, plaza: 0.3, beach: 0.25, street: 0.15 } as Partial<Record<Place, number>>;
      if (night && s.season !== 'winter') m.crickets = cricket[s.place] ?? 0;
    }
    m.stream = s.place === 'forest' ? 0.6 : 0;
    if ((s.place === 'street' || s.place === 'plaza') && h >= 8 && h < 21) m.murmur = s.place === 'street' ? 0.35 : 0.25;
  } else {
    m.room = 0.4;
    m.rain = storm ? 0.4 : wet ? 0.28 : 0;
    m.thunder = storm ? 0.5 : 0;
    if (s.place === 'cafe' && s.open) { m.murmur = 0.8; m.clinks = 0.8; }
    if (s.place === 'library' && s.open) { m.pages = 0.7; m.room = 0.3; }
  }
  if (s.gather) {
    m.drums = s.place === 'plaza' ? 1 : s.outdoor ? 0.3 : 0;
    if (s.place === 'plaza') m.murmur = Math.max(m.murmur, 0.6);
  }
  return m;
}

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

type Ctx = AudioContext;

export class Sound {
  ctx: Ctx | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private ambBus!: GainNode;
  private analyser!: AnalyserNode;
  private noise!: AudioBuffer;
  private beds = new Map<string, { gain: GainNode; filter: BiquadFilterNode }>();
  private vol: Volumes = { ...DEFAULT_VOLUMES };
  private mix: Mix = mixFor({ place: 'out', outdoor: true, hour: 12, weather: 'clear', season: 'spring', gather: false, open: true });
  private nextAt: Record<string, number> = {};
  private timer: ReturnType<typeof setInterval> | null = null;
  private hidden = false;
  private beat = 0;
  /** sounds played (tests and the e2e read this) */
  played: Sfx[] = [];

  get available() { return typeof window !== 'undefined' && !!(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext); }
  get state(): AudioContextState | 'none' { return this.ctx?.state ?? 'none'; }
  get volumes() { return { ...this.vol }; }
  get current() { return { ...this.mix }; }

  setVolumes(v: Partial<Volumes>) {
    this.vol = { master: clamp01(v.master ?? this.vol.master), sfx: clamp01(v.sfx ?? this.vol.sfx), amb: clamp01(v.amb ?? this.vol.amb) };
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vol.master * 0.9, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx, t, 0.05);
    this.ambBus.gain.setTargetAtTime(this.vol.amb * 0.8, t, 0.2);
    this.wake();
  }

  /** Call from the first user gesture: creates (or resumes) the context. */
  unlock() {
    if (!this.available) return;
    if (!this.ctx) this.build();
    this.wake();
  }

  /** page visibility: nothing plays in the background */
  setHidden(h: boolean) { this.hidden = h; this.wake(); }

  private wake() {
    const c = this.ctx;
    if (!c) return;
    const want = !this.hidden && this.vol.master > 0;
    if (want && c.state === 'suspended') void c.resume().catch(() => {});
    if (!want && c.state === 'running') void c.suspend().catch(() => {});
  }

  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const c = (this.ctx = new AC({ latencyHint: 'interactive' }));
    this.master = c.createGain();
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3;
    this.analyser = c.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(comp).connect(this.analyser).connect(c.destination);
    this.sfxBus = c.createGain();
    this.ambBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.ambBus.connect(this.master);
    // 2 s of white noise, looped by every bed at different offsets
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2.2; }
    const bed = (name: string, type: BiquadFilterType, f: number, q: number, lfo?: [number, number]) => {
      const src = c.createBufferSource();
      src.buffer = this.noise;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = q;
      const gain = c.createGain();
      gain.gain.value = 0;
      const shape = c.createGain();
      shape.gain.value = 1;
      if (lfo) {
        // slow swell: the bed breathes (waves roll in, wind gusts, a crowd rises and falls)
        const o = c.createOscillator();
        o.frequency.value = lfo[0];
        // gain swings between 1 − depth and 1 (never through zero into negative)
        const depth = c.createGain();
        depth.gain.value = lfo[1] / 2;
        o.connect(depth).connect(shape.gain);
        shape.gain.value = 1 - lfo[1] / 2;
        o.start();
      }
      src.connect(filter).connect(shape).connect(gain).connect(this.ambBus);
      src.start(0, Math.random() * 2);
      this.beds.set(name, { gain, filter });
    };
    bed('wind', 'bandpass', 420, 0.5, [0.07, 0.45]);
    bed('waves', 'lowpass', 520, 0.7, [0.11, 0.8]);
    bed('rain', 'highpass', 1400, 0.4);
    bed('murmur', 'bandpass', 520, 1.4, [0.23, 0.35]);
    bed('stream', 'bandpass', 2300, 0.9, [1.7, 0.2]);
    bed('room', 'lowpass', 180, 0.5);
    this.setVolumes(this.vol);
    this.applyMix();
    this.timer = setInterval(() => this.voices(), 120);
  }

  /** Update the ambience for what's on screen (cheap; call every second). */
  scene(s: Scene) {
    this.mix = mixFor(s);
    const rain = this.beds.get('rain');
    if (rain && this.ctx) rain.filter.frequency.setTargetAtTime(s.outdoor ? 1400 : 500, this.ctx.currentTime, 0.5);
    this.applyMix();
  }

  private applyMix() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const BED_GAIN = { wind: 0.22, waves: 0.42, rain: 0.3, murmur: 0.16, stream: 0.14, room: 0.12 } as Record<string, number>;
    for (const k of BEDS) this.beds.get(k)?.gain.gain.setTargetAtTime(this.mix[k] * BED_GAIN[k], t, 1.2);
  }

  /** current output loudness (RMS, 0…1) — lets tests hear that something plays */
  level(): number {
    if (!this.ctx || this.ctx.state !== 'running') return 0;
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let s = 0;
    for (const v of buf) s += v * v;
    return Math.sqrt(s / buf.length);
  }

  // ---------------------------------------------------------------- voices
  private voices() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.vol.amb <= 0) return;
    const now = c.currentTime;
    const due = (k: string, every: [number, number], rate: number) => {
      if (rate <= 0) { this.nextAt[k] = 0; return false; }
      if (!this.nextAt[k]) this.nextAt[k] = now + Math.random() * every[1];
      if (now < this.nextAt[k]) return false;
      this.nextAt[k] = now + (every[0] + Math.random() * (every[1] - every[0])) / Math.max(0.2, rate);
      return true;
    };
    const m = this.mix;
    if (due('birds', [1.2, 5], m.birds)) this.bird(m.birds);
    if (due('gulls', [5, 14], m.gulls)) this.gull(m.gulls);
    if (due('crickets', [0.5, 1.6], m.crickets)) this.cricket(m.crickets);
    if (due('clinks', [3, 9], m.clinks)) this.clink(m.clinks);
    if (due('pages', [6, 16], m.pages)) this.page(m.pages);
    if (due('thunder', [9, 26], m.thunder)) this.thunder(m.thunder);
    if (m.drums > 0 && due('drums', [0.42, 0.42], 1)) this.drum(m.drums);
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  /** one oscillator note with an envelope (optional glide and stereo pan) */
  private tone(bus: AudioNode, f: number, t: number, peak: number, decay: number, type: OscillatorType = 'sine', to?: number, attack = 0.005, pan = 0) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.8);
    const g = c.createGain();
    this.env(g, t, peak, attack, decay);
    let out: AudioNode = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    o.connect(g);
    out.connect(bus);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  /** a burst of filtered noise */
  private hiss(bus: AudioNode, t: number, peak: number, decay: number, type: BiquadFilterType, f: number, q = 1, attack = 0.003, pan = 0, fTo?: number) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const fl = c.createBiquadFilter();
    fl.type = type;
    fl.frequency.setValueAtTime(f, t);
    if (fTo) fl.frequency.exponentialRampToValueAtTime(fTo, t + decay);
    fl.Q.value = q;
    const g = c.createGain();
    this.env(g, t, peak, attack, decay);
    let out: AudioNode = g;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
    src.connect(fl).connect(g);
    out.connect(bus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + attack + decay + 0.05);
  }

  private bird(k: number) {
    const t = this.ctx!.currentTime + 0.02, pan = Math.random() * 1.6 - 0.8;
    const base = 2600 + Math.random() * 1600, n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.tone(this.ambBus, base * (1 + (i % 2) * 0.12), t + i * 0.11, 0.05 * k, 0.07, 'sine', base * (i % 2 ? 0.8 : 1.35), 0.01, pan);
  }

  private gull(k: number) {
    const t = this.ctx!.currentTime + 0.02, pan = Math.random() * 1.4 - 0.7;
    for (let i = 0; i < 3; i++) this.tone(this.ambBus, 1500, t + i * 0.22, 0.03 * k, 0.18, 'triangle', 900, 0.03, pan);
  }

  private cricket(k: number) {
    const t = this.ctx!.currentTime + 0.02, pan = Math.random() * 1.6 - 0.8, f = 4200 + Math.random() * 600;
    for (let i = 0; i < 4; i++) this.tone(this.ambBus, f, t + i * 0.045, 0.018 * k, 0.03, 'sine', undefined, 0.004, pan);
  }

  private clink(k: number) {
    const t = this.ctx!.currentTime + 0.02, f = 2400 + Math.random() * 900;
    this.tone(this.ambBus, f, t, 0.035 * k, 0.25, 'sine', undefined, 0.002, Math.random() - 0.5);
    this.tone(this.ambBus, f * 2.7, t, 0.012 * k, 0.12, 'sine', undefined, 0.002);
  }

  private page(k: number) {
    const t = this.ctx!.currentTime + 0.02;
    this.hiss(this.ambBus, t, 0.05 * k, 0.22, 'bandpass', 3200, 0.8, 0.04, Math.random() - 0.5, 1800);
  }

  private thunder(k: number) {
    const t = this.ctx!.currentTime + 0.05;
    this.hiss(this.ambBus, t, 0.5 * k, 2.6, 'lowpass', 260, 0.6, 0.12, Math.random() - 0.5, 60);
    this.hiss(this.ambBus, t + 0.25, 0.3 * k, 1.8, 'lowpass', 180, 0.5, 0.3);
  }

  /** festival drums: a taiko 咚、咚、咚咚鏘 loop with a pentatonic flute now and then */
  private drum(k: number) {
    const t = this.ctx!.currentTime + 0.02;
    const step = this.beat++ % 8;
    if ([0, 2, 4, 5].includes(step)) this.tone(this.ambBus, 110, t, 0.22 * k, 0.32, 'sine', 55, 0.004);
    if (step === 6) { this.hiss(this.ambBus, t, 0.06 * k, 0.25, 'highpass', 5000, 0.5); this.tone(this.ambBus, 1800, t, 0.03 * k, 0.2, 'square', undefined, 0.002); }
    if (step % 2 === 0 && Math.random() < 0.45) this.tone(this.ambBus, PENTA[Math.floor(Math.random() * PENTA.length)], t, 0.035 * k, 0.5, 'triangle', undefined, 0.06);
  }

  // --------------------------------------------------------------- effects
  /** Play an effect. `pan` −1…1 (screen position), `gain` scales it. */
  play(name: Sfx, opt: { pan?: number; gain?: number } = {}) {
    this.played.push(name);
    if (this.played.length > 40) this.played.splice(0, this.played.length - 40);
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.vol.sfx <= 0) return;
    const b = this.sfxBus, t = c.currentTime + 0.005, k = opt.gain ?? 1, pan = opt.pan ?? 0;
    switch (name) {
      case 'tap': this.tone(b, 700, t, 0.06 * k, 0.06, 'sine', 520); break;
      case 'pop': this.tone(b, 620, t, 0.08 * k, 0.09, 'sine', 1240, 0.004, pan); break;
      case 'coin':
        this.tone(b, 987.8, t, 0.12 * k, 0.12, 'square');
        this.tone(b, 1318.5, t + 0.075, 0.12 * k, 0.35, 'square');
        this.tone(b, 2637, t + 0.075, 0.03 * k, 0.3, 'sine');
        break;
      case 'spend':
        this.tone(b, 1318.5, t, 0.08 * k, 0.08, 'triangle');
        this.tone(b, 987.8, t + 0.06, 0.08 * k, 0.18, 'triangle');
        break;
      case 'gift': [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { this.tone(b, f, t + i * 0.07, 0.09 * k, 0.45, 'triangle'); this.tone(b, f * 2.01, t + i * 0.07, 0.02 * k, 0.3); }); break;
      case 'claim':
        [784, 1046.5, 1318.5, 1568].forEach((f, i) => this.tone(b, f, t + i * 0.08, 0.1 * k, 0.4, 'triangle'));
        this.hiss(b, t + 0.3, 0.04 * k, 0.5, 'highpass', 7000, 0.4);
        break;
      case 'warn': this.tone(b, 330, t, 0.1 * k, 0.12, 'triangle'); this.tone(b, 247, t + 0.13, 0.1 * k, 0.22, 'triangle'); break;
      case 'shutter':
        this.hiss(b, t, 0.35 * k, 0.035, 'bandpass', 3800, 0.9);
        this.tone(b, 140, t, 0.15 * k, 0.05, 'sine', 70);
        this.hiss(b, t + 0.075, 0.25 * k, 0.05, 'bandpass', 2600, 0.9);
        break;
      case 'chime': [1568, 2093, 2637].forEach((f, i) => { this.tone(b, f, t + i * 0.16, 0.06 * k, 1.2); this.tone(b, f * 2.76, t + i * 0.16, 0.012 * k, 0.6); }); break;
      case 'love': this.tone(b, 523.25, t, 0.08 * k, 0.25, 'sine', 659.25, 0.02); this.tone(b, 659.25, t + 0.16, 0.08 * k, 0.4, 'sine', 784, 0.02); break;
      case 'boom':
        this.tone(b, 80, t, 0.35 * k, 0.6, 'sine', 38, 0.004, pan);
        this.hiss(b, t, 0.25 * k, 0.9, 'lowpass', 900, 0.5, 0.004, pan, 120);
        for (let i = 0; i < 6; i++) this.hiss(b, t + 0.45 + Math.random() * 0.7, 0.05 * k, 0.05, 'highpass', 4000, 0.6, 0.002, pan + (Math.random() - 0.5) * 0.4);
        break;
    }
  }

  /**
   * V4: a character's own tune on a little music-box voice. `notes` are
   * [semitones above the root or null for a rest, beats]; `root` is a MIDI
   * note. Returns how long it lasts in seconds (also when nothing can play).
   */
  melody(notes: [number | null, number][], root: number, bpm: number, opt: { gain?: number; pan?: number } = {}): number {
    this.played.push('melody');
    if (this.played.length > 40) this.played.splice(0, this.played.length - 40);
    const beat = 60 / Math.max(50, Math.min(160, bpm || 90));
    const len = notes.reduce((s, [, b]) => s + b * beat, 0);
    const c = this.ctx;
    if (!c || c.state !== 'running' || this.vol.sfx <= 0) return len;
    const k = opt.gain ?? 1, pan = opt.pan ?? 0;
    let t = c.currentTime + 0.05;
    for (const [semi, b] of notes) {
      const d = b * beat;
      if (semi !== null) {
        const f = 440 * Math.pow(2, (root + 12 + semi - 69) / 12);
        this.tone(this.sfxBus, f, t, 0.075 * k, Math.max(0.3, d * 1.5), 'triangle', undefined, 0.004, pan);
        this.tone(this.sfxBus, f * 3.01, t, 0.012 * k, Math.max(0.12, d * 0.5), 'sine', undefined, 0.002, pan);
      }
      t += d;
    }
    return len;
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}

export const sound = new Sound();
