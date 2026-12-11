/**
 * Jobs (P9): a character can take one part-time job in town. On working days
 * they head there during work hours on their own, work a shift, and are paid
 * once per day (receipt `job:<char>:<day>`, so a wage can never pay twice).
 */
import type { ActionDef, WorldView } from '../sim/actions';
import type { CharLife } from '../sim/life';
import type { SkillId } from './skills';
import type { LocId } from '../world/locations';

export interface JobDef {
  id: string;
  name: string;
  icon: string;
  place: LocId;
  /** work hours [start, end) */
  hours: [number, number];
  /** working weekdays (0 = Sunday) */
  days: number[];
  wage: number;
  skill: SkillId;
  /** where the shift happens (an existing spot of that place) */
  at: ActionDef['at'];
  body: ActionDef['body'];
  narr: string[];
  sfx: string[];
}

const WEEKDAYS = [1, 2, 3, 4, 5];
export const JOBS: JobDef[] = [
  { id: 'barista', name: '咖啡館店員', icon: '☕', place: 'cafe', hours: [8, 17], days: [2, 3, 4, 5, 6], wage: 90, skill: 'cook', at: 'cafe.counter', body: 'busy',
    narr: ['{a}在咖啡館櫃台後面忙著打奶泡，一杯接一杯。', '{a}替客人端上拿鐵，拉花是一隻貓。'], sfx: ['嘶——', '叮'] },
  { id: 'librarian', name: '圖書館員', icon: '📚', place: 'library', hours: [9, 17], days: WEEKDAYS, wage: 85, skill: 'know', at: 'library.checkout', body: 'busy',
    narr: ['{a}在借書櫃台蓋章，咚、咚、咚。', '{a}把還回來的書一本本放回書架。'], sfx: ['咚', '沙沙'] },
  { id: 'baker', name: '麵包店學徒', icon: '🥐', place: 'street', hours: [7, 13], days: [1, 2, 3, 4, 5, 6], wage: 70, skill: 'cook', at: 'street.bakery', body: 'busy',
    narr: ['{a}一大早就在麵包店揉麵團，臉上沾了麵粉。', '{a}把剛出爐的可頌排上架，整條街都香。'], sfx: ['啪', '叮——'] },
  { id: 'florist', name: '花店助手', icon: '💐', place: 'street', hours: [9, 15], days: [3, 4, 5, 6, 0], wage: 65, skill: 'garden', at: 'street.florist', body: 'busy',
    narr: ['{a}在花店幫忙綁花束，挑了好久的緞帶顏色。', '{a}替花店的盆栽一盆一盆澆水。'], sfx: ['沙沙', '嘩啦'] },
  { id: 'lifeguard', name: '救生員', icon: '🛟', place: 'beach', hours: [9, 17], days: [0, 3, 4, 5, 6], wage: 95, skill: 'fish', at: 'beach.tower', body: 'gaze',
    narr: ['{a}坐在救生塔上看著海面，非常認真。', '{a}吹了一聲哨子，提醒游太遠的人回來。'], sfx: ['嗶——', '嘩啦'] },
  { id: 'ranger', name: '森林巡守員', icon: '🌲', place: 'forest', hours: [8, 16], days: WEEKDAYS, wage: 80, skill: 'know', at: 'forest.path', body: 'busy',
    narr: ['{a}沿著步道巡了一圈，把倒下的樹枝移開。', '{a}在森林裡記錄今天看到的鳥。'], sfx: ['沙沙', '啾啾'] },
];
export const JOB = new Map(JOBS.map((j) => [j.id, j]));

export const onShift = (j: JobDef, w: WorldView) => w.dow !== undefined && j.days.includes(w.dow) && w.hour >= j.hours[0] && w.hour < j.hours[1] - 0.5;

/** One work action per job; only the character holding it, on shift, and only once a day. */
export function jobActions(): ActionDef[] {
  return JOBS.map((j) => ({
    id: 'job_' + j.id, label: `去當${j.name}`, at: j.at, body: j.body, secs: [26, 40], gain: { fun: 0.06, social: 0.12, curiosity: 0.05 }, tags: ['work', 'job'],
    when: (w) => onShift(j, w),
    req: (c: CharLife, w: WorldView) => c.job === j.id && c.workedDay !== w.day,
    emotes: ['💪', j.icon], narr: j.narr, sfx: j.sfx, importance: 0,
  }));
}
