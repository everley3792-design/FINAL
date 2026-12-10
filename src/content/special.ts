/**
 * 特殊劇情 — rarer moments, many of them chapters of a small story: an event
 * queues its follow-up, and the next chapter only happens to someone who lived
 * the previous one (`prereq`). Stars mark 名場面 candidates.
 */
import type { EventDef, EventEffect, EventWhen } from './schema';

const S = (id: string, text: string, sfx: string, note: string, when: EventWhen = {}, effect?: EventEffect, o: Partial<EventDef> = {}): EventDef =>
  ({ id: `s:${id}`, category: 'special', cast: /\{b\}/.test(text) ? 2 : 1, weight: 0.5, cooldown: 24 * 10, star: true, text, sfx, note, when, effect, ...o });
const next = (id: string, hours: number, chance = 1) => [{ id: `s:${id}`, hours, chance }];
const after = (...ids: string[]): EventWhen => ({ prereq: ids.map((i) => `s:${i}`) });
const mem = (text: string, importance = 0.7, emo: NonNullable<EventEffect['memory']>['emo'] = 'happy', both = false) => ({ memory: { text, importance, emo, both } });
const DRY = ['clear', 'cloudy', 'wind'];
const FRIENDS = ['friend', 'close', 'crush', 'dating', 'engaged', 'married'] as const;

export const SPECIAL: EventDef[] = [
  // ---- the fallen bird (3 chapters)
  S('bird_found', '{a}在樹下發現一隻掉下來的小鳥，小心翼翼地捧回家。', '啾……啾……', '一路上用身體幫牠擋風', { place: ['out'], hours: [7, 17], season: ['spring', 'summer'], traits: ['caring', 'gentle', 'greenthumb', 'curious'] }, mem('撿到一隻受傷的小鳥', 0.7, 'sad'), { followups: next('bird_care', 10) }),
  S('bird_care', '{a}每隔一陣子就去看看小鳥，用小湯匙餵牠喝水。', '啾、啾', '小鳥今天會跳了', { ...after('bird_found') }, { needs: { social: 0.06 }, moodlet: { id: 'bird', text: '小鳥一天比一天有精神', emo: 'content', v: 0.15, hours: 12 } }, { once: true, weight: 3, followups: next('bird_fly', 40) }),
  S('bird_fly', '小鳥張開翅膀，在{a}頭上繞了三圈，飛向了天空。', '啪啪啪——啾！', '一直揮手到看不見為止', { ...after('bird_care'), place: ['out'], weather: DRY }, { ...mem('看著小鳥飛回天空', 0.9, 'inspired'), moodlet: { id: 'bird_gone', text: '小鳥飛走了，有點寂寞又很開心', emo: 'inspired', v: 0.2, hours: 24 } }, { once: true, weight: 3 }),
  // ---- message in a bottle (3)
  S('bottle_find', '{a}在沙灘上撿到一個漂流瓶，裡面有一張紙條：「有人在嗎？」', '咕咚', '把紙條讀了十遍', { place: ['out'], hours: [7, 18] }, mem('撿到一個漂流瓶', 0.65, 'excited'), { followups: next('bottle_write', 6) }),
  S('bottle_write', '{a}認真寫了回信，把瓶子用力丟回海裡。', '咻——撲通', '還對著海揮了揮手', { ...after('bottle_find'), place: ['out'] }, { needs: { fun: 0.1 } }, { once: true, weight: 3, followups: next('bottle_reply', 72, 0.7) }),
  S('bottle_reply', '同一個瓶子漂回來了！裡面寫著：「有喔，我也在這片海的另一邊。」', '咕咚……！', '把紙條收進最珍貴的盒子', { ...after('bottle_write'), place: ['out'] }, { ...mem('漂流瓶的另一頭真的有人回信', 1, 'inspired'), moodlet: { id: 'bottle', text: '海的另一邊有朋友', emo: 'inspired', v: 0.25, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the treasure map (3, needs a friend for the dig)
  S('map_find', '{a}在書架後面找到一張舊舊的地圖，上面畫著一個大大的叉。', '沙……', '把地圖轉了好幾個方向', { place: ['home'], traits: ['curious', 'collector', 'dreamer'] }, mem('找到一張藏寶圖', 0.7, 'excited'), { followups: next('map_dig', 8) }),
  S('map_dig', '{a}拉著{b}照著地圖挖洞，挖了好幾個洞都是空的。', '喀、喀、喀', '{b}的鼻子上全是泥巴', { ...after('map_find'), place: ['out'], weather: DRY, rel: [...FRIENDS, 'acquaint'] }, { fam: 0.05, aff: 0.03, needs: { energy: -0.1, fun: 0.1 }, needsB: { energy: -0.1, fun: 0.1 } }, { once: true, weight: 3, followups: next('map_treasure', 20, 0.8) }),
  S('map_treasure', '{a}終於挖到了！是一個小鐵盒，裡面裝著一顆彈珠和一張紙：「送給找到這裡的你」。', '叩——喀噠', '把彈珠對著太陽看了好久', { ...after('map_dig'), place: ['out'] }, { ...mem('挖到了藏寶盒', 1, 'excited'), counter: 'shiny', moodlet: { id: 'treasure', text: '找到寶藏了！', emo: 'excited', v: 0.3, hours: 24 } }, { once: true, weight: 3 }),
  // ---- footprints at night (3)
  S('prints', '{a}發現沙灘上有一排小小的、從沒見過的腳印。', '咦？', '蹲下來比了比自己的腳', { place: ['out'], hours: [6, 10] }, { needs: { curiosity: 0.15 } }, { followups: next('prints_watch', 12) }),
  S('prints_watch', '{a}決定晚上偷偷守在沙灘上，看看是誰留下的腳印。', '……噓', '結果先打了好幾個哈欠', { ...after('prints'), hours: [20, 24], place: ['out'] }, { needs: { energy: -0.1 } }, { once: true, weight: 3, followups: next('prints_turtle', 2) }),
  S('prints_turtle', '月光下，一隻小海龜慢慢爬上沙灘，又慢慢爬回海裡。原來是牠！', '沙……沙……', '屏住呼吸不敢動', { ...after('prints_watch'), place: ['out'] }, { ...mem('在月光下看到小海龜', 0.95, 'inspired'), moodlet: { id: 'turtle', text: '看到了小海龜', emo: 'inspired', v: 0.25, hours: 24 } }, { once: true, weight: 3 }),
  // ---- the strange seed (3)
  S('seed', '風吹來一顆圓滾滾的種子，{a}把它種在家門口。', '啵', '每天都要澆一次水', { place: ['out'], season: ['spring', 'summer', 'autumn'] }, { counter: 'garden' }, { followups: next('seed_sprout', 36) }),
  S('seed_sprout', '種子發芽了！嫩綠的小芽歪歪地站著，{a}幫它插了一根小支架。', '……！', '跟小芽說要加油', { ...after('seed'), place: ['out'] }, { moodlet: { id: 'sprout', text: '種子發芽了', emo: 'happy', v: 0.15, hours: 24 } }, { once: true, weight: 3, followups: next('seed_bloom', 72) }),
  S('seed_bloom', '那顆種子開出了一朵比{a}還高的大花，全島的大家都跑來看。', '啵——啵啵', '站在花底下像一把傘', { ...after('seed_sprout'), place: ['out'] }, { ...mem('種出了一朵巨大的花', 1, 'excited'), moodlet: { id: 'giant_flower', text: '我種的花好大一朵！', emo: 'excited', v: 0.3, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the surprise party (pair, 2)
  S('surprise_plan', '{a}偷偷計畫要給{b}一個驚喜，到處問大家{b}喜歡什麼。', '噓——', '筆記本上寫滿了字', { rel: ['close', 'crush', 'dating', 'engaged', 'married', 'friend'], aff: 0.4 }, { needs: { fun: 0.08 } }, { followups: next('surprise_day', 18) }),
  S('surprise_day', '{a}準備了一桌點心和一束花，{b}一進門就愣住了。', '鏘鏘——！', '{b}的眼眶紅紅的', { ...after('surprise_plan'), rel: ['close', 'crush', 'dating', 'engaged', 'married', 'friend'] }, { aff: 0.12, fam: 0.05, ...mem('為{b}準備了驚喜', 0.8, 'happy'), moodletB: { id: 'surprise', text: '收到了{a}的驚喜', emo: 'excited', v: 0.35, hours: 24 } }, { once: true, weight: 4 }),
  // ---- talent show (2)
  S('practice', '{a}在沒人的地方偷偷練習才藝，跌倒了好幾次。', '咚、咚', '爬起來繼續練', { traits: ['showoff', 'jester', 'sunny', 'workaholic'] }, { needs: { energy: -0.1 } }, { followups: next('showtime', 24) }),
  S('showtime', '{a}在大家面前表演了練了好久的翻跟斗，大家拍手拍到手都紅了。', '咻——啪！', '鞠躬鞠了七次', { ...after('practice'), place: ['out'], weather: DRY }, { ...mem('在大家面前表演成功', 0.9, 'excited'), moodlet: { id: 'applause', text: '大家為我鼓掌', emo: 'excited', v: 0.3, hours: 24 }, needs: { social: 0.2 } }, { once: true, weight: 4 }),
  // ---- the ghost story (pair, 3)
  S('ghost_story', '{a}在營火邊講了一個鬼故事，{b}聽得整個縮成一團。', '……然後——哇！', '講的人其實也有點怕', { hours: [19, 24], place: ['out'], rel: [...FRIENDS, 'acquaint'] }, { fam: 0.04, needsB: { fun: 0.08 } }, { followups: next('ghost_noise', 3) }),
  S('ghost_noise', '半夜，{a}聽到窗外有奇怪的聲音，整晚沒睡好。', '叩……叩……', '把被子拉到頭頂', { ...after('ghost_story'), hours: [22, 4] }, { needs: { energy: -0.15 }, moodlet: { id: 'ghost', text: '窗外有怪聲', emo: 'scared', v: -0.15, hours: 6 } }, { once: true, weight: 4, followups: next('ghost_reveal', 8) }),
  S('ghost_reveal', '真相大白：半夜的怪聲是一顆松果被風吹得一直敲窗戶。', '叩——咕嚕', '{a}對著松果瞪了好久', { ...after('ghost_noise') }, { ...mem('被一顆松果嚇了一整晚', 0.7, 'embarrassed'), moodlet: { id: 'ghost_ok', text: '原來是松果', emo: 'embarrassed', v: 0.05, hours: 4 } }, { once: true, weight: 4 }),
  // ---- single rare moments
  S('rainbow', '雨停了，天邊掛著一道完整的彩虹。{a}看得嘴巴都忘了闔上。', '哇……', '想走到彩虹的那一頭看看', { weather: ['cloudy', 'clear'], hours: [8, 18], place: ['out'] }, { moodlet: { id: 'rainbow', text: '看到彩虹', emo: 'inspired', v: 0.2, hours: 12 }, ...mem('看到一道完整的彩虹', 0.7, 'inspired') }, { cooldown: 24 * 7 }),
  S('first_snow', '今年的第一場雪落下來了。{a}張開雙手站在雪裡轉圈圈。', '沙——', '耳朵尖上停著一片雪花', { weather: ['snow'], place: ['out'] }, { ...mem('今年的第一場雪', 0.85, 'excited'), moodlet: { id: 'first_snow', text: '第一場雪！', emo: 'excited', v: 0.25, hours: 24 } }, { cooldown: 24 * 300 }),
  S('comet', '一顆拖著長尾巴的彗星慢慢劃過夜空，{a}整晚都不想睡。', '……咻——', '用盡全力記住它的樣子', { hours: [21, 3], weather: ['clear'], place: ['out'], traits: ['stargazer', 'dreamer', 'curious', 'nightowl'] }, { ...mem('看到了彗星', 1, 'inspired'), moodlet: { id: 'comet', text: '看到彗星了', emo: 'inspired', v: 0.3, hours: 48 } }, { once: true, weight: 0.3 }),
  S('double_sunset', '夕陽把海和天空染成同一個顏色，{a}和{b}並肩看到天黑。', '……', '誰都捨不得先開口', { hours: [17, 19], weather: ['clear'], place: ['out'], rel: ['close', 'crush', 'dating', 'engaged', 'married'] }, { aff: 0.08, ...mem('和{b}一起看了最美的夕陽', 0.85, 'content', true) }, { cooldown: 24 * 6 }),
  S('lost_found', '{a}弄丟了最喜歡的小東西，難過了一整天；{b}翻遍了全島，幫牠找了回來。', '找、找到了——！', '{a}抱著{b}不放', { rel: [...FRIENDS, 'acquaint'] }, { aff: 0.1, fam: 0.04, ...mem('{b}幫我找回了重要的東西', 0.9, 'happy') }, { cooldown: 24 * 12 }),
  S('sick_visit', '{a}生病了，{b}煮了一碗粥，一口一口吹涼了餵牠。', '呼、呼——', '粥有點鹹，可是好好吃', { emo: ['sick'], rel: [...FRIENDS] }, { aff: 0.1, needs: { comfort: 0.2, hunger: 0.2 }, ...mem('生病時{b}餵我喝粥', 0.9, 'content') }, { cooldown: 24 * 5, weight: 2 }),
  S('stuck_tree', '{a}爬上樹卻下不來了，{b}在樹下張開雙手說「跳！」', '嗚——咚！', '兩個人一起摔進草叢裡', { place: ['out'], rel: [...FRIENDS, 'acquaint', 'rival'], traits: ['hasty', 'curious', 'outdoorsy', 'showoff'] }, { aff: 0.06, fam: 0.04, ...mem('從樹上跳進{b}懷裡', 0.75, 'embarrassed') }, { cooldown: 24 * 12 }),
  S('rival_truce', '暴雨中，{a}和{b}這對死對頭被困在同一個屋簷下，不得不聊了一整晚。', '轟隆……', '天亮時兩個人都有點不一樣了', { rel: ['rival', 'tense'], weather: ['storm', 'rain'] }, { aff: 0.15, fam: 0.08, ...mem('和{b}在雨夜裡聊了一整晚', 0.85, 'content', true) }, { cooldown: 24 * 15 }),
  S('old_photo', '{a}翻到一張和{b}剛認識時的照片，兩個人都長得好圓。', '噗——', '{b}說照片一定被動過手腳', { place: ['home'], rel: ['close', 'dating', 'engaged', 'married'], fam: 0.6 }, { aff: 0.06, ...mem('和{b}一起看了舊照片', 0.7, 'happy', true) }, { cooldown: 24 * 15 }),
];
