import { Texture } from 'pixi.js';

/** Small procedurally generated textures (generated once, shared). */
const cache = new Map<string, Texture>();

function canvasTex(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = Texture.from(cv);
  cache.set(key, t);
  return t;
}

/** Vertical white ramp, transparent at top → opaque at bottom. Tint it. */
export const rampTex = () =>
  canvasTex('ramp', 4, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 256);
  });

/** Soft radial glow. */
export const glowTex = () =>
  canvasTex('glow', 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

/** Puffy cloud made of overlapping circles with a soft underside. */
export const cloudTex = (variant: number) =>
  canvasTex('cloud' + variant, 220, 110, (c) => {
    const blobs =
      variant % 2
        ? [[60, 70, 34], [100, 52, 42], [148, 64, 36], [180, 78, 24]]
        : [[50, 76, 28], [88, 58, 38], [132, 50, 44], [172, 70, 30]];
    c.fillStyle = '#fff';
    for (const [x, y, r] of blobs) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
    c.fillRect(40, 70, 150, 26);
    // soft underside shade
    const g = c.createLinearGradient(0, 60, 0, 100);
    g.addColorStop(0, 'rgba(180,195,215,0)');
    g.addColorStop(1, 'rgba(180,195,215,.45)');
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = g;
    c.fillRect(0, 0, 220, 110);
  });

export const dotTex = () =>
  canvasTex('dot', 8, 8, (c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(4, 4, 3.5, 0, Math.PI * 2);
    c.fill();
  });

/** a bright core with a soft rim (firework sparks) */
export const sparkTex = () =>
  canvasTex('spark', 16, 16, (c) => {
    const g = c.createRadialGradient(8, 8, 0, 8, 8, 8);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.3, 'rgba(255,255,255,.9)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 16, 16);
  });

export const streakTex = () =>
  canvasTex('streak', 2, 24, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 24);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,.9)');
    c.fillStyle = g;
    c.fillRect(0, 0, 2, 24);
  });

/** ambient critters (P10) — white so they can be tinted */
export const wingTex = () =>
  canvasTex('wing', 24, 18, (c) => {
    c.fillStyle = '#fff';
    c.beginPath(); c.ellipse(7, 6, 6.5, 5.5, -0.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(17, 6, 6.5, 5.5, 0.5, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(8, 13, 4, 3.5, 0.3, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(16, 13, 4, 3.5, -0.3, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(60,40,40,.85)';
    c.fillRect(11.2, 3, 1.6, 13);
  });

export const leafTex = () =>
  canvasTex('leaf', 14, 8, (c) => {
    c.fillStyle = '#fff';
    c.beginPath(); c.ellipse(7, 4, 6.5, 3.4, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(1, 4); c.lineTo(13, 4); c.stroke();
  });

export const petalTex = () =>
  canvasTex('petal', 10, 9, (c) => {
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(5, 9); c.bezierCurveTo(-1, 5, 1, 0, 5, 2); c.bezierCurveTo(9, 0, 11, 5, 5, 9); c.fill();
  });

export const birdTex = () =>
  canvasTex('bird', 22, 10, (c) => {
    c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(1.5, 2.5); c.quadraticCurveTo(6, 1, 11, 7); c.quadraticCurveTo(16, 1, 20.5, 2.5); c.stroke();
  });

/** V5 weather: a thin flattened ring (a raindrop landing in a puddle, seen in perspective) */
export const ringTex = () =>
  canvasTex('ring', 64, 24, (c) => {
    c.strokeStyle = 'rgba(255,255,255,.95)';
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(32, 12, 29, 9.5, 0, 0, Math.PI * 2);
    c.stroke();
  });

/** a soft snowflake: bright core, fuzzy rim */
export const flakeTex = () =>
  canvasTex('flake', 24, 24, (c) => {
    const g = c.createRadialGradient(12, 12, 0, 12, 12, 12);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 24, 24);
  });

/** a long soft band of mist (fog drifts as a few of these) */
export const mistTex = () =>
  canvasTex('mist', 256, 64, (c) => {
    const g = c.createRadialGradient(128, 32, 4, 128, 32, 128);
    g.addColorStop(0, 'rgba(255,255,255,.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.setTransform(1, 0, 0, 0.25, 0, 24);
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
