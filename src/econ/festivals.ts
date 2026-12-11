/**
 * Festivals (P9): six days in the island's year. Each one dresses the plaza,
 * sells its own goods, has its own quest and gathers everyone in the evening.
 * Dates follow the in-game calendar, so moving the game clock to a festival
 * day really starts it.
 */
export interface FestDef {
  id: string;
  name: string;
  icon: string;
  /** [month 1-12, day] */
  days: [number, number][];
  desc: string;
  /** evening gathering hours at the plaza */
  gather: [number, number];
  /** night sky fireworks */
  fireworks?: boolean;
  /** bunting / lantern colours for the plaza */
  colors: number[];
}

export const FESTS: FestDef[] = [
  { id: 'newyear', name: '新年', icon: '🎍', days: [[12, 31], [1, 1]], desc: '大家在廣場倒數，提著小燈籠等第一道曙光。', gather: [20, 24], fireworks: true, colors: [0xd94f45, 0xf2c14e, 0xfff3d6] },
  { id: 'spring', name: '花見祭', icon: '🌸', days: [[3, 28], [3, 29]], desc: '廣場掛滿粉紅色的燈，花店整天都在送花冠。', gather: [17, 21], colors: [0xf4a6c0, 0xfbe3ec, 0x9cc995] },
  { id: 'summer', name: '夏日祭', icon: '🎆', days: [[7, 20]], desc: '海邊有攤販，晚上的煙火從廣場看得最清楚。', gather: [19, 23], fireworks: true, colors: [0x4f8fd9, 0xf2c14e, 0xe8584d] },
  { id: 'moon', name: '中秋', icon: '🌕', days: [[9, 25]], desc: '一起賞月、分月餅，聽老人家講月亮上的故事。', gather: [19, 23], colors: [0xf2c14e, 0xfff0c2, 0xd98a3a] },
  { id: 'harvest', name: '萬聖夜', icon: '🎃', days: [[10, 31]], desc: '南瓜燈一路排到廣場，大家扮成奇怪的東西。', gather: [18, 22], colors: [0xe88a2e, 0x5b3f78, 0x2e2a33] },
  { id: 'winter', name: '冬日燈節', icon: '✨', days: [[12, 24], [12, 25]], desc: '廣場中間立起一棵亮晶晶的樹，薑餅人一盒一盒地賣。', gather: [18, 23], colors: [0xd94f45, 0x3f8f5e, 0xf7e7b4] },
];
export const FEST = new Map(FESTS.map((f) => [f.id, f]));

/** The festival happening on this date (or null). */
export function festivalOn(d: Date): FestDef | null {
  const m = d.getMonth() + 1, day = d.getDate();
  return FESTS.find((f) => f.days.some(([fm, fd]) => fm === m && fd === day)) ?? null;
}

/** Which year a festival instance belongs to (new year's eve counts with the next day). */
export function festYear(f: FestDef, d: Date) {
  return f.id === 'newyear' && d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear();
}

/** The next festival and how many days away it is (0 = today). */
export function nextFestival(d: Date): { fest: FestDef; days: number } {
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  for (let i = 0; i < 370; i++) {
    const x = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const f = festivalOn(x);
    if (f) return { fest: f, days: i };
  }
  return { fest: FESTS[0], days: 0 };
}

export const gathering = (f: FestDef | null, hour: number) => !!f && hour >= f.gather[0] && hour < f.gather[1];
