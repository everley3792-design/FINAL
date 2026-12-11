/**
 * 地點事件 (P8) — small moments that only happen in a given place: the
 * plaza's clock, the street's shopkeepers, the tide, the forest's animals,
 * the café's regulars, the library's quiet. Alone or with whoever is there.
 */
import type { Emotion } from '../sim/life';
import type { EventDef, EventEffect, EventWhen } from './schema';

const P = (place: string, id: string, text: string, sfx: string, note: string, when: EventWhen = {}, effect?: EventEffect, o: Partial<EventDef> = {}): EventDef =>
  ({ id: `p:${place}-${id}`, category: 'daily', cast: /\{b\}/.test(text) ? 2 : 1, weight: 1.2, cooldown: 30, text, sfx, note, when: { ...when, place: [place] }, effect, ...o });
const m = (id: string, text: string, emo: Emotion, v: number, hours = 3) => ({ moodlet: { id, text, emo, v, hours } });
const DRY = ['clear', 'cloudy', 'wind'];

export const PLACE_EVENTS: EventDef[] = [
  // ---- plaza
  P('plaza', 'noon_bell', '正午的鐘聲響起，{a}跟著鐘聲一下一下地點頭數。', '噹——噹——', '數到第七下就數亂了', { hours: [12, 13] }, { needs: { fun: 0.05 } }),
  P('plaza', 'lost_glove', '{a}在廣場撿到一隻手套，把它掛在布告欄最顯眼的地方。', '啪', '還在旁邊等了一下看有沒有人來找', { season: ['autumn', 'winter'] }, m('kind_deed', '做了件小小的好事', 'content', 0.08)),
  P('plaza', 'street_musician', '一位街頭藝人在拉手風琴，{a}站在旁邊聽完一整首才走。', '嗚啦～嗚啦～', '偷偷跟著打拍子', { hours: [14, 20], weather: DRY }, m('music', '耳朵裡還有手風琴的聲音', 'inspired', 0.1)),
  P('plaza', 'pigeon_steal', '一隻鴿子叼走了{a}手上的麵包，{a}愣在原地。', '啪啦啪啦！', '手還維持著拿麵包的姿勢', { needs: { hunger: [0, 0.7] } }, m('robbed', '麵包被鴿子搶走了', 'grumpy', -0.05, 2)),
  P('plaza', 'fountain_meet', '{a}和{b}在噴水池邊巧遇，兩個人同時說「欸？你也在這！」', '欸？！', '異口同聲', { aff: 0 }, { fam: 0.03, aff: 0.02 }),
  // ---- shopping street
  P('street', 'free_sample', '麵包店老闆遞給{a}一塊試吃的肉桂捲。', '咔滋', '吃完很認真地點頭', { hours: [8, 18] }, { needs: { hunger: 0.1 }, ...m('sample', '試吃的肉桂捲好好吃', 'happy', 0.08) }),
  P('street', 'reflection', '{a}在櫥窗玻璃上看到自己的倒影，偷偷整理了一下瀏海。', '撥撥', '假裝自己只是在看櫥窗', {}, { needs: { comfort: 0.04 } }),
  P('street', 'closing_time', '{a}趕在店家拉下鐵門前衝進去，買到最後一個。', '嘩啦——喀', '氣喘吁吁但很得意', { hours: [18, 20] }, m('just_in_time', '趕上打烊前', 'excited', 0.08)),
  P('street', 'gacha_dup', '{a}把轉到重複的扭蛋送給了{b}，{b}剛好缺那一隻。', '喀啦——叩', '兩個人一起歡呼', { aff: 0.1 }, { aff: 0.05, fam: 0.03, memory: { text: '把重複的扭蛋送給了{b}，剛好是對方缺的', importance: 0.3, emo: 'happy' } }),
  // ---- beach
  P('beach', 'tide_out', '退潮了，{a}沿著露出來的沙洲走得好遠好遠。', '啪嗒啪嗒', '回頭的時候嚇了一跳，岸好遠', { hours: [6, 18] }, { needs: { curiosity: 0.1 } }),
  P('beach', 'crab_pinch', '{a}被一隻小螃蟹夾到腳趾，跳了起來。', '喀！呀啊！', '單腳跳了好幾下', { season: ['spring', 'summer', 'autumn'] }, m('pinched', '腳趾被螃蟹夾了', 'grumpy', -0.04, 1)),
  P('beach', 'sunset', '{a}看著夕陽一點一點沉進海裡，天空從橘色變成紫色。', '嘩——', '一直看到最後一點光', { hours: [17, 19], weather: ['clear', 'cloudy'] }, m('sunset', '看了一場好美的夕陽', 'inspired', 0.12, 5), { star: true }),
  P('beach', 'bottle', '{a}在浪花裡撿到一個玻璃瓶，裡面好像捲著一張紙。', '叩咚', '拿起來對著太陽看了好久', {}, { needs: { curiosity: 0.2 }, memory: { text: '在海邊撿到一個裝著紙條的瓶子', importance: 0.45, emo: 'inspired' } }, { once: true, star: true }),
  P('beach', 'splash_war', '{a}朝{b}潑了一把海水，{b}馬上回擊，兩個人都濕透了。', '嘩啦！嘩啦！', '笑到站不起來', { weather: ['clear'], season: ['summer'], aff: 0.05 }, { aff: 0.05, fam: 0.04, needs: { fun: 0.15 }, needsB: { fun: 0.15 } }),
  // ---- forest
  P('forest', 'squirrel', '一隻松鼠跟著{a}走了一段路，{a}停下來，牠也停下來。', '窸窣', '回頭三次，松鼠都假裝在看別的地方', {}, m('squirrel', '交到一個松鼠朋友', 'happy', 0.08)),
  P('forest', 'echo', '{a}在林子裡喊了一聲，等著聽回音。', '喂——（喂——）', '又小聲喊了一次自己的名字', {}, { needs: { fun: 0.08 } }),
  P('forest', 'rain_drip', '雨停了，樹葉上的水一滴一滴落在{a}的頭上。', '滴、滴答', '抬頭的時候正好一滴掉進眼睛', { weather: ['cloudy', 'fog'] }, { needs: { hygiene: -0.03 } }),
  P('forest', 'four_leaf', '{a}在樹根邊找到一株四葉草，小心地夾進了口袋裡的本子。', '沙', '屏住呼吸數了兩次葉子', { season: ['spring', 'summer'] }, m('lucky', '找到四葉草了', 'excited', 0.12, 6), { once: true }),
  P('forest', 'lost_together', '{a}和{b}在森林裡走錯路，繞了一大圈才走回小徑。', '沙沙沙……', '互相說「我就說是那邊吧」', { fam: 0.15 }, { fam: 0.05, aff: 0.02, memory: { text: '和{b}在森林裡迷路了一下', importance: 0.35, emo: 'content', both: true } }),
  // ---- café
  P('cafe', 'latte_art', '咖啡師給{a}的拿鐵拉了一隻貓，{a}捨不得喝。', '嘶——', '拿起手機拍了好幾張', {}, m('latte', '拿鐵上有一隻貓', 'happy', 0.1)),
  P('cafe', 'regular', '店員記得{a}上次點的東西，問「一樣嗎？」', '叮鈴', '有點害羞地點頭', { counters: { 'a:cf_order': 2 } }, m('regular', '被認得是常客了', 'content', 0.1, 6)),
  P('cafe', 'rain_window', '外面下起雨，{a}在咖啡館多坐了一個小時。', '淅瀝淅瀝', '又加點了一塊蛋糕', { weather: ['rain'] }, { needs: { comfort: 0.1, solitude: 0.08 } }),
  P('cafe', 'spill', '{a}不小心打翻了水，店員笑著說沒關係。', '啪嚓', '一直鞠躬', { traits: ['clumsy', 'hasty'] }, m('spill', '在店裡打翻了水', 'embarrassed', -0.05, 2)),
  P('cafe', 'share_cake', '{a}和{b}點了兩塊不同的蛋糕，一人一半交換著吃。', '啊姆', '最後一口推來推去', { aff: 0.15 }, { aff: 0.05, needs: { hunger: 0.15 }, needsB: { hunger: 0.15 }, memory: { text: '和{b}在咖啡館交換蛋糕吃', importance: 0.35, emo: 'happy', both: true } }),
  // ---- library
  P('library', 'shush', '{a}看書看到笑出聲，被館員「噓——」了一下。', '噗——噓！', '趕快用書遮住臉', {}, m('shushed', '在圖書館被噓了', 'embarrassed', -0.03, 1)),
  P('library', 'old_note', '{a}借的舊書裡夾著一張不知道是誰留下的書籤，上面寫著一句詩。', '沙', '把那句詩抄了下來', {}, { needs: { curiosity: 0.12 }, memory: { text: '在舊書裡發現一張寫著詩的書籤', importance: 0.4, emo: 'inspired' } }, { once: true }),
  P('library', 'dust_sneeze', '{a}從最底層抽出一本書，揚起一陣灰塵。', '哈、哈——啾！', '整個圖書館都轉頭看過來', {}, { needs: { hygiene: -0.03 } }),
  P('library', 'closing_bell', '閉館音樂響了，{a}才發現天已經黑了。', '叮咚～叮咚～', '把書夾好書籤，依依不捨', { hours: [20, 21] }, m('lost_time', '看書看到忘了時間', 'content', 0.06)),
  P('library', 'same_book', '{a}和{b}同時伸手拿同一本書，手指碰在一起。', '啊……', '兩個人都把手縮回去', { fam: 0.1 }, { fam: 0.04, aff: 0.04 }, { weight: 0.8 }),
];
