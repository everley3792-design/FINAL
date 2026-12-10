/**
 * 日常事件 — small, observed moments. Mostly alone; a few happen to two who
 * are near each other. Each one is tied to something real (the hour, the
 * weather, a habit, a trait, a need) so it reads as *this* character's day.
 */
import type { EventDef, EventEffect, EventWhen } from './schema';

const D = (id: string, text: string, sfx: string, note: string, when?: EventWhen, effect?: EventEffect, o: Partial<EventDef> = {}): EventDef =>
  ({ id: `d:${id}`, category: 'daily', cast: /\{b\}/.test(text) ? 2 : 1, weight: 1, cooldown: 36, text, sfx, note, when, effect, ...o });

const H = (from: number, to: number): EventWhen => ({ hours: [from, to] });
const OUT: EventWhen = { place: ['out'] };
const HOME: EventWhen = { place: ['home'] };
const DRY = ['clear', 'cloudy', 'wind'];
const m = (id: string, text: string, emo: NonNullable<EventEffect['moodlet']>['emo'], v: number, hours = 3) => ({ moodlet: { id, text, emo, v, hours } });

export const DAILY: EventDef[] = [
  // ---- mornings
  D('stretch', '{a}起床後伸了一個好長好長的懶腰，尾巴都抖直了。', '嗯——啊', '伸展到腳尖都在發抖', { ...H(5, 9) }, { needs: { energy: 0.05 } }),
  D('bedhead', '{a}頂著一頭亂翹的毛走出門，自己完全沒發現。', '翹——', '頭頂有一撮毛指向天空', { ...H(5, 10), ...OUT, notTraits: ['neat'] }),
  D('mirror_face', '{a}對著鏡子做了好幾個鬼臉，最後被自己逗笑。', '噗哈', '對著鏡子做了個鬼臉', { ...H(6, 11), ...HOME }, m('mirror', '早上心情不錯', 'happy', 0.08)),
  D('early_dew', '{a}一早就出門，踩著草地上的露水走了一圈。', '沙沙沙', '腳底板濕透了也不在意', { ...H(5, 8), ...OUT, traits: ['earlybird'] }, { needs: { comfort: 0.05, curiosity: 0.05 } }),
  D('snooze', '{a}按掉了第三次「再五分鐘」。', '嗚……', '被窩說不要走', { ...H(6, 10), ...HOME, traits: ['sleepy', 'nightowl'] }, { needs: { energy: 0.08 } }),
  D('breakfast_burn', '{a}想煎個蛋，結果煎成了一塊黑黑的東西。', '滋——焦', '盯著平底鍋沉默了三秒', { ...H(6, 11), ...HOME, traits: ['kitchendisaster'] }, m('burnt', '早餐燒焦了', 'grumpy', -0.06, 2)),
  D('perfect_toast', '{a}烤出了一片完美的金黃色吐司，拍了好久才捨得吃。', '喀滋', '把吐司舉高對著光欣賞', { ...H(6, 11), ...HOME, traits: ['chef', 'foodie'] }, { needs: { hunger: 0.15 }, ...m('toast', '完美的吐司', 'happy', 0.1) }),
  D('sunrise', '{a}坐在海邊看日出，太陽一點一點爬上來。', '……哇', '眼睛被照得金金的', { ...H(5, 7), ...OUT, weather: ['clear'] }, m('sunrise', '看到了日出', 'inspired', 0.15, 6)),
  D('morning_greet', '{a}對著早晨的太陽大聲說了句「早安！」', '早——安！', '回聲傳回來，又說了一次', { ...H(6, 9), ...OUT, traits: ['sunny', 'chatty'] }),
  D('slow_start', '{a}早上什麼都不想做，抱著杯子發呆了半小時。', '呼——', '杯子裡的茶已經涼了', { ...H(6, 11), traits: ['couch', 'procrastinator', 'sleepy'] }, { needs: { comfort: 0.08 } }, { dur: 30 }),
  // ---- around the island
  D('ant_line', '{a}趴在地上觀察螞蟻搬家，看得目不轉睛。', '……嗯嗯', '幫一隻掉隊的螞蟻加油', { ...H(8, 17), ...OUT, weather: DRY }, { needs: { curiosity: 0.12 } }, { dur: 20 }),
  D('shiny_stone', '{a}在島的角落撿到一顆亮晶晶的石頭，偷偷收進口袋。', '叮', '口袋又鼓了一點', { ...H(7, 18), ...OUT }, { counter: 'shiny', needs: { curiosity: 0.08 } }),
  D('cloud_shapes', '{a}躺在草地上看雲，說有一朵像魚、一朵像鬆餅。', '咻——', '第三朵雲說不出像什麼', { ...H(9, 17), ...OUT, weather: ['clear', 'cloudy'] }, { needs: { comfort: 0.06, solitude: 0.06 } }, { dur: 25 }),
  D('butterfly_chase', '{a}追著一隻蝴蝶跑了半個島，最後蝴蝶停在了牠的鼻子上。', '啪噠啪噠', '鬥雞眼地盯著鼻尖', { ...H(9, 17), ...OUT, season: ['spring', 'summer'], weather: DRY }, { needs: { fun: 0.12, energy: -0.05 } }),
  D('wind_hat', '一陣風把{a}的耳朵吹得翻了過去。', '呼咻——', '用爪子把耳朵壓回來', { ...OUT, weather: ['wind'] }),
  D('fog_lost', '霧太大了，{a}在自己家門口繞了兩圈才找到門。', '咦……？', '一臉「這不是我家嗎」', { ...OUT, weather: ['fog'] }, m('foggy', '在霧裡迷路了一下', 'embarrassed', -0.03, 2)),
  D('puddle_jump', '{a}看到水坑就忍不住跳了進去。', '啪嚓！', '尾巴尖濕了一截', { ...OUT, weather: ['rain'], notTraits: ['neat'] }, { needs: { fun: 0.1, hygiene: -0.1 } }),
  D('rain_window', '{a}趴在窗邊聽雨，數著玻璃上流下來的水珠。', '滴答滴答', '數到四十七就忘了', { ...HOME, weather: ['rain', 'storm'] }, { needs: { comfort: 0.1, solitude: 0.08 } }, { dur: 40 }),
  D('thunder_hide', '打雷了！{a}一溜煙鑽到桌子底下。', '轟隆——', '只露出一截發抖的尾巴', { weather: ['storm'], traits: ['timid', 'fragile', 'shy'] }, m('thunder', '打雷好可怕', 'scared', -0.12, 2)),
  D('snow_angel', '{a}倒在雪地上揮手揮腳，壓出一個雪天使。', '沙——沙——', '起來時背上全是雪', { ...OUT, weather: ['snow'] }, { needs: { fun: 0.15, comfort: -0.05 } }),
  D('snow_taste', '{a}張開嘴接雪花，冰得縮了一下脖子。', '嘶——', '又接了第二片', { ...OUT, weather: ['snow'] }, { needs: { fun: 0.06 } }),
  D('first_flower', '{a}發現今年第一朵開花的小草，蹲著看了好久。', '啊……', '鼻子湊得好近好近', { ...OUT, season: ['spring'], ...H(8, 17) }, m('flower', '今年第一朵花', 'happy', 0.12, 8), { once: false, cooldown: 24 * 20 }),
  D('cicada', '蟬叫得好大聲，{a}學著叫了兩聲，覺得自己學得很像。', '唧——唧——', '其實一點都不像', { ...OUT, season: ['summer'], ...H(10, 18) }),
  D('leaf_pile', '{a}把落葉掃成一堆，然後整隻跳了進去。', '嘩啦——', '從葉子堆裡探出頭', { ...OUT, season: ['autumn'], weather: DRY }, { needs: { fun: 0.12, hygiene: -0.05 } }),
  D('cold_paws', '{a}的腳掌凍得冰冰的，一直往暖和的地方挪。', '嘶嘶', '把腳掌塞到肚子底下', { season: ['winter'], ...OUT }, { needs: { comfort: -0.05 } }),
  D('sea_shell', '{a}在沙灘上撿到一個粉紅色的貝殼，貼在耳朵上聽了好久。', '嗡……', '說聽到了大海在說話', { ...OUT, ...H(7, 18) }, { counter: 'shells', ...m('shell', '撿到漂亮的貝殼', 'happy', 0.08) }),
  D('wave_run', '{a}跟海浪玩你追我跑，被最後一道浪追上了。', '嘩——啪', '腳全濕了還在笑', { ...OUT, weather: DRY, season: ['summer', 'spring'] }, { needs: { fun: 0.12, hygiene: -0.08 } }),
  D('crab', '一隻小螃蟹橫著走過{a}面前，{a}也試著橫著走。', '喀喀喀', '走了三步就絆倒', { ...OUT, ...H(8, 18) }, { needs: { fun: 0.08 } }),
  D('bird_talk', '{a}對著樹上的小鳥說了好長一段話，小鳥歪著頭聽。', '啾？', '小鳥飛走前回了一聲', { ...OUT, ...H(6, 17), traits: ['chatty', 'gentle', 'dreamer'] }, { needs: { social: 0.05 } }),
  D('stick_find', '{a}撿到一根形狀完美的樹枝，揮來揮去當成魔法杖。', '咻咻', '對著石頭施了一個魔法', { ...OUT, ...H(8, 18) }, { needs: { fun: 0.08 } }),
  // ---- habits paying off (counters)
  D('green_thumb', '{a}種的花今天開了，比想像中還要大朵。', '啵', '偷偷跟花說了謝謝', { counters: { garden: 4 }, ...OUT, season: ['spring', 'summer', 'autumn'] }, { ...m('bloom', '種的花開了', 'inspired', 0.2, 12), memory: { text: '親手種的花開了', importance: 0.6, emo: 'happy' } }, { cooldown: 24 * 6, star: true }),
  D('book_done', '{a}終於看完了那本很厚的書，闔上書的時候嘆了一口氣。', '啪。', '還沉浸在故事裡出不來', { counters: { work: 5 }, traits: ['curious', 'dreamer', 'homebody'] }, { needs: { curiosity: 0.2 }, ...m('book', '看完了一本好書', 'inspired', 0.15, 8) }, { cooldown: 24 * 4 }),
  D('runner_high', '{a}跑完一圈島，氣喘吁吁卻笑得很開心。', '哈、哈、哈', '說明天要跑兩圈', { counters: { exercise: 3 }, ...OUT, weather: DRY }, { needs: { energy: -0.1, fun: 0.1 }, ...m('run', '跑完步神清氣爽', 'content', 0.12, 5) }),
  D('star_name', '{a}給一顆星星取了名字，還寫在小本子上。', '沙沙', '名字取得非常隆重', { counters: { stars: 2 }, ...H(20, 24), ...OUT, weather: ['clear'] }, { memory: { text: '幫一顆星星取了名字', importance: 0.5, emo: 'inspired' } }, { cooldown: 24 * 5 }),
  D('collector', '{a}把撿來的石頭和貝殼排成一排，一個一個介紹給自己聽。', '叮、叮、叮', '最喜歡的那顆擺在正中間', { counters: { shiny: 3 }, ...HOME }, { needs: { fun: 0.1, solitude: 0.05 } }),
  D('tidy_spree', '{a}突然開始大掃除，連桌腳都擦得發亮。', '刷刷刷', '停下來時發現天黑了', { traits: ['neat', 'workaholic'], ...HOME }, { needs: { comfort: 0.15, energy: -0.1 }, counter: 'tidy' }, { dur: 90 }),
  D('mess_mountain', '{a}的房間堆成了一座小山，牠說這是「有系統的亂」。', '喀啦', '從山裡挖出了昨天的襪子', { traits: ['messy', 'scatterbrain'], ...HOME }),
  D('lost_key', '{a}找了半天的東西，原來就在自己頭上。', '……啊', '默默把它拿下來', { traits: ['scatterbrain', 'hasty'] }, m('found', '找到了！', 'embarrassed', 0.02, 1)),
  D('daydream_walk', '{a}邊走邊發呆，直直撞上了一棵樹。', '咚！', '跟樹說了聲對不起', { traits: ['dreamer', 'scatterbrain'], ...OUT }, { needs: { comfort: -0.03 } }),
  D('procrast', '{a}說「等一下就做」，然後睡了一個午覺。', '呼嚕', '「等一下」還沒到', { traits: ['procrastinator', 'couch'], ...H(12, 17) }, { needs: { energy: 0.1 } }),
  D('overwork', '{a}一直忙到忘了吃飯，肚子叫得整個島都聽得到。', '咕嚕嚕嚕', '這才想起來早餐也沒吃', { traits: ['workaholic'], needs: { hunger: [0, 0.4] } }, m('forgot_meal', '忙到忘了吃飯', 'hungry', -0.05, 2)),
  // ---- feelings in the body
  D('hungry_growl', '{a}的肚子突然大叫了一聲，嚇了自己一跳。', '咕——嚕', '假裝那不是自己的肚子', { needs: { hunger: [0, 0.3] } }),
  D('yawn_chain', '{a}打了一個超大的哈欠，嘴巴張得可以塞進一顆蘋果。', '哈啊——', '眼角擠出一滴眼淚', { needs: { energy: [0, 0.3] } }),
  D('itchy', '{a}癢得在地上打滾，滾到一半忘了是哪裡癢。', '蹭蹭蹭', '最後抓了抓耳朵', { needs: { hygiene: [0, 0.35] } }),
  D('bored_spin', '{a}無聊到原地追自己的尾巴，轉了七圈。', '轉轉轉', '停下來的時候頭好暈', { needs: { fun: [0, 0.3] } }, { needs: { fun: 0.08 } }),
  D('lonely_look', '{a}坐在門口，望著大家平常聚會的地方。', '……', '尾巴輕輕拍著地板', { needs: { social: [0, 0.3] } }, m('waiting', '想找人說說話', 'lonely', -0.05, 2)),
  D('too_many', '{a}今天說了太多話，躲到角落去充電了。', '呼……', '把自己捲成一顆球', { needs: { solitude: [0, 0.3] }, traits: ['shy', 'loner', 'aloof', 'homebody'] }, { needs: { solitude: 0.2 } }),
  D('curious_peek', '{a}對一個奇怪的洞好奇得不得了，把頭探進去看。', '咕嚕？', '只看到更深的黑', { needs: { curiosity: [0, 0.35] }, ...OUT }, { needs: { curiosity: 0.12 } }),
  D('comfy_spot', '{a}找到了全島最舒服的一個角落，決定今天都待在這裡。', '呼嚕嚕', '連姿勢都不想換', { emo: ['content', 'tired'] }, { needs: { comfort: 0.12 } }, { dur: 45 }),
  D('happy_hum', '{a}心情很好，一邊走一邊哼著不成調的歌。', '啦啦～啦', '自己編了第二段歌詞', { emo: ['happy', 'excited'] }),
  D('sad_sigh', '{a}嘆了一口長長的氣，連耳朵都垂下來了。', '唉——', '好像想到了什麼', { emo: ['sad', 'lonely'] }),
  D('grump_kick', '{a}氣呼呼地踢了一顆小石子，石子滾回來撞到牠的腳。', '叩！', '更氣了', { emo: ['grumpy'] }, m('grr', '石頭也跟我作對', 'grumpy', -0.04, 1)),
  D('sick_blanket', '{a}裹著毯子，鼻子紅紅的，喝了一大杯熱水。', '咕嘟咕嘟', '連毯子都在打噴嚏', { emo: ['sick'] }, { needs: { comfort: 0.1 } }),
  D('inspired_scribble', '{a}突然有了靈感，抓起筆在紙上畫個不停。', '唰唰唰', '畫完自己也看不懂', { emo: ['inspired', 'excited'] }, { needs: { fun: 0.1, curiosity: 0.08 } }),
  // ---- home life
  D('tea_time', '{a}泡了一壺茶，配了兩塊餅乾。', '咕嘟——', '先聞了好久才喝', { ...HOME, ...H(14, 18) }, { needs: { comfort: 0.1, hunger: 0.05 } }),
  D('blanket_fort', '{a}用毯子和枕頭蓋了一座堡壘，宣布這裡是牠的王國。', '窸窸窣窣', '王國只有一個國民', { ...HOME, traits: ['homebody', 'couch', 'dreamer'] }, { needs: { fun: 0.1, comfort: 0.1 } }),
  D('sock_war', '{a}的兩隻襪子不見了一隻，懷疑是被家具吃掉了。', '嗯？', '瞪著沙發底下', { ...HOME }),
  D('night_snack', '{a}半夜偷偷爬起來吃點心，被冰箱的光照得一臉心虛。', '喀噠', '嘴邊還有餅乾屑', { ...HOME, hours: [0, 3], traits: ['foodie', 'nightowl'] }, { needs: { hunger: 0.15 } }),
  D('plant_talk', '{a}對著窗台上的盆栽說今天發生的事。', '嗯、嗯', '盆栽好像點了點頭', { ...HOME, traits: ['greenthumb', 'gentle', 'loner'] }, { needs: { social: 0.04, solitude: 0.05 } }),
  D('cook_new', '{a}試做了一道新料理，味道……很有創意。', '滋滋——', '吃第一口時表情很複雜', { ...HOME, ...H(11, 20) }, { needs: { hunger: 0.12, curiosity: 0.08 } }),
  D('rearrange', '{a}把家具搬來搬去，最後又搬回原來的位置。', '嘿咻——', '說這樣比較好', { ...HOME, traits: ['neat', 'curious', 'hasty'] }, { needs: { energy: -0.08 } }, { dur: 60 }),
  D('bath_song', '{a}在浴缸裡大聲唱歌，泡泡都被震飛了。', '啦啦啦～噗', '唱到高音破了', { ...HOME, needs: { hygiene: [0, 0.6] } }, { needs: { hygiene: 0.1, fun: 0.06 } }),
  D('lamp_moth', '一隻小飛蛾繞著燈飛，{a}看得頭跟著轉。', '嗡嗡', '轉到脖子痠', { ...HOME, hours: [19, 24] }),
  D('night_owl_work', '大家都睡了，{a}還精神百倍地在做自己的事。', '喀、喀', '時鐘說已經很晚了', { traits: ['nightowl'], hours: [22, 3] }, { needs: { curiosity: 0.1, solitude: 0.1 } }),
  // ---- evenings & nights
  D('sunset_watch', '{a}坐著看夕陽，影子被拉得長長的。', '……', '一直看到最後一點橘色消失', { ...H(17, 19), ...OUT, weather: ['clear', 'cloudy'] }, m('sunset', '好美的夕陽', 'content', 0.1, 4)),
  D('firefly', '{a}看到一隻螢火蟲，屏住呼吸不敢動。', '……', '螢火蟲停在牠耳朵上', { ...H(19, 23), ...OUT, season: ['summer'] }, m('firefly', '螢火蟲停在耳朵上', 'inspired', 0.12, 6)),
  D('shooting_star', '一顆流星劃過，{a}趕緊閉上眼睛許願。', '咻——', '願望說得太長，流星已經不見了', { ...H(20, 3), ...OUT, weather: ['clear'] }, { ...m('wish', '對流星許了願', 'inspired', 0.15, 12), memory: { text: '對流星許了一個願', importance: 0.55, emo: 'inspired' } }, { cooldown: 24 * 3, star: true }),
  D('moon_talk', '{a}對著月亮說了晚安，覺得月亮也回了一聲。', '晚安～', '耳朵豎起來聽', { ...H(20, 24), ...OUT }),
  D('scary_shadow', '{a}被自己的影子嚇了一跳，跳起來好高。', '哇啊！', '落地後裝作沒事', { ...H(19, 24), traits: ['timid', 'fragile', 'hasty'] }, m('spooked', '被影子嚇到', 'scared', -0.05, 1)),
  D('cant_sleep', '{a}翻來覆去睡不著，數羊數到兩百隻。', '一隻、兩隻……', '第兩百零一隻跳歪了', { hours: [22, 2], needs: { energy: [0.4, 1] }, ...HOME }),
  D('sleep_talk', '{a}說夢話：「再一塊……就一塊……」', 'zzZ', '嘴巴還在嚼', { hours: [0, 5], ...HOME }),
  D('night_wind', '夜風吹過，{a}縮了縮身子，把自己裹得更緊。', '呼——', '尾巴蓋住了鼻子', { hours: [21, 5], ...OUT }),
  // ---- two characters, small moments
  D('same_idea', '{a}和{b}同時伸手去拿同一塊點心。', '啊。', '兩個人對看了一眼，一人一半', { rel: ['acquaint', 'friend', 'close', 'crush', 'dating', 'married'] }, { aff: 0.02, needs: { hunger: 0.05 }, needsB: { hunger: 0.05 } }),
  D('echo_sneeze', '{a}打了一個噴嚏，{b}也跟著打了一個。', '哈啾！哈啾！', '兩個人都愣住了', {}, { aff: 0.01 }),
  D('step_on_tail', '{a}不小心踩到{b}的尾巴。', '喵嗚！', '{a}連說了五次對不起', { rel: ['acquaint', 'friend', 'close', 'tense', 'rival'] }, { aff: -0.01 }),
  D('lean_nap', '{a}和{b}靠在一起打盹，不知道是誰先睡著的。', 'zzZ……zzZ', '呼吸的節奏一模一樣', { rel: ['friend', 'close', 'crush', 'dating', 'engaged', 'married'], hours: [12, 17] }, { aff: 0.03, needs: { energy: 0.08 }, needsB: { energy: 0.08 } }, { dur: 30 }),
  D('help_reach', '{a}幫{b}搆到了放在高處的東西。', '嘿——咻', '{b}說了好幾次謝謝', { rel: ['acquaint', 'friend', 'close', 'crush', 'dating', 'married'] }, { aff: 0.03, fam: 0.02 }),
  D('rain_share', '下雨了，{a}把葉子撐在{b}的頭上。', '滴滴答答', '自己的半邊身體都濕了', { weather: ['rain'], ...OUT, rel: ['friend', 'close', 'crush', 'dating', 'engaged', 'married'] }, { aff: 0.05, moodletB: { id: 'rain_care', text: '{a}幫我撐葉子', emo: 'content', v: 0.12, hours: 4 } }),
  D('race', '{a}突然喊「比賽跑到樹那邊！」，{b}立刻衝了出去。', '咻——！', '兩個人都說自己贏了', { ...OUT, weather: DRY, rel: ['friend', 'close', 'rival', 'crush'] }, { needs: { fun: 0.12, energy: -0.08 }, needsB: { fun: 0.12, energy: -0.08 }, fam: 0.02 }),
  D('stare_contest', '{a}和{b}比賽誰先眨眼。', '……………', '最後是一隻蒼蠅分出了勝負', { rel: ['friend', 'close', 'rival'] }, { needs: { fun: 0.08 }, needsB: { fun: 0.08 } }),
  D('rival_snort', '{a}經過{b}身邊時，故意用力哼了一聲。', '哼！', '{b}也哼了回去', { rel: ['rival', 'tense'] }, { aff: -0.01 }),
  D('rival_respect', '{a}偷偷看{b}練習，心裡其實有點佩服。', '……嘖', '嘴上絕對不會承認', { rel: ['rival'] }, { aff: 0.02 }),
  D('hand_warm', '天冷了，{a}把爪子塞到{b}的手心裡取暖。', '呼——', '兩個人的耳朵都紅了', { season: ['winter', 'autumn'], rel: ['crush', 'dating', 'engaged', 'married'] }, { aff: 0.04, needs: { comfort: 0.08 }, needsB: { comfort: 0.08 } }),
  D('couple_walk', '{a}和{b}沿著海邊散步，影子緊緊挨在一起。', '沙、沙', '誰都沒有說話，卻一直在笑', { ...OUT, ...H(16, 20), rel: ['dating', 'engaged', 'married'] }, { aff: 0.04, ...m('walk_love', '和{b}散步', 'content', 0.15, 4), moodletB: { id: 'walk_love', text: '和{a}散步', emo: 'content', v: 0.15, hours: 4 } }, { dur: 40 }),
  D('crush_glance', '{a}偷看{b}，被發現了，趕緊假裝在看天空。', '咻——', '天空上什麼都沒有', { rel: ['crush', 'friend'] }, m('caught', '偷看被發現了', 'embarrassed', -0.02, 1)),
  D('married_chores', '{a}和{b}分工做家事，一個洗碗一個擦乾。', '嘩啦、沙沙', '默契好到不用講話', { ...HOME, rel: ['married', 'engaged'] }, { aff: 0.03, needs: { comfort: 0.06 }, needsB: { comfort: 0.06 } }),
  D('teach_trick', '{a}教{b}一個新把戲：用鼻子頂著葉子走路。', '嘿嘿——啪', '{b}第五次終於成功', { rel: ['friend', 'close', 'acquaint'] }, { fam: 0.03, needs: { fun: 0.08 }, needsB: { fun: 0.1 } }),
  D('cold_shoulder', '{a}和{b}擦身而過，誰都沒看誰一眼。', '……', '空氣冷得像冬天', { rel: ['tense', 'ex', 'divorced'] }),
  D('ex_memory', '{a}看到{b}，想起了以前一起看過的星星。', '……', '然後轉過頭去', { rel: ['ex', 'divorced'] }, m('wistful', '想起以前', 'sad', -0.05, 3)),
  D('share_umbrella_snack', '{a}把最後一塊點心掰成兩半，大的那一半給了{b}。', '喀', '{b}假裝沒發現大小不一樣', { rel: ['friend', 'close', 'crush', 'dating', 'married'], notTraits: ['possessive'] }, { aff: 0.04, needsB: { hunger: 0.08 } }),
  D('morning_wave', '{a}一出門就看到{b}，用力揮了揮手。', '早——！', '{b}揮得更用力', { ...H(6, 10), ...OUT, rel: ['acquaint', 'friend', 'close', 'crush', 'dating', 'married'] }, { fam: 0.02 }),
  D('copycat', '{a}發現{b}在學自己走路的樣子。', '噗——', '兩個人一起學起了第三個人', { rel: ['friend', 'close', 'rival'] }, { needs: { fun: 0.06 }, needsB: { fun: 0.06 } }),
  D('night_talk', '{a}和{b}聊到半夜，誰都捨不得先說晚安。', '嘻嘻……', '最後是月亮先下班', { hours: [21, 2], rel: ['close', 'crush', 'dating', 'engaged', 'married'] }, { aff: 0.05, fam: 0.03, needs: { energy: -0.08, social: 0.12 }, needsB: { energy: -0.08, social: 0.12 } }, { dur: 120, star: true }),
  D('bug_fear', '一隻甲蟲爬過，{a}躲到{b}身後。', '咿——！', '{b}把甲蟲請到了草叢裡', { traits: ['timid', 'fragile', 'shy'], rel: ['friend', 'close', 'crush', 'dating', 'married'] }, { aff: 0.03 }),
  D('fix_together', '{a}和{b}一起修好了被風吹壞的籬笆。', '叩叩叩', '修完還在上面畫了兩張笑臉', { ...OUT, rel: ['friend', 'close', 'acquaint', 'dating', 'married'] }, { fam: 0.04, aff: 0.02, needs: { energy: -0.05 }, needsB: { energy: -0.05 } }),
  D('sing_along', '{a}開始唱歌，{b}在旁邊打拍子。', '啦～啪、啪', '唱到最後兩個人都在亂唱', { rel: ['friend', 'close', 'crush', 'dating', 'married'], traits: ['sunny', 'chatty', 'jester', 'showoff'] }, { needs: { fun: 0.1 }, needsB: { fun: 0.1 }, aff: 0.02 }),
  D('lost_together', '{a}和{b}一起去找一條新的路，結果繞回了原地。', '欸？', '兩個人笑到坐在地上', { ...OUT, ...H(9, 17), rel: ['friend', 'close', 'acquaint', 'crush'] }, { fam: 0.03, needs: { curiosity: 0.08 }, needsB: { curiosity: 0.08 } }),
  D('gift_flower', '{a}摘了一朵小花，害羞地遞給{b}。', '……給你', '{b}把花插在耳朵上', { ...OUT, season: ['spring', 'summer'], rel: ['crush', 'dating', 'friend', 'close'] }, { aff: 0.05, moodletB: { id: 'flower_gift', text: '收到{a}的小花', emo: 'happy', v: 0.15, hours: 8 } }),
  D('tickle', '{a}偷襲搔{b}的癢，{b}笑到滾在地上。', '嘻哈哈哈哈', '{b}發誓要報仇', { rel: ['friend', 'close', 'dating', 'married'], notTraits: ['touchshy'] }, { needs: { fun: 0.1 }, needsB: { fun: 0.12 } }),
  D('quiet_company', '{a}和{b}各做各的事，卻一直待在同一個房間。', '……', '偶爾抬頭確認對方還在', { rel: ['close', 'married', 'engaged', 'dating'], traits: ['shy', 'loner', 'aloof', 'homebody', 'gentle'] }, { aff: 0.02, needs: { solitude: 0.05, social: 0.05 }, needsB: { solitude: 0.05, social: 0.05 } }, { dur: 60 }),
];
