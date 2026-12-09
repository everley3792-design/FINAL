/**
 * Splits the v3.3 cat SVG (ocSVG) into animatable layers while preserving the
 * exact paint order: every animation hook in the original (tail, feet, arms,
 * ears, each eye / mouth expression) becomes its own layer; everything
 * painted between hooks becomes a static layer. Each layer is rasterised with
 * the full <defs> so gradients stay identical to the original.
 */
import { CAT_NORM, ocSVG } from './oc-art.js';
import { rasterSvg, type Raster } from '../svgtex';

export type PartRole =
  | 'static' | 'tail' | 'footL' | 'footR' | 'armL' | 'armR' | 'earL' | 'earR'
  | 'eye-o' | 'eye-c' | 'eye-h' | 'eye-wow' | 'eye-soft' | 'eye-worry' | 'eye-tsun'
  | 'mouth-n' | 'mouth-h' | 'mouth-o' | 'mouth-pout';

export interface CatPart extends Raster { role: PartRole; region: 'body' | 'head' }

function roleOf(el: Element): PartRole | null {
  const c = (el.getAttribute('class') || '').split(/\s+/);
  const has = (k: string) => c.includes(k);
  if (has('tail')) return 'tail';
  if (has('foot')) return has('fl') ? 'footL' : 'footR';
  if (has('arm')) return has('al') ? 'armL' : 'armR';
  if (has('ear')) return has('el') ? 'earL' : 'earR';
  for (const k of ['eye-o', 'eye-c', 'eye-h', 'eye-wow', 'eye-soft', 'eye-worry', 'eye-tsun', 'mouth-n', 'mouth-h', 'mouth-o', 'mouth-pout'] as const) if (has(k)) return k;
  return null;
}

const containsAtom = (el: Element): boolean => {
  for (const ch of Array.from(el.children)) if (roleOf(ch) || containsAtom(ch)) return true;
  return false;
};

interface Chunk { role: PartRole; region: 'body' | 'head'; els: Element[] }

/** Legacy look → full SVG string (exactly the v3.3 drawing). */
export function catSvg(look: Record<string, unknown>): string {
  return ocSVG({ look: CAT_NORM(look) });
}

export async function buildCatParts(look: Record<string, unknown>, scale: number): Promise<CatPart[]> {
  const svg = catSvg(look).replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const root = doc.documentElement;
  const chunks: Chunk[] = [];
  const all: Element[] = [];
  let lastStatic: Chunk | null = null;

  const walk = (el: Element, region: 'body' | 'head') => {
    for (const ch of Array.from(el.children)) {
      if (ch.tagName === 'defs') continue;
      const reg = region === 'head' || (ch.getAttribute('class') || '').split(/\s+/).includes('head-g') ? 'head' : region;
      const role = roleOf(ch);
      if (role) {
        chunks.push({ role, region: reg, els: [ch] });
        all.push(ch);
        lastStatic = null;
      } else if (containsAtom(ch)) {
        walk(ch, reg);
      } else {
        if (!lastStatic || lastStatic.region !== reg) { lastStatic = { role: 'static', region: reg, els: [] }; chunks.push(lastStatic); }
        lastStatic.els.push(ch);
        all.push(ch);
      }
    }
  };
  walk(root, 'body');

  const ser = new XMLSerializer();
  const strings = chunks.map((c) => {
    const keep = new Set(c.els);
    for (const e of all) {
      if (keep.has(e)) { e.removeAttribute('display'); e.removeAttribute('data-h'); }
      else e.setAttribute('display', 'none');
    }
    // the original hides alternate expressions via CSS; show this one explicitly
    for (const e of c.els) e.setAttribute('style', ((e.getAttribute('style') || '') + ';display:inline').replace(/^;/, ''));
    const s = ser.serializeToString(root);
    for (const e of c.els) e.removeAttribute('style');
    return s;
  });
  const rasters = await Promise.all(strings.map((s) => rasterSvg(s, scale)));
  const out: CatPart[] = [];
  rasters.forEach((r, i) => { if (r) out.push({ ...r, role: chunks[i].role, region: chunks[i].region }); });
  return out;
}
