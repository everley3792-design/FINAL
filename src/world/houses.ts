/**
 * Houses the player can choose and place on the island.
 *
 * Every house is drawn in the v3 flat-shaded style and shares one anchor
 * convention: (57,162) in SVG units is the middle of its ground shadow, and
 * the house is scaled by HOUSE_K × perspective like the original cottage.
 * The cottage is the v3 original; the other three are new, original designs.
 */
import { COTTAGE_SVG } from '../render/legacy/oc-art.js';

export type HouseKind = 'cottage' | 'seaside' | 'dome' | 'terrace';

export interface HouseDef {
  kind: HouseKind;
  name: string;
  desc: string;
  /** floor area (坪) and how many companions it suits */
  ping: number;
  fits: string;
  svg: string;
  /** door bottom-centre, in svg units */
  door: [number, number];
  /** window centres (night glow) */
  windows: [number, number][];
  /** hit box [x0, y0, x1, y1] in svg units */
  rect: [number, number, number, number];
  /** walking obstacle: centre + radii in svg units */
  foot: [number, number, number, number];
  /** interior palette */
  theme: RoomTheme;
  /** tiny floor plan for the selection card: rooms as [x, y, w, h, label] in a 100×70 box */
  plan: [number, number, number, number, string][];
}

export interface RoomTheme {
  wall: [string, string];
  dots: [string, string];
  side: [string, string];
  wainscot: [string, string];
  floor: [string, string];
  plank: string;
  curtain: string;
  rug: [string, string];
  quilt: [string, string];
}

export const HOUSE_ANCHOR: [number, number] = [57, 162];
export const HOUSE_K = 5.4;

const SEASIDE = `<svg viewBox="4 70 112 100">
<ellipse cx="57" cy="162" rx="52" ry="8" fill="#5B7664" opacity=".16"/>
<path d="M20 116H94V158H20Z" fill="#FBF7EE"/>
<path d="M70 116H94V158H70Z" fill="#D9D3C9" opacity=".6"/>
<path d="M30 88H66V110H30Z" fill="#FBF7EE"/>
<path d="M52 88H66V110H52Z" fill="#D9D3C9" opacity=".6"/>
<path d="M26 81H70V89H26Z" fill="#5E9CC9"/><path d="M26 81H70V83.5H26Z" fill="#8CC0E2"/>
<path d="M15 109H99V118H15Z" fill="#5E9CC9"/><path d="M15 109H99V112H15Z" fill="#8CC0E2"/>
<circle cx="42" cy="99" r="6" fill="#BFE3F2"/><circle cx="42" cy="99" r="6" fill="none" stroke="#5E9CC9" stroke-width="2"/>
<path d="M38 96L44 96L38 102Z" fill="#FFFFFF" opacity=".5"/>
<path d="M29 158V133Q29 126 36 126H45V158Z" fill="#4E8DBA"/>
<path d="M32 158V134Q32 129 37 129H42V158Z" fill="#6FA8D2"/>
<circle cx="40" cy="143" r="1.6" fill="#F8E0AA"/>
<path d="M61 130H87V146H61Z" fill="#F8E0A9"/><path d="M64 133H84V143H64Z" fill="#FFF4D1"/>
<path d="M74 130V146M61 138H87" stroke="#5E9CC9" stroke-width="1.4"/>
<path d="M58 124H90L87 130H61Z" fill="#E88A74"/>
<path d="M64 124L63 130M70 124L69.5 130M76 124L76 130M82 124L82.5 130" stroke="#FFFFFF" stroke-width="2.2" opacity=".85"/>
<circle cx="99" cy="140" r="5.5" fill="none" stroke="#F4F1EA" stroke-width="3.2"/>
<path d="M99 134.5A5.5 5.5 0 0 1 104.5 140M93.5 140A5.5 5.5 0 0 1 99 134.5" fill="none" stroke="#E88A74" stroke-width="3.2"/>
<path d="M26 158H48V161.5H26Z" fill="#D9CBB2"/>
<path d="M50 152H58V158H50Z" fill="#E7A9A0"/><circle cx="51" cy="149" r="3.5" fill="#7FB874"/><circle cx="56" cy="148" r="3" fill="#8DC47F"/>
<path d="M20 157H94" stroke="#544B44" opacity=".18" stroke-width="2"/>
</svg>`;

const DOME = `<svg viewBox="4 70 112 100">
<ellipse cx="57" cy="162" rx="52" ry="8" fill="#5B7664" opacity=".16"/>
<path d="M14 156Q13 93 57 90Q101 93 100 156Z" fill="#8DBA77"/>
<path d="M57 90Q101 93 100 156H64Q72 118 57 90Z" fill="#4F7F4C" opacity=".35"/>
${[[30, 112], [46, 102], [66, 101], [82, 112], [24, 130], [40, 122], [74, 120], [90, 132], [56, 112]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${5 + (i % 3)}" ry="3" fill="${i % 2 ? '#A6CD8C' : '#7DAA69'}" transform="rotate(${(i * 37) % 60 - 30} ${x} ${y})"/>`).join('')}
<path d="M24 128Q30 103 51 96" stroke="#D5EAB8" stroke-width="3.6" fill="none" opacity=".55" stroke-linecap="round"/>
<path d="M57 90Q54 81 60 76" stroke="#5E8F57" stroke-width="2.6" fill="none" stroke-linecap="round"/>
<ellipse cx="63" cy="76" rx="5" ry="2.6" fill="#8DC47F" transform="rotate(-25 63 76)"/>
<path d="M13 149H101V157H13Z" fill="#9C7552"/><path d="M13 149H101V151.5H13Z" fill="#B98D60"/>
<path d="M44 157V137Q44 124 56 124Q68 124 68 137V157Z" fill="#7A5A3F"/>
<path d="M47 157V138Q47 127.5 56 127.5Q65 127.5 65 138V157Z" fill="#C49A6C"/>
<path d="M56 128V157" stroke="#9C7552" stroke-width="1.4"/>
<circle cx="61" cy="143" r="1.6" fill="#F8E0AA"/>
<circle cx="29" cy="134" r="6.4" fill="#7A5A3F"/><circle cx="29" cy="134" r="4.8" fill="#F8E0A9"/>
<circle cx="85" cy="134" r="6.4" fill="#7A5A3F"/><circle cx="85" cy="134" r="4.8" fill="#F8E0A9"/>
<path d="M29 129.2V138.8M24.2 134H33.8M85 129.2V138.8M80.2 134H89.8" stroke="#7A5A3F" stroke-width="1.1"/>
<path d="M97 158V152" stroke="#F1E6D4" stroke-width="3"/><path d="M92 153Q97 144 102 153Z" fill="#E36B5D"/><circle cx="95.5" cy="150.5" r=".9" fill="#FFF"/><circle cx="98.6" cy="149.6" r=".9" fill="#FFF"/>
<path d="M18 158V154" stroke="#F1E6D4" stroke-width="2.4"/><path d="M14.5 155Q18 148.5 21.5 155Z" fill="#E9A15E"/>
<path d="M44 157H68V160H44Z" fill="#B8A88A"/>
</svg>`;

const TERRACE = `<svg viewBox="4 62 112 108">
<ellipse cx="57" cy="162" rx="52" ry="8" fill="#5B7664" opacity=".16"/>
<path d="M16 100H57V158H16Z" fill="#F2C9B5"/>
<path d="M57 104H98V158H57Z" fill="#CFE0EA"/>
<path d="M80 104H98V158H80Z" fill="#334" opacity=".07"/>
<path d="M40 100H57V158H40Z" fill="#334" opacity=".05"/>
<path d="M11 103L36.5 75L62 103L57 103L36.5 81L16 103Z" fill="#A85F55"/>
<path d="M16 103L36.5 81L57 103Z" fill="#C17A6C"/>
<path d="M36.5 81L57 103H48Z" fill="#8E4F48" opacity=".35"/>
<path d="M52 107L77.5 80L103 107L98 107L77.5 86L57 107Z" fill="#4E6E96"/>
<path d="M57 107L77.5 86L98 107Z" fill="#6E8FB8"/>
<path d="M77.5 86L98 107H89Z" fill="#3E5A80" opacity=".35"/>
<path d="M86 84H92V96L86 92Z" fill="#AD8270"/><path d="M85 82H93V85H85Z" fill="#C79C80"/>
<path d="M57 100V158" stroke="#8B7B70" stroke-width="1.2" opacity=".5"/>
<path d="M26 108H47V122H26Z" fill="#F8E0A9"/><path d="M28.5 110.5H44.5V119.5H28.5Z" fill="#FFF4D1"/><path d="M36.5 108V122M26 115H47" stroke="#8E5E50" stroke-width="1.3"/>
<path d="M67 112H88V126H67Z" fill="#F8E0A9"/><path d="M69.5 114.5H85.5V123.5H69.5Z" fill="#FFF4D1"/><path d="M77.5 112V126M67 119H88" stroke="#4E6E96" stroke-width="1.3"/>
<path d="M22 158V136Q22 131 27 131H36V158Z" fill="#8E5E50"/><path d="M24.5 158V137Q24.5 133.5 28 133.5H33.5V158Z" fill="#B97E6A"/>
<circle cx="31" cy="146" r="1.5" fill="#F8E0AA"/>
<path d="M41 134H52V146H41Z" fill="#F8E0A9"/><path d="M46.5 134V146" stroke="#8E5E50" stroke-width="1.1"/>
<path d="M65 134H90V146H65Z" fill="#F8E0A9"/><path d="M65 140H90M77.5 134V146" stroke="#4E6E96" stroke-width="1.1"/>
<path d="M63 146H92V151H63Z" fill="#9C7552"/>
${[66, 71, 76, 81, 86, 90].map((x, i) => `<circle cx="${x}" cy="${145 - (i % 2)}" r="2.4" fill="${['#F2B9B9', '#F7DB98', '#C7B5EC'][i % 3]}"/>`).join('')}
<path d="M20 158H40V161.5H20Z" fill="#D9CBB2"/>
<path d="M16 157H98" stroke="#544B44" opacity=".18" stroke-width="2"/>
</svg>`;

const T_COTTAGE: RoomTheme = {
  wall: ['#F6E9D6', '#EEDCC3'], dots: ['#E7CDB0', '#E9D3B9'], side: ['#E6D2B6', '#E2CDAF'], wainscot: ['#D9BE9A', '#C9A882'],
  floor: ['#D9B48C', '#C79C72'], plank: '#B88B62', curtain: '#E7A9A0', rug: ['#E7B9A8', '#F2CFC0'], quilt: ['#B9AACD', '#CFC3E3'],
};

export const HOUSES: HouseDef[] = [
  {
    kind: 'cottage', name: '小木屋', desc: '暖木色的斜屋頂小屋，有煙囪和亮燈的窗。最初的家。', ping: 12, fits: '1–3 位',
    svg: COTTAGE_SVG, door: [52, 157], windows: [[78.5, 136]], rect: [20, 86, 110, 160], foot: [60.7, 154.6, 28, 7.8], theme: T_COTTAGE,
    plan: [[4, 4, 56, 38, '起居室'], [60, 4, 36, 38, '廚房'], [4, 42, 40, 24, '臥室'], [44, 42, 52, 24, '浴室']],
  },
  {
    kind: 'seaside', name: '海邊白屋', desc: '白牆藍頂、條紋遮雨棚，聞得到海風的兩層小屋。', ping: 16, fits: '2–4 位',
    svg: SEASIDE, door: [37, 158], windows: [[74, 138], [42, 99]], rect: [15, 80, 106, 162], foot: [57, 155, 31, 8],
    theme: { wall: ['#F3F7F8', '#E4EDF1'], dots: ['#CFE2EC', '#D9E8EF'], side: ['#DDE7EC', '#D6E1E7'], wainscot: ['#B9D3E2', '#9DBFD4'],
      floor: ['#E6CFAB', '#D4B68C'], plank: '#BE9E74', curtain: '#8CC0E2', rug: ['#A9CBE0', '#CFE3EF'], quilt: ['#8CB6D6', '#B4D3E8'] },
    plan: [[4, 4, 60, 34, '客廳'], [64, 4, 32, 34, '廚房'], [4, 38, 36, 28, '臥室'], [40, 38, 28, 28, '浴室'], [68, 38, 28, 28, '露台']],
  },
  {
    kind: 'dome', name: '森林圓頂屋', desc: '長滿青苔的圓頂小窩，圓門圓窗，門口會冒出小蘑菇。', ping: 10, fits: '1–2 位',
    svg: DOME, door: [56, 157], windows: [[29, 134], [85, 134]], rect: [13, 76, 101, 160], foot: [57, 153, 33, 8],
    theme: { wall: ['#EEF0D9', '#E2E6C6'], dots: ['#CDD9AE', '#D6E0BB'], side: ['#DCE0C2', '#D4DAB9'], wainscot: ['#B9A27F', '#A48B66'],
      floor: ['#CDA57A', '#B98F64'], plank: '#9E7550', curtain: '#A3C6AC', rug: ['#B9D3A4', '#D3E5C2'], quilt: ['#A6C98F', '#C3DDB0'] },
    plan: [[10, 6, 80, 36, '圓形大廳'], [10, 42, 40, 22, '小臥鋪'], [50, 42, 40, 22, '灶台與浴桶']],
  },
  {
    kind: 'terrace', name: '雙層連棟', desc: '粉紅和淺藍兩戶相連，樓上樓下各有窗台花箱，適合熱鬧的一家。', ping: 22, fits: '3–6 位',
    svg: TERRACE, door: [29, 158], windows: [[36.5, 115], [77.5, 119], [77.5, 140], [46.5, 140]], rect: [11, 75, 103, 162], foot: [57, 154, 40, 8],
    theme: { wall: ['#F8E6DC', '#F0D6C8'], dots: ['#EBC6B5', '#EECFBF'], side: ['#EAD3C6', '#E4CABC'], wainscot: ['#C9A6C9', '#B48FB6'],
      floor: ['#D6AC86', '#C2946C'], plank: '#AA805C', curtain: '#C7B5EC', rug: ['#E7B9A8', '#F2CFC0'], quilt: ['#C7B5EC', '#DCD0F2'] },
    plan: [[4, 4, 44, 30, '客廳'], [48, 4, 48, 30, '餐廚'], [4, 34, 30, 32, '臥室A'], [34, 34, 30, 32, '臥室B'], [64, 34, 32, 32, '浴室']],
  },
];
export const HOUSE = new Map(HOUSES.map((h) => [h.kind, h]));

export interface HomeState { kind: HouseKind; x: number; y: number }

/** Recolour a room SVG written in the cottage palette into another theme. */
export function themed(svg: string, t: RoomTheme): string {
  const pairs: [string, string][] = [];
  const add = (a: string[], b: string[]) => a.forEach((c, i) => pairs.push([c, b[i]]));
  add(T_COTTAGE.wall, t.wall); add(T_COTTAGE.dots, t.dots); add(T_COTTAGE.side, t.side); add(T_COTTAGE.wainscot, t.wainscot);
  add(T_COTTAGE.floor, t.floor); add([T_COTTAGE.plank], [t.plank]); add([T_COTTAGE.curtain], [t.curtain]); add(T_COTTAGE.rug, t.rug); add(T_COTTAGE.quilt, t.quilt);
  let s = svg;
  // two-step swap so a colour that maps onto another source colour isn't re-mapped
  pairs.forEach(([a], i) => { s = s.split(a).join(`@@${i}@@`); });
  pairs.forEach(([, b], i) => { s = s.split(`@@${i}@@`).join(b); });
  return s;
}
