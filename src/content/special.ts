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
const CLOSE_REL = ['close', 'crush', 'dating', 'engaged', 'married'] as const;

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
  // ======== batch 2
  // ---- the stray kitten (3)
  S('kitten_meow', '{a}聽到草叢裡有細細的叫聲，撥開一看，是一隻淋濕的小貓。', '喵……', '把外套脫下來包住牠', { place: ['out'], traits: ['caring', 'gentle', 'generous', 'curious', 'clingy'] }, mem('撿到一隻淋濕的小貓', 0.75, 'sad'), { followups: next('kitten_feed', 6) }),
  S('kitten_feed', '{a}把自己的晚餐分了一半給小貓，小貓吃完在牠腳邊睡著了。', '呼嚕、呼嚕', '一動都不敢動', { ...after('kitten_meow') }, { needs: { hunger: -0.08, comfort: 0.1 }, moodlet: { id: 'kitten', text: '小貓在腳邊睡著了', emo: 'content', v: 0.15, hours: 12 } }, { once: true, weight: 3, followups: next('kitten_stay', 30) }),
  S('kitten_stay', '小貓不肯走了。{a}在家門口幫牠做了一個小窩，從此島上多了一位小住民。', '喵！', '幫牠取名取了一整天', { ...after('kitten_feed') }, { ...mem('小貓成了島上的新住民', 0.95, 'happy'), counter: 'pet', moodlet: { id: 'kitten_home', text: '有小貓等我回家', emo: 'happy', v: 0.25, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the lighthouse (3)
  S('light_blink', '深夜，{a}看到遠方的舊燈塔亮了一下，又暗了。', '……閃。', '揉了揉眼睛又看了一次', { hours: [21, 3], place: ['out'] }, { needs: { curiosity: 0.15 } }, { followups: next('light_climb', 14) }),
  S('light_climb', '{a}拉著{b}爬上舊燈塔，在頂樓找到一盞還有一點電的小燈。', '喀、喀、喀（樓梯好陡）', '{b}一路都抓著扶手', { ...after('light_blink'), place: ['out'], hours: [8, 18], rel: [...FRIENDS, 'acquaint', 'rival'] }, { fam: 0.06, aff: 0.04, needs: { energy: -0.1, curiosity: 0.15 }, needsB: { energy: -0.1 } }, { once: true, weight: 3, followups: next('light_on', 10) }),
  S('light_on', '{a}換上新電池，燈塔重新亮了起來。光掃過海面，也掃過整座島。', '喀噠——嗡……', '在塔頂站到天亮', { ...after('light_climb'), hours: [19, 24] }, { ...mem('讓舊燈塔重新亮起來', 1, 'inspired'), moodlet: { id: 'lighthouse', text: '燈塔是我點亮的', emo: 'inspired', v: 0.3, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the music box (3)
  S('mbox_find', '{a}在櫃子深處找到一個壞掉的音樂盒，轉了發條卻沒有聲音。', '喀、喀……', '把耳朵貼上去聽了很久', { place: ['home'], traits: ['collector', 'curious', 'dreamer', 'neat'] }, mem('找到一個壞掉的音樂盒', 0.6, 'content'), { followups: next('mbox_fix', 12) }),
  S('mbox_fix', '{a}拆開音樂盒，一根一根擦乾淨小齒輪，弄到半夜。', '叮……叮……', '桌上排滿了小零件', { ...after('mbox_find'), place: ['home'] }, { needs: { energy: -0.1, curiosity: 0.12 }, counter: 'fix' }, { once: true, weight: 3, followups: next('mbox_song', 10) }),
  S('mbox_song', '音樂盒終於響了，是一首{a}從來沒聽過、卻覺得很懷念的歌。', '叮、叮叮、叮——', '聽完又轉了一次發條', { ...after('mbox_fix') }, { ...mem('修好的音樂盒唱出一首懷念的歌', 0.95, 'inspired'), moodlet: { id: 'mbox', text: '音樂盒的歌好溫柔', emo: 'content', v: 0.25, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the cooking contest (3)
  S('cook_announce', '島上要辦料理大賽了！{a}盯著公告看了好久，決定報名。', '咚咚咚——（鼓聲）', '回家路上已經在想菜單', { place: ['out'], traits: ['chef', 'foodie', 'showoff', 'kitchendisaster'] }, { needs: { fun: 0.08 } }, { followups: next('cook_practice', 10) }),
  S('cook_practice', '{a}在廚房練習了一整天，試吃到肚子圓滾滾的。', '滋——滋——', '冰箱裡塞滿了失敗作', { ...after('cook_announce'), place: ['home'] }, { needs: { hunger: 0.2, energy: -0.1 } }, { once: true, weight: 3, followups: next('cook_day', 24) }),
  S('cook_day', '料理大賽當天，{a}端出了自己的拿手菜。評審吃了一口，沉默了好久，然後豎起了大拇指。', '……！（豎拇指）', '{a}當場哭了出來', { ...after('cook_practice'), hours: [10, 18] }, { ...mem('料理大賽被評審豎了大拇指', 0.95, 'excited'), moodlet: { id: 'cook_win', text: '我的料理被肯定了', emo: 'excited', v: 0.3, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the carved tree (3)
  S('tree_carve', '{a}在老樹上發現一個刻痕：「如果你看到這個，請在下面回一句話。」', '咦……？', '手指順著刻痕摸了一遍', { place: ['out'] }, { needs: { curiosity: 0.12 } }, { followups: next('tree_reply', 4) }),
  S('tree_reply', '{a}想了很久，在刻痕下面刻了一行字：「我看到了，你好嗎？」', '喀、喀、喀', '刻得很慢很認真', { ...after('tree_carve'), place: ['out'] }, { needs: { fun: 0.06 } }, { once: true, weight: 3, followups: next('tree_answer', 60, 0.8) }),
  S('tree_answer', '過了幾天，刻痕下又多了一行：「很好，謝謝你回答我。」字跡和第一行不一樣。', '……', '在樹下坐了一整個下午', { ...after('tree_reply'), place: ['out'] }, { ...mem('老樹上的陌生人回答了我', 0.9, 'inspired'), moodlet: { id: 'tree_friend', text: '樹上的朋友回信了', emo: 'inspired', v: 0.22, hours: 36 } }, { once: true, weight: 3 }),
  // ---- the moon rabbit dreams (3)
  S('dream_one', '{a}夢見一隻在月亮上搗年糕的兔子，兔子對牠揮了揮手。', '咚、咚、咚……', '醒來時嘴角還在笑', { hours: [5, 9], traits: ['dreamer', 'stargazer', 'sleepy'] }, { moodlet: { id: 'dream1', text: '做了一個好奇妙的夢', emo: 'inspired', v: 0.12, hours: 8 } }, { followups: next('dream_two', 22) }),
  S('dream_two', '同一隻兔子又出現在夢裡，這次牠請{a}吃了一口年糕。', '咚、咚——啊嗯', '醒來覺得嘴裡甜甜的', { ...after('dream_one'), hours: [5, 9] }, { needs: { comfort: 0.08 } }, { once: true, weight: 3, followups: next('dream_three', 22) }),
  S('dream_three', '第三個晚上，兔子說：「謝謝你常常看著月亮。」然後就再也沒出現過了。', '……咚。', '那天晚上{a}對著月亮說了晚安', { ...after('dream_two'), hours: [5, 9] }, { ...mem('月亮上的兔子對我說了謝謝', 0.9, 'inspired'), moodlet: { id: 'moon_rabbit', text: '月亮好像在對我笑', emo: 'content', v: 0.22, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the lost letter (pair, 3)
  S('letter_find', '{a}在路邊撿到一封信，信封上寫著{b}的名字。', '沙……', '忍住沒有偷看', { place: ['out'], rel: [...FRIENDS, 'acquaint', 'stranger'] }, { needs: { curiosity: 0.1 } }, { followups: next('letter_give', 3) }),
  S('letter_give', '{a}把信交給了{b}。{b}看完，抬頭說：「這是我好久以前寫給自己的。」', '……原來在這裡。', '兩個人在路邊坐了很久', { ...after('letter_find'), rel: [...FRIENDS, 'acquaint', 'stranger'] }, { fam: 0.08, aff: 0.06, ...mem('幫{b}找回了牠寫給自己的信', 0.8, 'content') }, { once: true, weight: 4, followups: next('letter_thanks', 20) }),
  S('letter_thanks', '{a}的門口多了一個小包裹，裡面是一張手寫的卡片：「謝謝你沒有偷看。」', '叩、叩。', '卡片放在床頭', { ...after('letter_give') }, { moodlet: { id: 'thanks_card', text: '收到一張謝卡', emo: 'happy', v: 0.2, hours: 24 } }, { once: true, weight: 3 }),
  // ---- the snow fox (3)
  S('fox_tracks', '雪地上有一串比貓還小的腳印，一路延伸到森林裡。', '沙、沙', '{a}沿著腳印走了一小段', { weather: ['snow'], place: ['out'] }, { needs: { curiosity: 0.15 } }, { followups: next('fox_glimpse', 8) }),
  S('fox_glimpse', '{a}在雪堆後面看到一條白白的大尾巴，一眨眼就不見了。', '咻——', '站在原地不敢呼吸', { ...after('fox_tracks'), place: ['out'], season: ['winter'] }, { moodlet: { id: 'fox_glimpse', text: '看到雪狐的尾巴了', emo: 'excited', v: 0.15, hours: 12 } }, { once: true, weight: 3, followups: next('fox_friend', 24) }),
  S('fox_friend', '{a}在雪地上放了一小塊點心，躲遠遠的。小雪狐走出來，叼走點心，回頭看了牠一眼。', '……（叼）', '那一眼{a}會記一輩子', { ...after('fox_glimpse'), place: ['out'], season: ['winter'] }, { ...mem('小雪狐回頭看了我一眼', 1, 'inspired'), moodlet: { id: 'fox', text: '和雪狐交換了眼神', emo: 'inspired', v: 0.28, hours: 48 } }, { once: true, weight: 3 }),
  // ---- the harmonica (pair finale, 3)
  S('harp_find', '{a}在沙灘上撿到一支舊口琴，吹了一下，發出一聲很難聽的聲音。', '噗——嗚', '被自己嚇了一跳', { place: ['out'] }, { needs: { fun: 0.08 } }, { followups: next('harp_practice', 8) }),
  S('harp_practice', '{a}每天躲在沒人的地方練口琴，從噗噗聲練到了一小段旋律。', '嗚～嗚嗚～', '練到嘴唇都麻了', { ...after('harp_find') }, { needs: { energy: -0.06, fun: 0.08 } }, { once: true, weight: 3, followups: next('harp_play', 30) }),
  S('harp_play', '{a}在{b}面前吹了一整首歌，雖然錯了兩個音，{b}還是聽得很入迷。', '嗚～啦～嗚～', '吹完兩個人都不好意思看對方', { ...after('harp_practice'), rel: [...FRIENDS] }, { aff: 0.08, ...mem('第一次吹口琴給{b}聽', 0.85, 'happy'), moodletB: { id: 'harp', text: '{a}吹口琴給我聽', emo: 'happy', v: 0.2, hours: 24 } }, { once: true, weight: 4 }),
  // ---- the treehouse (pair, 3)
  S('treehouse_plan', '{a}看著一棵大樹，忽然說：「我們在上面蓋一間房子吧。」{b}已經在找木板了。', '喀、喀——（敲樹幹）', '畫了一張很誇張的設計圖', { place: ['out'], rel: ['friend', 'close', 'dating', 'engaged', 'married'] }, { fam: 0.04, needs: { fun: 0.1 }, needsB: { fun: 0.1 } }, { followups: next('treehouse_build', 12) }),
  S('treehouse_build', '{a}和{b}敲敲打打了一整天，樹屋蓋好了一半，屋頂是一片大葉子。', '叩叩叩——咚！', '鐵鎚敲到了手指兩次', { ...after('treehouse_plan'), place: ['out'], weather: DRY, rel: ['friend', 'close', 'dating', 'engaged', 'married'] }, { aff: 0.06, fam: 0.05, needs: { energy: -0.15 }, needsB: { energy: -0.15 }, counter: 'fix' }, { once: true, weight: 3, followups: next('treehouse_night', 30) }),
  S('treehouse_night', '{a}第一次在樹屋過夜。風吹過來，整間樹屋輕輕搖著，像搖籃一樣。', '咿呀……咿呀……', '睡得比在家裡還香', { ...after('treehouse_build'), hours: [20, 24] }, { ...mem('第一次在自己蓋的樹屋過夜', 0.95, 'content'), needs: { energy: 0.1, comfort: 0.1 } }, { once: true, weight: 3 }),
  // ---- the time capsule (pair, 2)
  S('capsule_bury', '{a}和{b}把寫給未來的信放進鐵盒，埋在大樹下。', '挖、挖、拍拍', '約好一起挖出來', { place: ['out'], rel: ['close', 'dating', 'engaged', 'married'], fam: 0.5 }, { aff: 0.06, ...mem('和{b}一起埋了時光膠囊', 0.85, 'content', true) }, { followups: next('capsule_dig', 240) }),
  S('capsule_dig', '十天過去，{a}挖出了時光膠囊。打開信，自己寫的字好幼稚，{b}寫的字卻讓牠紅了眼眶。', '叩——喀噠……', '把信折好放進口袋', { ...after('capsule_bury'), place: ['out'] }, { ...mem('挖出時光膠囊，讀到了那封信', 1, 'inspired'), moodlet: { id: 'capsule', text: '那封信寫得好溫柔', emo: 'content', v: 0.25, hours: 48 } }, { once: true, weight: 4 }),
  // ---- the rival match (pair, 3)
  S('duel_call', '{a}指著{b}大聲宣布：「三天後，我們來一決勝負！」', '哼！', '說完才想到還沒決定比什麼', { rel: ['rival', 'tense', 'friend'], traits: ['showoff', 'hothead', 'bossy', 'hasty'] }, { fam: 0.04, needs: { fun: 0.08 } }, { followups: next('duel_train', 20) }),
  S('duel_train', '{a}為了決鬥每天特訓：跑步、跳高、還有對著鏡子練習帥氣的表情。', '呼、呼、呼——帥！', '表情練得最認真', { ...after('duel_call') }, { needs: { energy: -0.12, fun: 0.06 }, counter: 'exercise' }, { once: true, weight: 3, followups: next('duel_day', 40) }),
  S('duel_day', '決鬥當天，{a}和{b}比了賽跑，結果同時摔進泥坑。兩個人坐在泥巴裡笑到停不下來。', '噠噠噠——噗啾！', '勝負已經不重要了', { ...after('duel_train'), place: ['out'], rel: ['rival', 'tense', 'friend', 'close'] }, { aff: 0.12, fam: 0.06, needs: { hygiene: -0.2, fun: 0.15 }, needsB: { hygiene: -0.2, fun: 0.15 }, ...mem('和{b}的決鬥以泥巴收場', 0.85, 'happy', true) }, { once: true, weight: 4 }),
  // ---- the lantern festival (pair, 2)
  S('lantern_make', '{a}學著做紙燈籠，摺壞了好幾張紙，終於做好一個歪歪的。', '沙沙——摺。', '燈籠上畫了一張笑臉', { hours: [12, 20], season: ['autumn', 'winter', 'spring'] }, { needs: { fun: 0.1 } }, { followups: next('lantern_float', 6) }),
  S('lantern_float', '{a}和{b}在海邊把燈籠放進海裡，看著小小的光一路漂遠。', '嘩……', '誰都沒說話，但手是牽著的', { ...after('lantern_make'), hours: [19, 24], place: ['out'], rel: ['friend', 'close', 'crush', 'dating', 'engaged', 'married'] }, { aff: 0.08, ...mem('和{b}一起放了燈籠', 0.85, 'inspired', true) }, { once: true, weight: 4 }),

  // ---- rare moments, batch 2
  S('aurora', '夜空忽然出現一大片綠色的光，像布一樣在天上飄。{a}看到忘了眨眼。', '……嗡……', '想把這個顏色記住', { hours: [21, 3], weather: ['clear'], season: ['winter'], place: ['out'] }, { ...mem('看到了極光', 1, 'inspired'), moodlet: { id: 'aurora', text: '天空在跳舞', emo: 'inspired', v: 0.3, hours: 48 } }, { once: true, weight: 0.3 }),
  S('meteor_shower', '流星一顆接一顆劃過，{a}的願望一下子就許完了，只好開始幫別人許。', '咻、咻、咻——', '幫每個朋友都許了一個', { hours: [22, 4], weather: ['clear'], place: ['out'] }, { ...mem('在流星雨下幫大家許願', 0.9, 'inspired'), moodlet: { id: 'meteors', text: '許了好多願望', emo: 'excited', v: 0.25, hours: 24 } }, { cooldown: 24 * 60, weight: 0.4 }),
  S('fireflies', '草叢裡亮起好多螢火蟲，{a}站在中間，好像被星星包圍了。', '……閃、閃', '伸出手，一隻停在指尖上', { hours: [19, 23], season: ['summer'], place: ['out'], weather: ['clear', 'cloudy'] }, { ...mem('被螢火蟲包圍的夜晚', 0.85, 'inspired'), moodlet: { id: 'fireflies', text: '指尖上停著一隻螢火蟲', emo: 'inspired', v: 0.22, hours: 24 } }, { cooldown: 24 * 30 }),
  S('glow_sea', '海浪打上岸時閃著藍色的光，{a}踩一下，腳印就亮一下。', '啪唰——（亮）', '在沙灘上踩了一整排光', { hours: [20, 2], season: ['summer', 'autumn'], place: ['out'] }, { ...mem('踩出一排會發光的腳印', 0.9, 'excited'), moodlet: { id: 'glow_sea', text: '海會發光', emo: 'excited', v: 0.25, hours: 24 } }, { cooldown: 24 * 40, weight: 0.4 }),
  S('whale', '遠方的海面噴起一道水柱，一條鯨魚慢慢地浮上來，又慢慢地沉下去。', '噗——……嗚——', '{a}朝著海大喊「你好——」', { place: ['out'], hours: [7, 18], weather: ['clear', 'cloudy'] }, { ...mem('看到一條鯨魚', 1, 'inspired'), moodlet: { id: 'whale', text: '看到鯨魚了！', emo: 'excited', v: 0.28, hours: 24 } }, { once: true, weight: 0.3 }),
  S('eclipse', '太陽慢慢被遮住，白天變得像傍晚。鳥都安靜了，{a}也屏住了呼吸。', '……', '天亮回來時鬆了好大一口氣', { hours: [9, 15], weather: ['clear'], place: ['out'] }, { ...mem('經歷了一次日蝕', 0.95, 'scared'), moodlet: { id: 'eclipse', text: '剛剛天黑了一下', emo: 'inspired', v: 0.15, hours: 12 } }, { once: true, weight: 0.2 }),
  S('hail', '天上突然掉下好多小冰球，{a}頂著一片大葉子衝回家。', '叮叮叮叮——！', '葉子被打出好幾個洞', { weather: ['storm'], place: ['out'] }, { ...mem('被冰雹追著跑回家', 0.6, 'scared'), needs: { comfort: -0.1, energy: -0.08 } }, { cooldown: 24 * 20 }),
  S('first_bloom', '{a}發現今年的第一朵花開了，小小的，在石頭縫裡。', '啵。', '蹲在旁邊跟它說了早安', { season: ['spring'], place: ['out'], hours: [6, 12] }, { ...mem('找到今年的第一朵花', 0.75, 'happy'), moodlet: { id: 'first_bloom', text: '春天真的來了', emo: 'happy', v: 0.2, hours: 24 } }, { cooldown: 24 * 300 }),
  S('harvest_moon', '今晚的月亮又大又圓又黃，{a}覺得伸手就摸得到。', '……哇。', '真的伸手摸了一下', { season: ['autumn'], hours: [19, 24], weather: ['clear'], place: ['out'] }, { ...mem('看到又大又黃的月亮', 0.8, 'content'), moodlet: { id: 'harvest_moon', text: '月亮好近', emo: 'content', v: 0.2, hours: 24 } }, { cooldown: 24 * 300 }),
  S('last_leaf', '樹上只剩最後一片葉子，{a}看著它在風裡晃，晃了一整個下午都沒掉。', '沙……沙……', '回家前對葉子說了聲加油', { season: ['autumn'], weather: ['wind'], place: ['out'] }, { ...mem('看著最後一片葉子撐了一整個下午', 0.7, 'content'), moodlet: { id: 'last_leaf', text: '那片葉子好努力', emo: 'inspired', v: 0.15, hours: 24 } }, { cooldown: 24 * 300 }),
  S('fog_lights', '濃霧裡，{a}看到幾點小小的光在飄，走近卻什麼都沒有。', '……飄。', '回家把門鎖了兩次', { weather: ['fog'], hours: [18, 24], place: ['out'] }, { ...mem('在霧裡看到會飄的光', 0.8, 'scared'), moodlet: { id: 'fog_lights', text: '霧裡的光是什麼呢', emo: 'scared', v: -0.08, hours: 8 } }, { cooldown: 24 * 40, weight: 0.4 }),
  S('message_sand', '退潮後，沙灘上出現一行大字：「今天也要開心喔」，不知道是誰寫的。', '唰——', '{a}在旁邊也寫了一句「你也是」', { place: ['out'], hours: [6, 12] }, { ...mem('沙灘上不知名的鼓勵', 0.75, 'happy'), moodlet: { id: 'sand_msg', text: '有人叫我要開心', emo: 'happy', v: 0.18, hours: 24 } }, { cooldown: 24 * 30 }),
  S('old_key', '{a}撿到一把很舊的鑰匙，試遍了島上所有的門，都打不開。', '喀、喀……喀。', '把鑰匙穿了繩子掛在脖子上', { place: ['out'], traits: ['collector', 'curious', 'dreamer', 'scatterbrain'] }, { ...mem('撿到一把打不開任何門的鑰匙', 0.6, 'content'), counter: 'shiny' }, { once: true }),
  S('wish_coin', '{a}在井邊撿到一枚硬幣，想了想，又把它丟回井裡，許了一個願。', '叮——撲通。', '願望是秘密', { place: ['out'] }, { moodlet: { id: 'wish_coin', text: '許了一個秘密的願望', emo: 'content', v: 0.15, hours: 24 } }, { cooldown: 24 * 30 }),
  S('birthday_self', '{a}忽然想起今天是自己來到島上滿一個月的日子，偷偷給自己買了一塊蛋糕。', '噗——（吹蠟燭）', '對著蛋糕說了生日快樂', { counters: { eat: 20 } }, { ...mem('偷偷慶祝來到島上滿一個月', 0.8, 'happy'), needs: { hunger: 0.15 }, moodlet: { id: 'island_bday', text: '來島上一個月了', emo: 'happy', v: 0.2, hours: 24 } }, { once: true }),
  S('nightmare_comfort', '{a}做了惡夢，半夜醒來，{b}剛好也醒著，陪牠聊到天亮。', '嗚……——沒事了。', '天亮時兩個人都在打瞌睡', { hours: [1, 5], rel: [...CLOSE_REL] }, { aff: 0.1, fam: 0.05, needs: { comfort: 0.15, energy: -0.1 }, needsB: { energy: -0.1 }, ...mem('惡夢醒來時{b}陪著我', 0.85, 'content') }, { cooldown: 24 * 20 }),
  S('lost_forest', '{a}在森林裡迷路了，天快黑時，{b}提著燈找到了牠。', '……找到你了！', '{a}忍住不哭，但沒忍住', { place: ['out'], hours: [16, 20], rel: [...FRIENDS, 'acquaint', 'rival'] }, { aff: 0.12, fam: 0.06, ...mem('在森林迷路時{b}找到了我', 0.95, 'content') }, { cooldown: 24 * 30 }),
  S('first_snow_pair', '初雪落下的那一刻，{a}和{b}剛好在一起，同時伸手去接第一片雪。', '……啊。', '雪在兩個人的手心裡化掉了', { weather: ['snow'], place: ['out'], rel: ['crush', 'dating', 'engaged', 'married', 'close'] }, { aff: 0.1, ...mem('和{b}一起接住初雪', 0.9, 'inspired', true) }, { cooldown: 24 * 300 }),
  S('anniversary', '{a}和{b}認識的紀念日，兩個人都記得，也都準備了禮物，而且是一模一樣的東西。', '……欸？！', '笑到眼淚都出來了', { rel: ['dating', 'engaged', 'married'], fam: 0.8 }, { aff: 0.1, ...mem('紀念日和{b}送了一模一樣的禮物', 0.95, 'happy', true) }, { cooldown: 24 * 60 }),
  S('hero_save', '{b}被海浪捲走了帽子還差點跟著滑下去，{a}一把抓住了牠。', '嘩——！抓住了！', '兩個人坐在岩石上喘了好久', { place: ['out'], weather: ['wind', 'storm'], rel: [...FRIENDS, 'acquaint', 'rival', 'tense'] }, { aff: 0.15, fam: 0.06, ...mem('從浪邊拉住了{b}', 0.95, 'scared') }, { cooldown: 24 * 40 }),
  S('quiet_goodbye', '{a}在海邊放走了一隻養好傷的小螃蟹，看牠橫著走進浪裡。', '喀喀喀……唰。', '小螃蟹回頭揮了揮鉗子', { place: ['out'], traits: ['caring', 'gentle', 'greenthumb'] }, { ...mem('送走一隻養好傷的小螃蟹', 0.75, 'content'), moodlet: { id: 'crab_bye', text: '小螃蟹回家了', emo: 'content', v: 0.15, hours: 24 } }, { once: true }),
  S('star_named', '{a}在星圖上找到一顆沒有名字的星星，決定用朋友的名字幫它命名。', '……就叫它這個吧。', '每晚都要找它一次', { hours: [20, 3], weather: ['clear'], traits: ['stargazer', 'dreamer'] }, { ...mem('幫一顆星星取了名字', 0.85, 'inspired'), counter: 'stars' }, { once: true }),
  S('storm_night', '暴風雨的晚上，{a}家的屋頂漏水，{b}冒著雨跑來幫忙，兩個人拿著盆子接了一整晚。', '滴、咚、滴、咚', '天亮時盆子排成一排', { weather: ['storm'], hours: [19, 4], rel: [...FRIENDS] }, { aff: 0.1, fam: 0.06, needs: { energy: -0.12 }, needsB: { energy: -0.12 }, ...mem('暴風雨夜{b}來幫我接漏水', 0.85, 'content') }, { cooldown: 24 * 30 }),
  S('big_wave', '一道大浪打上岸，{a}來不及跑，全身濕透，手上還多了一隻小魚。', '嘩啦啦啦——！', '把小魚放回海裡才開始擰衣服', { place: ['out'], weather: ['wind', 'storm', 'cloudy'] }, { ...mem('被大浪打中還撈到一隻魚', 0.6, 'embarrassed'), needs: { hygiene: -0.15, comfort: -0.1 } }, { cooldown: 24 * 30 }),
  S('ten_walks', '{a}今天走了島上最長的一條路，走到盡頭才發現，原來可以看到另一座島。', '……那是？', '決定總有一天要過去看看', { place: ['out'], counters: { explore: 10 } }, { ...mem('在島的盡頭看到了另一座島', 0.95, 'inspired'), moodlet: { id: 'other_island', text: '海的那邊還有島', emo: 'inspired', v: 0.25, hours: 48 } }, { once: true }),
  S('green_hands', '{a}種的花終於開滿了整片花圃，蝴蝶一隻接一隻飛來。', '翩、翩、翩', '站在花圃中間轉了一圈', { place: ['out'], counters: { garden: 10 }, season: ['spring', 'summer'] }, { ...mem('花圃開滿了花，蝴蝶都來了', 0.95, 'happy'), moodlet: { id: 'full_garden', text: '花圃開滿了', emo: 'happy', v: 0.28, hours: 48 } }, { once: true }),
  S('stars_hundred', '{a}已經看了好多個晚上的星星，今晚第一次不用星圖，就認出了所有星座。', '那是……那是……都認得了。', '對著天空點名', { hours: [20, 3], weather: ['clear'], counters: { stars: 8 } }, { ...mem('不用星圖也認得所有星座了', 0.9, 'inspired'), moodlet: { id: 'star_master', text: '星星都是老朋友了', emo: 'inspired', v: 0.25, hours: 48 } }, { once: true }),
  S('friend_circle', '{a}晚上數了數，島上已經有好多可以一起聊天的朋友了，忍不住笑了出來。', '嘿嘿……', '把每個名字都在心裡念了一遍', { hours: [20, 24], counters: { social: 15 } }, { ...mem('發現自己有好多朋友', 0.85, 'happy'), moodlet: { id: 'many_friends', text: '我有好多朋友', emo: 'happy', v: 0.25, hours: 48 } }, { once: true }),
  S('echo_cave', '{a}在海邊的小洞穴裡喊了一聲，洞穴把聲音還給牠好多次，最後一次好像換了一個人的聲音。', '喂——喂——喂……嗨。', '站在洞口愣了好久', { place: ['out'], traits: ['curious', 'jester', 'dreamer', 'outdoorsy'] }, { ...mem('洞穴的回音好像有人回答', 0.75, 'scared'), needs: { curiosity: 0.2 } }, { once: true }),
  S('kite_free', '{a}的風箏線斷了，風箏一路往海上飛，越飛越小。{a}看著它，忽然覺得也沒關係。', '呼——……', '揮手揮到看不見', { place: ['out'], weather: ['wind'] }, { ...mem('看著斷線的風箏飛向海的那一邊', 0.7, 'content'), moodlet: { id: 'kite_free', text: '風箏去旅行了', emo: 'content', v: 0.12, hours: 24 } }, { cooldown: 24 * 60 }),
  S('rain_song', '雨打在屋頂、水桶、葉子上，{a}忽然聽出那是一首歌，跟著哼了一整個下午。', '叮、咚、啪、嗒——', '把旋律寫在牆上', { weather: ['rain'], place: ['home'], traits: ['rainlover', 'dreamer', 'stargazer', 'gentle'] }, { ...mem('從雨聲裡聽到一首歌', 0.8, 'inspired'), moodlet: { id: 'rain_song', text: '雨在唱歌', emo: 'inspired', v: 0.22, hours: 24 } }, { cooldown: 24 * 30 }),
  S('reconcile_gift', '{a}和{b}好一陣子沒說話了，今天{a}在{b}門口放了一顆對方最喜歡的果子，沒有留名字。', '叩……（輕輕放下）', '{b}一看就知道是誰', { rel: ['tense', 'ex', 'divorced', 'rival'], traits: ['gentle', 'caring', 'peacemaker', 'meek', 'shy'] }, { aff: 0.12, ...mem('偷偷放了一顆果子在{b}門口', 0.8, 'content') }, { cooldown: 24 * 30 }),
];
