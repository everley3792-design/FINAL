/**
 * 節慶事件 (P9) — moments that only happen on a festival day, mostly in the
 * plaza where everyone gathers in the evening. Each festival has its own
 * customs; none of them is a renamed copy of another.
 */
import type { Emotion } from '../sim/life';
import type { EventDef, EventEffect, EventWhen } from './schema';

const F = (fest: string, id: string, text: string, sfx: string, note: string, when: EventWhen = {}, effect?: EventEffect, o: Partial<EventDef> = {}): EventDef =>
  ({ id: `f:${fest}-${id}`, category: 'special', cast: /\{b\}/.test(text) ? 2 : 1, weight: 3, cooldown: 20, text, sfx, note, when: { fest: [fest], ...when }, effect, star: true, ...o });
const m = (id: string, text: string, emo: Emotion, v: number, hours = 8) => ({ moodlet: { id, text, emo, v, hours } });
const PLAZA = ['plaza'];

export const FEST_EVENTS: EventDef[] = [
  // ---- 新年
  F('newyear', 'countdown', '廣場上大家一起倒數，{a}喊到「一！」的時候聲音都破了。', '三、二、一——！', '喊完自己先笑出來', { place: PLAZA, hours: [20, 24] }, m('countdown', '和大家一起倒數了', 'excited', 0.2)),
  F('newyear', 'first_sun', '{a}早早起床去看新年的第一道陽光，許了一個不告訴別人的願望。', '呼——', '雙手合十了很久', { hours: [5, 9] }, { needs: { comfort: 0.1 }, memory: { text: '看了新年的第一道陽光，許了一個願', importance: 0.5, emo: 'inspired' } }),
  F('newyear', 'resolution', '{a}和{b}交換了新年新希望，結果兩個人寫的都是「多吃點好吃的」。', '噗哧', '互看一眼笑了好久', { aff: 0 }, { aff: 0.05, fam: 0.04, memory: { text: '和{b}交換了新年新希望', importance: 0.4, emo: 'happy', both: true } }),
  // ---- 花見祭
  F('spring', 'petals', '風一吹，粉紅色的花瓣落了{a}滿頭滿身。', '沙沙——', '捨不得拍掉', { place: ['plaza', 'out', 'forest'] }, m('petals', '被花瓣雨淋了一身', 'happy', 0.15)),
  F('spring', 'picnic', '{a}在花樹下鋪了野餐墊，一邊吃糰子一邊看花。', '啊姆', '糰子吃到第三串', { hours: [10, 17] }, { needs: { hunger: 0.2, fun: 0.1 } }),
  F('spring', 'crown', '{a}替{b}戴上花冠，退後一步看了看，滿意地點頭。', '輕輕', '{b}不敢亂動，怕花冠掉下來', { aff: 0.1, place: PLAZA }, { aff: 0.06, memory: { text: '花見祭那天，{a}替我戴上了花冠', importance: 0.45, emo: 'happy', both: true } }),
  // ---- 夏日祭
  F('summer', 'goldfish', '{a}在海邊的攤位撈金魚，紙網破了三張才撈到一隻。', '嘩啦——啪', '把金魚放回去了，說「牠應該想跟朋友在一起」', { place: ['beach', 'plaza'] }, m('goldfish', '撈到金魚了！', 'excited', 0.15)),
  F('summer', 'fireworks', '第一發煙火在天上炸開，{a}整個人往後一仰，然後看得目不轉睛。', '咻——碰！', '煙火的顏色倒映在眼睛裡', { hours: [19, 24], place: ['plaza', 'beach', 'out'] }, { memory: { text: '看了夏日祭的煙火', importance: 0.5, emo: 'excited' }, ...m('fireworks', '煙火好漂亮', 'inspired', 0.2) }),
  F('summer', 'yukata', '{a}和{b}穿著浴衣並肩走著，木屐的聲音一路響到廣場。', '喀啦、喀啦', '走著走著步伐變成一樣的', { aff: 0.05, hours: [16, 24] }, { aff: 0.05, fam: 0.05 }),
  // ---- 中秋
  F('moon', 'moon_story', '{a}聽老人家說月亮上有隻兔子在搗藥，看了月亮好久想找兔子。', '咚、咚', '說有看到耳朵', { hours: [18, 24] }, { needs: { curiosity: 0.15 } }),
  F('moon', 'lantern_riddle', '{a}在燈籠底下猜燈謎，猜中了一題，得到一顆糖。', '叮！', '把糖紙摺成了小星星', { place: PLAZA, hours: [18, 23] }, m('riddle', '猜中燈謎了', 'happy', 0.12)),
  F('moon', 'share_cake', '{a}把月餅切成兩半，大的那一半給了{b}。', '喀', '{b}假裝沒發現大小不一樣', { aff: 0.1 }, { aff: 0.06, needsB: { hunger: 0.15 }, memory: { text: '中秋夜{a}把大的那半月餅給了我', importance: 0.45, emo: 'happy', both: true } }),
  // ---- 萬聖夜
  F('harvest', 'costume', '{a}披著床單扮成幽靈，結果自己被自己的影子嚇到。', '嗚——哇啊！', '床單掉下來，露出一張很紅的臉', { hours: [16, 23] }, { needs: { fun: 0.2 } }),
  F('harvest', 'trick', '{a}挨家挨戶說「不給糖就搗蛋」，口袋裝得鼓鼓的回來。', '叩叩叩', '一路上已經偷吃了三顆', { place: ['street', 'plaza'], hours: [17, 22] }, { needs: { hunger: 0.1 }, ...m('candy', '收到好多糖果', 'excited', 0.15) }),
  F('harvest', 'scare', '{a}躲在南瓜燈後面突然跳出來，{b}嚇得往後跳了一大步。', '哇！', '{b}追著{a}跑了半個廣場', { aff: 0.05, place: PLAZA }, { aff: 0.03, fam: 0.05, needs: { fun: 0.15 }, needsB: { fun: 0.1 } }),
  // ---- 冬日燈節
  F('winter', 'tree_lights', '廣場的大樹點燈了，{a}站在底下仰著頭，嘴巴微微張開。', '啪——', '燈亮的那一刻大家一起「哇——」', { place: PLAZA, hours: [17, 23] }, { memory: { text: '看了冬日燈節的點燈', importance: 0.5, emo: 'inspired' }, ...m('lights', '燈好亮好溫暖', 'content', 0.18) }),
  F('winter', 'cocoa', '{a}捧著一杯熱可可，看著白色的霧氣一圈一圈飄上去。', '呼——', '鼻子凍得紅紅的', { hours: [15, 23] }, { needs: { comfort: 0.15, hunger: 0.05 } }),
  F('winter', 'gift_swap', '{a}和{b}交換了禮物，拆開才發現兩個人買的是同一個東西。', '沙沙——欸？', '兩個人都說「我就知道你會喜歡」', { aff: 0.15 }, { aff: 0.07, memory: { text: '冬日燈節和{b}交換了一模一樣的禮物', importance: 0.55, emo: 'happy', both: true } }),
];
