/**
 * Autonomous action table. Pure data: what an action needs, where it happens,
 * what it restores, how it looks and how the journal narrates it. The brain
 * scores these; the sim executes them through generic actor commands.
 *
 * Narration placeholders: {a} = actor, {b} = partner, {p} = place.
 */
import type { Body, Face } from '../render/rig';
import { SPOT, type SpotId } from '../world/spots';
import type { Place } from '../world/space';
import { isOutdoor } from '../world/locations';
import { TOWN_ACTS } from './townacts';
import type { CharLife, Need } from './life';
import { jobActions } from '../econ/jobs';
import { DECO_ACTS } from './decoacts';

export interface WorldView {
  hour: number;
  weather: string;
  season: string;
  night: boolean;
  /** weekday 0 = Sunday (absent in old callers) */
  dow?: number;
  /** game day index */
  day?: number;
  /** today's festival and whether the evening gathering is on (P9) */
  fest?: string | null;
  gather?: boolean;
  /** V2: usable decoration standing in the house (piece ids) */
  deco?: ReadonlySet<string>;
  /** usable pieces put in place in the last two days (new things get tried) */
  decoNew?: ReadonlySet<string>;
}

export type Social = 'chat' | 'play' | 'care' | 'share' | 'makeup';

export interface ActionDef {
  id: string;
  label: string;
  /** spot id, 'wander' (random spot), 'here' (in place) or 'partner' */
  at: SpotId | 'wander' | 'here' | 'partner';
  body: Body;
  face?: Face;
  /** on-screen duration range (real seconds) for visible actions */
  secs: [number, number];
  /** total need change when completed */
  gain: Partial<Record<Need, number>>;
  /** tags: trait `likes`, growth counters, dims */
  tags: string[];
  /** action lasting until this game hour (sleep) */
  untilHour?: (wake: number) => number;
  social?: Social;
  when?: (w: WorldView) => boolean;
  emotes?: string[];
  narr: string[];
  sfx?: string[];
  /** memory importance when it becomes a memory */
  importance?: number;
  /** only offered while standing in this place (town 'wander' / 'partner' actions) */
  only?: Place;
  /** who may do it at all (jobs: only the one who holds it, once a day) */
  req?: (c: CharLife, w: WorldView) => boolean;
}

const dry = (w: WorldView) => w.weather !== 'rain' && w.weather !== 'storm' && w.weather !== 'snow';
const day = (w: WorldView) => w.hour >= 6 && w.hour < 19;

export const ACTIONS: ActionDef[] = [
  // ---- food
  { id: 'eat_home', label: '回家吃飯', at: 'table', body: 'eat', secs: [14, 22], gain: { hunger: 0.65, comfort: 0.1 }, tags: ['eat', 'home'],
    emotes: ['🍜', '😋'], narr: ['{a}回家煮了一碗熱呼呼的湯麵。', '{a}在家裡吃了頓飽飽的飯。', '屋子裡傳出鍋鏟的聲音，{a}在做飯。'], sfx: ['咕嘟咕嘟', '滋滋——', '呼嚕呼嚕'] },
  { id: 'picnic', label: '野餐', at: 'picnic', body: 'eat', secs: [16, 26], gain: { hunger: 0.45, fun: 0.15, comfort: 0.1 }, tags: ['eat', 'nature'], when: (w) => dry(w) && day(w),
    emotes: ['🍙', '🍎', '😋'], narr: ['{a}在野餐墊上吃著飯糰，吹著海風。', '{a}一個人野餐，看起來很滿足。'], sfx: ['咔滋咔滋', '啊姆'] },
  { id: 'forage', label: '摘果子', at: 'fruit', body: 'busy', secs: [8, 14], gain: { hunger: 0.25, curiosity: 0.12 }, tags: ['forage', 'nature'], when: (w) => w.season !== 'winter' && dry(w),
    emotes: ['🍐', '✨'], narr: ['{a}從果樹上摘了一顆熟透的果子。', '{a}踮起腳尖搆果子，搆了好久終於摘到。'], sfx: ['啪', '喀'] },
  // ---- rest
  { id: 'sleep_home', label: '回家睡覺', at: 'bed', body: 'sleep', secs: [60, 60], gain: { energy: 1, comfort: 0.2 }, tags: ['rest', 'home'],
    untilHour: (wake) => wake, narr: ['{a}回家睡覺了，晚安。', '{a}打著哈欠鑽進被窩。'], sfx: ['呼——', '咕……'] },
  { id: 'nap', only: 'out', label: '打個盹', at: 'wander', body: 'sleep', secs: [25, 45], gain: { energy: 0.35, comfort: 0.1 }, tags: ['rest'], when: (w) => dry(w) && !w.night,
    narr: ['{a}在草地上睡著了，肚子一起一伏。', '{a}找了個曬得到太陽的地方打盹。'], sfx: ['呼嚕', 'zzZ'] },
  { id: 'bench', label: '坐長椅', at: 'bench', body: 'sit', secs: [14, 26], gain: { comfort: 0.4, energy: 0.12 }, tags: ['rest'],
    emotes: ['🍃', '☁️'], narr: ['{a}坐在長椅上晃著腳。', '{a}在長椅上休息，什麼也不想。'] },
  { id: 'read', label: '看書', at: 'bench', body: 'gaze', secs: [18, 30], gain: { curiosity: 0.3, fun: 0.15, solitude: 0.1 }, tags: ['solo', 'work'], when: (w) => !w.night,
    emotes: ['📖', '💭'], narr: ['{a}在長椅上看書，翻頁的聲音沙沙的。', '{a}讀到一段很喜歡的句子，嘴角揚了起來。'], sfx: ['沙沙'] },
  // ---- hygiene / home
  { id: 'bath', label: '洗澡', at: 'tub', body: 'sit', face: 'happy', secs: [12, 18], gain: { hygiene: 0.85, comfort: 0.15 }, tags: ['tidy', 'home'],
    emotes: ['🫧', '🎵'], narr: ['{a}洗了個香香的泡泡澡。', '屋裡傳出哼歌聲，{a}在洗澡。'], sfx: ['嘩啦嘩啦', '啪嗒啪嗒'] },
  { id: 'tidy', label: '整理家裡', at: 'shelf', body: 'busy', secs: [14, 20], gain: { comfort: 0.25, fun: -0.05 }, tags: ['tidy', 'home', 'work'],
    emotes: ['🧹', '✨'], narr: ['{a}把家裡整理得一塵不染。', '{a}一邊碎碎念一邊打掃。'], sfx: ['刷刷', '叩叩'] },
  { id: 'cook', label: '做點心', at: 'kitchen', body: 'busy', secs: [14, 22], gain: { fun: 0.2, hunger: 0.2, comfort: 0.1 }, tags: ['home', 'work', 'eat'], when: (w) => w.hour >= 7 && w.hour < 21,
    emotes: ['🍪', '🫖', '✨'], narr: ['{a}在廚房烤了一盤小餅乾，整間屋子都是香味。', '{a}煮了一壺茶，靠在流理台邊等水滾。'], sfx: ['嗶嗶', '咕嘟咕嘟'] },
  { id: 'craft', label: '做手作', at: 'table', body: 'busy', secs: [18, 28], gain: { fun: 0.3, curiosity: 0.15, comfort: 0.05 }, tags: ['craft', 'home', 'solo', 'create'],
    emotes: ['🧵', '✂️', '✨'], narr: ['{a}在桌上攤開材料，專心地做著什麼。'], sfx: ['喀嚓', '沙沙'] },
  { id: 'home_rest', label: '在家耍廢', at: 'table', body: 'sit', secs: [14, 24], gain: { comfort: 0.3, solitude: 0.2, energy: 0.08 }, tags: ['rest', 'home', 'solo'],
    emotes: ['☕', '💭'], narr: ['{a}窩在桌邊喝茶，聽著外面的聲音。', '{a}在家裡什麼也不做，很幸福。'] },
  // ---- nature / play
  { id: 'campfire', label: '烤火', at: 'campfire', body: 'sit', secs: [16, 28], gain: { comfort: 0.35, fun: 0.1, energy: 0.05 }, tags: ['rest', 'gaze'], when: (w) => dry(w) && (w.hour >= 17 || w.hour < 6 || w.season === 'winter'),
    emotes: ['🔥', '✨', '🍠'], narr: ['{a}坐在營火邊烤手，火光一閃一閃的。', '{a}在營火旁烤了一顆地瓜。'], sfx: ['劈啪', '嗶剝'] },
  { id: 'well', label: '打井水', at: 'well', body: 'busy', secs: [8, 12], gain: { hygiene: 0.25, curiosity: 0.1, comfort: 0.05 }, tags: ['tidy', 'nature'], when: (w) => w.weather !== 'storm',
    emotes: ['💧', '🪣'], narr: ['{a}從井裡打了一桶清涼的水，洗了把臉。', '{a}探頭看井底，對著井喊了一聲，聽回音。'], sfx: ['嘩啦', '咚——'] },
  { id: 'garden', label: '照顧花圃', at: 'flowerbed', body: 'busy', secs: [14, 24], gain: { fun: 0.25, curiosity: 0.1, hygiene: -0.1, solitude: 0.1 }, tags: ['garden', 'nature', 'work'], when: (w) => !w.night && w.weather !== 'storm',
    emotes: ['🌱', '🌷', '💧'], narr: ['{a}幫花圃澆了水，花好像抬起了頭。', '{a}蹲在花圃邊拔雜草。', '{a}對著花小聲說話。'], sfx: ['沙沙', '嘩——'] },
  { id: 'bugs', label: '看蟲蟲', at: 'flowerbed', body: 'busy', secs: [12, 20], gain: { curiosity: 0.32, fun: 0.12, solitude: 0.08 }, tags: ['nature', 'animals', 'collect'],
    when: (w) => w.season !== 'winter' && w.weather !== 'storm' && w.weather !== 'snow' && (!w.night || w.season === 'autumn'),
    emotes: ['🐞', '🦋', '🔍'], narr: ['{a}趴在花圃邊，看一隻瓢蟲從葉子這頭爬到那頭。', '{a}屏住呼吸，等蝴蝶停在指尖上——差一點點。', '{a}在小本子上畫了一隻蟲，畫完就放牠走了。'], sfx: ['窸窣', '嗡——'] },
  { id: 'sketch', label: '寫生', at: 'picnic', body: 'busy', secs: [16, 26], gain: { fun: 0.2, curiosity: 0.18, solitude: 0.12 }, tags: ['art', 'create', 'nature', 'solo'],
    // good light only: mid-morning to late afternoon, dry
    when: (w) => dry(w) && w.hour >= 9 && w.hour < 17,
    emotes: ['✏️', '🎨', '🖍️'], narr: ['{a}抱著素描本坐在草地上，畫遠處的海和雲。', '{a}拿蠟筆把花圃整片塗滿，顏色比真的還鮮豔。', '{a}對著一棵樹畫了又擦，擦了又畫。'], sfx: ['沙沙', '唰唰'] },
  { id: 'pond', label: '池塘玩水', at: 'pond', body: 'busy', secs: [10, 18], gain: { fun: 0.4, hygiene: -0.15 }, tags: ['play', 'nature'], when: (w) => dry(w) && day(w) && w.season !== 'winter',
    emotes: ['💦', '🐟', '😆'], narr: ['{a}在池塘邊潑水，弄得全身濕答答。', '{a}看到小魚游過，伸手想抓。'], sfx: ['噗通', '啪嗒啪嗒'] },
  { id: 'watch_pond', label: '看魚', at: 'pond', body: 'sit', secs: [14, 24], gain: { comfort: 0.2, fun: 0.15, solitude: 0.15 }, tags: ['gaze', 'solo', 'nature'],
    emotes: ['🐟', '…'], narr: ['{a}坐在池塘邊看魚看到出神。'] },
  { id: 'seaview', label: '看海', at: 'lookout', body: 'gaze', secs: [14, 24], gain: { comfort: 0.2, curiosity: 0.15, solitude: 0.15 }, tags: ['gaze', 'solo'], when: (w) => !w.night,
    emotes: ['🌊', '⛵'], narr: ['{a}用望遠鏡看著遠方的船。', '{a}望著海平線發呆。'] },
  { id: 'stargaze', label: '看星星', at: 'lookout', body: 'gaze', secs: [20, 34], gain: { fun: 0.3, curiosity: 0.2, solitude: 0.2 }, tags: ['stars', 'gaze', 'night', 'solo'],
    when: (w) => w.night && (w.weather === 'clear' || w.weather === 'wind'), emotes: ['⭐', '🌙', '✨'],
    narr: ['{a}在望遠鏡前數星星，數到一半忘了數到哪。', '{a}看到一顆流星，趕快許了願。'], importance: 0.3 },
  { id: 'explore', only: 'out', label: '到處探險', at: 'wander', body: 'busy', secs: [6, 10], gain: { curiosity: 0.4, fun: 0.1, energy: -0.05 }, tags: ['explore', 'nature'],
    emotes: ['❓', '👀', '🐞'], narr: ['{a}在島上的角落發現了一顆亮晶晶的石頭。', '{a}追著一隻蝴蝶跑了半個島。', '{a}趴在地上觀察螞蟻搬家。'] },
  { id: 'rain_play', only: 'out', label: '踩水窪', at: 'wander', body: 'hop', secs: [6, 9], gain: { fun: 0.45, hygiene: -0.2 }, tags: ['rain', 'play'], when: (w) => w.weather === 'rain',
    emotes: ['☔', '💦'], narr: ['{a}在雨裡踩水窪，一點都不想躲雨。'], sfx: ['啪嗒！', '噗啾'] },
  { id: 'snow_play', only: 'out', label: '玩雪', at: 'wander', body: 'busy', secs: [10, 16], gain: { fun: 0.4, comfort: -0.1 }, tags: ['play'], when: (w) => w.weather === 'snow',
    emotes: ['⛄', '❄️'], narr: ['{a}堆了一個歪歪的小雪人。'], sfx: ['沙沙'] },
  { id: 'stretch', label: '做伸展', at: 'here', body: 'hop', secs: [4, 6], gain: { comfort: 0.15, energy: 0.05 }, tags: ['exercise'], when: (w) => w.hour >= 5 && w.hour < 11,
    emotes: ['💪', '☀️'], narr: ['{a}在晨光裡做伸展操。'] },
  { id: 'daydream', label: '發呆', at: 'here', body: 'gaze', secs: [8, 16], gain: { solitude: 0.25, fun: 0.08, curiosity: 0.05 }, tags: ['gaze', 'solo'],
    emotes: ['💭', '☁️', '🌈'], narr: ['{a}抬頭看雲，覺得那朵雲很像鯛魚燒。', '{a}發呆了好久，不知道在想什麼。'] },
  { id: 'hum', label: '哼歌', at: 'here', body: 'wave', secs: [3, 5], gain: { fun: 0.15 }, tags: ['perform'],
    emotes: ['🎵', '🎶'], narr: ['{a}一邊走一邊哼著自己編的歌。'] },
  // ---- social (partner)
  // ---- festivals (P9): the evening gathering at the plaza
  { id: 'fest_gather', label: '去廣場過節', at: 'plaza.fountain', body: 'idle', face: 'happy', secs: [40, 60], gain: { social: 0.35, fun: 0.35, curiosity: 0.1 }, tags: ['festival', 'social', 'together'],
    when: (w) => !!w.gather, emotes: ['🎉', '🏮', '✨', '🎶'], importance: 0.3,
    narr: ['{a}到廣場和大家一起過節，到處都是燈和笑聲。', '{a}在廣場的燈下逛來逛去，什麼都想看看。'], sfx: ['咚咚鏘', '哇——'] },
  { id: 'chat', label: '聊天', at: 'partner', body: 'idle', secs: [9, 15], gain: { social: 0.45, fun: 0.1 }, tags: ['social'], social: 'chat',
    emotes: ['💬', '😄', '❓', '🍰', '🌸', '😂'],
    narr: ['{a}和{b}聊了好久，從早餐聊到星座。', '{a}跟{b}分享了今天發現的事。', '{a}和{b}聊到一半一起笑了出來。'], sfx: ['嘰嘰喳喳'] },
  { id: 'play_tag', label: '玩鬼抓人', at: 'partner', body: 'hop', secs: [7, 11], gain: { fun: 0.45, social: 0.3, energy: -0.08 }, tags: ['play', 'social', 'together'], social: 'play', when: (w) => dry(w) && !w.night,
    emotes: ['😆', '💨'], narr: ['{a}和{b}在草地上玩鬼抓人，笑聲傳遍全島。'], sfx: ['噠噠噠'] },
  { id: 'care', label: '關心', at: 'partner', body: 'pet', secs: [7, 10], gain: { social: 0.3 }, tags: ['care', 'social'], social: 'care',
    emotes: ['🩹', '🍵', '💗'], narr: ['{a}去看了{b}，還帶了一杯熱茶。', '{a}輕輕拍了拍{b}的背說「沒事的」。'], importance: 0.5 },
  { id: 'share', label: '分享點心', at: 'partner', body: 'eat', secs: [8, 12], gain: { hunger: 0.2, social: 0.3 }, tags: ['share', 'social', 'eat'], social: 'share',
    emotes: ['🍪', '🍡'], narr: ['{a}把最後一塊餅乾分給了{b}。'], importance: 0.3 },
  { id: 'makeup', label: '和好', at: 'partner', body: 'idle', secs: [8, 12], gain: { social: 0.3, comfort: 0.2 }, tags: ['care', 'social'], social: 'makeup',
    emotes: ['🙏', '🤝', '💦'], narr: ['{a}鼓起勇氣去跟{b}道歉，兩個人和好了。'], importance: 0.7 },
];

ACTIONS.push(...TOWN_ACTS, ...jobActions(), ...DECO_ACTS);

export const ACTION = new Map(ACTIONS.map((a) => [a.id, a]));

/** Where an action happens: its spot's place; 'wander' is outdoors; here/partner = wherever they are. */
export function placeOf(a: ActionDef): Place | null {
  if (a.at === 'wander') return 'out';
  if (a.at === 'here' || a.at === 'partner') return null;
  return SPOT.get(a.at)?.place ?? 'out';
}
export const indoor = (a: ActionDef) => { const p = placeOf(a); return !!p && !isOutdoor(p); };

/** Fill narration placeholders. */
export function narrate(tpl: string, a: string, b = '', p = '') {
  return tpl.split('{a}').join(a).split('{b}').join(b).split('{p}').join(p);
}
