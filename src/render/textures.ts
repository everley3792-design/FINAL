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

export const streakTex = () =>
  canvasTex('streak', 2, 24, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 24);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,.9)');
    c.fillStyle = g;
    c.fillRect(0, 0, 2, 24);
  });
