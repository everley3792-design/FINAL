/**
 * SVG → texture pipeline for the v3.3 art.
 *
 * The legacy art uses CSS custom properties (var(--wood)) and
 * color-mix(in oklab, …) that only resolve inside the old page. Here they're
 * resolved to concrete colours first, then the SVG is rasterised through an
 * <img>, auto-cropped to its painted pixels, and uploaded as a texture.
 * Results are cached by (svg, scale).
 */
import { Texture } from 'pixi.js';
import { cachedRaster, rasterKey, storeRaster } from './rastercache';

/** v3.3 daytime theme tokens (light theme), incl. the home-island overrides. */
export const LEGACY_VARS: Record<string, string> = {
  '--mtn': '#B8C7C8', '--tree-a': '#AFC5A0', '--tree-b': '#7FA88C', '--roof-a': '#93B7A6', '--roof-b': '#678F86',
  '--wood': '#987A65', '--hill-x': '#B3C8A1', '--hill-y': '#CBD8B8', '--bush': '#93B99B',
  '--leaf-a': '#A3C6AC', '--leaf-b': '#7EAA92', '--leaf-c': '#C2D5AA', '--pot': '#D4AB91', '--pot-rim': '#EBC9A8',
  '--floor-a': '#DCE6C2', '--floor-b': '#A8C79A', '--sky-c': '#E2E8D8',
};
// home-island tokens are defined in terms of the ones above
LEGACY_VARS['--isle-tint'] = LEGACY_VARS['--floor-b'];
LEGACY_VARS['--isle-tuft'] = 'color-mix(in oklab,#5DAA4B 68%,var(--floor-b))';
LEGACY_VARS['--isle-g1'] = 'color-mix(in oklab,#8FCB6C 58%,var(--hill-x))';
LEGACY_VARS['--isle-g2'] = 'color-mix(in oklab,#78C25C 64%,var(--floor-b))';
LEGACY_VARS['--isle-g3'] = 'color-mix(in oklab,#5FAE52 58%,var(--floor-b))';
LEGACY_VARS['--isle-sand'] = 'color-mix(in oklab,#F4E2B4 70%,var(--floor-a))';
LEGACY_VARS['--isle-sea1'] = 'color-mix(in oklab,#6FD0D6 64%,var(--sky-c))';
LEGACY_VARS['--isle-sea2'] = 'color-mix(in oklab,#2E9DB5 66%,var(--floor-b))';

const hex = (h: string) => { const v = h.replace('#', ''); const f = v.length === 3 ? v.split('').map((c) => c + c).join('') : v; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const toHex = (a: number[]) => '#' + a.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** color-mix(in oklab, A p%, B) approximated in sRGB (visually indistinguishable at these mixes). */
const mixHex = (a: string, p: number, b: string) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v * p + y[i] * (1 - p))); };

export function resolveColor(v: string, vars = LEGACY_VARS, depth = 0): string {
  if (depth > 6) return v;
  v = v.replace(/var\((--[\w-]+)(?:,\s*([^()]+?))?\)/g, (_, k, fb) => resolveColor(vars[k] ?? fb ?? '#888888', vars, depth + 1));
  // innermost color-mix first
  let guard = 0;
  while (/color-mix\(/.test(v) && guard++ < 10) {
    v = v.replace(/color-mix\(in oklab,\s*(#[0-9a-fA-F]{3,6})\s+(\d+(?:\.\d+)?)%\s*,\s*(#[0-9a-fA-F]{3,6})\s*\)/g, (_, a, p, b) => mixHex(a, +p / 100, b));
    if (!/color-mix\(in oklab,\s*#/.test(v)) break;
  }
  return v;
}

/** Make a legacy SVG string standalone: xmlns + resolved colours. */
export function prepSvg(svg: string, vars = LEGACY_VARS): string {
  let s = svg.trim();
  if (!/xmlns=/.test(s.slice(0, 200))) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  s = s.replace(/var\(--[\w-]+(?:,[^()]*)?\)|color-mix\((?:[^()]|\([^()]*\))*\)/g, (m) => resolveColor(m, vars));
  return s;
}

export function viewBoxOf(svg: string): [number, number, number, number] {
  const m = /viewBox="([^"]+)"/.exec(svg);
  const v = m ? m[1].trim().split(/[\s,]+/).map(Number) : [0, 0, 100, 100];
  return [v[0], v[1], v[2], v[3]];
}

export interface Raster {
  tex: Texture;
  /** painted bounds in SVG units */
  x: number;
  y: number;
  w: number;
  h: number;
  /** texture pixels per SVG unit */
  scale: number;
}

const cache = new Map<string, Promise<Raster | null>>();

function loadImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error('svg raster failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

/**
 * Rasterise at `scale` px per SVG unit, cropped to painted pixels (+1px pad).
 * Returns null for an empty layer.
 */
export function rasterSvg(svgIn: string, scale: number, crop = true): Promise<Raster | null> {
  const key = scale.toFixed(3) + '|' + svgIn;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      // persistent cache: decode the saved PNG off the main thread
      const pk = rasterKey(scale, svgIn);
      const hit = cachedRaster(pk);
      if (hit) {
        try {
          const bmp = await createImageBitmap(hit.blob);
          return { tex: Texture.from(bmp), x: hit.x, y: hit.y, w: hit.w, h: hit.h, scale: hit.scale };
        } catch { /* fall through to rasterising */ }
      }
      const svg = prepSvg(svgIn);
      const [vx, vy, vw, vh] = viewBoxOf(svg);
      const W = Math.max(1, Math.ceil(vw * scale)), H = Math.max(1, Math.ceil(vh * scale));
      const sized = svg.replace('<svg', `<svg width="${W}" height="${H}"`).replace(/preserveAspectRatio="[^"]*"/, 'preserveAspectRatio="none"');
      const img = await loadImage(sized);
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0, W, H);
      let x0 = 0, y0 = 0, x1 = W, y1 = H;
      if (crop) {
        // one 32-bit read per pixel (alpha is the top byte on little-endian)
        const d = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer);
        const on = (i: number) => d[i] >>> 24 > 2;
        const rowHas = (y: number) => { for (let i = y * W, e = i + W; i < e; i++) if (on(i)) return true; return false; };
        y0 = 0; while (y0 < H && !rowHas(y0)) y0++;
        if (y0 === H) return null;
        y1 = H - 1; while (y1 > y0 && !rowHas(y1)) y1--;
        const colHas = (x: number) => { for (let y = y0; y <= y1; y++) if (on(y * W + x)) return true; return false; };
        x0 = 0; while (x0 < W && !colHas(x0)) x0++;
        x1 = W - 1; while (x1 > x0 && !colHas(x1)) x1--;
        x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1);
      }
      const cw = x1 - x0 + (crop ? 1 : 0), ch = y1 - y0 + (crop ? 1 : 0);
      const out = document.createElement('canvas');
      out.width = cw; out.height = ch;
      out.getContext('2d')!.drawImage(c, x0, y0, cw, ch, 0, 0, cw, ch);
      const tex = Texture.from(out);
      const r = { tex, x: vx + x0 / scale, y: vy + y0 / scale, w: cw / scale, h: ch / scale, scale };
      storeRaster(pk, out, { x: r.x, y: r.y, w: r.w, h: r.h, scale });
      return r;
    })().catch(() => null);
    cache.set(key, p);
  }
  return p;
}
