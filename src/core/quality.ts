import type { Settings } from './save';

export interface RenderBudget {
  fps: 30 | 60;
  resolution: number; // multiplier on devicePixelRatio
  particles: number; // 0..1
  maxActors: number;
  ambient: boolean; // clouds, waves, sway
  simHz: number;
}

export const PRESETS: Record<Exclude<Settings['quality'], 'custom'>, RenderBudget> = {
  quality: { fps: 60, resolution: 1, particles: 1, maxActors: 12, ambient: true, simHz: 10 },
  balanced: { fps: 60, resolution: 0.85, particles: 0.5, maxActors: 8, ambient: true, simHz: 10 },
  saver: { fps: 30, resolution: 0.7, particles: 0.15, maxActors: 5, ambient: false, simHz: 5 },
};

export function budgetFor(s: Settings): RenderBudget {
  if (s.quality !== 'custom') return PRESETS[s.quality];
  const c = s.custom;
  return {
    fps: c.fps,
    resolution: Math.max(0.5, Math.min(1, c.resolution)),
    particles: Math.max(0, Math.min(1, c.particles)),
    maxActors: Math.max(1, Math.min(16, Math.round(c.maxActors))),
    ambient: c.particles > 0.1,
    simHz: c.fps === 30 ? 5 : 10,
  };
}
