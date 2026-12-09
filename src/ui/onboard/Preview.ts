/**
 * Live character preview for the creator: a tiny Pixi app with the real
 * LegacyCatRig, so every change is *performed*, not just shown.
 */
import { Application } from 'pixi.js';
import { LegacyCatRig } from '../../render/catrig';
import type { Body, Face, Pose } from '../../render/rig';
import type { Look } from '../../sim/character';
import { gaitParams, type Quirks } from '../../sim/personality';

export type Act = 'hop' | 'wave' | 'happy' | 'walk' | 'gaze' | 'pet' | 'sit' | 'sleep' | 'shy' | 'grumpy';

export class Preview {
  app = new Application();
  private rig?: LegacyCatRig;
  private pose: Pose = { body: 'idle', face: 'normal', vx: 0, vy: 0, facing: 1, look: 0, stroke: 0, selected: false };
  private actT = 0;
  private walkDir = 1;
  private buildSeq = 0;
  private pending?: ReturnType<typeof setTimeout>;
  private dead = false;
  private gait = gaitParams({ walk: 'steady' } as Quirks);

  async mount(host: HTMLElement) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    await this.app.init({ width: host.clientWidth || 240, height: host.clientHeight || 240, backgroundAlpha: 0, antialias: true, resolution: dpr, autoDensity: true });
    if (this.dead) { this.app.destroy(true); return; }
    host.appendChild(this.app.canvas);
    this.app.ticker.add((t) => this.frame(t.deltaMS / 1000));
  }

  /** Rebuild the rig for a new look (debounced: sliders fire many times a second). */
  setLook(look: Look) {
    clearTimeout(this.pending);
    this.pending = setTimeout(async () => {
      const seq = ++this.buildSeq;
      const h = this.app.screen?.height || 240;
      const scale = (h * 0.78) / 263;
      const rig = await LegacyCatRig.create(look as unknown as Record<string, unknown>, scale * Math.min(2, window.devicePixelRatio || 1) * 1.2);
      if (seq !== this.buildSeq || this.dead) { rig.view.destroy({ children: true }); return; }
      this.rig?.view.destroy({ children: true });
      this.rig = rig;
      rig.setGait?.(this.gait);
      rig.view.scale.set(scale);
      rig.view.position.set(this.app.screen.width / 2, h * 0.92);
      this.app.stage.addChild(rig.view);
    }, this.rig ? 140 : 0);
  }

  setQuirks(q: Partial<Quirks>) {
    this.gait = gaitParams({ walk: 'steady', ...q } as Quirks);
    this.rig?.setGait?.(this.gait);
  }

  /** Act something out for a moment. */
  perform(a: Act, secs = 1.6) {
    const map: Record<Act, [Body, Face]> = {
      hop: ['hop', 'happy'], wave: ['wave', 'happy'], happy: ['idle', 'happy'], walk: ['walk', 'normal'], gaze: ['gaze', 'normal'],
      pet: ['pet', 'happy'], sit: ['sit', 'normal'], sleep: ['sleep', 'closed'], shy: ['idle', 'surprised'], grumpy: ['idle', 'grumpy'],
    };
    [this.pose.body, this.pose.face] = map[a];
    this.actT = secs;
    if (a === 'walk') this.walkDir = -this.walkDir;
  }

  private frame(dt: number) {
    if (!this.rig) return;
    dt = Math.min(dt, 0.1);
    if (this.actT > 0) {
      this.actT -= dt;
      if (this.actT <= 0) { this.pose.body = 'idle'; this.pose.face = 'normal'; }
    }
    const walking = this.pose.body === 'walk';
    this.pose.vx = walking ? 120 * this.walkDir : 0;
    this.pose.facing = walking ? this.walkDir : this.pose.facing;
    if (this.pose.body === 'pet') this.pose.stroke = Math.sin(performance.now() / 120) * 6;
    // walking happens on a treadmill: the gait animates, the cat stays centred
    this.rig.update(dt, this.pose);
    this.pose.stroke = 0;
  }

  destroy() {
    this.dead = true;
    clearTimeout(this.pending);
    try { this.app.destroy(true, { children: true }); } catch { /* not yet initialised */ }
  }
}
