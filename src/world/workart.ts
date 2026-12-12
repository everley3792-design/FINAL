/**
 * Paintings (V4): a character's painting drawn as an SVG from the work's
 * seed, subject and palette. A clumsy painter's lines wobble and the picture
 * stays simple; a skilled one adds light, shade and detail, and a
 * masterpiece gets a gilt frame. The same work always draws the same.
 */
import { hash01 } from '../core/clock';
import type { LifeDoc } from '../sim/life';
import { mix, SUBJECT_ZH, worksOf, type Subject, type Work } from '../sim/works';
import { DECO_BY, decoOf, type DecoDef, type Style } from './decor';

const W = 120, H = 96, M = 8; // frame and canvas
const f1 = (v: number) => v.toFixed(1);

export interface PaintOpts { friend?: { body: string; accent: string } }

export function paintingSvg(w: Work, o: PaintOpts = {}): string {
  let k = 0;
  const r = () => hash01(w.seed + 31 + k++ * 104729);
  const p = w.pal ?? ['#DDD', '#BBB', '#999', '#FFF', '#F6B26B'];
  const wob = (5 - w.q) * 0.9; // shaky hand
  const j = (v: number) => v + (r() - 0.5) * wob * 2;
  const X0 = M, Y0 = M, CW = W - 2 * M, CH = H - 2 * M;
  const X = (t: number) => X0 + t * CW, Y = (t: number) => Y0 + t * CH;
  const g: string[] = [];
  const hill = (y: number, amp: number, fill: string) => {
    let d = `M${X0} ${f1(Y(y))}`;
    for (let i = 1; i <= 6; i++) d += ` Q${f1(X((i - 0.5) / 6))} ${f1(Y(y) - amp * (r() - 0.3))} ${f1(X(i / 6))} ${f1(j(Y(y)))}`;
    g.push(`<path d="${d} L${X0 + CW} ${Y0 + CH} L${X0} ${Y0 + CH}Z" fill="${fill}"/>`);
  };
  const sky = (a: string, b: string) => {
    g.push(`<defs><linearGradient id="s${w.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>`);
    g.push(`<rect x="${X0}" y="${Y0}" width="${CW}" height="${CH}" fill="url(#s${w.id})"/>`);
  };
  const dots = (n: number, y0: number, y1: number, fill: string, rad: number) => {
    for (let i = 0; i < n; i++) g.push(`<circle cx="${f1(X(r()))}" cy="${f1(Y(y0 + r() * (y1 - y0)))}" r="${f1(rad * (0.5 + r()))}" fill="${fill}"/>`);
  };
  const detail = w.q; // how many little things

  switch (w.about) {
    case 'sea': {
      sky(p[0], mix(p[0], '#FFFFFF', 0.5));
      g.push(`<circle cx="${f1(X(0.2 + r() * 0.6))}" cy="${f1(Y(0.28))}" r="${f1(7 + r() * 4)}" fill="${p[4]}"/>`);
      g.push(`<rect x="${X0}" y="${f1(Y(0.52))}" width="${CW}" height="${f1(CH * 0.48)}" fill="${p[1]}"/>`);
      for (let i = 0; i < 2 + detail; i++) { const y = Y(0.58 + r() * 0.2), x = X(r() * 0.8); g.push(`<path d="M${f1(x)} ${f1(y)} q4 -3 8 0 q4 3 8 0" fill="none" stroke="${p[3]}" stroke-width="1.4" stroke-linecap="round" opacity=".8"/>`); }
      hill(0.82, 4, p[2]);
      if (detail >= 3) g.push(`<path d="M${f1(X(0.7))} ${f1(Y(0.5))} l6 0 l-1 2.5 l-4 0Z M${f1(X(0.7) + 3)} ${f1(Y(0.5))} l0 -7 l4 6Z" fill="#FFFFFF"/>`);
      break;
    }
    case 'stars': {
      sky(p[0], p[1]);
      dots(6 + detail * 5, 0.02, 0.65, p[3], 0.9);
      const mx = X(0.15 + r() * 0.7), my = Y(0.25);
      g.push(`<circle cx="${f1(mx)}" cy="${f1(my)}" r="8" fill="${p[4]}"/><circle cx="${f1(mx + 4)}" cy="${f1(my - 2)}" r="7" fill="${p[0]}"/>`);
      hill(0.78, 10, p[2]);
      if (detail >= 4) g.push(`<path d="M${f1(X(0.1))} ${f1(Y(0.1))} l18 8" stroke="${p[3]}" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`);
      break;
    }
    case 'flowers': {
      sky(p[0], mix(p[0], '#FFFFFF', 0.4));
      hill(0.62, 6, p[1]);
      for (let i = 0; i < 3 + detail * 2; i++) {
        const x = X(0.05 + r() * 0.9), y = Y(0.66 + r() * 0.26), h = 6 + r() * 10, c = r() < 0.5 ? p[3] : p[4];
        g.push(`<path d="M${f1(x)} ${f1(y)} L${f1(j(x))} ${f1(y - h)}" stroke="${p[2]}" stroke-width="1.3"/>`);
        for (let a = 0; a < 5; a++) g.push(`<circle cx="${f1(x + Math.cos(a * 1.26) * 2.6)}" cy="${f1(y - h + Math.sin(a * 1.26) * 2.6)}" r="2.2" fill="${c}"/>`);
        g.push(`<circle cx="${f1(x)}" cy="${f1(y - h)}" r="1.4" fill="#FFF3B0"/>`);
      }
      break;
    }
    case 'forest': {
      sky(p[0], mix(p[0], p[1], 0.3));
      for (let i = 0; i < 4 + detail; i++) {
        const x = X(r()), b = Y(0.7 + r() * 0.25), h = 26 + r() * 26, wd = 10 + r() * 8;
        g.push(`<rect x="${f1(x - 1.5)}" y="${f1(b - 6)}" width="3" height="7" fill="${p[3]}"/>`);
        g.push(`<path d="M${f1(x)} ${f1(b - h)} L${f1(x + wd / 2)} ${f1(b - 5)} L${f1(x - wd / 2)} ${f1(b - 5)}Z" fill="${r() < 0.5 ? p[1] : p[2]}"/>`);
      }
      hill(0.9, 3, p[2]);
      if (detail >= 3) dots(detail, 0.3, 0.7, p[4], 1.2);
      break;
    }
    case 'rain': {
      sky(p[0], p[1]);
      hill(0.78, 3, p[2]);
      for (let i = 0; i < 14 + detail * 4; i++) { const x = X(r()), y = Y(r() * 0.85); g.push(`<path d="M${f1(x)} ${f1(y)} l-2 6" stroke="${p[3]}" stroke-width="1" stroke-linecap="round" opacity=".85"/>`); }
      const ux = X(0.3 + r() * 0.4), uy = Y(0.6);
      g.push(`<path d="M${f1(ux - 11)} ${f1(uy)} Q${f1(ux)} ${f1(uy - 14)} ${f1(ux + 11)} ${f1(uy)}Z" fill="${p[4]}"/><path d="M${f1(ux)} ${f1(uy)} v10 q0 3 -3 3" fill="none" stroke="#5B4632" stroke-width="1.2"/>`);
      if (detail >= 3) g.push(`<ellipse cx="${f1(X(0.7))}" cy="${f1(Y(0.9))}" rx="12" ry="2.5" fill="${p[3]}" opacity=".6"/>`);
      break;
    }
    case 'snow': {
      sky(p[0], p[1]);
      hill(0.68, 8, p[3]);
      const sx = X(0.25 + r() * 0.5), sy = Y(0.8);
      g.push(`<circle cx="${f1(sx)}" cy="${f1(sy)}" r="8" fill="#FFFFFF" stroke="${p[2]}" stroke-width=".6"/><circle cx="${f1(sx)}" cy="${f1(sy - 11)}" r="5.5" fill="#FFFFFF" stroke="${p[2]}" stroke-width=".6"/><rect x="${f1(sx - 6)}" y="${f1(sy - 7)}" width="12" height="2.4" rx="1" fill="${p[4]}"/>`);
      dots(10 + detail * 4, 0.02, 0.9, '#FFFFFF', 1);
      break;
    }
    case 'home': {
      sky(p[0], mix(p[0], '#FFFFFF', 0.5));
      hill(0.75, 4, p[4]);
      const hx = X(0.3 + r() * 0.3), hy = Y(0.8);
      g.push(`<rect x="${f1(hx - 16)}" y="${f1(hy - 24)}" width="32" height="24" fill="${p[1]}"/>`);
      g.push(`<path d="M${f1(hx - 20)} ${f1(hy - 23)} L${f1(hx)} ${f1(hy - 40)} L${f1(hx + 20)} ${f1(hy - 23)}Z" fill="${p[2]}"/>`);
      g.push(`<rect x="${f1(hx - 10)}" y="${f1(hy - 18)}" width="8" height="8" fill="${p[3]}"/><rect x="${f1(hx + 3)}" y="${f1(hy - 14)}" width="7" height="14" fill="${p[2]}"/>`);
      if (detail >= 3) g.push(`<rect x="${f1(hx + 8)}" y="${f1(hy - 38)}" width="4" height="8" fill="${p[2]}"/><circle cx="${f1(hx + 11)}" cy="${f1(hy - 43)}" r="2.5" fill="#FFFFFF" opacity=".7"/>`);
      break;
    }
    case 'friend': {
      const fr = o.friend ?? { body: p[1], accent: p[2] };
      sky(p[0], mix(p[0], p[4], 0.3));
      const cx = X(0.5 + (r() - 0.5) * 0.15), cy = Y(0.6);
      g.push(`<ellipse cx="${f1(cx)}" cy="${f1(Y(1.02))}" rx="26" ry="16" fill="${fr.accent}"/>`);
      g.push(`<path d="M${f1(cx - 19)} ${f1(cy - 10)} l4 -16 l10 10Z M${f1(cx + 19)} ${f1(cy - 10)} l-4 -16 l-10 10Z" fill="${fr.body}"/>`);
      g.push(`<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(j(21))}" ry="${f1(j(17))}" fill="${fr.body}"/>`);
      const ey = cy - 1;
      g.push(`<path d="M${f1(cx - 9)} ${f1(ey)} q2.5 -3 5 0 M${f1(cx + 4)} ${f1(ey)} q2.5 -3 5 0" fill="none" stroke="${p[3]}" stroke-width="1.6" stroke-linecap="round"/>`);
      g.push(`<path d="M${f1(cx - 2.5)} ${f1(cy + 6)} q2.5 2.5 5 0" fill="none" stroke="${p[3]}" stroke-width="1.3" stroke-linecap="round"/>`);
      if (detail >= 2) g.push(`<ellipse cx="${f1(cx - 12)}" cy="${f1(cy + 5)}" rx="3" ry="2" fill="${p[4]}" opacity=".6"/><ellipse cx="${f1(cx + 12)}" cy="${f1(cy + 5)}" rx="3" ry="2" fill="${p[4]}" opacity=".6"/>`);
      if (detail >= 4) dots(5, 0.05, 0.35, '#FFFFFF', 1.2);
      break;
    }
    case 'town': {
      sky(p[0], mix(p[0], '#FFFFFF', 0.4));
      let x = X0;
      while (x < X0 + CW) {
        const bw = 12 + r() * 12, bh = 18 + r() * 30, c = [p[1], p[2], p[3]][Math.floor(r() * 3)];
        g.push(`<rect x="${f1(x)}" y="${f1(Y0 + CH - bh)}" width="${f1(bw)}" height="${f1(bh)}" fill="${c}"/>`);
        for (let wy = Y0 + CH - bh + 5; wy < Y0 + CH - 6 && detail > 1; wy += 8) g.push(`<rect x="${f1(x + bw / 2 - 2)}" y="${f1(wy)}" width="4" height="4" fill="${p[4]}"/>`);
        x += bw + 1;
      }
      if (detail >= 3) { const tx = X(0.5); g.push(`<rect x="${f1(tx - 5)}" y="${f1(Y(0.15))}" width="10" height="${f1(CH * 0.5)}" fill="${p[2]}"/><circle cx="${f1(tx)}" cy="${f1(Y(0.25))}" r="3.5" fill="#FFFFFF"/>`); }
      break;
    }
    default: { // dream
      sky(p[0], p[1]);
      for (let i = 0; i < 2 + Math.ceil(detail / 2); i++) {
        const x = X(0.1 + r() * 0.8), y = Y(0.3 + r() * 0.5), s = 6 + r() * 8;
        g.push(`<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(s * 1.6)}" ry="${f1(s * 0.5)}" fill="${p[2]}"/><path d="M${f1(x - s)} ${f1(y)} L${f1(x)} ${f1(y + s * 1.4)} L${f1(x + s)} ${f1(y)}Z" fill="${p[3]}"/>`);
      }
      const fx = X(0.2 + r() * 0.5), fy = Y(0.2 + r() * 0.2);
      g.push(`<path d="M${f1(fx)} ${f1(fy)} q8 -6 16 0 q-8 6 -16 0Z M${f1(fx + 16)} ${f1(fy)} l5 -4 v8Z" fill="${p[4]}"/>`);
      dots(detail * 2, 0.05, 0.9, '#FFFFFF', 0.8);
    }
  }
  // brush texture on careful paintings, a signature dot of colour on all
  if (w.q >= 3) for (let i = 0; i < w.q * 2; i++) g.push(`<path d="M${f1(X(r()))} ${f1(Y(r()))} l${f1(4 + r() * 6)} ${f1((r() - 0.5) * 2)}" stroke="#FFFFFF" stroke-width="1" opacity=".18" stroke-linecap="round"/>`);
  g.push(`<circle cx="${X0 + CW - 4}" cy="${Y0 + CH - 4}" r="1.3" fill="${p[4]}"/>`);
  const frame = w.q >= 5 ? ['#D9A84E', '#F2CF7A'] : w.q >= 3 ? ['#8A6648', '#B98D60'] : ['#B98D60', '#D8B48A'];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`
    + `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="3" fill="${frame[0]}"/><rect x="4" y="4" width="${W - 8}" height="${H - 8}" rx="2" fill="${frame[1]}"/>`
    + `<clipPath id="c${w.id}"><rect x="${X0}" y="${Y0}" width="${CW}" height="${CH}"/></clipPath><g clip-path="url(#c${w.id})">${g.join('')}</g>`
    + `<rect x="${X0}" y="${Y0}" width="${CW}" height="${CH}" fill="none" stroke="#5B4632" stroke-opacity=".25"/></svg>`;
}

// ------------------------------------------------------------------ on the wall

const STYLE_OF: Record<Subject, Style> = { sea: 'natural', stars: 'elegant', flowers: 'cute', forest: 'natural', rain: 'elegant', snow: 'elegant', home: 'cozy', friend: 'cute', town: 'retro', dream: 'elegant' };
export const artId = (w: Work) => 'art:' + w.id;

/** A painting as a piece of wall decoration (beauty grows with how good it is). */
export function artDef(w: Work, by: string, friend?: PaintOpts['friend']): DecoDef {
  return {
    id: artId(w), name: `〈${w.title}〉`, icon: '🖼️', kind: 'wall', style: STYLE_OF[w.about], comfort: w.about === 'home' || w.about === 'friend' ? 1 : 0,
    beauty: w.q >= 5 ? 3 : w.q >= 3 ? 2 : 1, price: 0, desc: `${by}畫的${SUBJECT_ZH[w.about]}。`, art: paintingSvg(w, { friend }), w: 92, tags: ['art'],
  };
}

/** Make the household's own paintings known as decoration (call after loading and after painting). */
export function syncArt(doc: LifeDoc, name: (id: string) => string, look?: (id: string) => PaintOpts['friend']) {
  const own = new Set(decoOf(doc).own);
  for (const w of worksOf(doc).list) if (w.kind === 'paint' && own.has(artId(w)) && !DECO_BY.has(artId(w))) DECO_BY.set(artId(w), artDef(w, name(w.by), w.with ? look?.(w.with) : undefined));
}

/** Own a painting as decoration (it then shows in the wall list and can never be sold off by accident). */
export function adoptArt(doc: LifeDoc, w: Work, name: (id: string) => string, look?: (id: string) => PaintOpts['friend']): string {
  const id = artId(w);
  const st = decoOf(doc);
  if (!st.own.includes(id)) st.own.push(id);
  w.hung = id;
  DECO_BY.set(id, artDef(w, name(w.by), w.with ? look?.(w.with) : undefined));
  return id;
}

// ------------------------------------------------------------------ the library's wall

const PIN = ['#E8574F', '#5B8DD9', '#F2C14E', '#7FB37A', '#B7A6F2'];

/** A small card for a song or a poem pinned to the board: a staff with its first notes, or four written lines. */
function card(w: Work, x: number, y: number): string {
  const cw = 54, ch = 64;
  const out = [`<rect x="${x + 2}" y="${y + 3}" width="${cw}" height="${ch}" rx="2" fill="#5B4632" opacity=".18"/>`, `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="2" fill="${w.kind === 'song' ? '#FFFDF6' : '#FBF4E4'}"/>`];
  if (w.kind === 'song') {
    for (let i = 0; i < 5; i++) out.push(`<path d="M${x + 5} ${y + 20 + i * 5}H${x + cw - 5}" stroke="#9C8B74" stroke-width=".8"/>`);
    (w.notes ?? []).slice(0, 7).forEach(([step], i) => {
      if (step === 99) return;
      const ny = y + 40 - Math.max(-2, Math.min(10, step)) * 2.5, nx = x + 9 + i * 6.4;
      out.push(`<ellipse cx="${f1(nx)}" cy="${f1(ny)}" rx="2.4" ry="1.8" fill="#3A3030"/><path d="M${f1(nx + 2.2)} ${f1(ny)}V${f1(ny - 9)}" stroke="#3A3030" stroke-width=".8"/>`);
    });
    out.push(`<path d="M${x + 8} ${y + 54}H${x + 40}" stroke="#C49A6C" stroke-width="2.4" stroke-linecap="round"/>`);
  } else {
    for (let i = 0; i < 4; i++) {
      const len = 30 + hash01(w.seed + i * 17) * 14;
      out.push(`<path d="M${x + 7} ${y + 14 + i * 11}H${f1(x + 7 + len)}" stroke="#7A6A58" stroke-width="2" stroke-linecap="round" opacity=".7"/>`);
    }
    out.push(`<path d="M${x + 30} ${y + 58}H${x + 47}" stroke="#C49A6C" stroke-width="2" stroke-linecap="round"/>`);
  }
  return out.join('');
}

/**
 * What hangs on the library's board, drawn in the board's own frame (the
 * `showboard` prop, viewBox 240×300): up to three works lent from home,
 * paintings framed, songs and poems as pinned cards. Nothing lent yet: two
 * blank notes waiting for someone.
 */
export function showOverlay(works: Work[], look?: (id: string) => PaintOpts['friend']): string {
  const out: string[] = [];
  const shown = works.slice(0, 3);
  if (!shown.length) {
    out.push(`<rect x="70" y="66" width="44" height="52" rx="2" fill="#FFFDF6" transform="rotate(-4 92 92)"/><rect x="126" y="70" width="44" height="52" rx="2" fill="#FBF4E4" transform="rotate(3 148 96)"/>`);
    out.push(`<path d="M78 84H104M78 94H100M134 90H160M134 100H152" stroke="#C9B9A2" stroke-width="2" stroke-linecap="round"/>`);
    out.push(`<circle cx="92" cy="70" r="4" fill="${PIN[0]}"/><circle cx="148" cy="74" r="4" fill="${PIN[1]}"/>`);
  }
  shown.forEach((w, i) => {
    const cx = 48 + i * 72, top = 56;
    const tilt = ((hash01(w.seed + 5) - 0.5) * 6).toFixed(1);
    let body: string;
    if (w.kind === 'paint') {
      const inner = paintingSvg(w, { friend: w.with ? look?.(w.with) : undefined });
      const content = inner.slice(inner.indexOf('>') + 1, inner.lastIndexOf('</svg>'));
      body = `<rect x="${cx - 31}" y="${top + 3}" width="64" height="51" fill="#5B4632" opacity=".2"/><svg x="${cx - 32}" y="${top}" width="64" height="51" viewBox="0 0 ${W} ${H}">${content}</svg>`;
    } else body = card(w, cx - 27, top - 4);
    out.push(`<g transform="rotate(${tilt} ${cx} ${top + 26})">${body}<circle cx="${cx}" cy="${top - 1}" r="4" fill="${PIN[(i + 2) % PIN.length]}"/><circle cx="${cx - 1}" cy="${top - 2}" r="1.3" fill="#fff" opacity=".7"/></g>`);
    // a little name tag under each
    out.push(`<rect x="${cx - 22}" y="${top + 72}" width="44" height="10" rx="2" fill="#FFFDF6" opacity=".9"/><path d="M${cx - 16} ${top + 77}H${cx + 16}" stroke="#9C8B74" stroke-width="1.6" stroke-linecap="round"/>`);
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 300">${out.join('')}</svg>`;
}
