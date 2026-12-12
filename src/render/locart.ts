/**
 * Art for the town places, in the island's flat-shaded style (soft shadow
 * ellipse, warm woods, no outlines). Each place = backdrop SVG (far layer,
 * ground) + props placed by world/townspots.ts. Everything here is pure SVG
 * text; scene.ts rasterises it.
 */
import type { LocId } from '../world/locations';

const SH = (cx: number, cy: number, rx: number, ry: number) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#5B4632" opacity=".16"/>`;

// ---------------------------------------------------------------- backdrops

/** Outdoor backdrops span x −1000…2900, y 700…2900 (world units). */
const OVB = 'viewBox="-1000 700 3900 2200"';

const roofs = (y: number, seed: number, cols: string[]) => {
  let s = '', x = -1000, i = seed;
  while (x < 2900) {
    const w = 150 + ((i * 37) % 90), h = 110 + ((i * 53) % 120), c = cols[i % cols.length];
    s += `<rect x="${x}" y="${y - h}" width="${w}" height="${h + 80}" fill="${c}"/>`;
    s += `<path d="M${x - 14} ${y - h + 4}L${x + w / 2} ${y - h - 70}L${x + w + 14} ${y - h + 4}Z" fill="${i % 2 ? '#C9806B' : '#B86F5E'}"/>`;
    for (let k = 0; k < Math.floor(w / 60); k++) s += `<rect x="${x + 22 + k * 56}" y="${y - h + 30}" width="26" height="32" rx="4" fill="#F7E7C4" opacity=".8"/>`;
    x += w + 26 + ((i * 17) % 40);
    i++;
  }
  return s;
};

const trees = (y: number, seed: number, c1: string, c2: string, scale = 1) => {
  let s = '', x = -1000, i = seed;
  while (x < 2900) {
    const r = (70 + ((i * 29) % 60)) * scale;
    s += `<rect x="${x - 10 * scale}" y="${y - r * 0.6}" width="${20 * scale}" height="${r * 1.2}" fill="#6E5139"/>`;
    s += `<circle cx="${x}" cy="${y - r * 1.1}" r="${r}" fill="${i % 2 ? c1 : c2}"/><circle cx="${x - r * 0.55}" cy="${y - r * 0.7}" r="${r * 0.7}" fill="${i % 2 ? c2 : c1}"/><circle cx="${x + r * 0.6}" cy="${y - r * 0.75}" r="${r * 0.65}" fill="${c1}"/>`;
    x += r * 1.5 + ((i * 13) % 50);
    i++;
  }
  return s;
};

const tiles = (y0: number, y1: number, fill: string, step = 90) => {
  let s = '';
  for (let y = y0, row = 0; y < y1; y += step * 0.55, row++) for (let x = -1000 + (row % 2) * step * 0.5; x < 2900; x += step) s += `<rect x="${x + 4}" y="${y + 3}" width="${step - 8}" height="${step * 0.55 - 6}" rx="10" fill="${fill}"/>`;
  return s;
};

export const BACKDROP: Record<'plaza' | 'street' | 'beach' | 'forest', { far: string; ground: string }> = {
  plaza: {
    far: `<svg ${OVB}><rect x="-1000" y="1080" width="3900" height="300" fill="#B9D7C9"/>${roofs(1250, 3, ['#EBD9BF', '#E3CBB0', '#F1E2CC'])}${trees(1290, 1, '#8DBF7E', '#7AB06E', 0.8)}</svg>`,
    ground: `<svg ${OVB}><rect x="-1000" y="1240" width="3900" height="1700" fill="#E6D3B3"/>${tiles(1250, 2900, '#EEDDC0')}
<ellipse cx="500" cy="1745" rx="520" ry="210" fill="#D9C2A0"/><ellipse cx="500" cy="1745" rx="470" ry="180" fill="#E9D7B6"/>
<path d="M-1000 1300H2900" stroke="#CDB490" stroke-width="10"/></svg>`,
  },
  street: {
    far: `<svg ${OVB}><rect x="-1000" y="900" width="3900" height="460" fill="#C8DCCF"/>${roofs(1240, 7, ['#E9D5BA', '#DCC3A6', '#EEDFC8'])}</svg>`,
    ground: `<svg ${OVB}><rect x="-1000" y="1240" width="3900" height="1700" fill="#CFC2AC"/>
<rect x="-1000" y="1240" width="3900" height="300" fill="#E7DAC3"/>${tiles(1245, 1530, '#EFE4D0', 110)}
<rect x="-1000" y="1530" width="3900" height="16" fill="#B5A68E"/>${tiles(1550, 2900, '#D8CCB7', 64)}
<rect x="-1000" y="2200" width="3900" height="14" fill="#B5A68E" opacity=".5"/></svg>`,
  },
  beach: {
    far: `<svg ${OVB}><defs><linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FC6D9"/><stop offset="1" stop-color="#4FA8C8"/></linearGradient></defs>
<rect x="-1000" y="1050" width="3900" height="420" fill="url(#sea)"/><path d="M-1000 1060H2900" stroke="#BFE6EF" stroke-width="6"/>
<circle cx="1700" cy="1120" r="34" fill="#FFFFFF" opacity=".5"/><path d="M200 1110q30-14 60 0M900 1180q40-16 80 0M1500 1260q30-12 60 0M-300 1220q40-16 80 0" stroke="#E8F7FB" stroke-width="5" fill="none" stroke-linecap="round"/></svg>`,
    ground: `<svg ${OVB}><rect x="-1000" y="1400" width="3900" height="1500" fill="#F1DFB4"/>
<path d="M-1000 1400Q-500 1370 0 1405T1000 1400T2000 1395T2900 1405V1470H-1000Z" fill="#E0C792"/>
<path d="M-1000 1392Q-500 1362 0 1397T1000 1392T2000 1387T2900 1397" stroke="#FFFFFF" stroke-width="9" fill="none" opacity=".85"/>
${Array.from({ length: 60 }, (_, i) => `<circle cx="${-950 + ((i * 397) % 3800)}" cy="${1500 + ((i * 211) % 1300)}" r="${3 + (i % 4)}" fill="#E4CC97"/>`).join('')}</svg>`,
  },
  forest: {
    far: `<svg ${OVB}><rect x="-1000" y="800" width="3900" height="600" fill="#9DC59A"/>${trees(1180, 5, '#6FA36A', '#5E9459', 1.2)}${trees(1300, 9, '#4F8A55', '#5C9A5F', 1)}</svg>`,
    ground: `<svg ${OVB}><rect x="-1000" y="1240" width="3900" height="1700" fill="#A7C98A"/>
<path d="M-1000 1900Q-300 1780 400 1880T1600 1840T2900 1900V2050Q2100 1990 1600 2000T400 2030T-1000 2050Z" fill="#CDB68E"/>
${Array.from({ length: 90 }, (_, i) => `<path d="M${-950 + ((i * 433) % 3800)} ${1300 + ((i * 257) % 1500)}l8-22l8 22" fill="#8DB874"/>`).join('')}
${Array.from({ length: 24 }, (_, i) => `<circle cx="${-900 + ((i * 541) % 3700)}" cy="${1350 + ((i * 331) % 1400)}" r="6" fill="${i % 3 ? '#F6E7A1' : '#F4B6C2'}"/>`).join('')}</svg>`,
  },
};

/** Indoor room (1600 wide), same floor heights as the house. */
export function roomSvg(kind: 'cafe' | 'library'): string {
  const wall = kind === 'cafe' ? ['#F3E3CF', '#E9D3B8', '#DFC8AB'] : ['#DDE5D3', '#C9D6C0', '#B9C8B0'];
  const floor = kind === 'cafe' ? ['#C99D72', '#B88B60'] : ['#B89A78', '#A58763'];
  const planks = Array.from({ length: 14 }, (_, i) => `<path d="M${200 + i * 92} 1130L${95 + i * 109} 1730" stroke="#000" opacity=".06" stroke-width="4"/>`).join('');
  const windows = (kind === 'cafe' ? [1180] : [1250]).map((x) => `<rect x="${x - 110}" y="640" width="220" height="230" rx="16" fill="#9C7552"/><rect x="${x - 98}" y="652" width="196" height="206" rx="10" fill="#CFE6EA"/>
<path d="M${x} 652V858M${x - 98} 755H${x + 98}" stroke="#9C7552" stroke-width="7"/><path d="M${x - 88} 662L${x - 34} 662L${x - 88} 728Z" fill="#fff" opacity=".45"/>`).join('');
  const door = `<rect x="214" y="900" width="96" height="230" rx="10" fill="#8A6648"/><rect x="224" y="912" width="76" height="218" rx="6" fill="#A57B54"/><circle cx="288" cy="1024" r="6" fill="#F2D38A"/>`;
  const deco = kind === 'cafe'
    ? `<rect x="500" y="620" width="380" height="120" rx="14" fill="#5E4434"/><text x="690" y="697" font-size="56" text-anchor="middle" fill="#F7E7C4" font-family="sans-serif">CAFÉ</text>
<path d="M420 560V600M560 560V610M700 560V600" stroke="#7A5A3F" stroke-width="4"/><circle cx="420" cy="610" r="18" fill="#FFE3A6"/><circle cx="560" cy="620" r="18" fill="#FFE3A6"/><circle cx="700" cy="610" r="18" fill="#FFE3A6"/>`
    : `<rect x="560" y="610" width="480" height="40" rx="10" fill="#7A5A3F"/><text x="800" y="642" font-size="30" text-anchor="middle" fill="#F7E7C4" font-family="sans-serif">LIBRARY · 安靜</text>
<circle cx="1420" cy="700" r="46" fill="#F7EEDC"/><circle cx="1420" cy="700" r="40" fill="#fff"/><path d="M1420 700V672M1420 700L1440 710" stroke="#5E4434" stroke-width="5" stroke-linecap="round"/>`;
  return `<svg viewBox="0 520 1600 1260"><defs>
<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${wall[0]}"/><stop offset="1" stop-color="${wall[1]}"/></linearGradient>
<linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${floor[0]}"/><stop offset="1" stop-color="${floor[1]}"/></linearGradient></defs>
<path d="M0 520H200V1130L95 1730H0Z" fill="${wall[2]}"/><path d="M1600 520H1400V1130L1505 1730H1600Z" fill="${wall[2]}"/>
<rect x="200" y="520" width="1200" height="610" fill="url(#w)"/>
<rect x="200" y="1060" width="1200" height="70" fill="${wall[2]}" opacity=".7"/>
<path d="M200 1130H1400L1505 1730H95Z" fill="url(#f)"/>${planks}
${windows}${door}${deco}</svg>`;
}

// ---------------------------------------------------------------- props

export type PropKind =
  | 'sign' | 'fountain' | 'board' | 'clocktree' | 'pbench' | 'stall' | 'stage' | 'hopscotch' | 'lamp' | 'pigeons'
  | 'bakery' | 'grocer' | 'florist' | 'toyshop' | 'cafefront' | 'libfront' | 'tailor' | 'gacha' | 'mailbox' | 'planter'
  | 'pier' | 'rocks' | 'parasol' | 'sandpile' | 'shells' | 'tower' | 'driftwood' | 'wave'
  | 'bigtree' | 'stream' | 'mushrooms' | 'log' | 'berries' | 'clearing' | 'acorns' | 'fern'
  | 'counter' | 'ctable' | 'piano' | 'gameshelf' | 'pastry' | 'windowseat' | 'plantpot'
  | 'shelfwall' | 'rtable' | 'desk' | 'globe' | 'kids' | 'checkout' | 'maps' | 'nook' | 'showboard';

/** [svg, default world width] — anchored bottom-centre at the prop's (x, y). */
export const PROP: Record<PropKind, string> = {
  // ---- shared
  sign: `<svg viewBox="0 0 60 90">${SH(30, 86, 20, 4)}<rect x="27" y="22" width="6" height="64" rx="3" fill="#8A6648"/><path d="M4 10H48L56 22L48 34H4Z" fill="#D9AE78"/><path d="M4 10H48L56 22L48 34H4Z" fill="none" stroke="#9C7448" stroke-width="2.5"/></svg>`,
  lamp: `<svg viewBox="0 0 40 160">${SH(20, 156, 14, 3)}<rect x="17" y="30" width="6" height="126" fill="#4F5A60"/><rect x="11" y="150" width="18" height="8" rx="3" fill="#4F5A60"/><path d="M6 30H34L28 6H12Z" fill="#4F5A60"/><rect x="12" y="12" width="16" height="16" rx="3" fill="#FFE7A8"/></svg>`,
  planter: `<svg viewBox="0 0 100 80">${SH(50, 76, 44, 4)}<path d="M12 40H88L80 76H20Z" fill="#B97A5B"/><rect x="8" y="34" width="84" height="10" rx="4" fill="#C98A6A"/><circle cx="30" cy="30" r="14" fill="#7FB37A"/><circle cx="52" cy="24" r="16" fill="#8DC184"/><circle cx="72" cy="30" r="13" fill="#7FB37A"/><circle cx="40" cy="22" r="5" fill="#F4A6B5"/><circle cx="64" cy="18" r="5" fill="#FFE07A"/><circle cx="76" cy="26" r="4" fill="#F4A6B5"/></svg>`,
  // ---- plaza
  fountain: `<svg viewBox="0 0 300 200">${SH(150, 190, 140, 12)}<ellipse cx="150" cy="150" rx="140" ry="40" fill="#BDB6A8"/><ellipse cx="150" cy="140" rx="132" ry="34" fill="#D3CDC0"/><ellipse cx="150" cy="142" rx="118" ry="26" fill="#6CC0DD"/>
<path d="M60 140q20-8 40 0M180 148q20-8 40 0" stroke="#E8F7FB" stroke-width="3" fill="none"/><rect x="138" y="70" width="24" height="72" rx="6" fill="#C9C2B4"/><ellipse cx="150" cy="72" rx="40" ry="11" fill="#D3CDC0"/><ellipse cx="150" cy="72" rx="32" ry="7" fill="#7FCBE4"/>
<path d="M150 66Q140 30 150 14Q160 30 150 66Z" fill="#BFE9F5" opacity=".9"/><path d="M150 40Q118 44 112 72M150 40Q182 44 188 72" stroke="#BFE9F5" stroke-width="5" fill="none" opacity=".8" stroke-linecap="round"/></svg>`,
  board: `<svg viewBox="0 0 140 160">${SH(70, 156, 60, 5)}<rect x="20" y="40" width="10" height="116" fill="#8A6648"/><rect x="110" y="40" width="10" height="116" fill="#8A6648"/><rect x="8" y="14" width="124" height="96" rx="8" fill="#9C7552"/><rect x="16" y="22" width="108" height="80" rx="4" fill="#D9B48C"/>
<rect x="24" y="30" width="34" height="28" fill="#FFF7E3" transform="rotate(-4 41 44)"/><rect x="66" y="28" width="40" height="34" fill="#F7DFE6" transform="rotate(3 86 45)"/><rect x="34" y="64" width="44" height="30" fill="#E3F0F7"/><rect x="88" y="68" width="28" height="26" fill="#FFF0B8"/>
<circle cx="41" cy="31" r="3" fill="#D9534F"/><circle cx="86" cy="29" r="3" fill="#5B8DD9"/><circle cx="56" cy="65" r="3" fill="#5CB85C"/><path d="M4 14H136L126 4H14Z" fill="#7A5A3F"/></svg>`,
  clocktree: `<svg viewBox="0 0 260 340">${SH(130, 334, 110, 10)}<path d="M112 334Q118 250 104 200H156Q142 250 148 334Z" fill="#7A5A3F"/><circle cx="130" cy="130" r="100" fill="#7AB06E"/><circle cx="66" cy="170" r="62" fill="#6BA463"/><circle cx="196" cy="166" r="66" fill="#86BC79"/><circle cx="130" cy="82" r="64" fill="#8DC184"/>
<circle cx="130" cy="228" r="30" fill="#F7EEDC" stroke="#8A6648" stroke-width="6"/><path d="M130 228V210M130 228L142 236" stroke="#5E4434" stroke-width="4" stroke-linecap="round"/></svg>`,
  pbench: `<svg viewBox="0 0 160 80">${SH(80, 76, 72, 5)}<rect x="14" y="44" width="8" height="32" fill="#4F5A60"/><rect x="138" y="44" width="8" height="32" fill="#4F5A60"/><rect x="6" y="38" width="148" height="12" rx="4" fill="#B5814F"/><rect x="6" y="10" width="148" height="10" rx="4" fill="#B5814F"/><rect x="6" y="24" width="148" height="10" rx="4" fill="#A6744A"/><rect x="14" y="10" width="6" height="40" fill="#4F5A60"/><rect x="140" y="10" width="6" height="40" fill="#4F5A60"/></svg>`,
  pigeons: `<svg viewBox="0 0 120 40">${[[20, 30], [52, 34], [86, 28]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="14" ry="9" fill="${i % 2 ? '#A9AFBA' : '#9198A6'}"/><circle cx="${x + (i % 2 ? -10 : 10)}" cy="${y - 9}" r="6" fill="#7E8696"/><path d="M${x + (i % 2 ? -16 : 16)} ${y - 9}l${i % 2 ? -5 : 5} 2l${i % 2 ? 5 : -5} 2" fill="#E8A65A"/>`).join('')}</svg>`,
  stall: `<svg viewBox="0 0 200 200">${SH(100, 196, 90, 7)}<rect x="22" y="60" width="8" height="136" fill="#8A6648"/><rect x="170" y="60" width="8" height="136" fill="#8A6648"/>
<path d="M8 60L30 20H170L192 60Z" fill="#F29C9C"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${30 + i * 28} 20L${8 + i * 37} 60H${27 + i * 37}L${44 + i * 28} 20Z" fill="#FFF4E6"/>`).join('')}
<path d="M8 60q18 14 37 0q18 14 37 0q18 14 37 0q18 14 37 0q18 14 36 0" fill="#F29C9C"/><rect x="16" y="120" width="168" height="70" rx="8" fill="#B98D60"/><rect x="16" y="120" width="168" height="14" rx="6" fill="#D9B48C"/>
${[40, 70, 100, 130, 160].map((x, i) => `<circle cx="${x}" cy="108" r="13" fill="${['#F4A6B5', '#FFE07A', '#B7A6F2', '#F7B57A', '#9FD3A0'][i]}"/><path d="M${x} 95V60" stroke="#7FB37A" stroke-width="3"/>`).join('')}</svg>`,
  stage: `<svg viewBox="0 0 220 90">${SH(110, 86, 104, 6)}<path d="M6 40H214L206 82H14Z" fill="#9C7552"/><rect x="6" y="32" width="208" height="14" rx="5" fill="#C49A6C"/>${[30, 80, 130, 180].map((x) => `<rect x="${x}" y="50" width="10" height="28" fill="#7A5A3F" opacity=".5"/>`).join('')}<path d="M190 32V4" stroke="#7A5A3F" stroke-width="4"/><path d="M190 6L214 14L190 22Z" fill="#F2C14E"/></svg>`,
  hopscotch: `<svg viewBox="0 0 200 60">${[0, 1, 2, 3, 4].map((i) => `<rect x="${10 + i * 38}" y="${i % 2 ? 6 : 22}" width="34" height="${i % 2 ? 48 : 32}" rx="3" fill="none" stroke="#FFFFFF" stroke-width="4" opacity=".9"/><text x="${27 + i * 38}" y="${i % 2 ? 38 : 46}" font-size="16" text-anchor="middle" fill="#fff" font-family="sans-serif">${i + 1}</text>`).join('')}<circle cx="190" cy="20" r="6" fill="#F4A6B5"/></svg>`,
  // ---- street (shopfronts sit on the back row)
  bakery: shop('#F7E7C4', '#D98C5F', 'BAKERY', '#C9805A', `<ellipse cx="70" cy="146" rx="22" ry="12" fill="#E3A764"/><ellipse cx="120" cy="148" rx="26" ry="10" fill="#D9945A"/><circle cx="160" cy="146" r="11" fill="#E8B477"/>`),
  grocer: shop('#EDF3E2', '#7FB37A', '蔬果', '#6A9E66', `${[60, 92, 124, 156].map((x, i) => `<circle cx="${x}" cy="148" r="14" fill="${['#E8574F', '#F7B23B', '#8DC163', '#F29C4E'][i]}"/>`).join('')}`),
  florist: shop('#FBEFF1', '#E89AAE', '花店', '#D9839A', `${[60, 90, 120, 150, 172].map((x, i) => `<path d="M${x} 160V134" stroke="#6FA36A" stroke-width="3"/><circle cx="${x}" cy="130" r="10" fill="${['#F4A6B5', '#FFE07A', '#B7A6F2', '#F7B57A', '#FFFFFF'][i]}"/>`).join('')}`),
  toyshop: shop('#E8F0FB', '#7DA4D9', '玩具', '#6A8FC4', `<circle cx="70" cy="146" r="14" fill="#F2C14E"/><rect x="100" y="130" width="28" height="28" rx="4" fill="#E8574F"/><path d="M150 160L164 126L178 160Z" fill="#7FB37A"/>`),
  cafefront: shop('#F3E3CF', '#8A6648', 'CAFÉ', '#6E5139', `<rect x="60" y="134" width="20" height="24" rx="4" fill="#fff"/><rect x="100" y="134" width="20" height="24" rx="4" fill="#fff"/><path d="M64 128q4-8 0-14M104 128q4-8 0-14" stroke="#fff" stroke-width="2" fill="none"/>`, true),
  libfront: shop('#DDE5D3', '#5E7F66', '圖書館', '#4E6E56', `${[56, 74, 92, 110, 128, 146, 164].map((x, i) => `<rect x="${x}" y="${128 + (i % 3) * 3}" width="14" height="${32 - (i % 3) * 3}" fill="${['#C0504F', '#5B8DD9', '#F2C14E', '#7FB37A'][i % 4]}"/>`).join('')}`, true),
  tailor: shop('#F1E4F5', '#B08CC4', '裁縫', '#9A76AE', `<path d="M80 160V128h40v32" fill="#E8D7F0"/><circle cx="100" cy="122" r="8" fill="#B08CC4"/>`),
  gacha: `<svg viewBox="0 0 80 160">${SH(40, 156, 32, 4)}<rect x="12" y="78" width="56" height="78" rx="8" fill="#E8574F"/><circle cx="40" cy="48" r="34" fill="#DDEFF7"/><circle cx="40" cy="48" r="34" fill="none" stroke="#E8574F" stroke-width="5"/>
${[[28, 54], [46, 60], [36, 36], [54, 44], [24, 38]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="8" fill="${['#F2C14E', '#7FB37A', '#B7A6F2', '#F4A6B5', '#7DA4D9'][i]}"/>`).join('')}<circle cx="40" cy="104" r="12" fill="#F7E7C4"/><rect x="34" y="102" width="12" height="4" fill="#9C7552"/><rect x="26" y="130" width="28" height="14" rx="4" fill="#5E4434"/></svg>`,
  mailbox: `<svg viewBox="0 0 60 130">${SH(30, 126, 22, 4)}<rect x="26" y="60" width="8" height="66" fill="#4F5A60"/><path d="M6 60V30Q6 8 30 8Q54 8 54 30V60Z" fill="#E8574F"/><rect x="16" y="28" width="28" height="6" rx="3" fill="#5E4434"/><rect x="50" y="22" width="4" height="22" fill="#F2C14E"/></svg>`,
  // ---- beach
  pier: `<svg viewBox="0 0 320 200">${SH(160, 196, 150, 6)}${[30, 110, 190, 270].map((x) => `<rect x="${x}" y="60" width="14" height="136" fill="#7A5A3F"/>`).join('')}<path d="M0 60H320V84H0Z" fill="#B98D60"/>${[0, 40, 80, 120, 160, 200, 240, 280].map((x) => `<rect x="${x + 2}" y="60" width="36" height="24" fill="${x % 80 ? '#C49A6C' : '#B98D60'}"/>`).join('')}<path d="M270 60V10" stroke="#8A6648" stroke-width="5"/><path d="M270 12Q300 30 296 60" stroke="#ddd" stroke-width="1.5" fill="none"/></svg>`,
  rocks: `<svg viewBox="0 0 240 110">${SH(120, 104, 110, 7)}<path d="M10 100Q20 40 70 46Q100 20 140 44Q190 30 226 98Z" fill="#A49E92"/><path d="M40 100Q60 70 100 72Q140 66 170 100Z" fill="#6CC0DD"/><path d="M70 60Q100 44 130 58" stroke="#C3BDB1" stroke-width="6" fill="none"/>
<circle cx="90" cy="88" r="7" fill="#F29C7A"/><path d="M90 81v-6M84 84l-5-4M96 84l5-4" stroke="#F29C7A" stroke-width="2.5"/><circle cx="130" cy="86" r="5" fill="#F4C27A"/></svg>`,
  parasol: `<svg viewBox="0 0 200 220">${SH(100, 214, 80, 6)}<path d="M100 214V40" stroke="#8A6648" stroke-width="6"/><path d="M10 70Q100 -10 190 70Z" fill="#F29C9C"/>${[0, 1, 2].map((i) => `<path d="M100 30L${40 + i * 60} 70H${60 + i * 60}Z" fill="#FFF4E6"/>`).join('')}<rect x="30" y="196" width="140" height="18" rx="6" fill="#7DA4D9"/><path d="M30 202H170" stroke="#fff" stroke-width="3"/></svg>`,
  sandpile: `<svg viewBox="0 0 160 100">${SH(80, 96, 70, 5)}<path d="M20 96L36 50H56V36H70L80 20L90 36H104V50H124L140 96Z" fill="#E3C98F"/><rect x="66" y="66" width="28" height="30" rx="12" fill="#C7AD74"/><path d="M80 20V6" stroke="#8A6648" stroke-width="2"/><path d="M80 7L94 11L80 15Z" fill="#E8574F"/><rect x="128" y="80" width="18" height="16" rx="3" fill="#F2C14E"/></svg>`,
  shells: `<svg viewBox="0 0 200 40">${[[20, 26, '#F7D8D0'], [60, 20, '#FFF1DC'], [104, 28, '#F4C2B8'], [150, 22, '#E9E0F7'], [184, 30, '#FFE6B8']].map(([x, y, c]) => `<path d="M${x} ${y}m-10 6q10-22 20 0z" fill="${c}"/><path d="M${x} ${y}m0 6v-10M${x} ${y}m-5 6l3-8M${x} ${y}m5 6l-3-8" stroke="#D9AFA4" stroke-width="1.2"/>`).join('')}</svg>`,
  tower: `<svg viewBox="0 0 140 260">${SH(70, 256, 56, 6)}<path d="M30 256L46 110M110 256L94 110M38 190H102M42 150H98" stroke="#B98D60" stroke-width="8"/><rect x="26" y="88" width="88" height="30" rx="6" fill="#E8574F"/><rect x="26" y="88" width="88" height="10" fill="#fff"/><path d="M20 88L70 40L120 88Z" fill="#F7E7C4"/><path d="M70 40V20" stroke="#8A6648" stroke-width="3"/><path d="M70 22L90 28L70 34Z" fill="#E8574F"/></svg>`,
  driftwood: `<svg viewBox="0 0 220 60">${SH(110, 56, 100, 5)}<path d="M10 44Q40 20 120 26Q190 22 212 40Q190 54 120 50Q40 56 10 44Z" fill="#C9B79A"/><path d="M40 36Q100 30 180 36" stroke="#B3A083" stroke-width="3" fill="none"/><path d="M160 26L176 8" stroke="#C9B79A" stroke-width="8" stroke-linecap="round"/></svg>`,
  wave: `<svg viewBox="0 0 300 40"><path d="M0 30Q40 6 80 24T160 22T240 24T300 20" stroke="#FFFFFF" stroke-width="7" fill="none" stroke-linecap="round" opacity=".85"/></svg>`,
  // ---- forest
  bigtree: `<svg viewBox="0 0 320 420">${SH(160, 414, 140, 12)}<path d="M130 414Q140 300 120 230H200Q180 300 190 414Z" fill="#6E5139"/><path d="M130 414Q100 400 80 414M190 414Q220 400 240 414" stroke="#6E5139" stroke-width="14" stroke-linecap="round"/>
<circle cx="160" cy="150" r="120" fill="#5E9459"/><circle cx="80" cy="200" r="76" fill="#4F8A55"/><circle cx="244" cy="196" r="80" fill="#6FA36A"/><circle cx="160" cy="86" r="80" fill="#6FA36A"/>
<ellipse cx="160" cy="300" rx="16" ry="22" fill="#3E2E24"/><circle cx="214" cy="236" r="16" fill="#9C7552"/><circle cx="208" cy="232" r="4" fill="#fff"/><circle cx="220" cy="232" r="4" fill="#fff"/><circle cx="208" cy="232" r="2" fill="#222"/><circle cx="220" cy="232" r="2" fill="#222"/><path d="M211 240l3 4l3-4" fill="#F2C14E"/></svg>`,
  stream: `<svg viewBox="0 0 700 120"><path d="M0 50Q120 10 250 46T500 40T700 50V90Q580 70 470 84T240 88T0 92Z" fill="#78C1D8"/><path d="M0 50Q120 10 250 46T500 40T700 50" stroke="#B6E2EE" stroke-width="7" fill="none"/>
<path d="M90 66q20-8 40 0M330 70q20-8 40 0M560 64q20-8 40 0" stroke="#E8F7FB" stroke-width="4" fill="none"/>${[[60, 92], [180, 98], [420, 94], [640, 92]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="22" ry="11" fill="#A49E92"/>`).join('')}</svg>`,
  mushrooms: `<svg viewBox="0 0 180 70">${[[30, 50, 1], [70, 58, 1.3], [112, 48, 0.9], [150, 56, 1.1], [92, 36, 0.7]].map(([x, y, k]) => `<rect x="${x - 5 * k}" y="${y - 14 * k}" width="${10 * k}" height="${14 * k}" rx="3" fill="#F7EEDC"/><path d="M${x - 16 * k} ${y - 12 * k}Q${x} ${y - 36 * k} ${x + 16 * k} ${y - 12 * k}Z" fill="#E8574F"/><circle cx="${x - 5 * k}" cy="${y - 20 * k}" r="${3 * k}" fill="#fff"/><circle cx="${x + 6 * k}" cy="${y - 18 * k}" r="${2.4 * k}" fill="#fff"/>`).join('')}</svg>`,
  log: `<svg viewBox="0 0 260 80">${SH(130, 76, 120, 6)}<rect x="12" y="26" width="236" height="46" rx="23" fill="#8A6648"/><ellipse cx="236" cy="49" rx="20" ry="23" fill="#C49A6C"/><ellipse cx="236" cy="49" rx="12" ry="14" fill="none" stroke="#9C7552" stroke-width="3"/>
<path d="M20 30Q80 14 150 24Q200 18 230 30" stroke="#7FB37A" stroke-width="12" fill="none" stroke-linecap="round"/><circle cx="90" cy="22" r="5" fill="#F4A6B5"/></svg>`,
  berries: `<svg viewBox="0 0 160 110">${SH(80, 106, 70, 5)}<circle cx="50" cy="60" r="42" fill="#5E9459"/><circle cx="108" cy="58" r="44" fill="#6FA36A"/><circle cx="80" cy="36" r="36" fill="#7AB06E"/>
${[[40, 50], [58, 70], [90, 40], [112, 64], [126, 44], [76, 80], [100, 86]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#6A4BC4"/><circle cx="${x - 2}" cy="${y - 2}" r="2" fill="#fff" opacity=".6"/>`).join('')}</svg>`,
  clearing: `<svg viewBox="0 0 260 120"><ellipse cx="130" cy="80" rx="126" ry="38" fill="#FFF4C4" opacity=".55"/><ellipse cx="130" cy="80" rx="80" ry="22" fill="#FFF8DA" opacity=".6"/>${[[60, 70], [190, 84], [120, 96]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#fff"/><circle cx="${x}" cy="${y}" r="2.4" fill="#F2C14E"/>`).join('')}</svg>`,
  acorns: `<svg viewBox="0 0 160 60">${[[24, 44], [60, 50], [100, 42], [136, 48]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="9" ry="11" fill="#B5814F"/><path d="M${x - 10} ${y - 6}Q${x} ${y - 18} ${x + 10} ${y - 6}Z" fill="#7A5A3F"/>`).join('')}<path d="M10 52Q50 30 90 50Q120 36 150 52" fill="#E3A764" opacity=".6"/><path d="M40 54l10-14l10 14M110 54l10-14l10 14" fill="#D98C5F"/></svg>`,
  fern: `<svg viewBox="0 0 120 90"><path d="M60 90Q40 50 10 40M60 90Q60 40 56 10M60 90Q80 50 110 44M60 90Q30 70 4 74M60 90Q90 70 116 76" stroke="#5E9459" stroke-width="9" fill="none" stroke-linecap="round"/></svg>`,
  // ---- cafe
  counter: `<svg viewBox="0 0 420 200">${SH(210, 196, 200, 8)}<rect x="10" y="80" width="400" height="116" rx="10" fill="#8A6648"/><rect x="0" y="70" width="420" height="20" rx="8" fill="#C49A6C"/>${[60, 160, 260, 360].map((x) => `<rect x="${x - 30}" y="110" width="60" height="70" rx="6" fill="#9C7552"/>`).join('')}
<rect x="40" y="20" width="70" height="50" rx="8" fill="#5E6A72"/><rect x="52" y="30" width="46" height="20" rx="4" fill="#8E9AA2"/><path d="M75 70V60" stroke="#333" stroke-width="4"/><rect x="150" y="44" width="22" height="26" rx="5" fill="#fff"/><rect x="180" y="44" width="22" height="26" rx="5" fill="#F7DFE6"/><path d="M300 70Q300 30 340 30Q380 30 380 70Z" fill="#F7E7C4"/><path d="M310 52H370" stroke="#E3C08A" stroke-width="4"/></svg>`,
  ctable: `<svg viewBox="0 0 220 150">${SH(110, 144, 96, 8)}<rect x="100" y="60" width="20" height="82" rx="6" fill="#5E4434"/><ellipse cx="110" cy="142" rx="44" ry="7" fill="#5E4434"/><ellipse cx="110" cy="56" rx="100" ry="26" fill="#E9D7B6"/><ellipse cx="110" cy="50" rx="100" ry="26" fill="#F7EEDC"/><rect x="80" y="30" width="18" height="20" rx="4" fill="#fff"/><path d="M98 36q8 2 0 10" stroke="#fff" stroke-width="3" fill="none"/><path d="M120 44l24-6l2 12Z" fill="#F4A6B5"/></svg>`,
  piano: `<svg viewBox="0 0 220 200">${SH(110, 196, 100, 7)}<rect x="10" y="20" width="200" height="140" rx="10" fill="#3E2E24"/><rect x="10" y="100" width="200" height="22" fill="#2E211A"/>${Array.from({ length: 18 }, (_, i) => `<rect x="${16 + i * 10.6}" y="102" width="9.6" height="18" fill="#FFFDF6"/>`).join('')}${[0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15].map((i) => `<rect x="${23 + i * 10.6}" y="102" width="6" height="11" fill="#111"/>`).join('')}
<rect x="24" y="160" width="12" height="36" fill="#3E2E24"/><rect x="184" y="160" width="12" height="36" fill="#3E2E24"/><rect x="70" y="40" width="80" height="50" rx="4" fill="#F7EEDC"/><path d="M80 56H140M80 66H140M80 76H130" stroke="#5E4434" stroke-width="2"/><circle cx="96" cy="60" r="3" fill="#222"/><circle cx="120" cy="70" r="3" fill="#222"/></svg>`,
  gameshelf: `<svg viewBox="0 0 200 220">${SH(100, 216, 90, 6)}<rect x="10" y="10" width="180" height="206" rx="8" fill="#9C7552"/>${[0, 1, 2].map((r) => `<rect x="20" y="${22 + r * 64}" width="160" height="54" fill="#7A5A3F"/>${[0, 1, 2, 3].map((k) => `<rect x="${26 + k * 38}" y="${36 + r * 64 + (k % 2) * 6}" width="34" height="${38 - (k % 2) * 6}" rx="3" fill="${['#E8574F', '#7DA4D9', '#F2C14E', '#7FB37A', '#B7A6F2'][(r + k) % 5]}"/>`).join('')}`).join('')}</svg>`,
  pastry: `<svg viewBox="0 0 200 160">${SH(100, 156, 92, 6)}<rect x="10" y="60" width="180" height="96" rx="8" fill="#B98D60"/><path d="M14 64H186V20Q186 10 176 10H24Q14 10 14 20Z" fill="#DDEFF7" opacity=".85"/><rect x="20" y="46" width="160" height="6" fill="#fff"/>
${[[40, 40, '#F4A6B5'], [80, 40, '#F7E7C4'], [120, 40, '#8A5A3C'], [160, 40, '#FFE07A'], [60, 22, '#B7A6F2'], [140, 22, '#F29C9C']].map(([x, y, c]) => `<path d="M${(x as number) - 14} ${y}H${(x as number) + 14}L${(x as number) + 10} ${(y as number) - 14}H${(x as number) - 10}Z" fill="${c}"/>`).join('')}</svg>`,
  windowseat: `<svg viewBox="0 0 260 110">${SH(130, 106, 120, 6)}<rect x="10" y="40" width="240" height="66" rx="10" fill="#9C7552"/><rect x="16" y="28" width="228" height="26" rx="12" fill="#E7A9A0"/>${[50, 130, 210].map((x) => `<ellipse cx="${x}" cy="30" rx="30" ry="16" fill="#F7DFE6"/>`).join('')}</svg>`,
  plantpot: `<svg viewBox="0 0 90 160">${SH(45, 156, 34, 5)}<path d="M18 100H72L66 156H24Z" fill="#E3E8EE"/><path d="M45 100Q20 60 14 20M45 100Q46 50 52 6M45 100Q70 60 80 30" stroke="#5E9459" stroke-width="10" fill="none" stroke-linecap="round"/><ellipse cx="20" cy="40" rx="14" ry="8" fill="#6FA36A"/><ellipse cx="74" cy="44" rx="14" ry="8" fill="#6FA36A"/></svg>`,
  // ---- library
  shelfwall: `<svg viewBox="0 0 300 380">${SH(150, 376, 140, 6)}<rect x="6" y="6" width="288" height="370" rx="8" fill="#7A5A3F"/>${[0, 1, 2, 3, 4].map((r) => `<rect x="18" y="${20 + r * 70}" width="264" height="60" fill="#5E4434"/>${Array.from({ length: 12 }, (_, k) => `<rect x="${22 + k * 21.5}" y="${28 + r * 70 + ((k * 7 + r) % 3) * 4}" width="18" height="${50 - ((k * 7 + r) % 3) * 4}" rx="2" fill="${['#C0504F', '#5B8DD9', '#F2C14E', '#7FB37A', '#B7A6F2', '#E8A65A', '#8E9AA2'][(k + r * 3) % 7]}"/>`).join('')}`).join('')}</svg>`,
  rtable: `<svg viewBox="0 0 320 140">${SH(160, 136, 150, 7)}<rect x="30" y="50" width="14" height="86" fill="#7A5A3F"/><rect x="276" y="50" width="14" height="86" fill="#7A5A3F"/><rect x="10" y="40" width="300" height="20" rx="6" fill="#9C7552"/><rect x="10" y="34" width="300" height="14" rx="6" fill="#B98D60"/>
<path d="M70 34L110 26L114 34Z" fill="#F7EEDC"/><rect x="180" y="20" width="40" height="14" rx="2" fill="#5B8DD9"/><path d="M250 34V10" stroke="#4F5A60" stroke-width="4"/><path d="M236 14H266L258 2H244Z" fill="#7FB37A"/></svg>`,
  desk: `<svg viewBox="0 0 220 170">${SH(110, 166, 100, 7)}<rect x="10" y="70" width="200" height="16" rx="5" fill="#9C7552"/><rect x="20" y="86" width="60" height="80" rx="4" fill="#8A6648"/><rect x="190" y="86" width="12" height="80" fill="#8A6648"/><circle cx="60" cy="120" r="4" fill="#F2D38A"/>
<path d="M170 70V20" stroke="#4F5A60" stroke-width="5"/><path d="M150 26H190L180 6H160Z" fill="#E8A65A"/><rect x="80" y="56" width="50" height="14" fill="#FFF7E3"/><path d="M100 50L130 40" stroke="#5E4434" stroke-width="3"/></svg>`,
  globe: `<svg viewBox="0 0 100 160">${SH(50, 156, 34, 5)}<path d="M50 156V110M30 156H70" stroke="#8A6648" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="66" r="44" fill="#7DC0DD"/><path d="M22 50Q36 40 46 54T60 80T40 100M64 30Q80 40 74 58T88 76" fill="#8DC184"/><path d="M50 18Q100 60 50 114" stroke="#C49A6C" stroke-width="5" fill="none"/></svg>`,
  kids: `<svg viewBox="0 0 280 140">${SH(140, 136, 130, 7)}<ellipse cx="140" cy="110" rx="130" ry="28" fill="#F2C14E" opacity=".55"/><path d="M30 120Q30 70 80 70Q130 70 130 120Z" fill="#E8574F"/><path d="M160 120Q160 76 210 76Q256 76 256 120Z" fill="#7DA4D9"/>
<rect x="110" y="100" width="40" height="8" fill="#F7EEDC" transform="rotate(-10 130 104)"/><rect x="140" y="110" width="34" height="8" fill="#B7A6F2"/><path d="M200 52l10-20l10 20l20 2l-16 12l6 20l-20-12l-20 12l6-20l-16-12Z" fill="#FFE07A"/></svg>`,
  checkout: `<svg viewBox="0 0 260 170">${SH(130, 166, 120, 7)}<rect x="10" y="60" width="240" height="106" rx="8" fill="#7A5A3F"/><rect x="0" y="50" width="260" height="18" rx="6" fill="#9C7552"/><rect x="40" y="22" width="50" height="28" rx="4" fill="#5E6A72"/><rect x="46" y="28" width="38" height="14" fill="#BFE0E6"/><path d="M160 50V30" stroke="#C49A6C" stroke-width="3"/><circle cx="160" cy="26" r="8" fill="#F2C14E"/><rect x="190" y="34" width="40" height="16" fill="#C0504F"/><rect x="194" y="22" width="34" height="12" fill="#5B8DD9"/></svg>`,
  maps: `<svg viewBox="0 0 220 200">${SH(110, 196, 100, 6)}<rect x="10" y="40" width="200" height="156" rx="8" fill="#8A6648"/>${[0, 1, 2, 3].map((r) => `<rect x="20" y="${52 + r * 36}" width="180" height="28" rx="3" fill="#9C7552"/><rect x="96" y="${62 + r * 36}" width="28" height="7" rx="3" fill="#F2D38A"/>`).join('')}<path d="M20 40L40 4H180L200 40Z" fill="#E9D7B6"/><path d="M60 14L100 30L140 10L170 28" stroke="#C0504F" stroke-width="3" fill="none" stroke-dasharray="6 5"/><path d="M164 20l12 12M176 20l-12 12" stroke="#C0504F" stroke-width="3"/></svg>`,
  // the islanders' wall (V4): an empty cork board; the works lent to the library are drawn over it (workart.showOverlay)
  showboard: `<svg viewBox="0 0 240 300">${SH(120, 296, 104, 6)}<rect x="34" y="150" width="10" height="146" rx="3" fill="#7A5A3F"/><rect x="196" y="150" width="10" height="146" rx="3" fill="#7A5A3F"/><rect x="28" y="230" width="184" height="8" rx="3" fill="#7A5A3F"/>
<rect x="6" y="24" width="228" height="150" rx="10" fill="#8A6648"/><rect x="14" y="34" width="212" height="132" rx="6" fill="#D9B48C"/>${Array.from({ length: 46 }, (_, i) => `<circle cx="${20 + ((i * 47) % 200)}" cy="${40 + ((i * 29) % 120)}" r="${1.2 + (i % 3) * 0.6}" fill="#B98F66" opacity=".55"/>`).join('')}
<rect x="62" y="6" width="116" height="32" rx="8" fill="#F7EEDC"/><rect x="62" y="6" width="116" height="32" rx="8" fill="none" stroke="#C49A6C" stroke-width="2"/><text x="120" y="28" font-size="17" text-anchor="middle" fill="#5E4434" font-family="sans-serif" font-weight="700">島民作品</text></svg>`,
  nook: `<svg viewBox="0 0 200 150">${SH(100, 146, 90, 6)}<path d="M20 146V70Q20 40 50 40H150Q180 40 180 70V146Z" fill="#B08CC4"/><path d="M34 146V80Q34 58 56 58H144Q166 58 166 80V146Z" fill="#C9A9D9"/><ellipse cx="80" cy="96" rx="26" ry="16" fill="#F7DFE6"/><ellipse cx="124" cy="100" rx="24" ry="14" fill="#FFF1DC"/></svg>`,
};

function shop(wall: string, awning: string, label: string, door: string, window: string, bigDoor = false) {
  const stripes = Array.from({ length: 7 }, (_, i) => `<path d="M${10 + i * 32} 70H${26 + i * 32}V96Q${18 + i * 32} 104 ${10 + i * 32} 96Z" fill="#FFF4E6"/>`).join('');
  return `<svg viewBox="0 0 240 260">${SH(120, 256, 116, 6)}<rect x="10" y="20" width="220" height="236" fill="${wall}"/><path d="M0 26L120 -6L240 26Z" fill="#B86F5E"/>
<rect x="30" y="30" width="180" height="34" rx="6" fill="#FFFDF6"/><text x="120" y="56" font-size="24" text-anchor="middle" fill="#5E4434" font-family="sans-serif" font-weight="700">${label}</text>
<path d="M4 70H236V96Q228 104 220 96Q212 104 204 96Q196 104 188 96Q180 104 172 96Q164 104 156 96Q148 104 140 96Q132 104 124 96Q116 104 108 96Q100 104 92 96Q84 104 76 96Q68 104 60 96Q52 104 44 96Q36 104 28 96Q20 104 12 96Q4 104 4 96Z" fill="${awning}"/>${stripes}
<rect x="30" y="112" width="${bigDoor ? 120 : 150}" height="66" rx="6" fill="#DDEFF7"/><g transform="translate(${bigDoor ? -12 : 0} 0)">${window}</g>
<rect x="${bigDoor ? 160 : 186}" y="${bigDoor ? 150 : 184}" width="${bigDoor ? 56 : 34}" height="${bigDoor ? 106 : 72}" rx="8" fill="${door}"/><circle cx="${bigDoor ? 206 : 212}" cy="${bigDoor ? 206 : 222}" r="4" fill="#F2D38A"/></svg>`;
}

/** Ground colour under each place (for the fallback fill beyond the art). */
export const GROUND_FILL: Record<LocId, number> = { plaza: 0xe6d3b3, street: 0xcfc2ac, beach: 0xf1dfb4, forest: 0xa7c98a, cafe: 0x3a2c22, library: 0x2e2a22 };
