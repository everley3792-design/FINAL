/**
 * Town layouts: which props stand where in each place, and the interaction
 * spots (smart objects) they offer. Pure data; scene.ts draws the props, the
 * sim and the brain read the spots (registered into SPOTS like the island's).
 */
import type { PropKind } from '../render/locart';
import type { LocId } from './locations';

const X = (v: number) => v * 1000;
const Y = (v: number) => v * 2180;

export interface PropAt {
  k: PropKind;
  x: number;
  y: number;
  /** world width before depth scaling */
  w: number;
  flip?: boolean;
  /** drawn flat on the ground (under characters) */
  flat?: boolean;
  /** obstacle half-size [rx, ry] at the base (world units) */
  block?: [number, number];
  /** sign text (gates) */
  label?: string;
  /** art raised this far above its depth point (world units before depth scaling) */
  lift?: number;
}

export interface TownSpot { id: string; name: string; use: { x: number; y: number; face: 1 | -1; elev?: number }[] }

/** where the library's wall of the islanders' works stands (the scene draws the lent works over it) */
export const SHOW_AT = { x: 1040, y: 1150, w: 220 } as const;

type U = { x: number; y: number; face: 1 | -1; elev?: number };
const u = (x: number, y: number, face: 1 | -1, elev?: number): U => (elev ? { x, y, face, elev } : { x, y, face });

const SHOP_Y = Y(0.62);
const front = (cx: number, dx = 0): U => u(cx + dx, SHOP_Y + 70, dx > 0 ? -1 : 1);

export const TOWN: Record<LocId, { props: PropAt[]; spots: TownSpot[] }> = {
  plaza: {
    props: [
      { k: 'fountain', x: X(0.5), y: Y(0.8), w: 520, block: [230, 50] },
      { k: 'board', x: X(-0.2), y: Y(0.66), w: 200, block: [70, 12] },
      { k: 'clocktree', x: X(1.2), y: Y(0.66), w: 380, block: [40, 14] },
      { k: 'pbench', x: X(-0.15), y: Y(0.96), w: 230 },
      { k: 'pigeons', x: X(0.05), y: Y(1.03), w: 140, flat: true },
      { k: 'stall', x: X(1.2), y: Y(0.93), w: 260, block: [100, 16] },
      { k: 'stage', x: X(0.3), y: Y(1.04), w: 300, flat: true },
      { k: 'hopscotch', x: X(0.85), y: Y(1.035), w: 280, flat: true },
      { k: 'lamp', x: X(0.15), y: Y(0.78), w: 50, block: [10, 6] },
      { k: 'lamp', x: X(0.9), y: Y(0.86), w: 50, block: [10, 6] },
      { k: 'planter', x: X(-0.35), y: Y(0.7), w: 130, block: [50, 10] },
      { k: 'planter', x: X(1.38), y: Y(0.72), w: 130, block: [50, 10] },
      // V5: life around the square, and hedges framing the front corners
      { k: 'spray', x: X(0.5), y: Y(0.8) + 1, w: 150, lift: 222 },
      { k: 'flowerbed', x: X(0.03), y: Y(0.885), w: 200, flat: true, block: [80, 14] },
      { k: 'flowerbed', x: X(1.3), y: Y(0.78), w: 190, flat: true, block: [76, 14] },
      { k: 'bikerack', x: X(0.68), y: Y(0.67), w: 200, block: [80, 8] },
      { k: 'icecart', x: X(-0.02), y: Y(0.74), w: 160, block: [56, 10] },
      { k: 'cat', x: X(1.33), y: Y(0.69), w: 70 },
      { k: 'bush', x: X(-0.43), y: Y(1.12), w: 320 },
      { k: 'bush', x: X(1.43), y: Y(1.125), w: 300, flip: true },
    ],
    spots: [
      { id: 'plaza.fountain', name: '噴水池', use: [u(X(0.5) - 290, Y(0.82), 1), u(X(0.5) + 290, Y(0.82), -1), u(X(0.5), Y(0.86), 1)] },
      { id: 'plaza.board', name: '布告欄', use: [u(X(-0.2), Y(0.69), 1)] },
      { id: 'plaza.tree', name: '大鐘樹', use: [u(X(1.12), Y(0.68), 1), u(X(1.28), Y(0.68), -1)] },
      { id: 'plaza.bench', name: '廣場長椅', use: [u(X(-0.2), Y(0.955), 1), u(X(-0.1), Y(0.955), -1)] },
      { id: 'plaza.stall', name: '花車', use: [u(X(1.2), Y(0.96), -1)] },
      { id: 'plaza.stage', name: '小舞台', use: [u(X(0.3), Y(1.03), 1, 14)] },
      { id: 'plaza.hopscotch', name: '跳格子', use: [u(X(0.78), Y(1.035), 1), u(X(0.92), Y(1.035), -1)] },
      { id: 'plaza.pigeons', name: '鴿子', use: [u(X(0.12), Y(1.02), -1)] },
    ],
  },
  street: {
    props: [
      { k: 'bakery', x: X(-0.3), y: SHOP_Y, w: 290 },
      { k: 'grocer', x: X(-0.02), y: SHOP_Y, w: 290 },
      { k: 'florist', x: X(0.26), y: SHOP_Y, w: 290 },
      { k: 'toyshop', x: X(0.52), y: SHOP_Y, w: 290 },
      { k: 'cafefront', x: X(0.78), y: SHOP_Y, w: 290 },
      { k: 'tailor', x: X(1.04), y: SHOP_Y, w: 290 },
      { k: 'libfront', x: X(1.3), y: SHOP_Y, w: 290 },
      { k: 'gacha', x: X(0.1), y: Y(0.9), w: 90, block: [30, 8] },
      { k: 'mailbox', x: X(0.6), y: Y(0.88), w: 70, block: [18, 6] },
      { k: 'pbench', x: X(0.95), y: Y(1.0), w: 230 },
      { k: 'lamp', x: X(0.35), y: Y(0.76), w: 50, block: [10, 6] },
      { k: 'lamp', x: X(1.2), y: Y(0.76), w: 50, block: [10, 6] },
      { k: 'planter', x: X(-0.3), y: Y(0.95), w: 130, block: [50, 10] },
      // V5: things outside the shops, a cat on the step, hedges in front
      { k: 'aframe', x: X(-0.17), y: SHOP_Y + 92, w: 70, block: [16, 6] },
      { k: 'crates', x: X(0.11), y: SHOP_Y + 84, w: 150, block: [52, 8] },
      { k: 'aframe', x: X(0.39), y: SHOP_Y + 92, w: 70, block: [16, 6] },
      { k: 'bikerack', x: X(0.66), y: SHOP_Y + 92, w: 190, block: [72, 8] },
      { k: 'cat', x: X(1.17), y: SHOP_Y + 46, w: 62 },
      { k: 'planter', x: X(0.47), y: Y(0.96), w: 120, block: [46, 10] },
      { k: 'bush', x: X(0.28), y: Y(1.065), w: 200, block: [72, 10] },
      { k: 'bush', x: X(0.72), y: Y(1.07), w: 190, flip: true, block: [68, 10] },
      { k: 'lamp', x: X(0.05), y: Y(1.0), w: 50, block: [10, 6] },
      { k: 'lamp', x: X(1.2), y: Y(1.0), w: 50, block: [10, 6] },
      { k: 'bush', x: X(-0.43), y: Y(1.12), w: 300 },
      { k: 'bush', x: X(1.43), y: Y(1.12), w: 300, flip: true },
    ],
    spots: [
      { id: 'street.bakery', name: '麵包店', use: [front(X(-0.3), -30), front(X(-0.3), 40)] },
      { id: 'street.grocer', name: '蔬果攤', use: [front(X(-0.02), -20), front(X(-0.02), 50)] },
      { id: 'street.florist', name: '花店', use: [front(X(0.26), -20)] },
      { id: 'street.toyshop', name: '玩具店櫥窗', use: [front(X(0.52), -40), front(X(0.52), 20)] },
      { id: 'street.gacha', name: '扭蛋機', use: [u(X(0.16), Y(0.905), -1)] },
      { id: 'street.mailbox', name: '郵筒', use: [u(X(0.65), Y(0.89), -1)] },
      { id: 'street.bench', name: '街角長椅', use: [u(X(0.9), Y(0.995), 1), u(X(1.0), Y(0.995), -1)] },
      { id: 'street.tailor', name: '裁縫店', use: [front(X(1.04), -20)] },
    ],
  },
  beach: {
    props: [
      { k: 'wave', x: X(0.2), y: Y(0.648), w: 420, flat: true },
      { k: 'wave', x: X(1.0), y: Y(0.65), w: 380, flat: true },
      { k: 'pier', x: X(1.15), y: Y(0.665), w: 420 },
      { k: 'rocks', x: X(-0.15), y: Y(0.78), w: 300, block: [120, 16] },
      { k: 'parasol', x: X(0.45), y: Y(0.9), w: 260 },
      { k: 'sandpile', x: X(0.8), y: Y(1.0), w: 200, block: [60, 10] },
      { k: 'shells', x: X(0.25), y: Y(0.69), w: 260, flat: true },
      { k: 'tower', x: X(1.25), y: Y(1.0), w: 170, block: [50, 10] },
      { k: 'driftwood', x: X(-0.05), y: Y(1.03), w: 260 },
      // V5: palms behind, a beached boat, a towel and a bucket, a crab about its business, dune grass in front
      { k: 'palm', x: X(-0.4), y: Y(0.7), w: 270, block: [24, 8] },
      { k: 'palm', x: X(1.42), y: Y(0.745), w: 240, flip: true, block: [22, 8] },
      { k: 'boat', x: X(-0.3), y: Y(0.965), w: 280, block: [110, 12] },
      { k: 'towel', x: X(0.63), y: Y(0.86), w: 220, flat: true },
      { k: 'bucket', x: X(0.58), y: Y(1.03), w: 84 },
      { k: 'crab', x: X(0.3), y: Y(0.765), w: 58 },
      { k: 'dunegrass', x: X(-0.4), y: Y(1.12), w: 220 },
      { k: 'dunegrass', x: X(0.22), y: Y(1.14), w: 160 },
      { k: 'dunegrass', x: X(1.4), y: Y(1.125), w: 230, flip: true },
    ],
    spots: [
      { id: 'beach.pier', name: '棧橋', use: [u(X(1.04), Y(0.69), 1), u(X(1.24), Y(0.695), -1)] },
      { id: 'beach.rocks', name: '潮池', use: [u(X(-0.08), Y(0.81), -1), u(X(-0.24), Y(0.81), 1)] },
      { id: 'beach.parasol', name: '大陽傘', use: [u(X(0.41), Y(0.905), 1), u(X(0.5), Y(0.905), -1)] },
      { id: 'beach.sandcastle', name: '沙堡', use: [u(X(0.7), Y(1.005), 1), u(X(0.9), Y(1.005), -1)] },
      { id: 'beach.shells', name: '貝殼灘', use: [u(X(0.18), Y(0.7), 1), u(X(0.32), Y(0.705), -1)] },
      { id: 'beach.shore', name: '浪花邊', use: [u(X(0.62), Y(0.665), 1), u(X(0.72), Y(0.665), -1)] },
      { id: 'beach.tower', name: '瞭望台', use: [u(X(1.17), Y(1.01), 1)] },
      { id: 'beach.driftwood', name: '漂流木', use: [u(X(-0.1), Y(1.025), 1), u(X(0.0), Y(1.025), -1)] },
    ],
  },
  forest: {
    props: [
      { k: 'stream', x: X(0.75), y: Y(0.755), w: 760, flat: true, block: [360, 22] },
      { k: 'bigtree', x: X(0.05), y: Y(0.7), w: 420, block: [50, 14] },
      { k: 'mushrooms', x: X(0.35), y: Y(0.97), w: 200, flat: true },
      { k: 'log', x: X(-0.2), y: Y(0.9), w: 300, block: [120, 14] },
      { k: 'berries', x: X(1.15), y: Y(0.82), w: 200, block: [70, 12] },
      { k: 'clearing', x: X(1.2), y: Y(1.03), w: 320, flat: true },
      { k: 'acorns', x: X(0.7), y: Y(1.045), w: 180, flat: true },
      { k: 'fern', x: X(-0.38), y: Y(0.74), w: 130 },
      { k: 'fern', x: X(0.55), y: Y(0.9), w: 110 },
      { k: 'fern', x: X(1.4), y: Y(0.68), w: 120 },
      // V5: pines behind, a stump, wildflowers, a rabbit, sunbeams through the leaves, bushes in front
      { k: 'pine', x: X(-0.42), y: Y(0.64), w: 240, block: [24, 8] },
      { k: 'pine', x: X(0.98), y: Y(0.625), w: 210, block: [22, 8] },
      { k: 'pine', x: X(1.3), y: Y(0.645), w: 250, block: [24, 8] },
      { k: 'stump', x: X(0.84), y: Y(0.955), w: 120, block: [40, 8] },
      { k: 'wildflowers', x: X(0.04), y: Y(1.0), w: 240, flat: true },
      { k: 'wildflowers', x: X(1.02), y: Y(0.715), w: 200, flat: true },
      { k: 'bunny', x: X(0.48), y: Y(0.685), w: 54 },
      { k: 'beam', x: X(0.22), y: Y(1.1), w: 260 },
      { k: 'beam', x: X(1.06), y: Y(1.1), w: 230 },
      { k: 'bush', x: X(-0.43), y: Y(1.12), w: 320 },
      { k: 'bush', x: X(1.43), y: Y(1.125), w: 300, flip: true },
    ],
    spots: [
      { id: 'forest.tree', name: '貓頭鷹大樹', use: [u(X(0.14), Y(0.72), -1), u(X(-0.05), Y(0.72), 1)] },
      { id: 'forest.stream', name: '小溪', use: [u(X(0.58), Y(0.77), 1), u(X(0.95), Y(0.77), -1)] },
      { id: 'forest.mushrooms', name: '蘑菇圈', use: [u(X(0.3), Y(0.975), 1), u(X(0.42), Y(0.975), -1)] },
      { id: 'forest.log', name: '倒木', use: [u(X(-0.26), Y(0.905), 1, 22), u(X(-0.14), Y(0.905), -1, 22)] },
      { id: 'forest.berries', name: '莓果叢', use: [u(X(1.05), Y(0.83), 1)] },
      { id: 'forest.clearing', name: '林間空地', use: [u(X(1.2), Y(1.03), 1)] },
      { id: 'forest.acorns', name: '橡實堆', use: [u(X(0.66), Y(1.04), 1)] },
      { id: 'forest.path', name: '森林小徑', use: [u(X(0.3), Y(0.88), 1), u(X(0.9), Y(0.89), -1)] },
    ],
  },
  cafe: {
    props: [
      { k: 'counter', x: 520, y: 1185, w: 420 },
      { k: 'pastry', x: 820, y: 1188, w: 200 },
      { k: 'windowseat', x: 1180, y: 1160, w: 280 },
      { k: 'ctable', x: 700, y: 1480, w: 220, block: [80, 22] },
      { k: 'ctable', x: 1050, y: 1600, w: 220, block: [80, 22] },
      { k: 'piano', x: 1330, y: 1440, w: 220, block: [90, 16] },
      { k: 'gameshelf', x: 330, y: 1430, w: 200, block: [80, 14] },
      { k: 'plantpot', x: 160, y: 1700, w: 90, block: [26, 8] },
      // V5: stools at the bar, steam off the machine, a menu board, a rug under the tables, a coat rack and a reading lamp
      { k: 'steam', x: 416, y: 1186, w: 46, lift: 176 },
      { k: 'stool', x: 368, y: 1236, w: 56 },
      { k: 'stool', x: 692, y: 1236, w: 56 },
      { k: 'menu', x: 975, y: 1300, w: 80, block: [22, 6] },
      { k: 'rug', x: 875, y: 1560, w: 560, flat: true },
      { k: 'coatrack', x: 1405, y: 1250, w: 74, block: [16, 6] },
      { k: 'armchair', x: 262, y: 1590, w: 140, block: [52, 12] },
      { k: 'flamp', x: 1450, y: 1660, w: 60, block: [12, 6] },
      { k: 'cat', x: 1010, y: 1705, w: 62 },
      { k: 'plantpot', x: 110, y: 2010, w: 170 },
      { k: 'plantpot', x: 1500, y: 2030, w: 160, flip: true },
    ],
    spots: [
      { id: 'cafe.counter', name: '吧台', use: [u(470, 1250, 1), u(600, 1250, -1)] },
      { id: 'cafe.pastry', name: '甜點櫃', use: [u(820, 1250, -1)] },
      { id: 'cafe.window', name: '窗邊座位', use: [u(1120, 1185, 1, 30), u(1240, 1185, -1, 30)] },
      { id: 'cafe.table', name: '咖啡桌', use: [u(595, 1495, 1), u(805, 1495, -1), u(945, 1615, 1), u(1155, 1615, -1)] },
      { id: 'cafe.piano', name: '舊鋼琴', use: [u(1330, 1500, -1)] },
      { id: 'cafe.games', name: '桌遊架', use: [u(430, 1450, -1)] },
    ],
  },
  library: {
    props: [
      { k: 'shelfwall', x: 440, y: 1140, w: 300 },
      { k: 'shelfwall', x: 780, y: 1140, w: 300 },
      { k: 'maps', x: 1350, y: 1170, w: 170 },
      { k: 'rtable', x: 800, y: 1480, w: 320, block: [130, 18] },
      { k: 'desk', x: 1180, y: 1360, w: 220, block: [90, 14] },
      { k: 'globe', x: 560, y: 1330, w: 100, block: [24, 8] },
      { k: 'kids', x: 1120, y: 1660, w: 280, flat: true },
      { k: 'checkout', x: 300, y: 1560, w: 260, block: [110, 18] },
      { k: 'nook', x: 1390, y: 1560, w: 200, block: [80, 14] },
      { k: 'showboard', x: SHOW_AT.x, y: SHOW_AT.y, w: SHOW_AT.w, block: [70, 10] },
      // V5: a rolling ladder, a reading corner with a lamp, stacks of books, a rug under the table
      { k: 'ladder', x: 605, y: 1158, w: 96 },
      { k: 'armchair', x: 250, y: 1360, w: 150, block: [56, 12] },
      { k: 'flamp', x: 168, y: 1300, w: 60, block: [12, 6] },
      { k: 'books', x: 965, y: 1310, w: 104 },
      { k: 'books', x: 1300, y: 1700, w: 90 },
      { k: 'rug', x: 800, y: 1525, w: 600, flat: true },
      { k: 'plantpot', x: 1450, y: 1232, w: 80, block: [22, 6] },
      { k: 'plantpot', x: 100, y: 2020, w: 170 },
      { k: 'books', x: 1480, y: 2000, w: 150 },
    ],
    spots: [
      { id: 'library.shelves', name: '書架', use: [u(440, 1200, 1), u(780, 1200, -1)] },
      { id: 'library.table', name: '閱讀桌', use: [u(680, 1495, 1), u(920, 1495, -1)] },
      { id: 'library.desk', name: '自習桌', use: [u(1120, 1395, 1)] },
      { id: 'library.globe', name: '地球儀', use: [u(625, 1345, -1)] },
      { id: 'library.kids', name: '繪本角', use: [u(1060, 1665, 1), u(1190, 1670, -1)] },
      { id: 'library.checkout', name: '借書櫃台', use: [u(430, 1575, -1)] },
      { id: 'library.maps', name: '舊地圖櫃', use: [u(1290, 1225, 1)] },
      { id: 'library.nook', name: '窗邊小窩', use: [u(1370, 1590, -1, 16)] },
      { id: 'library.show', name: '作品牆', use: [u(SHOW_AT.x - 40, SHOW_AT.y + 70, 1), u(SHOW_AT.x + 50, SHOW_AT.y + 75, -1)] },
    ],
  },
};
