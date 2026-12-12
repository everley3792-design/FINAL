/**
 * Interior layouts, one per house kind (pure data).
 *
 * All rooms share the same perspective floor (back edge y 1130, x 200–800;
 * front edge y 1730, x 95–905) so walking, depth and the camera stay the
 * same; what changes is the back wall (door, windows, kitchen, stairs, dome
 * ceiling) and where the furniture and its use-spots are.
 *
 * Movement has no pathfinding (actors slide along obstacles), so every
 * layout keeps the door → middle → front routes free and only gives small
 * props an obstacle.
 */
import type { HouseKind } from './houses';
import type { Obstacle } from './space';
import type { SpotId } from './spots';

export type Furn = 'bed' | 'table' | 'tub' | 'barrel' | 'shelf' | 'lamp' | 'plant' | 'cushion';

export interface RoomWall {
  /** left x of the door in the back wall (92 wide) */
  door: number;
  windows: { x: number; round?: boolean }[];
  /** left x of the kitchen block (176 wide); a hearth instead of a counter */
  kitchen: { x: number; hearth?: boolean };
  stairs?: boolean;
  dome?: boolean;
  /** rug centre x, y and half-width */
  rug: [number, number, number];
}

export interface RoomLayout {
  wall: RoomWall;
  /** [kind, x, y (ground), width, flip?] */
  furniture: [Furn, number, number, number, boolean?][];
  obstacles: Omit<Obstacle, 'place'>[];
  /** `elev`: how far above the floor a user rests (on the mattress, on a cushion) */
  spots: Partial<Record<SpotId, { x: number; y: number; face: 1 | -1; elev?: number }[]>>;
  /**
   * V2 decoration slots. wall: hooks on the back wall [centre x, centre y,
   * max width, max height]; floor: places that never block a route [x, foot
   * y, max width, faces left (right-hand side of the room), max height (front
   * places keep low so they don't hide the room)].
   */
  deco: { wall: [number, number, number, number][]; floor: [number, number, number, boolean?, number?][] };
}

type U = { x: number; y: number; face: 1 | -1; elev?: number };
const u = (x: number, y: number, face: 1 | -1, elev?: number): U => (elev ? { x, y, face, elev } : { x, y, face });

export const ROOMS: Record<HouseKind, RoomLayout> = {
  // the original cottage: bed against the back wall, bath front-right
  cottage: {
    wall: { door: 222, windows: [{ x: 505 }], kitchen: { x: 630 }, rug: [505, 1460, 250] },
    furniture: [
      ['bed', 470, 1205, 370], ['table', 505, 1440, 250], ['tub', 770, 1600, 290], ['shelf', 165, 1425, 120],
      ['lamp', 140, 1690, 80], ['plant', 860, 1330, 90], ['cushion', 690, 1362, 190], ['cushion', 400, 1668, 160],
    ],
    obstacles: [{ x: 505, y: 1430, rx: 95, ry: 26 }, { x: 165, y: 1418, rx: 52, ry: 14 }, { x: 860, y: 1324, rx: 34, ry: 12 }, { x: 140, y: 1686, rx: 22, ry: 8 }],
    spots: {
      idoor: [u(262, 1185, 1)],
      bed: [u(381, 1220, -1, 62), u(559, 1224, -1, 62), u(690, 1352, -1, 10), u(400, 1668, 1, 9)],
      table: [u(405, 1450, 1), u(600, 1450, -1)],
      kitchen: [u(700, 1195, 1)],
      tub: [u(770, 1612, -1)],
      shelf: [u(230, 1430, -1)],
    },
    deco: { wall: [[706, 697, 124, 104], [268, 795, 96, 112]], floor: [[808, 1292, 170, true], [178, 1580, 130], [556, 1680, 170, false, 140]] },
  },
  // bright and roomy: kitchen back-left under a porthole, door back-right, bed in the middle
  seaside: {
    wall: { door: 690, windows: [{ x: 505 }, { x: 290, round: true }], kitchen: { x: 200 }, rug: [520, 1490, 230] },
    furniture: [
      ['bed', 600, 1330, 330], ['table', 300, 1480, 230], ['tub', 760, 1640, 270], ['shelf', 165, 1600, 110],
      ['lamp', 175, 1380, 76], ['plant', 840, 1400, 86], ['cushion', 560, 1650, 160], ['cushion', 380, 1695, 150],
    ],
    obstacles: [{ x: 300, y: 1470, rx: 88, ry: 24 }, { x: 165, y: 1593, rx: 46, ry: 13 }, { x: 175, y: 1376, rx: 22, ry: 8 }, { x: 840, y: 1394, rx: 32, ry: 11 }],
    spots: {
      idoor: [u(736, 1185, -1)],
      bed: [u(521, 1345, -1, 56), u(679, 1349, -1, 56), u(560, 1650, 1, 9), u(380, 1695, 1, 9)],
      table: [u(200, 1490, 1), u(400, 1490, -1)],
      kitchen: [u(290, 1195, 1)],
      tub: [u(760, 1652, -1)],
      shelf: [u(232, 1605, -1)],
    },
    deco: { wall: [[736, 795, 96, 112], [505, 576, 150, 66]], floor: [[806, 1252, 170, true], [170, 1672, 130], [222, 1262, 120]] },
  },
  // round moss house: arched ceiling, two round windows, stone hearth, wooden bath barrel
  dome: {
    wall: { door: 455, windows: [{ x: 300, round: true }, { x: 710, round: true }], kitchen: { x: 624, hearth: true }, dome: true, rug: [450, 1480, 220] },
    furniture: [
      ['bed', 300, 1205, 280], ['table', 430, 1460, 220], ['barrel', 760, 1620, 210], ['shelf', 172, 1560, 100],
      ['lamp', 830, 1400, 76], ['plant', 185, 1330, 86], ['cushion', 610, 1662, 160], ['cushion', 340, 1318, 140],
    ],
    obstacles: [{ x: 430, y: 1450, rx: 80, ry: 23 }, { x: 172, y: 1554, rx: 42, ry: 12 }, { x: 830, y: 1396, rx: 22, ry: 8 }, { x: 185, y: 1324, rx: 32, ry: 11 }],
    spots: {
      idoor: [u(501, 1185, 1)],
      bed: [u(233, 1220, -1, 48), u(367, 1223, -1, 48), u(610, 1662, 1, 9), u(340, 1318, 1, 8)],
      table: [u(342, 1470, 1), u(520, 1470, -1)],
      kitchen: [u(712, 1195, 1)],
      tub: [u(760, 1632, -1)],
      shelf: [u(234, 1565, -1)],
    },
    deco: { wall: [[501, 808, 96, 116], [592, 772, 78, 110]], floor: [[792, 1300, 160, true], [206, 1672, 130], [652, 1484, 130, true]] },
  },
  // terraced two-storey: stairs climb the back-right wall, kitchen under the window
  terrace: {
    wall: { door: 222, windows: [{ x: 498 }], kitchen: { x: 410 }, stairs: true, rug: [520, 1500, 240] },
    furniture: [
      ['bed', 330, 1340, 330], ['table', 650, 1450, 240], ['tub', 230, 1650, 260], ['shelf', 850, 1640, 110],
      ['lamp', 815, 1330, 76], ['plant', 168, 1480, 86], ['cushion', 480, 1645, 160], ['cushion', 640, 1695, 150],
    ],
    obstacles: [{ x: 650, y: 1440, rx: 90, ry: 25 }, { x: 850, y: 1633, rx: 46, ry: 13 }, { x: 815, y: 1326, rx: 22, ry: 8 }, { x: 168, y: 1474, rx: 32, ry: 11 }],
    spots: {
      idoor: [u(262, 1185, 1)],
      bed: [u(251, 1355, -1, 56), u(409, 1359, -1, 56), u(480, 1645, 1, 9), u(640, 1695, 1, 9)],
      table: [u(555, 1460, 1), u(745, 1460, -1)],
      kitchen: [u(498, 1195, 1)],
      tub: [u(230, 1662, -1)],
      shelf: [u(782, 1645, 1)],
    },
    deco: { wall: [[268, 795, 96, 112], [676, 742, 80, 120]], floor: [[716, 1238, 160, true], [560, 1680, 170, false, 140], [872, 1418, 120, true]] },
  },
};

export const roomOf = (kind: HouseKind | undefined): RoomLayout => ROOMS[kind ?? 'cottage'] ?? ROOMS.cottage;
