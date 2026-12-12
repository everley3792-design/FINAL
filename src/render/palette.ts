/**
 * Time-of-day × weather colour grading. One lookup per game-minute; the
 * renderer lerps between keyframes so light changes are smooth, never popped.
 */
import type { Weather } from '../core/clock';

export interface Grade {
  skyTop: number;
  skyBottom: number;
  ambient: number; // multiply tint over the world
  ambientAlpha: number;
  sunAlpha: number;
  moonAlpha: number;
  starAlpha: number;
  water: number;
}

// keyframes by hour
const K: [number, Grade][] = [
  [0, { skyTop: 0x1b2340, skyBottom: 0x3a4468, ambient: 0x46528a, ambientAlpha: 0.66, sunAlpha: 0, moonAlpha: 1, starAlpha: 1, water: 0x2e4a6b }],
  [5.5, { skyTop: 0x5a6a9a, skyBottom: 0xf2b9a0, ambient: 0x9a8fb8, ambientAlpha: 0.3, sunAlpha: 0.3, moonAlpha: 0.3, starAlpha: 0.2, water: 0x6d8fb0 }],
  [8, { skyTop: 0x9fd3ec, skyBottom: 0xe8f4ef, ambient: 0xffffff, ambientAlpha: 0, sunAlpha: 1, moonAlpha: 0, starAlpha: 0, water: 0x7cc3d9 }],
  [13, { skyTop: 0x8ccbe8, skyBottom: 0xe4f3f0, ambient: 0xffffff, ambientAlpha: 0, sunAlpha: 1, moonAlpha: 0, starAlpha: 0, water: 0x74bfd8 }],
  [17.5, { skyTop: 0x9fb7dc, skyBottom: 0xf6d4b0, ambient: 0xffe2c4, ambientAlpha: 0.18, sunAlpha: 1, moonAlpha: 0, starAlpha: 0, water: 0x86b4cc }],
  [19, { skyTop: 0x6b6fa8, skyBottom: 0xf1a98e, ambient: 0xc79aa6, ambientAlpha: 0.32, sunAlpha: 0.4, moonAlpha: 0.2, starAlpha: 0.2, water: 0x6f88ae }],
  [20.5, { skyTop: 0x2a3158, skyBottom: 0x55608e, ambient: 0x515e98, ambientAlpha: 0.6, sunAlpha: 0, moonAlpha: 1, starAlpha: 0.8, water: 0x34507a }],
  [24, { skyTop: 0x1b2340, skyBottom: 0x3a4468, ambient: 0x46528a, ambientAlpha: 0.66, sunAlpha: 0, moonAlpha: 1, starAlpha: 1, water: 0x2e4a6b }],
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function lerpColor(a: number, b: number, t: number) {
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return (r << 16) | (g << 8) | bl;
}

function mix(a: Grade, b: Grade, t: number): Grade {
  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, t),
    skyBottom: lerpColor(a.skyBottom, b.skyBottom, t),
    ambient: lerpColor(a.ambient, b.ambient, t),
    ambientAlpha: lerp(a.ambientAlpha, b.ambientAlpha, t),
    sunAlpha: lerp(a.sunAlpha, b.sunAlpha, t),
    moonAlpha: lerp(a.moonAlpha, b.moonAlpha, t),
    starAlpha: lerp(a.starAlpha, b.starAlpha, t),
    water: lerpColor(a.water, b.water, t),
  };
}

export function gradeAt(hour: number, weather: Weather): Grade {
  let i = 0;
  while (i < K.length - 2 && K[i + 1][0] <= hour) i++;
  const [h0, g0] = K[i];
  const [h1, g1] = K[i + 1];
  const t = Math.max(0, Math.min(1, (hour - h0) / (h1 - h0)));
  // smoothstep for softer transitions
  const g = mix(g0, g1, t * t * (3 - 2 * t));
  if (weather === 'rain' || weather === 'storm' || weather === 'cloudy' || weather === 'fog' || weather === 'snow') {
    const grey = weather === 'storm' ? 0.55 : weather === 'cloudy' ? 0.3 : 0.42;
    g.skyTop = lerpColor(g.skyTop, 0x8e98a6, grey);
    g.skyBottom = lerpColor(g.skyBottom, weather === 'snow' ? 0xe6ecf2 : 0xb8c0c8, grey);
    g.ambient = lerpColor(g.ambient, weather === 'storm' ? 0x6f7a8e : 0x9aa4b4, grey);
    // rain and storms dim the whole scene, not only the sky
    g.ambientAlpha = Math.max(g.ambientAlpha, weather === 'storm' ? 0.38 : weather === 'rain' ? 0.26 : grey * 0.5);
    if (weather === 'storm') g.skyTop = lerpColor(g.skyTop, 0x4e5664, 0.35);
    g.sunAlpha *= 1 - grey;
    g.starAlpha *= 0.2;
    g.water = lerpColor(g.water, 0x7d8e9c, grey);
  }
  return g;
}
