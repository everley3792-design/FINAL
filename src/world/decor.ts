/**
 * Home decoration (V2): the catalogue, where things go, and what a home
 * feels like to the people who live in it.
 *
 * A house has fixed furniture (bed, table, bath, kitchen, shelf, lamp,
 * plant, cushions — see furniture.ts) and, around it, decoration slots:
 *   finishes   wallpaper · flooring · rug · curtains · bedding (recolour the room)
 *   wall       two hooks on the back wall
 *   floor      three places along the walls that never block a route
 *   table      the middle of the dining table
 * Every piece has a style (溫馨 自然 復古 俏皮 優雅), comfort and beauty.
 * Some pieces can be used: a piano is played, a hammock is napped in, a
 * telescope is looked through — each brings its own autonomous action, and
 * the action only exists while the piece is placed.
 *
 * The state lives in the life document (`doc.deco`): what the household
 * owns, what stands where, and the day each piece was put there.
 */
import type { LifeDoc } from '../sim/life';
import type { Dims } from '../sim/personality';
import type { RoomTheme } from './houses';
import * as A from './decorart';

export type Style = 'cozy' | 'natural' | 'retro' | 'cute' | 'elegant';
export const STYLES: Style[] = ['cozy', 'natural', 'retro', 'cute', 'elegant'];
export const STYLE_ZH: Record<Style, string> = { cozy: '溫馨', natural: '自然', retro: '復古', cute: '俏皮', elegant: '優雅' };

export type Finish = 'wallpaper' | 'flooring' | 'rug' | 'curtain' | 'bedding';
export type DecoKind = Finish | 'wall' | 'floor' | 'table';
export const KIND_ZH: Record<DecoKind, string> = { wallpaper: '壁紙', flooring: '地板', rug: '地毯', curtain: '窗簾', bedding: '寢具', wall: '牆上', floor: '家具', table: '桌上' };
export const FINISHES: Finish[] = ['wallpaper', 'flooring', 'rug', 'curtain', 'bedding'];

/** the slots of a home: finishes by name, then w0 w1 (wall), f0 f1 f2 (floor), t0 (table) */
export type SlotId = Finish | 'w0' | 'w1' | 'f0' | 'f1' | 'f2' | 't0';
export const SLOTS: SlotId[] = ['wallpaper', 'flooring', 'rug', 'curtain', 'bedding', 'w0', 'w1', 'f0', 'f1', 'f2', 't0'];
export const kindOfSlot = (s: SlotId): DecoKind => (s[0] === 'w' && s !== 'wallpaper' ? 'wall' : s[0] === 'f' && s !== 'flooring' ? 'floor' : s === 't0' ? 'table' : (s as Finish));
export const slotsOf = (k: DecoKind): SlotId[] => SLOTS.filter((s) => kindOfSlot(s) === k);
export const SLOT_ZH = (s: SlotId) => (s === 'w0' ? '牆上・一' : s === 'w1' ? '牆上・二' : s === 'f0' ? '角落・一' : s === 'f1' ? '角落・二' : s === 'f2' ? '角落・三' : KIND_ZH[kindOfSlot(s)]);

export type WallPattern = 'dots' | 'stripes' | 'checks' | 'stars' | 'leaves' | 'diamonds' | 'plain';
export type FloorPattern = 'planks' | 'checker' | 'carpet';
export type RugPattern = 'ring' | 'stripes' | 'medallion' | 'rainbow' | 'plaid' | 'fluffy';

export interface DecoDef {
  id: string;
  name: string;
  icon: string;
  kind: DecoKind;
  style: Style;
  /** 0–3 each */
  comfort: number;
  beauty: number;
  price: number;
  desc: string;
  /** what the piece looks like (pieces) */
  art?: string;
  /** drawn width in the room (pieces) */
  w?: number;
  /** finishes: the room theme it overrides */
  theme?: Partial<RoomTheme>;
  wall?: WallPattern;
  floor?: FloorPattern;
  rug?: RugPattern;
  /** glows warm at night */
  glow?: { dx: number; dy: number; r: number };
  /** lies flat on the floor (drawn under whoever stands on it) */
  flat?: boolean;
  /** the action it brings (floor/wall/table pieces that can be used) */
  act?: string;
  /** where its user stands, relative to the piece's foot (mirrored for right-hand slots); elev lifts them onto it */
  use?: { dx: number; dy: number; elev?: number; face?: 1 | -1 };
  /** interest tags it speaks to (matched against likes, goals) */
  tags?: string[];
  /** the household starts with it */
  starter?: boolean;
}

const D = (o: DecoDef) => o;

export const DECO: DecoDef[] = [
  // ---------------------------------------------------------- wallpaper
  D({ id: 'wp_linen', name: '亞麻素面壁紙', icon: '🟫', kind: 'wallpaper', style: 'cozy', comfort: 1, beauty: 1, price: 90, desc: '燕麥色的亞麻紋理，什麼家具都配得上。', wall: 'plain',
    theme: { wall: ['#EFE4D2', '#E6D8C2'], dots: ['#E2D3BB', '#E8DBC6'], side: ['#E0D0B6', '#DBC9AE'], wainscot: ['#C9AE8A', '#B89A74'] } }),
  D({ id: 'wp_mint', name: '薄荷條紋壁紙', icon: '🟩', kind: 'wallpaper', style: 'natural', comfort: 1, beauty: 2, price: 120, desc: '淡淡的薄荷綠直條紋，整個房間像深呼吸了一下。', wall: 'stripes',
    theme: { wall: ['#EEF5EC', '#E2EDDF'], dots: ['#D3E6D0', '#DCEBD8'], side: ['#DCE7D8', '#D4E1D0'], wainscot: ['#A9C7A8', '#8FB48E'] } }),
  D({ id: 'wp_rose', name: '玫瑰格紋壁紙', icon: '🟥', kind: 'wallpaper', style: 'cute', comfort: 1, beauty: 2, price: 120, desc: '粉粉的格子，像一塊大桌布。', wall: 'checks',
    theme: { wall: ['#FBEDEF', '#F5E0E4'], dots: ['#F2CDD4', '#F5D7DC'], side: ['#F0DADE', '#EAD0D5'], wainscot: ['#E3AAB4', '#D48F9B'] } }),
  D({ id: 'wp_night', name: '夜空星星壁紙', icon: '🌌', kind: 'wallpaper', style: 'elegant', comfort: 1, beauty: 3, price: 180, desc: '深藍底上撒著小小的金色星星。', wall: 'stars',
    theme: { wall: ['#3E4A6E', '#36405F'], dots: ['#E9CF86', '#F3DDA0'], side: ['#38425F', '#333C57'], wainscot: ['#5E5470', '#4E465E'] } }),
  D({ id: 'wp_leaf', name: '森林葉影壁紙', icon: '🍃', kind: 'wallpaper', style: 'natural', comfort: 2, beauty: 2, price: 150, desc: '一片一片的葉子，好像住在樹蔭底下。', wall: 'leaves',
    theme: { wall: ['#EEF0DE', '#E3E7CF'], dots: ['#BCD1A2', '#C9DBB2'], side: ['#DEE2C8', '#D6DBBE'], wainscot: ['#A6B98A', '#8EA373'] } }),
  D({ id: 'wp_damask', name: '復古菱格壁紙', icon: '🔶', kind: 'wallpaper', style: 'retro', comfort: 1, beauty: 2, price: 140, desc: '芥末黃配深紅菱格，像老電影裡的客廳。', wall: 'diamonds',
    theme: { wall: ['#EBD9A8', '#E1CC96'], dots: ['#C9805E', '#D4906E'], side: ['#DCC897', '#D4BF8A'], wainscot: ['#8E5B4A', '#7A4A3C'] } }),
  D({ id: 'wp_lemon', name: '檸檬點點壁紙', icon: '🟨', kind: 'wallpaper', style: 'cute', comfort: 1, beauty: 2, price: 110, desc: '鵝黃色配白點點，早上起床心情很好。', wall: 'dots',
    theme: { wall: ['#FBF1CF', '#F5E7B8'], dots: ['#FFFFFF', '#FFF9E6'], side: ['#F1E4B6', '#EBDCA8'], wainscot: ['#E8C46E', '#D9B058'] } }),
  // ---------------------------------------------------------- flooring
  D({ id: 'fl_walnut', name: '胡桃木地板', icon: '🟤', kind: 'flooring', style: 'elegant', comfort: 1, beauty: 2, price: 160, desc: '深色的胡桃木，踩起來很穩。', floor: 'planks', theme: { floor: ['#9A6E4E', '#82583C'], plank: '#6E4A32' } }),
  D({ id: 'fl_oak', name: '淺橡木地板', icon: '🪵', kind: 'flooring', style: 'natural', comfort: 1, beauty: 1, price: 120, desc: '很淺的木頭顏色，房間看起來大了一點。', floor: 'planks', theme: { floor: ['#E9D3B2', '#DCC29C'], plank: '#CDAF86' } }),
  D({ id: 'fl_checker', name: '黑白格磚', icon: '🏁', kind: 'flooring', style: 'retro', comfort: 0, beauty: 2, price: 170, desc: '像老式冰淇淋店的地板。', floor: 'checker', theme: { floor: ['#F2EDE3', '#E6DFD2'], plank: '#4A4646' } }),
  D({ id: 'fl_carpet', name: '粉色長毛地毯', icon: '🩷', kind: 'flooring', style: 'cute', comfort: 3, beauty: 1, price: 200, desc: '整間鋪滿軟軟的長毛地毯，在哪裡躺下都可以。', floor: 'carpet', theme: { floor: ['#F1CBD0', '#E6B8BF'], plank: '#DDA9B1' } }),
  // ---------------------------------------------------------- rugs
  D({ id: 'rug_stripe', name: '藍白條紋地毯', icon: '🌊', kind: 'rug', style: 'natural', comfort: 1, beauty: 1, price: 80, desc: '海邊小屋的那種條紋。', rug: 'stripes', theme: { rug: ['#7FA9C8', '#F4F1E8'] } }),
  D({ id: 'rug_persian', name: '波斯地毯', icon: '🟥', kind: 'rug', style: 'elegant', comfort: 2, beauty: 3, price: 260, desc: '中間一朵大花，邊上一圈細細的花紋。', rug: 'medallion', theme: { rug: ['#9E3B3B', '#E3C48A'] } }),
  D({ id: 'rug_rainbow', name: '彩虹圓毯', icon: '🌈', kind: 'rug', style: 'cute', comfort: 1, beauty: 2, price: 120, desc: '一圈一圈的彩虹，坐在中間就是主角。', rug: 'rainbow', theme: { rug: ['#F2B9B9', '#F7DB98'] } }),
  D({ id: 'rug_plaid', name: '格紋地毯', icon: '🟫', kind: 'rug', style: 'retro', comfort: 1, beauty: 1, price: 100, desc: '咖啡色和紅色的蘇格蘭格紋。', rug: 'plaid', theme: { rug: ['#A65E4A', '#E4CDA0'] } }),
  D({ id: 'rug_fluffy', name: '羊毛白毯', icon: '☁️', kind: 'rug', style: 'cozy', comfort: 3, beauty: 1, price: 150, desc: '厚厚的、白白的，像踩在雲上。', rug: 'fluffy', theme: { rug: ['#F7F3EC', '#FFFFFF'] } }),
  // ---------------------------------------------------------- curtains
  D({ id: 'cur_lemon', name: '檸檬黃窗簾', icon: '🍋', kind: 'curtain', style: 'cute', comfort: 0, beauty: 1, price: 60, desc: '陽光照進來會變成金色。', theme: { curtain: '#F2D26B' } }),
  D({ id: 'cur_forest', name: '森林綠窗簾', icon: '🌲', kind: 'curtain', style: 'natural', comfort: 1, beauty: 1, price: 70, desc: '厚實的綠色棉布，傍晚拉上很安心。', theme: { curtain: '#6E9A72' } }),
  D({ id: 'cur_wine', name: '酒紅絨布窗簾', icon: '🍷', kind: 'curtain', style: 'elegant', comfort: 1, beauty: 2, price: 120, desc: '垂墜感很好的絨布，有一點劇院的感覺。', theme: { curtain: '#8E3A48' } }),
  D({ id: 'cur_lace', name: '白蕾絲窗簾', icon: '🤍', kind: 'curtain', style: 'cozy', comfort: 1, beauty: 2, price: 90, desc: '風一吹就輕輕飄起來。', theme: { curtain: '#F7F1E6' } }),
  // ---------------------------------------------------------- bedding
  D({ id: 'bed_starry', name: '星空被套', icon: '🌙', kind: 'bedding', style: 'elegant', comfort: 1, beauty: 2, price: 110, desc: '深藍色被子上繡著星座。', theme: { quilt: ['#3E4A6E', '#5A6890'] } }),
  D({ id: 'bed_berry', name: '草莓被套', icon: '🍓', kind: 'bedding', style: 'cute', comfort: 1, beauty: 2, price: 100, desc: '紅色小草莓點點，枕頭套也是一套的。', theme: { quilt: ['#E8838A', '#F4AEB2'] } }),
  D({ id: 'bed_plaid', name: '格紋被套', icon: '🧣', kind: 'bedding', style: 'retro', comfort: 2, beauty: 1, price: 100, desc: '芥末黃格紋的法蘭絨，冬天特別暖。', theme: { quilt: ['#C9A24E', '#E4C77E'] } }),
  D({ id: 'bed_cloud', name: '雲朵羽絨被', icon: '☁️', kind: 'bedding', style: 'cozy', comfort: 3, beauty: 1, price: 180, desc: '蓬蓬的，鑽進去就不想出來。', theme: { quilt: ['#DCE6EE', '#F3F7FA'] } }),
  // ---------------------------------------------------------- floor pieces
  D({ id: 'record', name: '留聲機', icon: '📀', kind: 'floor', style: 'retro', comfort: 1, beauty: 2, price: 380, desc: '黃銅喇叭的老唱機，放一張唱片，房間就變慢了。', art: A.ART_RECORD, w: 104, act: 'deco_record', use: { dx: 74, dy: 14, face: -1 }, tags: ['music', 'perform'] }),
  D({ id: 'piano', name: '直立鋼琴', icon: '🎹', kind: 'floor', style: 'elegant', comfort: 0, beauty: 3, price: 600, desc: '琴蓋上放著燭台和一份樂譜。', art: A.ART_PIANO, w: 176, act: 'deco_piano', use: { dx: 0, dy: 26, face: 1 }, tags: ['music', 'perform', 'create'] }),
  D({ id: 'easel', name: '畫架', icon: '🎨', kind: 'floor', style: 'natural', comfort: 0, beauty: 2, price: 280, desc: '架上有一張還沒畫完的風景。', art: A.ART_EASEL, w: 104, act: 'deco_paint', use: { dx: -58, dy: 14, face: 1 }, tags: ['art', 'create'] }),
  D({ id: 'aquarium', name: '魚缸', icon: '🐠', kind: 'floor', style: 'natural', comfort: 1, beauty: 3, price: 450, desc: '兩條小魚和一叢水草，看久了會放空。', art: A.ART_AQUARIUM, w: 140, act: 'deco_tank', use: { dx: 0, dy: 30, face: 1 }, tags: ['fish', 'gaze', 'nature'] }),
  D({ id: 'armchair', name: '扶手沙發', icon: '🛋️', kind: 'floor', style: 'cozy', comfort: 3, beauty: 1, price: 320, desc: '坐下去會陷進去的那種，旁邊搭著一條毯子。', art: A.ART_ARMCHAIR, w: 140, act: 'deco_armchair', use: { dx: 0, dy: 6, elev: 34, face: 1 }, tags: ['rest', 'books', 'cozy'] }),
  D({ id: 'hammock', name: '吊床', icon: '🏝️', kind: 'floor', style: 'natural', comfort: 3, beauty: 1, price: 340, desc: '屋子裡的吊床，晃著晃著就睡著了。', art: A.ART_HAMMOCK, w: 190, act: 'deco_hammock', use: { dx: 0, dy: 4, elev: 40, face: 1 }, tags: ['rest', 'nature'] }),
  D({ id: 'rocking', name: '搖椅', icon: '🪑', kind: 'floor', style: 'cozy', comfort: 2, beauty: 2, price: 260, desc: '鋪著毛線坐墊，搖起來會嘎吱嘎吱響。', art: A.ART_ROCKING, w: 104, act: 'deco_rocking', use: { dx: 0, dy: 6, elev: 30, face: 1 }, tags: ['rest', 'cozy'] }),
  D({ id: 'cattower', name: '貓跳台', icon: '🐈', kind: 'floor', style: 'cute', comfort: 1, beauty: 1, price: 300, desc: '三層平台、一個小洞窩，還有晃來晃去的毛球。', art: A.ART_CATTOWER, w: 116, act: 'deco_tower', use: { dx: -10, dy: 10, face: 1 }, tags: ['play', 'exercise'] }),
  D({ id: 'telescope', name: '天文望遠鏡', icon: '🔭', kind: 'floor', style: 'elegant', comfort: 0, beauty: 2, price: 480, desc: '對著窗外，晴天的晚上看得到土星環。', art: A.ART_TELESCOPE, w: 108, act: 'deco_scope', use: { dx: -46, dy: 18, face: 1 }, tags: ['stars', 'learn'] }),
  D({ id: 'desk', name: '寫字桌', icon: '✒️', kind: 'floor', style: 'retro', comfort: 1, beauty: 2, price: 300, desc: '有抽屜、檯燈和一支羽毛筆，適合寫信和日記。', art: A.ART_DESK, w: 150, act: 'deco_write', use: { dx: 0, dy: 22, face: 1 }, tags: ['books', 'write', 'create'] }),
  D({ id: 'sewing', name: '縫紉機', icon: '🧵', kind: 'floor', style: 'retro', comfort: 0, beauty: 2, price: 330, desc: '薄荷綠的老縫紉機，腳踏板還能用。', art: A.ART_SEWING, w: 140, act: 'deco_sew', use: { dx: 0, dy: 20, face: 1 }, tags: ['craft', 'create'] }),
  D({ id: 'beanbag', name: '懶骨頭', icon: '🟠', kind: 'floor', style: 'cute', comfort: 3, beauty: 0, price: 180, desc: '一坐下去就整個人陷進去，起不來。', art: A.ART_BEANBAG, w: 124, act: 'deco_beanbag', use: { dx: 0, dy: 4, elev: 16, face: 1 }, tags: ['rest', 'play'] }),
  D({ id: 'stove', name: '鑄鐵暖爐', icon: '🔥', kind: 'floor', style: 'cozy', comfort: 3, beauty: 2, price: 420, desc: '冬天和下雨天的好朋友，上面還能溫一壺水。', art: A.ART_STOVE, w: 92, act: 'deco_stove', use: { dx: 66, dy: 16, face: -1 }, glow: { dx: 0, dy: -50, r: 3 }, tags: ['rest', 'cozy'] }),
  D({ id: 'yogamat', name: '瑜伽墊', icon: '🧘', kind: 'floor', style: 'natural', comfort: 1, beauty: 0, price: 120, desc: '捲起來的毛巾和一個水瓶，早上拉拉筋。', art: A.ART_YOGAMAT, w: 160, flat: true, act: 'deco_yoga', use: { dx: -10, dy: -8, face: 1 }, tags: ['exercise', 'calm'] }),
  D({ id: 'teacart', name: '下午茶推車', icon: '🫖', kind: 'floor', style: 'elegant', comfort: 1, beauty: 2, price: 280, desc: '茶壺、小蛋糕、一排瑪德蓮。', art: A.ART_TEACART, w: 124, act: 'deco_tea', use: { dx: -66, dy: 12, face: 1 }, tags: ['eat', 'sweet', 'cozy'] }),
  D({ id: 'globe', name: '地球儀', icon: '🌍', kind: 'floor', style: 'retro', comfort: 0, beauty: 2, price: 220, desc: '轉一轉，手指停在哪裡就去哪裡（想像一下）。', art: A.ART_GLOBE, w: 84, act: 'deco_globe', use: { dx: 50, dy: 14, face: -1 }, tags: ['explore', 'learn'] }),
  D({ id: 'toybox', name: '玩具箱', icon: '🧸', kind: 'floor', style: 'cute', comfort: 1, beauty: 1, price: 160, desc: '小熊、皮球、積木，翻出來就收不回去。', art: A.ART_TOYBOX, w: 122, act: 'deco_toys', use: { dx: 0, dy: 26, face: 1 }, tags: ['play'] }),
  D({ id: 'fig', name: '琴葉榕', icon: '🪴', kind: 'floor', style: 'natural', comfort: 1, beauty: 3, price: 200, desc: '大大的葉子，角落一下就有了生氣。', art: A.ART_FIG, w: 90, tags: ['garden', 'nature'] }),
  D({ id: 'lantern', name: '紙燈籠落地燈', icon: '🏮', kind: 'floor', style: 'elegant', comfort: 2, beauty: 2, price: 190, desc: '晚上點亮，光線像月亮一樣柔。', art: A.ART_LANTERN, w: 62, glow: { dx: 0, dy: -150, r: 2.4 }, tags: ['night', 'cozy'] }),
  // ---------------------------------------------------------- wall
  D({ id: 'pic_landscape', name: '風景畫', icon: '🖼️', kind: 'wall', style: 'natural', comfort: 0, beauty: 1, price: 80, desc: '小山、太陽、一片草地。最早就掛在家裡的畫。', art: A.ART_LANDSCAPE, w: 100, starter: true }),
  D({ id: 'pic_cat', name: '貓咪肖像', icon: '🐾', kind: 'wall', style: 'cute', comfort: 0, beauty: 2, price: 140, desc: '金色橢圓畫框裡，一隻戴紅領巾的貓瞇著眼。', art: A.ART_CATPIC, w: 84 }),
  D({ id: 'cuckoo', name: '咕咕鐘', icon: '🕰️', kind: 'wall', style: 'retro', comfort: 1, beauty: 2, price: 220, desc: '整點會跑出一隻小鳥叫「咕咕」。', art: A.ART_CUCKOO, w: 84 }),
  D({ id: 'wreath', name: '乾燥花圈', icon: '💐', kind: 'wall', style: 'natural', comfort: 1, beauty: 2, price: 130, desc: '尤加利葉和小花編的，會一直香香的。', art: A.ART_WREATH, w: 98 }),
  D({ id: 'mirror', name: '金框圓鏡', icon: '🪞', kind: 'wall', style: 'elegant', comfort: 0, beauty: 3, price: 240, desc: '一圈小金珠的鏡框，出門前會照一下。', art: A.ART_MIRROR, w: 92, tags: ['style'] }),
  D({ id: 'garland', name: '星星燈串', icon: '✨', kind: 'wall', style: 'cute', comfort: 1, beauty: 2, price: 120, desc: '一串彩色星星，晚上會一閃一閃的。', art: A.ART_GARLAND, w: 170, glow: { dx: 0, dy: -24, r: 2.6 }, tags: ['stars', 'night'] }),
  D({ id: 'hangplant', name: '吊掛綠蘿', icon: '🌿', kind: 'wall', style: 'natural', comfort: 1, beauty: 2, price: 110, desc: '用麻繩編的吊籃，藤蔓垂得長長的。', art: A.ART_HANGPLANT, w: 82, tags: ['garden', 'nature'] }),
  D({ id: 'oldmap', name: '舊航海圖', icon: '🗺️', kind: 'wall', style: 'retro', comfort: 0, beauty: 2, price: 160, desc: '虛線一路畫到一個打叉的地方。', art: A.ART_MAP, w: 124, tags: ['explore'] }),
  D({ id: 'tapestry', name: '編織掛毯', icon: '🧶', kind: 'wall', style: 'cozy', comfort: 1, beauty: 2, price: 150, desc: '手織的幾何圖案，下面垂著流蘇。', art: A.ART_TAPESTRY, w: 90, tags: ['craft', 'cozy'] }),
  D({ id: 'dart', name: '飛鏢靶', icon: '🎯', kind: 'wall', style: 'retro', comfort: 0, beauty: 0, price: 150, desc: '三支飛鏢，誰都想試試看能不能射中紅心。', art: A.ART_DART, w: 84, act: 'deco_darts', use: { dx: 0, dy: 0, face: 1 }, tags: ['play', 'games', 'compete'] }),
  // ---------------------------------------------------------- table top
  D({ id: 'vase_daisy', name: '小雛菊花瓶', icon: '🌼', kind: 'table', style: 'natural', comfort: 0, beauty: 1, price: 60, desc: '玻璃瓶裡插了三朵雛菊。', art: A.ART_VASE, w: 34, starter: true, tags: ['garden'] }),
  D({ id: 'candles', name: '三燭台', icon: '🕯️', kind: 'table', style: 'elegant', comfort: 1, beauty: 2, price: 120, desc: '晚餐時點起來，桌邊的人都變好看了。', art: A.ART_CANDLES, w: 46, glow: { dx: 0, dy: -40, r: 1.8 }, tags: ['night', 'romance'] }),
  D({ id: 'teaset', name: '茶具組', icon: '🍵', kind: 'table', style: 'cozy', comfort: 1, beauty: 1, price: 90, desc: '一個茶壺配一個杯子，隨時都能泡一壺。', art: A.ART_TEASET, w: 64, tags: ['cozy', 'eat'] }),
  D({ id: 'fruitbowl', name: '水果盤', icon: '🍎', kind: 'table', style: 'natural', comfort: 1, beauty: 1, price: 70, desc: '蘋果、橘子、香蕉和一串葡萄。', art: A.ART_FRUIT, w: 56, tags: ['eat'] }),
  D({ id: 'snowglobe', name: '雪花球', icon: '❄️', kind: 'table', style: 'cute', comfort: 0, beauty: 2, price: 90, desc: '搖一搖，小樹上就下起雪。', art: A.ART_SNOWGLOBE, w: 30, tags: ['dream'] }),
  D({ id: 'succulent', name: '多肉小盆', icon: '🌵', kind: 'table', style: 'natural', comfort: 0, beauty: 1, price: 50, desc: '胖胖的葉子，頭上開了一朵小粉花。', art: A.ART_SUCCULENT, w: 30, tags: ['garden'] }),
  D({ id: 'radio', name: '復古收音機', icon: '📻', kind: 'table', style: 'retro', comfort: 1, beauty: 1, price: 150, desc: '轉到一個只放老歌的頻道。', art: A.ART_RADIO, w: 54, act: 'deco_radio', tags: ['music'] }),
  D({ id: 'chess', name: '西洋棋盤', icon: '♟️', kind: 'table', style: 'elegant', comfort: 0, beauty: 1, price: 130, desc: '黑白兩色的棋子，一局可以下一整個下午。', art: A.ART_CHESS, w: 64, act: 'deco_chess', tags: ['games', 'learn'] }),
  D({ id: 'jigsaw', name: '千片拼圖', icon: '🧩', kind: 'table', style: 'cute', comfort: 0, beauty: 0, price: 80, desc: '星空和小鎮的拼圖，拼好要好幾天。', art: A.ART_JIGSAW, w: 70, act: 'deco_jigsaw', tags: ['games', 'play'] }),
];
export const DECO_BY = new Map(DECO.map((d) => [d.id, d]));

// ------------------------------------------------------------------ state

export interface DecoState {
  /** owned pieces (each owned once) */
  own: string[];
  /** what is in each slot */
  set: Partial<Record<SlotId, string>>;
  /** the day each piece was last put in place */
  at: Record<string, number>;
  /** the day the household last reacted to each piece (moving it around doesn't start the chatter again) */
  seen?: Record<string, number>;
}

export const STARTER: Partial<Record<SlotId, string>> = { w0: 'pic_landscape', t0: 'vase_daisy' };

/** The household's decoration (created with the starter pieces). */
export function decoOf(doc: LifeDoc): DecoState {
  if (!doc.deco) doc.deco = { own: DECO.filter((d) => d.starter).map((d) => d.id), set: { ...STARTER }, at: {} };
  const d = doc.deco;
  d.own ??= []; d.set ??= {}; d.at ??= {};
  return d;
}

export const owned = (doc: LifeDoc, id: string) => decoOf(doc).own.includes(id);
export const placedIn = (doc: LifeDoc, id: string): SlotId | null => (Object.entries(decoOf(doc).set).find(([, v]) => v === id)?.[0] as SlotId) ?? null;
export function placed(doc: LifeDoc): DecoDef[] {
  return Object.values(decoOf(doc).set).map((id) => DECO_BY.get(id!)).filter((d): d is DecoDef => !!d);
}

/** Put an owned piece into a slot of its kind (moving it if it was elsewhere). Returns what it replaced. */
export function place(doc: LifeDoc, slot: SlotId, id: string, day: number): { ok: boolean; replaced?: string; msg?: string } {
  const def = DECO_BY.get(id), st = decoOf(doc);
  if (!def) return { ok: false, msg: '不認得這件家具' };
  if (!st.own.includes(id)) return { ok: false, msg: `還沒有${def.name}` };
  if (kindOfSlot(slot) !== def.kind) return { ok: false, msg: `${def.name}不能放在${SLOT_ZH(slot)}` };
  const replaced = st.set[slot];
  for (const s of SLOTS) if (st.set[s] === id) delete st.set[s];
  st.set[slot] = id;
  st.at[id] = day;
  return { ok: true, replaced: replaced !== id ? replaced : undefined };
}

export function clear(doc: LifeDoc, slot: SlotId): string | undefined {
  const st = decoOf(doc), was = st.set[slot];
  delete st.set[slot];
  return was;
}

/** First empty slot that would take this piece (finishes: their one slot). */
export function freeSlot(doc: LifeDoc, id: string): SlotId | null {
  const def = DECO_BY.get(id);
  if (!def) return null;
  const st = decoOf(doc);
  const slots = slotsOf(def.kind);
  if (def.kind !== 'wall' && def.kind !== 'floor' && def.kind !== 'table') return slots[0];
  return slots.find((s) => !st.set[s]) ?? null;
}

/** The functional pieces in place (their actions exist only while they are). */
export function inUse(doc: LifeDoc): Set<string> {
  return new Set(placed(doc).filter((d) => d.act).map((d) => d.id));
}

// ------------------------------------------------------------------ the room's look

/** The house theme with the placed finishes laid over it. */
export function decoTheme(base: RoomTheme, set: Partial<Record<SlotId, string>> | null): RoomTheme {
  const t: RoomTheme = { ...base };
  for (const f of FINISHES) {
    const def = set?.[f] ? DECO_BY.get(set[f]!) : undefined;
    if (def?.theme) Object.assign(t, def.theme);
  }
  return t;
}

export interface RoomLook { wall: WallPattern; floor: FloorPattern; rug: RugPattern }
export function roomLook(set: Partial<Record<SlotId, string>> | null): RoomLook {
  const get = (f: Finish) => (set?.[f] ? DECO_BY.get(set[f]!) : undefined);
  return { wall: get('wallpaper')?.wall ?? 'dots', floor: get('flooring')?.floor ?? 'planks', rug: get('rug')?.rug ?? 'ring' };
}

// ------------------------------------------------------------------ how it feels

export interface HomeScore {
  comfort: number;
  beauty: number;
  /** 0–5 */
  comfortLv: number;
  beautyLv: number;
  /** the style most pieces share, and how many do */
  main: Style | null;
  mainN: number;
  n: number;
}

/** star thresholds: the starter room is one star; a full, matched room reaches five */
const LV = [3, 8, 14, 21, 29];
const lv = (v: number) => LV.filter((t) => v >= t).length;

export function homeScore(doc: LifeDoc): HomeScore {
  const ps = placed(doc);
  const by = new Map<Style, number>();
  let comfort = 0, beauty = 0;
  for (const d of ps) { comfort += d.comfort; beauty += d.beauty; by.set(d.style, (by.get(d.style) ?? 0) + 1); }
  let main: Style | null = null, mainN = 0;
  for (const [s, n] of by) if (n > mainN) { main = s; mainN = n; }
  // a room that holds together looks better than the sum of its pieces
  if (mainN >= 3) beauty += mainN >= 5 ? 4 : 2;
  return { comfort, beauty, comfortLv: lv(comfort), beautyLv: lv(beauty), main: mainN >= 2 ? main : null, mainN, n: ps.length };
}

/**
 * How much someone likes each style, −1…1, centred so everyone has
 * favourites and things they could do without.
 */
export function styleTaste(d: Dims, likes: Record<string, number> = {}): Record<Style, number> {
  const k = (t: string) => Math.log(likes[t] ?? 1);
  const raw: Record<Style, number> = {
    cozy: d.empathy * 0.6 + d.clingy * 0.5 + d.patient * 0.4 - d.adventurous * 0.3 + k('rest') + k('cozy'),
    natural: d.curious * 0.4 + d.adventurous * 0.4 + d.steady * 0.4 - d.meticulous * 0.2 + k('nature') + k('garden'),
    retro: d.patient * 0.5 + d.independent * 0.4 + d.meticulous * 0.3 - d.impulsive * 0.3 + k('solo') + k('perform') * 0.5,
    cute: d.humor * 0.5 + d.expressive * 0.5 + d.impulsive * 0.3 - d.steady * 0.2 + k('play') + k('eat') * 0.5,
    elegant: d.meticulous * 0.5 + d.romantic * 0.6 + d.confident * 0.3 - d.humor * 0.2 + k('stars') + k('gaze') * 0.5,
  };
  const mean = STYLES.reduce((s, x) => s + raw[x], 0) / STYLES.length;
  const out = {} as Record<Style, number>;
  for (const s of STYLES) out[s] = Math.max(-1, Math.min(1, (raw[s] - mean) * 2.2));
  return out;
}

/** How someone feels about one piece: their style taste plus whether it speaks to what they like. */
export function opinion(d: Dims, likes: Record<string, number>, def: DecoDef): number {
  let v = styleTaste(d, likes)[def.style];
  for (const t of def.tags ?? []) v += Math.log(likes[t] ?? 1) * 0.8;
  return Math.max(-1, Math.min(1.2, v));
}

/** A line about a piece someone just saw put in place. */
export function reaction(name: string, def: DecoDef, v: number, pick: number): { say: string; text: string; mood: 1 | 0 | -1 } {
  const n = def.name;
  if (v > 0.35) {
    const say = ['好喜歡！', '哇——', '這個好棒！', '是我的菜！'][Math.floor(pick * 4)];
    const text = [`${name}一看到新的${n}就眼睛發亮，在旁邊繞了好幾圈。`, `${name}說新的${n}「根本就是為我買的吧」。`, `${name}很喜歡新的${n}，一直找機會摸它。`][Math.floor(pick * 3)];
    return { say, text, mood: 1 };
  }
  if (v < -0.35) {
    const say = ['嗯……', '這個喔……', '好吧……', '（歪頭）'][Math.floor(pick * 4)];
    const text = [`${name}盯著新的${n}看了一會兒，什麼也沒說。`, `${name}小聲說${n}有點不像這個家的風格。`, `${name}對新的${n}還不太習慣。`][Math.floor(pick * 3)];
    return { say, text, mood: -1 };
  }
  return { say: ['喔～', '換新的了？', '不錯嘛'][Math.floor(pick * 3)], text: '', mood: 0 };
}

// ------------------------------------------------------------------ where things stand

/** viewBox [x, y, w, h] of an art string */
export function vbOf(svg: string): [number, number, number, number] {
  const m = /viewBox="([-\d.\s]+)"/.exec(svg);
  const v = m ? m[1].trim().split(/\s+/).map(Number) : [0, 0, 100, 100];
  return [v[0], v[1], v[2], v[3]];
}

export interface Placed {
  def: DecoDef;
  slot: SlotId;
  /** foot of the piece (bottom-centre of its art) */
  x: number;
  y: number;
  w: number;
  flip: boolean;
  /** depth (zIndex) */
  z: number;
  /** where someone stands to use it */
  use?: { x: number; y: number; face: 1 | -1; elev?: number };
}

/** Keep a standing point on the room floor (the trapezoid 200–800 at the back, 95–905 at the front), clear of its edges. */
function onFloor(x: number, y: number): { x: number; y: number } {
  const yy = Math.max(1160, Math.min(1712, y)), f = (yy - 1130) / 600;
  return { x: Math.round(Math.max(158, 200 - 105 * f + 22, Math.min(842, 800 + 105 * f - 22, x))), y: Math.round(yy) };
}

type LayoutLike = { furniture: [string, number, number, number, boolean?][]; deco: { wall: [number, number, number, number][]; floor: [number, number, number, boolean?, number?][] } };

/** Lay the placed pieces into a room layout (pure; the stage draws, the sim walks to `use`). */
export function arrange(layout: LayoutLike, set: Partial<Record<SlotId, string>>): Placed[] {
  const out: Placed[] = [];
  for (const slot of SLOTS) {
    const def = set[slot] ? DECO_BY.get(set[slot]!) : undefined;
    if (!def?.art) continue;
    const [, , vw, vh] = vbOf(def.art);
    if (def.kind === 'wall') {
      const hook = layout.deco.wall[slot === 'w0' ? 0 : 1];
      if (!hook) continue;
      const [cx, cy, mw, mh] = hook;
      const w = Math.min(def.w ?? vw, mw, (mh * vw) / vh), h = (w * vh) / vw;
      const p: Placed = { def, slot, x: cx, y: cy + h / 2, w, flip: false, z: cy + h / 2 };
      if (def.use) p.use = { x: cx, y: 1215, face: 1 };
      out.push(p);
    } else if (def.kind === 'floor') {
      const at = layout.deco.floor[+slot.slice(1)];
      if (!at) continue;
      const [x, y, mw, left, mh] = at;
      const w = Math.min(def.w ?? vw, mw, mh ? (mh * vw) / vh : Infinity), k = w / (def.w ?? vw), sgn = left ? -1 : 1;
      const p: Placed = { def, slot, x, y, w, flip: !!left, z: def.flat ? -100000 + y : y };
      if (def.use) p.use = { ...onFloor(x + def.use.dx * k * sgn, y + def.use.dy * k), face: ((def.use.face ?? 1) * sgn) as 1 | -1, ...(def.use.elev ? { elev: Math.round(def.use.elev * k) } : {}) };
      out.push(p);
    } else if (def.kind === 'table') {
      const t = layout.furniture.find((f) => f[0] === 'table');
      if (!t) continue;
      const [, tx, ty, tw] = t;
      const k = tw / 250;
      out.push({ def, slot, x: tx + tw * 0.04, y: ty - tw * 0.43 + 6, w: (def.w ?? vw) * k, flip: false, z: ty + 1 });
    }
  }
  return out;
}

/** Spot id of a usable piece. */
export const decoSpot = (id: string) => `deco.${id}`;

// ------------------------------------------------------------------ wishes

/** pieces a goal makes someone dream of */
const GOAL_WANTS: Record<string, string[]> = {
  musician: ['piano', 'record', 'radio'], stargazer: ['telescope', 'garland'], artisan: ['sewing', 'tapestry'], bookworm: ['armchair', 'desk'],
  scholar: ['globe', 'chess', 'oldmap'], athlete: ['yogamat'], player: ['toybox', 'dart', 'cattower', 'jigsaw'], dreamer: ['hammock', 'beanbag', 'snowglobe'],
  foodie: ['teacart', 'fruitbowl'], regular: ['teacart', 'teaset'], naturalist: ['aquarium', 'fig', 'hangplant'], angler: ['aquarium'],
  gardener: ['fig', 'hangplant', 'succulent'], chef: ['teaset', 'fruitbowl'], explorer: ['oldmap', 'globe'], neat: ['mirror'],
};

/** A piece someone would love the house to have (null: nothing comes to mind). */
export function wantFor(d: Dims, likes: Record<string, number>, goal: string | undefined, has: (id: string) => boolean, rand: () => number): string | null {
  const g = new Set(goal ? GOAL_WANTS[goal] ?? [] : []);
  const pool: [string, number][] = [];
  for (const x of DECO) {
    if (has(x.id) || x.starter || (x.kind !== 'floor' && x.kind !== 'wall' && x.kind !== 'table')) continue;
    const v = opinion(d, likes, x);
    if (v <= 0.15 && !g.has(x.id)) continue;
    pool.push([x.id, Math.exp(v * 1.5) * (g.has(x.id) ? 4 : 1) * (x.act ? 1.5 : 1)]);
  }
  if (!pool.length) return null;
  let r = rand() * pool.reduce((s, [, w]) => s + w, 0);
  for (const [id, w] of pool) if ((r -= w) <= 0) return id;
  return pool[pool.length - 1][0];
}
