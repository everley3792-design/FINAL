/**
 * Pet atlas export for the Android desktop pet.
 *
 * The overlay is drawn natively (one WebView per pet would drain the battery),
 * so the game bakes each character's rig into a sprite sheet + animation table.
 * A fresh rig is stepped through every animation at 60 Hz and frames are
 * stamped into a single render texture — the same art and motion the game
 * shows, frozen into frames. Facing is always right; native mirrors.
 */
import { Container, RenderTexture, type Renderer } from 'pixi.js';
import type { Body, Face, Pose, Rig } from '../render/rig';

export interface AnimDef {
  name: string;
  body: Body;
  face: Face;
  frames: number;
  fps: number;
  loop: boolean;
  /** seconds simulated before the first frame (springs settle) */
  warm: number;
  /** body shown during warm-up (so one-shot motions like hop start from rest) */
  pre?: Body;
  vx?: number;
  /** signed stroke impulse applied on alternating frames */
  stroke?: number;
}

export const ANIMS: AnimDef[] = [
  { name: 'idle', body: 'idle', face: 'normal', frames: 6, fps: 5, loop: true, warm: 0.6 },
  { name: 'walk', body: 'walk', face: 'normal', frames: 8, fps: 12, loop: true, warm: 0.6, vx: 70 },
  { name: 'run', body: 'walk', face: 'happy', frames: 8, fps: 16, loop: true, warm: 0.6, vx: 150 },
  { name: 'sit', body: 'sit', face: 'normal', frames: 4, fps: 3, loop: true, warm: 1.2 },
  { name: 'sleep', body: 'sleep', face: 'closed', frames: 4, fps: 2, loop: true, warm: 3 },
  { name: 'hop', body: 'hop', face: 'happy', frames: 8, fps: 16, loop: false, warm: 0.4, pre: 'idle' },
  { name: 'pet', body: 'pet', face: 'happy', frames: 6, fps: 8, loop: true, warm: 0.5, stroke: 14 },
  { name: 'wave', body: 'wave', face: 'happy', frames: 6, fps: 10, loop: true, warm: 0.3 },
  { name: 'drag', body: 'idle', face: 'surprised', frames: 4, fps: 6, loop: true, warm: 0.4 },
  { name: 'sad', body: 'sit', face: 'sad', frames: 4, fps: 3, loop: true, warm: 1.2 },
];

/** Cell in rig-local units; the feet sit at FEET within it. */
export const CELL = { w: 340, h: 355 };
export const FEET = { x: 170, y: 340 };
export const COLS = 8;

export interface PetAtlas {
  v: 1;
  id: string;
  name: string;
  /** cell size in px */
  cell: [number, number];
  /** feet anchor within a cell, px */
  anchor: [number, number];
  cols: number;
  anims: Record<string, { row: number; frames: number; fps: number; loop: boolean }>;
  /** data:image/webp or png */
  img: string;
  /** per-character behaviour hints for the native state machine */
  traits: { energy: number; social: number; shy: boolean };
}

const pose = (a: AnimDef, body: Body): Pose => ({
  body, face: a.face, vx: body === 'walk' ? (a.vx ?? 0) : 0, vy: 0, facing: 1, look: 0, stroke: 0, selected: false,
});

/**
 * Bake one rig. `scale` maps rig-local units to output px. The rig must be
 * fresh (not on stage): it is mutated and left at the last pose.
 */
export async function bakeAtlas(renderer: Renderer, rig: Rig, scale: number, anims = ANIMS) {
  const cw = Math.round(CELL.w * scale), ch = Math.round(CELL.h * scale);
  const rt = RenderTexture.create({ width: cw * COLS, height: ch * anims.length, resolution: 1, antialias: true });
  const root = new Container();
  const holder = new Container();
  root.addChild(holder);
  holder.addChild(rig.view);
  holder.scale.set(scale);
  rig.bare = true;
  renderer.render({ container: new Container(), target: rt, clear: true, clearColor: [0, 0, 0, 0] });

  const table: PetAtlas['anims'] = {};
  const DT = 1 / 60;
  anims.forEach((a, row) => {
    table[a.name] = { row, frames: a.frames, fps: a.fps, loop: a.loop };
    const warmPose = pose(a, a.pre ?? a.body);
    for (let t = 0; t < a.warm; t += DT) rig.update(DT, warmPose);
    const p = pose(a, a.body);
    const per = Math.max(1, Math.round(60 / a.fps));
    for (let f = 0; f < a.frames; f++) {
      for (let k = 0; k < per; k++) {
        p.stroke = a.stroke && k === 0 ? (f % 2 ? -a.stroke : a.stroke) : 0;
        rig.update(DT, p);
      }
      holder.position.set(f * cw + FEET.x * scale, row * ch + FEET.y * scale);
      renderer.render({ container: root, target: rt, clear: false });
    }
  });

  const canvas = renderer.extract.canvas(rt) as HTMLCanvasElement;
  holder.removeChild(rig.view);
  rt.destroy(true);
  let img = canvas.toDataURL('image/webp', 0.9);
  if (!img.startsWith('data:image/webp')) img = canvas.toDataURL('image/png');
  return { img, cell: [cw, ch] as [number, number], anchor: [Math.round(FEET.x * scale), Math.round(FEET.y * scale)] as [number, number], anims: table, cols: COLS };
}
