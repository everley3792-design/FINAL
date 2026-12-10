/**
 * 互動事件 — two characters who happen to be near each other. What can happen
 * depends on where the two stand (stranger → married, rival, ex…), on who
 * {a} is (traits, mood), and on the hour and weather. Every entry moves the
 * relationship a little in a direction that fits it; none is a renamed copy.
 */
import type { RelState } from '../sim/life';
import type { EventDef, EventEffect, EventWhen } from './schema';

const I = (id: string, text: string, sfx: string, note: string, when: EventWhen = {}, effect: EventEffect = {}, o: Partial<EventDef> = {}): EventDef =>
  ({ id: `i:${id}`, category: 'interaction', cast: 2, weight: 1, cooldown: 48, text, sfx, note, when, effect: { fam: 0.02, ...effect }, ...o });

const NEW: RelState[] = ['stranger', 'acquaint'];
const PALS: RelState[] = ['acquaint', 'friend', 'close'];
const FRIENDS: RelState[] = ['friend', 'close', 'crush', 'dating', 'engaged', 'married'];
const CLOSE: RelState[] = ['close', 'crush', 'dating', 'engaged', 'married'];
const LOVE: RelState[] = ['dating', 'engaged', 'married'];
const SOUR: RelState[] = ['tense', 'rival'];
const PAST: RelState[] = ['ex', 'divorced'];
const OUT: EventWhen = { place: ['out'] };
const HOME: EventWhen = { place: ['home'] };
const DRY = ['clear', 'cloudy', 'wind'];
const mo = (id: string, text: string, emo: NonNullable<EventEffect['moodlet']>['emo'], v: number, hours = 4) => ({ id, text, emo, v, hours });

export const INTERACTIONS: EventDef[] = [
  // ---- first steps: strangers and new faces
  I('nod', '{a}和{b}在路上擦肩而過，互相點了點頭。', '嗯。', '點頭的角度一模一樣', { rel: NEW, ...OUT }, { fam: 0.03 }),
  I('name_ask', '{a}鼓起勇氣問了{b}的名字，然後在心裡念了三遍。', '那、那個……', '問完就小跑步離開', { rel: ['stranger'], traits: ['shy', 'timid', 'meek'] }, { fam: 0.05, moodlet: mo('brave_hi', '終於開口打招呼了', 'happy', 0.1) }),
  I('loud_hi', '{a}隔著老遠就對{b}大喊「嗨——！」，{b}嚇得跳了一下。', '嗨——！', '揮手揮到整個身體都在晃', { rel: NEW, ...OUT, traits: ['chatty', 'sunny', 'jester'] }, { fam: 0.05, aff: 0.02 }),
  I('same_snack', '{a}發現{b}手上拿的點心跟自己的一模一樣，兩個人對看了一眼。', '啊。', '默默把點心舉起來比了比', { rel: NEW }, { fam: 0.04, aff: 0.03 }),
  I('help_carry', '{a}看到{b}抱著一大堆東西，順手幫忙拿了一半。', '嘿咻', '走到門口才發現不順路', { rel: NEW, ...OUT, traits: ['caring', 'gentle', 'generous', 'peacemaker'] }, { fam: 0.05, aff: 0.05 }),
  I('wrong_name', '{a}很熱情地叫了{b}一聲——叫錯名字了。', '欸……？', '空氣凝固了大約兩秒', { rel: ['acquaint'] }, { fam: 0.03, moodlet: mo('wrong_name', '叫錯名字了好丟臉', 'embarrassed', -0.08, 3) }),
  I('shelter_share', '突然下雨，{a}和{b}擠在同一片屋簷下，誰都沒說話。', '滴答、滴答', '兩個人的肩膀越靠越近', { rel: NEW, weather: ['rain', 'storm'], ...OUT }, { fam: 0.06, aff: 0.03 }),
  I('stare_contest', '{a}和{b}對上眼之後，誰都不肯先移開視線。', '……', '最後兩個人同時笑出來', { rel: PALS }, { fam: 0.04, aff: 0.03, needs: { fun: 0.06 }, needsB: { fun: 0.06 } }),

  // ---- friends being friends
  I('high_five', '{a}和{b}來了一個響亮的擊掌。', '啪！', '手心都紅了', { rel: FRIENDS }, { aff: 0.02, needs: { social: 0.08 }, needsB: { social: 0.08 } }),
  I('secret_handshake', '{a}和{b}練出了一套只有兩個人知道的握手方式。', '啪、啪、咚、咻', '第七個動作每次都失敗', { rel: ['friend', 'close'], fam: 0.4 }, { fam: 0.03, aff: 0.04, memory: { text: '和{b}有了專屬的握手暗號', importance: 0.6, emo: 'happy', both: true } }, { cooldown: 24 * 20 }),
  I('snack_split', '{a}把手上的點心掰成兩半，大的那一半給了{b}。', '啪嚓', '掰得一點都不平均', { rel: FRIENDS, traits: ['generous', 'caring', 'foodie'] }, { aff: 0.04, needsB: { hunger: 0.1 } }),
  I('last_bite', '{a}和{b}同時伸手去拿最後一塊餅乾。', '……！', '兩隻手僵在半空中', { rel: PALS }, { fam: 0.03, needs: { fun: 0.05 } }),
  I('tag_game', '{a}拍了{b}一下就跑：「你當鬼！」', '啪——噠噠噠', '跑到一半自己先笑岔了氣', { rel: FRIENDS, ...OUT, weather: DRY, needs: { energy: [0.35, 1] } }, { needs: { fun: 0.15, energy: -0.08 }, needsB: { fun: 0.15, energy: -0.08 } }),
  I('cloud_shapes', '{a}和{b}躺在草地上，爭論天上那朵雲像兔子還是像麵包。', '嗯……像麵包吧', '最後決定是兔子形狀的麵包', { rel: FRIENDS, ...OUT, weather: ['clear', 'cloudy'], hours: [9, 17] }, { aff: 0.03, needs: { fun: 0.1, comfort: 0.05 }, needsB: { fun: 0.1 } }),
  I('joke_flop', '{a}講了一個準備很久的笑話，{b}完全沒聽懂。', '……然後呢？', '解釋笑話的時間比笑話還長', { rel: PALS, traits: ['jester', 'chatty'] }, { fam: 0.03, moodlet: mo('joke_flop', '笑話冷場了', 'embarrassed', -0.05, 2) }),
  I('joke_hit', '{a}隨口一句話把{b}逗得笑到蹲在地上。', '噗——哈哈哈哈', '{b}笑到打嗝', { rel: FRIENDS, traits: ['jester', 'sunny', 'sharp'] }, { aff: 0.04, needsB: { fun: 0.15 }, moodletB: mo('laughed', '{a}好好笑', 'happy', 0.1) }),
  I('copycat', '{b}做什麼，{a}就學什麼，學到{b}終於忍不住轉身。', '你、不、要、學、我', '連表情都學得一模一樣', { rel: FRIENDS, traits: ['jester', 'tsundere', 'hasty'] }, { needs: { fun: 0.1 }, moodletB: mo('copied', '被{a}一直模仿', 'grumpy', -0.03, 1) }),
  I('lend_scarf', '{a}把自己的圍巾繞到{b}脖子上。', '呼——', '自己的脖子縮成一團', { rel: FRIENDS, season: ['winter', 'autumn'], ...OUT }, { aff: 0.05, needsB: { comfort: 0.12 }, moodletB: mo('scarf', '圍巾還有{a}的溫度', 'content', 0.12, 6) }),
  I('fan_wave', '太熱了，{a}拿葉子幫{b}搧風，搧著搧著兩個人都睡著了。', '啪嗒、啪嗒……呼', '葉子掉在{b}臉上', { rel: FRIENDS, season: ['summer'], hours: [11, 16] }, { aff: 0.03, needs: { energy: 0.08 }, needsB: { comfort: 0.1, energy: 0.08 } }),
  I('puddle_jump', '{a}故意跳進水坑，濺了{b}一身泥。', '啪唰！', '{b}的表情慢慢變成復仇', { rel: FRIENDS, weather: ['rain', 'cloudy'], ...OUT, traits: ['jester', 'hasty', 'rainlover', 'messy'] }, { needs: { fun: 0.12, hygiene: -0.1 }, needsB: { hygiene: -0.15, fun: 0.05 } }),
  I('snowball', '{a}一顆雪球正中{b}的後腦勺。', '咻——啪！', '接下來是十分鐘的雪球大戰', { rel: [...FRIENDS, 'rival'], weather: ['snow'], ...OUT }, { aff: 0.03, needs: { fun: 0.18, comfort: -0.05 }, needsB: { fun: 0.15 } }),
  I('snowman', '{a}和{b}合力堆了一個雪人，鼻子用的是{b}的早餐紅蘿蔔。', '沙沙——叩', '雪人有點歪，但很可愛', { rel: FRIENDS, weather: ['snow'], ...OUT }, { aff: 0.04, needs: { fun: 0.15 }, needsB: { fun: 0.15, hunger: -0.05 }, memory: { text: '和{b}一起堆了雪人', importance: 0.55, emo: 'happy', both: true } }, { cooldown: 24 * 10 }),
  I('kite', '{a}和{b}放起了風箏，線纏在一起兩次。', '呼呼——', '風箏比兩個人還開心', { rel: FRIENDS, weather: ['wind'], ...OUT }, { aff: 0.03, needs: { fun: 0.15 }, needsB: { fun: 0.15 } }),
  I('fog_lost', '霧太大，{a}和{b}拉著衣角一起找回家的路。', '欸、這邊嗎……？', '繞了兩圈回到原地', { rel: PALS, weather: ['fog'], ...OUT }, { fam: 0.05, aff: 0.03 }),
  I('thunder_hide', '打雷了，{a}一把抱住{b}的手臂不放。', '轟隆——！嗚！', '{b}假裝自己一點都不怕', { rel: FRIENDS, weather: ['storm'], traits: ['timid', 'fragile', 'clingy', 'meek'] }, { aff: 0.05, needs: { comfort: 0.1 }, moodlet: mo('thunder', '打雷好可怕', 'scared', -0.05, 1) }),
  I('stargaze_pair', '{a}指著夜空，一顆一顆告訴{b}星星的名字（有一半是自己編的）。', '那顆叫……阿明星', '{b}全部都相信了', { rel: FRIENDS, hours: [20, 2], weather: ['clear'], ...OUT, traits: ['stargazer', 'dreamer'] }, { aff: 0.04, needsB: { curiosity: 0.12 } }),
  I('shell_gift', '{a}把撿到最漂亮的貝殼送給了{b}。', '叩——', '在口袋裡藏了一整天', { rel: [...FRIENDS, 'acquaint'], ...OUT, traits: ['collector', 'generous', 'caring'] }, { aff: 0.06, moodletB: mo('shell', '{a}送我貝殼', 'happy', 0.1, 8) }),
  I('race', '「{b}，比賽跑到那棵樹！」{a}話還沒說完就先衝了。', '噠噠噠噠——', '{b}抗議犯規抗議了一路', { rel: [...FRIENDS, 'rival'], ...OUT, weather: DRY, needs: { energy: [0.4, 1] } }, { needs: { fun: 0.12, energy: -0.1 }, needsB: { fun: 0.08, energy: -0.1 } }),
  I('hum_along', '{a}哼起歌來，{b}不知不覺也跟著哼。', '嗯嗯～嗯～', '兩個人都哼走音', { rel: FRIENDS }, { aff: 0.03, needs: { comfort: 0.05 }, needsB: { comfort: 0.05 } }),
  I('quiet_bench', '{a}和{b}並排坐著，什麼也沒說，卻一點也不尷尬。', '……', '這樣就很好', { rel: ['close', 'dating', 'engaged', 'married'], fam: 0.5 }, { aff: 0.03, needs: { comfort: 0.1, solitude: 0.05 }, needsB: { comfort: 0.1 } }),
  I('advice', '{b}有心事，{a}聽完只說了一句「沒關係，我在」。', '嗯。', '{b}的肩膀鬆了下來', { rel: FRIENDS, traits: ['caring', 'gentle', 'peacemaker', 'sharp'] }, { aff: 0.06, fam: 0.04, moodletB: mo('heard', '{a}聽我說完了', 'content', 0.12, 8) }),
  I('cheer_up', '{a}看起來悶悶的，{b}做了一個超醜的鬼臉。', '噗……！', '{a}破功了', { rel: FRIENDS, emo: ['sad', 'grumpy', 'lonely', 'bored'] }, { aff: 0.05, moodlet: mo('cheered', '{b}把我逗笑了', 'happy', 0.15, 4) }),
  I('lonely_visit', '{a}一個人待了好久，{b}剛好路過，坐下來陪牠。', '欸，你也在啊', '{a}的尾巴偷偷搖了一下', { rel: [...FRIENDS, 'acquaint'], emo: ['lonely'] }, { aff: 0.05, needs: { social: 0.2 }, moodlet: mo('company', '有人陪我', 'content', 0.12, 4) }),
  I('tired_carry', '{a}累得走不動，{b}嘆了口氣，把牠背回家。', '嘿……咻', '{a}在背上睡著了', { rel: CLOSE, emo: ['tired'] }, { aff: 0.06, needs: { energy: 0.1 }, needsB: { energy: -0.1 } }),
  I('hungry_share', '{a}的肚子叫得很大聲，{b}默默遞了半顆飯糰過來。', '咕嚕嚕——', '{a}兩口就吃完了', { rel: [...FRIENDS, 'acquaint'], emo: ['hungry'] }, { aff: 0.05, needs: { hunger: 0.2 } }),
  I('sick_blanket', '{a}不舒服，{b}把毯子拿來把牠捲成一顆壽司。', '捲——捲——', '只露出一顆頭', { rel: FRIENDS, emo: ['sick'] }, { aff: 0.06, needs: { comfort: 0.15 } }),
  I('scared_hand', '{a}害怕的時候，{b}伸手握住了牠。', '……', '手心有點冒汗', { rel: CLOSE, emo: ['scared'] }, { aff: 0.07, moodlet: mo('held', '被握住手就不怕了', 'content', 0.12, 3) }),
  I('blush_tease', '{a}臉紅得像番茄，{b}故意湊過去看。', '欸～臉好紅喔～', '{a}用雙手把臉蓋起來', { rel: FRIENDS, emo: ['embarrassed'] }, { fam: 0.03, needsB: { fun: 0.08 } }),
  I('excited_share', '{a}興奮得停不下來，拉著{b}講了整整二十分鐘。', '然後然後然後——！', '{b}點頭點到脖子痠', { rel: FRIENDS, emo: ['excited', 'inspired'] }, { aff: 0.03, needs: { social: 0.12 }, needsB: { social: 0.08, energy: -0.04 } }),
  I('bored_plan', '{a}和{b}都好無聊，{a}提議：「我們來發明一個新遊戲。」', '嗯……嗯……有了！', '規則改了十一次', { rel: FRIENDS, emo: ['bored'] }, { needs: { fun: 0.15, curiosity: 0.08 }, needsB: { fun: 0.12 } }),

  // ---- who they are
  I('gossip_share', '{a}壓低聲音對{b}說：「欸，跟你說喔……」', '噓——', '說完又加了一句「不要跟別人講」', { rel: FRIENDS, traits: ['gossip', 'chatty'] }, { fam: 0.04, needs: { social: 0.1 }, needsB: { curiosity: 0.08 } }),
  I('show_trick', '{a}當著{b}的面表演了一個新學的把戲，差一點就成功了。', '看好喔——啊。', '「剛剛那個不算」', { rel: PALS, traits: ['showoff', 'jester'] }, { fam: 0.03, needs: { fun: 0.08 }, needsB: { fun: 0.1 } }),
  I('bossy_line', '{a}指揮{b}排隊、站好、不要亂動，雖然根本沒有要排什麼隊。', '一、二，站好！', '{b}乖乖站好了', { rel: PALS, traits: ['bossy'] }, { fam: 0.02, moodletB: mo('bossed', '被{a}指揮來指揮去', 'grumpy', -0.04, 2) }),
  I('tsundere_gift', '{a}把一包點心塞給{b}：「才、才不是特地買的，是多出來的！」', '哼。', '包裝上還貼著{b}的名字', { rel: [...FRIENDS, 'rival'], traits: ['tsundere'] }, { aff: 0.06, moodletB: mo('tsun', '{a}好像在害羞', 'happy', 0.1, 6) }),
  I('cling_follow', '{a}一整個下午都跟在{b}身後，{b}走到哪就跟到哪。', '噠、噠、噠', '{b}停下來，{a}也停下來', { rel: CLOSE, traits: ['clingy'] }, { aff: 0.03, needs: { social: 0.12 }, needsB: { solitude: -0.1 } }),
  I('loner_ok', '{a}難得主動走過去，在{b}旁邊坐了五分鐘，然後就走了。', '……嗯。', '這已經是最高規格的友善', { rel: PALS, traits: ['loner', 'aloof'] }, { aff: 0.05, fam: 0.04 }),
  I('shy_wave', '{a}想跟{b}揮手，舉到一半又放下，最後只動了動手指。', '（揮）', '{b}有看到，也動了動手指', { rel: PALS, traits: ['shy', 'touchshy', 'timid'] }, { aff: 0.04, fam: 0.03 }),
  I('hothead_huff', '{b}不小心踩到{a}的尾巴，{a}整個炸毛。', '嘶——！', '三秒後又自己消氣了', { rel: [...PALS, 'rival', 'tense'], traits: ['hothead', 'grumbler'] }, { aff: -0.03, moodlet: mo('tail', '尾巴被踩了', 'grumpy', -0.06, 1) }),
  I('peace_talk', '{a}看到{b}板著臉，硬是塞給牠一杯熱茶，陪牠坐到臉色好轉。', '呼——', '茶有點太燙了', { rel: [...PALS, 'tense'], traits: ['peacemaker', 'caring'], emo: ['happy', 'content', 'inspired'] }, { aff: 0.05, moodletB: mo('tea', '{a}的熱茶', 'content', 0.1, 4) }),
  I('chef_feed', '{a}做了一道新菜，第一口就餵給了{b}。', '啊——嗯！', '{b}的眼睛亮起來', { rel: FRIENDS, traits: ['chef', 'foodie'] }, { aff: 0.05, needsB: { hunger: 0.2 }, moodletB: mo('fed', '{a}做的菜好好吃', 'happy', 0.12, 6) }),
  I('disaster_feed', '{a}做了一道新菜，第一口就餵給了{b}。{b}的表情很努力。', '……嗯、很、很有特色', '吞下去花了七秒', { rel: FRIENDS, traits: ['kitchendisaster'] }, { aff: 0.02, needsB: { hunger: 0.05 }, moodletB: mo('brave_eat', '努力吃完了', 'grumpy', -0.04, 2) }),
  I('garden_help', '{a}教{b}怎麼種花，{b}把種子埋得太深了。', '挖、挖、噗', '「沒關係，它會努力長出來的」', { rel: PALS, ...OUT, traits: ['greenthumb'] }, { needsB: { curiosity: 0.1 }, fam: 0.04, counter: 'teach' }),
  I('collector_show', '{a}把收藏一件一件拿給{b}看，每一件都有一段故事。', '這個是、這個是——', '講到第三十件{b}開始打瞌睡', { rel: FRIENDS, ...HOME, traits: ['collector'] }, { fam: 0.04, needs: { fun: 0.1 }, needsB: { energy: -0.05 } }),
  I('dream_talk', '{a}跟{b}說了一個昨晚的夢，夢裡大家都會飛。', '咻——的一下喔！', '{b}聽得很認真', { rel: FRIENDS, hours: [6, 12], traits: ['dreamer'] }, { aff: 0.03, needsB: { curiosity: 0.08 } }),
  I('work_drag', '{a}還在埋頭苦幹，被{b}硬拖出去曬太陽。', '再、再一下就好——', '最後還是被拖走了', { rel: FRIENDS, ...OUT, traits: ['workaholic'], weather: ['clear'] }, { aff: 0.03, needs: { fun: 0.1, comfort: 0.05 } }),
  I('procrast_pact', '{a}和{b}約好「等一下就開始做正事」，結果聊了一下午。', '等一下就……', '等一下變成了明天', { rel: FRIENDS, traits: ['procrastinator', 'couch'] }, { needs: { fun: 0.1, social: 0.1 }, needsB: { social: 0.1 } }),
  I('scatter_lost', '{a}找鑰匙找了半天，{b}指了指牠的頭頂。', '……啊。', '鑰匙一直都在那裡', { rel: PALS, traits: ['scatterbrain'] }, { fam: 0.03, moodlet: mo('found_keys', '原來在頭上', 'embarrassed', -0.03, 1) }),
  I('neat_fix', '{a}忍不住幫{b}把翹起來的毛撥平。', '撥、撥', '撥了三次還是翹起來', { rel: FRIENDS, traits: ['neat'] }, { aff: 0.02, fam: 0.03, needsB: { hygiene: 0.05 } }),
  I('early_wake', '{a}一大早就跑去敲{b}的門。', '叩叩叩！早安——！', '{b}的回應是一聲悶哼', { rel: CLOSE, hours: [5, 8], traits: ['earlybird'] }, { needs: { social: 0.08 }, moodletB: mo('woken', '被{a}吵醒了', 'grumpy', -0.05, 2) }),
  I('night_chat', '半夜了，{a}和{b}還在聊，聊到誰先睡著誰就輸。', '……zzz', '兩個人同時輸了', { rel: CLOSE, hours: [22, 2], traits: ['nightowl', 'chatty'] }, { aff: 0.04, needs: { social: 0.12, energy: -0.08 }, needsB: { energy: -0.08 } }),
  I('rain_dance', '下雨了，{a}拉著{b}在雨裡轉圈圈。', '嘩啦——哈哈！', '{b}一開始很抗拒，後來轉得比誰都起勁', { rel: FRIENDS, weather: ['rain'], ...OUT, traits: ['rainlover', 'sunny', 'jester'] }, { aff: 0.05, needs: { fun: 0.15, hygiene: -0.08 }, needsB: { fun: 0.12, hygiene: -0.08 } }),
  I('gentle_pet', '{a}輕輕摸了摸{b}的頭。', '摸摸。', '{b}的耳朵往下垂了一點', { rel: CLOSE, traits: ['gentle', 'caring'] }, { aff: 0.04, needsB: { comfort: 0.08 } }),
  I('touchshy_flinch', '{b}突然搭上{a}的肩膀，{a}嚇得整個彈開。', '呀！', '「下次……先說一聲」', { rel: PALS, traits: ['touchshy'] }, { fam: 0.03, moodlet: mo('flinch', '被碰到嚇一跳', 'scared', -0.04, 1) }),
  I('healthy_jog', '{a}硬拉著{b}去晨跑，{b}跑了一百公尺就躺下了。', '呼、呼、呼——', '{a}在原地踏步等牠', { rel: PALS, hours: [5, 9], ...OUT, traits: ['healthy', 'outdoorsy'] }, { needs: { energy: -0.08, fun: 0.05 }, needsB: { energy: -0.12, hygiene: -0.05 } }),
  I('sulk_poke', '{a}還在生悶氣，{b}一直戳牠的臉頰。', '戳、戳、戳', '{a}忍住不笑忍得很辛苦', { rel: CLOSE, traits: ['sulky'], emo: ['grumpy', 'sad'] }, { aff: 0.04, moodlet: mo('poked', '氣不起來了', 'content', 0.08, 2) }),
  I('meek_sorry', '{a}不小心撞到{b}，道歉道了八次。', '對不起對不起對不起——', '{b}說第一次就聽到了', { rel: [...NEW, 'friend'], traits: ['meek', 'timid'] }, { fam: 0.04 }),
  I('sharp_point', '{a}一眼就看出{b}今天換了髮型。', '欸，你剪頭髮了？', '{b}很驚訝居然有人發現', { rel: FRIENDS, traits: ['sharp', 'neat'] }, { aff: 0.05, moodletB: mo('noticed', '{a}發現我剪頭髮了', 'happy', 0.12, 6) }),
  I('possess_glare', '{b}和別人聊得很開心，{a}在旁邊用力清了清喉嚨。', '咳、咳咳！', '清到真的有點喉嚨痛', { rel: CLOSE, traits: ['possessive', 'jealous'] }, { fam: 0.02, moodlet: mo('ahem', '有點吃醋', 'grumpy', -0.05, 2) }),

  // ---- romance (only where it already is, and only when romance is allowed by state)
  I('crush_glance', '{a}偷偷看了{b}一眼，被抓到了，兩個人同時轉開頭。', '……！', '耳朵燙得可以煎蛋', { rel: ['crush', 'close'], aff: 0.35 }, { aff: 0.04, moodlet: mo('caught_look', '被{b}發現在看牠', 'embarrassed', 0.05, 3) }),
  I('crush_practice', '{a}在樹後面練習要跟{b}說的話，練到{b}剛好走過來。', '你、你好啊今天天氣——', '天氣其實在下雨', { rel: ['crush'], traits: ['shy', 'timid', 'dreamer', 'meek'] }, { aff: 0.03, moodlet: mo('practice_fail', '練習被看到了', 'embarrassed', -0.04, 2) }),
  I('flower_hair', '{a}摘了一朵小花，別在{b}的耳朵旁邊。', '……好看。', '{b}一整天都不敢亂動', { rel: ['crush', 'dating', 'engaged', 'married'], season: ['spring', 'summer'], ...OUT }, { aff: 0.06, moodletB: mo('flower', '耳朵上有{a}的花', 'happy', 0.14, 8) }),
  I('hand_hold', '走著走著，{a}的手碰到了{b}的手，然後就沒有放開了。', '……', '走得比平常慢很多', { rel: LOVE, ...OUT }, { aff: 0.05, needs: { comfort: 0.08 }, needsB: { comfort: 0.08 } }),
  I('lean_shoulder', '{a}靠在{b}的肩膀上，{b}一動也不敢動。', '呼……', '{b}的手臂麻了一個小時', { rel: LOVE, ...HOME }, { aff: 0.04, needs: { comfort: 0.12, energy: 0.05 }, needsB: { comfort: 0.08 } }),
  I('cook_couple', '{a}和{b}一起做晚餐，廚房變成了戰場。', '鏘、鏘、滋——砰！', '最後吃的是泡麵', { rel: LOVE, ...HOME, hours: [17, 21] }, { aff: 0.04, needs: { fun: 0.12, hunger: 0.15 }, needsB: { fun: 0.12, hunger: 0.15 } }),
  I('love_note', '{a}在{b}的枕頭底下藏了一張小紙條。', '沙沙……', '紙條上只畫了一顆歪歪的愛心', { rel: LOVE }, { aff: 0.06, moodletB: mo('note', '找到{a}的小紙條', 'happy', 0.15, 12) }),
  I('pet_names', '{a}脫口叫了{b}一個超肉麻的暱稱，兩個人都愣住了。', '寶、寶……', '那個暱稱從此被封印', { rel: LOVE }, { aff: 0.03, moodlet: mo('cringe', '剛剛那個不算', 'embarrassed', -0.03, 2) }),
  I('couple_spat', '{a}和{b}為了牙膏要從中間擠還是從尾巴擠吵了一架。', '從、尾、巴！', '吵完一起去買了兩條牙膏', { rel: ['dating', 'engaged', 'married'], ...HOME }, { fam: 0.03, aff: -0.02, needs: { fun: 0.03 } }),
  I('anniv_forget', '{a}忽然想起今天好像是和{b}的什麼紀念日，慌忙去摘了一把花。', '慌慌慌——', '花裡混了一株蒲公英', { rel: ['dating', 'engaged', 'married'], traits: ['scatterbrain', 'procrastinator', 'hasty'] }, { aff: 0.04, moodletB: mo('flowers', '收到一把花', 'happy', 0.1, 8) }, { cooldown: 24 * 15 }),
  I('blanket_steal', '半夜，{a}把被子全捲走了，{b}在旁邊縮成一團。', '捲——', '早上{a}完全不承認', { rel: ['engaged', 'married'], ...HOME, hours: [0, 5] }, { fam: 0.02, needs: { comfort: 0.08 }, needsB: { comfort: -0.08 } }),
  I('morning_coffee', '{b}醒來時，桌上已經放好了{a}泡的熱飲。', '咕嘟咕嘟——', '杯子上畫著一張笑臉', { rel: ['engaged', 'married'], ...HOME, hours: [6, 10] }, { aff: 0.04, needsB: { comfort: 0.1, energy: 0.05 }, moodletB: mo('cup', '{a}泡的早餐飲料', 'content', 0.1, 4) }),
  I('slow_dance', '沒有音樂，{a}還是拉著{b}在客廳裡慢慢跳了一支舞。', '踩——對不起——踩', '踩了對方的腳六次', { rel: LOVE, ...HOME, hours: [19, 24] }, { aff: 0.06, memory: { text: '和{b}在客廳跳了一支沒有音樂的舞', importance: 0.75, emo: 'happy', both: true } }, { cooldown: 24 * 12, star: true }),
  I('wedding_rings', '{a}偷偷比了比{b}的手指，又偷偷看了看自己的手指。', '嗯……', '在心裡量了很久', { rel: ['dating', 'engaged'], aff: 0.6 }, { aff: 0.03 }, { cooldown: 24 * 15 }),

  // ---- frictions: tense, rivals, exes
  I('rival_race', '{a}和{b}比賽誰先吃完午餐，兩個人都嗆到了。', '咳咳、咳！', '比賽結果：平手（嗆）', { rel: ['rival'], hours: [11, 14] }, { fam: 0.04, needs: { hunger: 0.15, fun: 0.08 }, needsB: { hunger: 0.15 } }),
  I('rival_compliment', '{a}不情願地對{b}說：「剛剛那個……還不錯啦。」', '……哼。', '說完馬上看向別的地方', { rel: ['rival', 'tense'], emo: ['happy', 'content', 'inspired', 'excited'] }, { aff: 0.06, moodletB: mo('praised_rival', '被{a}誇了？！', 'happy', 0.08, 4) }),
  I('rival_trip', '{a}想在{b}面前耍帥，結果自己絆了一跤。', '咚——', '{b}很努力忍住沒笑出聲', { rel: ['rival'], traits: ['showoff', 'hasty'] }, { fam: 0.03, needsB: { fun: 0.1 }, moodlet: mo('tripped', '在對手面前跌倒', 'embarrassed', -0.08, 3) }),
  I('tense_bump', '{a}和{b}在窄路上撞見，誰都不肯讓路。', '……', '最後兩個人側著身子擠過去', { rel: ['tense'], ...OUT }, { fam: 0.02, aff: -0.02, moodlet: mo('narrow', '不想讓路', 'grumpy', -0.04, 1) }),
  I('tense_help', '{b}東西掉了，{a}看了一眼，最後還是幫牠撿了起來。', '……給你。', '兩個人都沒道謝也沒說不客氣', { rel: ['tense'], traits: ['caring', 'gentle', 'peacemaker', 'meek'] }, { aff: 0.07 }),
  I('tense_glare', '{a}瞪了{b}一眼，{b}瞪回去，雙方都瞪到眼睛痠。', '……（瞪）', '真的很痠', { rel: SOUR, notTraits: ['peacemaker', 'meek'] }, { aff: -0.03, fam: 0.02, moodlet: mo('glare', '看到{b}就不爽', 'grumpy', -0.05, 2) }),
  I('ex_awkward', '{a}和{b}在路口碰到，同時說了「嗨」，又同時說「你先」。', '嗨。……你先。', '最後誰都沒先', { rel: PAST }, { fam: 0.02, moodlet: mo('awkward_ex', '遇到{b}好尷尬', 'embarrassed', -0.06, 3) }),
  I('ex_memory', '{a}看到{b}，想起以前一起看過的那場雨，沒有走過去。', '……', '站在原地看了一下就走了', { rel: PAST, weather: ['rain'] }, { moodlet: mo('ex_rain', '想起以前', 'sad', -0.06, 6) }),
  I('ex_friendly', '{a}和{b}聊了幾句近況，發現當朋友其實也不錯。', '嗯，你也過得很好啊。', '兩個人都笑得有點釋懷', { rel: PAST, aff: 0.1, emo: ['happy', 'content'] }, { aff: 0.05, fam: 0.03, moodlet: mo('peace_ex', '和{b}好好說話了', 'content', 0.08, 8) }),

  // ---- home visits
  I('visit_knock', '{a}帶著點心去敲{b}家的門。', '叩叩——打擾了！', '點心在路上被吃掉一個', { rel: FRIENDS, traits: ['chatty', 'sunny', 'generous', 'clingy'] }, { aff: 0.04, needs: { social: 0.12 }, needsB: { social: 0.1, hunger: 0.08 } }),
  I('sleepover', '{a}在{b}家過夜，兩個人蓋著同一條毯子聊到天亮。', '欸你睡了嗎……欸。', '第二天兩個人都有黑眼圈', { rel: ['close', 'friend'], ...HOME, hours: [21, 3], fam: 0.4 }, { aff: 0.05, needs: { social: 0.15, energy: -0.1 }, needsB: { social: 0.15, energy: -0.1 }, memory: { text: '在{b}家過夜聊到天亮', importance: 0.6, emo: 'happy', both: true } }, { cooldown: 24 * 12 }),
  I('couch_movie', '{a}和{b}窩在沙發上看同一本圖畫書，翻頁速度一直對不上。', '欸我還沒看完——', '最後各自分了半頁看', { rel: FRIENDS, ...HOME, traits: ['couch', 'homebody'] }, { aff: 0.03, needs: { fun: 0.1, comfort: 0.08 }, needsB: { fun: 0.1 } }),
  I('clean_together', '{a}去{b}家，一進門就開始幫忙打掃。', '唰、唰、唰——', '{b}說「你是客人耶」', { rel: CLOSE, traits: ['neat', 'caring'] }, { aff: 0.04, needs: { energy: -0.05 }, needsB: { comfort: 0.1, hygiene: 0.08 } }),
  I('mess_found', '{a}來{b}家玩，在沙發縫裡找到了一顆上禮拜的糖。', '……這個，還能吃嗎？', '{b}迅速把糖沒收了', { rel: PALS, ...HOME, traits: ['curious', 'messy', 'scatterbrain'] }, { fam: 0.03, needs: { curiosity: 0.06 } }),

  // ---- seasons, places, small teamwork
  I('leaf_pile', '{a}把落葉掃成一大堆，{b}助跑跳了進去。', '唰——嘩沙！', '{a}的努力全部白費了', { rel: [...FRIENDS, 'rival'], season: ['autumn'], ...OUT }, { fam: 0.03, needs: { energy: -0.05 }, needsB: { fun: 0.18 } }),
  I('cherry_view', '{a}和{b}坐在花樹下，花瓣一直掉進兩個人的點心裡。', '飄——', '連點心都有花的味道', { rel: FRIENDS, season: ['spring'], ...OUT, weather: DRY }, { aff: 0.04, needs: { comfort: 0.08, fun: 0.08 }, needsB: { comfort: 0.08 } }),
  I('watermelon', '{a}和{b}比賽吐西瓜籽，{a}吐到了{b}的頭上。', '噗——叮。', '{b}頭上長出一顆西瓜籽', { rel: [...FRIENDS, 'rival'], season: ['summer'], ...OUT }, { needs: { fun: 0.12, hunger: 0.08 }, needsB: { fun: 0.05, hunger: 0.08 } }),
  I('warm_hands', '天氣好冷，{a}把雙手塞進{b}的口袋裡。', '嘶——好冰！', '{b}抖了一下但沒拒絕', { rel: CLOSE, season: ['winter'], ...OUT }, { aff: 0.05, needs: { comfort: 0.1 }, needsB: { comfort: -0.03 } }),
  I('fix_together', '{a}和{b}合力修好了一張搖搖晃晃的椅子。', '叩、叩、叩——好了！', '多了一根釘子不知道該放哪', { rel: PALS }, { fam: 0.05, aff: 0.03, needs: { fun: 0.05 }, counter: 'fix' }),
  I('teach_skill', '{a}花了一下午教{b}吹口哨，{b}只吹出了風聲。', '咻——呼——', '{a}的口哨倒是越吹越好', { rel: FRIENDS }, { fam: 0.04, needsB: { curiosity: 0.1 }, counter: 'teach' }),
  I('fish_together', '{a}和{b}一起釣魚，一整個下午只釣到一隻拖鞋。', '噗通……', '兩個人決定把拖鞋放回去', { rel: FRIENDS, ...OUT, hours: [8, 17], weather: ['clear', 'cloudy'] }, { aff: 0.03, needs: { comfort: 0.08, solitude: 0.05 }, needsB: { comfort: 0.08 } }),
  I('bug_hunt', '{a}和{b}趴在地上追一隻甲蟲，追了好遠好遠。', '沙沙沙——', '甲蟲最後飛走了，兩個人鼓掌', { rel: PALS, ...OUT, season: ['spring', 'summer'], traits: ['curious', 'outdoorsy', 'collector'] }, { needs: { curiosity: 0.12, hygiene: -0.06 }, needsB: { curiosity: 0.1 } }),
  I('lantern_walk', '天黑後，{a}提著小燈陪{b}走回家。', '喀噠、喀噠', '到了門口兩個人又多聊了十分鐘', { rel: [...FRIENDS, 'acquaint'], hours: [19, 23], ...OUT }, { aff: 0.04, fam: 0.03, needsB: { comfort: 0.06 } }),
  // ---- batch 2: games and play
  I('rps', '{a}和{b}猜拳決定誰去拿點心，連續平手了九次。', '剪刀、石頭——布！', '第十次兩個人一起去拿', { rel: PALS }, { fam: 0.03, needs: { fun: 0.08 }, needsB: { fun: 0.08 } }),
  I('hide_seek', '{a}躲在草叢裡，尾巴露在外面，{b}假裝沒看到找了好久。', '……找不到耶～', '尾巴一直在搖', { rel: FRIENDS, ...OUT, weather: DRY }, { aff: 0.04, needs: { fun: 0.14 }, needsB: { fun: 0.1 } }),
  I('riddle', '{a}出了一個謎語給{b}猜，{b}想到晚餐時間才想出來。', '答案是……影子！', '想到的那一刻跳了起來', { rel: PALS, traits: ['sharp', 'curious', 'jester'] }, { fam: 0.03, needsB: { curiosity: 0.14 } }),
  I('shadow_play', '{a}用手在牆上比出一隻兔子的影子，{b}比了一隻大野狼來追。', '嗷嗚——', '兔子贏了', { rel: FRIENDS, hours: [18, 23] }, { aff: 0.03, needs: { fun: 0.1 }, needsB: { fun: 0.1 } }),
  I('sandcastle', '{a}和{b}堆了一座沙堡，浪一來就只剩一座小山。', '唰——', '兩個人立刻開始堆第二座', { rel: [...FRIENDS, 'acquaint'], ...OUT, season: ['summer', 'spring'], weather: DRY }, { fam: 0.04, needs: { fun: 0.14, hygiene: -0.06 }, needsB: { fun: 0.12 } }),
  I('skip_stone', '{a}教{b}打水漂，{b}丟出去的石頭直直沉下去。', '噗通。', '{a}的石頭跳了五下', { rel: PALS, ...OUT, traits: ['outdoorsy', 'showoff', 'healthy'] }, { fam: 0.04, needsB: { fun: 0.08 }, counter: 'teach' }),
  I('drawing', '{a}幫{b}畫了一張肖像，畫得非常……抽象。', '沙沙沙——好了！', '{b}說耳朵不是長在那裡', { rel: FRIENDS, traits: ['dreamer', 'jester', 'curious'] }, { aff: 0.03, needs: { fun: 0.1 }, needsB: { fun: 0.08 } }),
  I('duet', '{a}唱歌，{b}用鍋蓋打拍子，吵到整座島都聽見了。', '啦啦啦——鏘！鏘！', '一首歌唱了三個調', { rel: FRIENDS, ...OUT, traits: ['sunny', 'chatty', 'showoff', 'jester'] }, { aff: 0.04, needs: { fun: 0.15 }, needsB: { fun: 0.12 } }),
  I('story_time', '{a}講了一個自己編的冒險故事，{b}聽到一半就睡著了。', '……然後勇者就——欸？', '只好把結局說給月亮聽', { rel: CLOSE, hours: [20, 24], traits: ['dreamer', 'chatty', 'gentle'] }, { aff: 0.03, needsB: { energy: 0.1, comfort: 0.08 } }),
  I('tickle', '{a}趁{b}不注意搔了牠的腳底。', '咿——哈哈哈住手！', '報仇只花了十秒', { rel: CLOSE, notTraits: ['touchshy'] }, { aff: 0.03, needs: { fun: 0.12 }, needsB: { fun: 0.1 } }),
  I('balance', '{a}和{b}比賽單腳站，結果同時倒向對方。', '搖、搖——咚！', '倒成一團還在笑', { rel: FRIENDS }, { aff: 0.03, needs: { fun: 0.1 }, needsB: { fun: 0.1 } }),
  I('treasure_trade', '{a}拿一顆藍色玻璃珠跟{b}換了一片形狀像愛心的葉子。', '成交！', '兩個人都覺得自己賺到了', { rel: PALS, traits: ['collector', 'generous'] }, { aff: 0.04, fam: 0.03 }),
  I('who_taller', '{a}和{b}背靠背比身高，誰都偷偷踮了腳。', '我比較高！——你踮腳！', '最後決定一樣高', { rel: FRIENDS }, { fam: 0.03, needs: { fun: 0.06 } }),
  I('bubble', '{a}吹出一個好大的泡泡，{b}跳起來把它戳破了。', '咻——啵！', '{a}又吹了十個讓牠戳', { rel: FRIENDS, ...OUT, weather: ['clear', 'cloudy'] }, { aff: 0.03, needs: { fun: 0.08 }, needsB: { fun: 0.12 } }),
  I('dare', '{b}賭{a}不敢吃那顆最酸的果子。{a}吃了。', '……！！！', '整張臉皺成一顆梅子', { rel: [...FRIENDS, 'rival'], traits: ['hasty', 'showoff', 'jester'] }, { fam: 0.03, needsB: { fun: 0.15 }, moodlet: mo('sour', '好酸！但我贏了', 'excited', 0.05, 2) }),

  // ---- batch 2: care and small kindnesses
  I('bandage', '{b}跌倒擦破了膝蓋，{a}小心地幫牠貼上OK繃。', '呼、呼，不痛不痛', 'OK繃貼歪了一點', { rel: [...FRIENDS, 'acquaint'], traits: ['caring', 'gentle'] }, { aff: 0.06, needsB: { comfort: 0.1 } }),
  I('umbrella', '突然下雨，{a}把傘往{b}那邊傾，自己半邊身體都濕了。', '滴、滴、滴……', '假裝自己喜歡淋雨', { rel: FRIENDS, weather: ['rain'], ...OUT }, { aff: 0.06, needs: { hygiene: -0.05, comfort: -0.04 }, needsB: { comfort: 0.08 } }),
  I('wake_gentle', '{b}在長椅上睡著了，{a}輕輕幫牠蓋上外套。', '……噓。', '躡手躡腳地走開了', { rel: FRIENDS, traits: ['caring', 'gentle', 'generous'] }, { aff: 0.05, needsB: { comfort: 0.1 } }),
  I('save_seat', '{a}一直幫{b}留著旁邊的位子，誰來都說「有人了」。', '這裡有人喔。', '{b}來的時候尾巴翹得好高', { rel: CLOSE }, { aff: 0.05, moodletB: mo('seat', '{a}幫我留了位子', 'happy', 0.1, 4) }),
  I('fix_toy', '{a}花了一整個下午，把{b}壞掉的小玩具修好了。', '喀、喀——好了！', '修好的玩具多了一個零件', { rel: FRIENDS, traits: ['neat', 'sharp', 'workaholic', 'caring'] }, { aff: 0.06, needs: { energy: -0.05 }, counter: 'fix', moodletB: mo('fixed_toy', '玩具修好了', 'happy', 0.12, 8) }),
  I('pick_up', '{a}看到{b}掉了一顆扣子，追了半個島還給牠。', '等一下——你的扣子！', '跑到上氣不接下氣', { rel: [...NEW, 'friend'] }, { fam: 0.05, aff: 0.04, needs: { energy: -0.05 } }),
  I('soup', '天冷，{a}煮了一大鍋湯，第一碗端給了{b}。', '呼嚕嚕——', '{b}喝到鼻頭冒汗', { rel: FRIENDS, season: ['winter', 'autumn'], ...HOME }, { aff: 0.05, needsB: { hunger: 0.18, comfort: 0.1 } }),
  I('brush_fur', '{a}幫{b}梳毛，梳下來的毛可以再做一隻小{b}。', '唰、唰、唰', '{b}舒服到睡著了', { rel: CLOSE, notTraits: ['touchshy'] }, { aff: 0.05, needsB: { hygiene: 0.12, comfort: 0.1 } }),
  I('listen_worry', '{b}說牠最近睡不好，{a}安靜地聽，最後泡了杯熱牛奶給牠。', '咕嘟……', '那晚{b}睡得很香', { rel: CLOSE, hours: [19, 24] }, { aff: 0.06, needsB: { comfort: 0.12, energy: 0.05 } }),
  I('carry_rain', '{a}把{b}晾在外面的衣服在下雨前全收了進來。', '咻咻咻——趕上了！', '最後一件被淋到一角', { rel: CLOSE, weather: ['cloudy', 'rain'], traits: ['caring', 'neat', 'sharp'] }, { aff: 0.05, needs: { energy: -0.04 } }),
  I('cheer_effort', '{b}在練習一件很難的事，{a}在旁邊一直喊加油。', '加油！加油！加——油！', '喊到喉嚨啞了', { rel: FRIENDS, traits: ['sunny', 'clingy', 'caring', 'chatty'] }, { aff: 0.05, moodletB: mo('cheered_on', '有{a}幫我加油', 'excited', 0.1, 4) }),
  I('shy_thanks', '{a}很久以前被{b}幫過，今天終於鼓起勇氣去道謝。', '那、那時候……謝謝你。', '{b}早就忘了，但很開心', { rel: PALS, traits: ['shy', 'timid', 'meek', 'touchshy'] }, { aff: 0.06, fam: 0.04 }, { cooldown: 24 * 20 }),

  // ---- batch 2: food together
  I('taste_test', '{a}做了兩種口味的餅乾，要{b}選出比較好吃的那個。', '嗯……嗯……都好吃。', '「不行！一定要選一個！」', { rel: FRIENDS, ...HOME, traits: ['chef', 'foodie'] }, { aff: 0.03, needsB: { hunger: 0.12 } }),
  I('picnic', '{a}和{b}在草地上鋪了一塊布野餐，螞蟻也來參加了。', '窸窸窣窣……', '最後分了一塊餅乾給螞蟻', { rel: FRIENDS, ...OUT, weather: ['clear'], hours: [10, 16] }, { aff: 0.05, needs: { hunger: 0.15, fun: 0.1 }, needsB: { hunger: 0.15, fun: 0.1 }, memory: { text: '和{b}在草地上野餐', importance: 0.5, emo: 'happy', both: true } }, { cooldown: 24 * 5 }),
  I('steal_fries', '{a}趁{b}不注意，偷吃了牠盤子裡的一口。', '喀滋。', '被抓到時嘴巴還鼓鼓的', { rel: CLOSE, traits: ['foodie', 'jester', 'hasty'] }, { needs: { hunger: 0.05 }, moodletB: mo('stolen', '我的點心少了一口', 'grumpy', -0.04, 1) }),
  I('midnight_snack', '半夜，{a}和{b}在廚房撞見，手上都拿著餅乾罐。', '……你也是？', '兩個人默契地分著吃完了', { rel: FRIENDS, hours: [23, 3], ...HOME }, { aff: 0.04, needs: { hunger: 0.1 }, needsB: { hunger: 0.1 } }),
  I('spicy', '{a}吃了{b}推薦的辣醬，整個人噴火。', '哈——哈——水！水！', '{b}笑到被自己的口水嗆到', { rel: PALS, traits: ['foodie', 'curious', 'hasty'] }, { fam: 0.03, needsB: { fun: 0.12 }, moodlet: mo('spicy', '嘴巴在燒', 'grumpy', -0.04, 1) }),
  I('jam_share', '{a}把自己熬的果醬分了一罐給{b}，罐子上還綁著蝴蝶結。', '叩。', '蝴蝶結綁了三次才綁好', { rel: [...FRIENDS, 'acquaint'], traits: ['generous', 'chef', 'greenthumb'] }, { aff: 0.05, moodletB: mo('jam', '收到一罐果醬', 'happy', 0.1, 12) }),
  I('fruit_pick', '{a}爬上樹摘果子，一顆一顆丟給樹下的{b}。', '咚、咚、啪——', '有一顆砸中了{b}的頭', { rel: FRIENDS, ...OUT, season: ['summer', 'autumn'] }, { fam: 0.03, needs: { hunger: 0.08 }, needsB: { hunger: 0.1 } }),
  I('last_cookie', '只剩一塊餅乾，{a}把它掰成兩半，大的那一半遞給了{b}。', '……給你大的。', '{b}又把大的推了回來', { rel: CLOSE, traits: ['generous', 'caring', 'gentle'] }, { aff: 0.05 }),

  // ---- batch 2: words
  I('compliment', '{a}說{b}今天的毛特別蓬，{b}害羞得一直摸頭。', '欸、真的嗎……', '摸到毛更蓬了', { rel: PALS, traits: ['sunny', 'chatty', 'gentle', 'sharp'] }, { aff: 0.05, moodletB: mo('praised', '被{a}誇了', 'happy', 0.1, 4) }),
  I('nickname_try', '{a}試著幫{b}取綽號，連取了十個都被駁回。', '小圓？胖胖？球球？', '最後決定叫本名', { rel: ['acquaint', 'friend'], traits: ['jester', 'chatty'] }, { fam: 0.04, needs: { fun: 0.06 } }),
  I('deep_talk', '{a}和{b}聊到「如果有一天島不見了怎麼辦」，越聊越安靜。', '……嗯。', '最後約好不管怎樣都要記得彼此', { rel: CLOSE, hours: [20, 2], traits: ['dreamer', 'stargazer', 'sulky', 'gentle'] }, { aff: 0.06, fam: 0.05, memory: { text: '和{b}聊了很深的話題', importance: 0.65, emo: 'content', both: true } }, { cooldown: 24 * 10 }),
  I('misheard', '{a}說「我想吃梨」，{b}聽成「我想離開」，嚇了一大跳。', '欸？！你要去哪？', '誤會解開後兩個人去吃梨了', { rel: CLOSE }, { fam: 0.03, needs: { fun: 0.06 } }),
  I('apology_small', '{a}想起昨天對{b}說話太兇，特地跑來說對不起。', '昨天……抱歉。', '{b}說牠早就不在意了', { rel: FRIENDS, traits: ['hothead', 'grumbler', 'tsundere', 'sulky'] }, { aff: 0.05 }),
  I('promise', '{a}和{b}勾了勾小指，約定明年也要一起看花。', '打勾勾——', '印章蓋了兩次', { rel: CLOSE, season: ['spring'] }, { aff: 0.05, memory: { text: '和{b}約好明年一起看花', importance: 0.7, emo: 'happy', both: true } }, { cooldown: 24 * 300 }),
  I('teach_word', '{a}教{b}一個新詞，{b}一整天都在亂用。', '這個很「優雅」！', '連打噴嚏都說很優雅', { rel: FRIENDS, traits: ['sharp', 'chatty', 'bossy'] }, { fam: 0.04, needsB: { curiosity: 0.1 }, counter: 'teach' }),
  I('secret_spot', '{a}帶{b}去了自己的秘密基地，要牠發誓不說出去。', '噓——這裡只有我們知道。', '{b}很認真地點了五次頭', { rel: ['close', 'crush', 'dating'], fam: 0.5, traits: ['loner', 'dreamer', 'curious', 'shy'] }, { aff: 0.07, fam: 0.05, memory: { text: '和{b}分享了秘密基地', importance: 0.75, emo: 'happy' } }, { once: true, star: true }),
  I('old_times', '{a}和{b}聊起剛認識的時候，兩個人都說對方那時候很奇怪。', '你那時候超怪的！——你才是！', '笑到停不下來', { rel: ['close', 'dating', 'engaged', 'married'], fam: 0.7 }, { aff: 0.04, needs: { fun: 0.08 }, needsB: { fun: 0.08 } }, { cooldown: 24 * 8 }),
  I('weather_chat', '{a}和{b}站在路邊，聊天氣聊了整整十分鐘。', '今天……雲很多呢。', '說完又看了一次天空', { rel: ['acquaint'], ...OUT }, { fam: 0.05 }),
  I('ask_help', '{a}不好意思地問{b}能不能幫個忙，{b}一口就答應了。', '那個……可以請你……', '「早說嘛！」', { rel: PALS, traits: ['shy', 'meek', 'timid', 'aloof'] }, { aff: 0.04, fam: 0.04 }),

  // ---- batch 2: more of who they are
  I('gossip_caught', '{a}正在說{b}的八卦，轉頭發現{b}就站在後面。', '……然後牠就——啊。', '當場轉移話題到天氣', { rel: PALS, traits: ['gossip'] }, { aff: -0.04, moodlet: mo('caught_gossip', '八卦被本人聽到了', 'embarrassed', -0.1, 3) }),
  I('boss_game', '{a}規劃了一個超複雜的遊戲，光跟{b}說明規則就說了半小時。', '第十二條規則是……', '{b}已經在旁邊睡著了', { rel: FRIENDS, traits: ['bossy', 'workaholic'] }, { fam: 0.03, needsB: { energy: 0.05, fun: -0.03 } }),
  I('aloof_smile', '{a}平常總是冷冷的，今天被{b}逗笑了，嘴角揚了零點五秒。', '……噗。', '{b}說牠看到了', { rel: FRIENDS, traits: ['aloof', 'loner'] }, { aff: 0.06, moodletB: mo('saw_smile', '看到{a}笑了', 'happy', 0.12, 6) }),
  I('fragile_cold', '{a}一直打噴嚏，{b}把自己的毯子分了一半給牠。', '哈、哈啾！', '兩個人裹成一個大糰子', { rel: FRIENDS, traits: ['fragile'], season: ['winter', 'autumn'] }, { aff: 0.05, needs: { comfort: 0.12 } }),
  I('peacemaker_fix', '{a}看到{b}和別人鬧彆扭，偷偷在兩邊各傳了一句好話。', '牠說你人很好喔。', '{a}忙得像隻郵差', { rel: FRIENDS, traits: ['peacemaker'] }, { aff: 0.04, needs: { social: 0.08 } }),
  I('hothead_cool', '{a}氣到冒煙，{b}直接遞了一根冰棒過來。', '嘶——……好冰。', '火氣跟冰棒一起融化了', { rel: FRIENDS, traits: ['hothead'], emo: ['grumpy'] }, { aff: 0.05, moodlet: mo('cooled', '冷靜下來了', 'content', 0.1, 3) }),
  I('meek_brave', '有人在{b}背後說壞話，平常不敢出聲的{a}站出來說：「不可以這樣。」', '不、不可以這樣。', '說完腿一直在抖', { rel: CLOSE, traits: ['meek', 'timid', 'shy'] }, { aff: 0.08, moodlet: mo('brave', '我做到了', 'excited', 0.12, 6) }, { cooldown: 24 * 12, star: true }),
  I('showoff_fail', '{a}要表演倒立給{b}看，倒到一半變成翻滾。', '看好喔——嘿！……咕嚕嚕。', '{b}很配合地鼓了掌', { rel: FRIENDS, traits: ['showoff'] }, { fam: 0.03, needsB: { fun: 0.12 }, moodlet: mo('rolled', '倒立失敗了', 'embarrassed', -0.04, 2) }),
  I('curious_question', '{a}連續問了{b}五十個為什麼，{b}從天空的顏色答到雲的味道。', '為什麼？那為什麼？', '{b}最後也開始問為什麼', { rel: FRIENDS, traits: ['curious'] }, { fam: 0.04, needs: { curiosity: 0.15 }, needsB: { energy: -0.05 } }),
  I('loner_share', '{a}一句話也沒說，只是把耳機的另一邊遞給了{b}。', '……', '兩個人聽完了一整首歌', { rel: CLOSE, traits: ['loner', 'aloof', 'shy'] }, { aff: 0.06, needs: { comfort: 0.08 }, needsB: { comfort: 0.08 } }),
  I('clingy_wait', '{b}出門了，{a}在門口等了好久，聽到腳步聲就衝出去。', '噠噠噠——你回來了！', '{b}才出去十分鐘', { rel: CLOSE, traits: ['clingy'] }, { aff: 0.04, needs: { social: 0.1 } }),
  I('workaholic_rest', '{a}忙了一整天，{b}硬把牠按在沙發上，蓋上毯子。', '今天不准再做事了。', '{a}抗議了三秒就睡著了', { rel: CLOSE, traits: ['workaholic'], needs: { energy: [0, 0.45] } }, { aff: 0.05, needs: { energy: 0.12, comfort: 0.1 } }),
  I('couch_buddies', '{a}和{b}在沙發上躺成一樣的姿勢，一整個下午沒動過。', '……', '連翻身都是同時翻', { rel: FRIENDS, ...HOME, traits: ['couch', 'sleepy', 'procrastinator'] }, { aff: 0.03, needs: { energy: 0.1, comfort: 0.1 }, needsB: { energy: 0.1 } }),
  I('neat_messy', '{a}看到{b}亂七八糟的房間，倒吸了一口氣，然後挽起袖子。', '……給我十分鐘。', '整理完{b}找不到任何東西', { rel: FRIENDS, ...HOME, traits: ['neat'] }, { fam: 0.03, needs: { energy: -0.06 }, needsB: { comfort: 0.06 } }),
  I('scatter_twice', '{a}跟{b}說了同一個故事兩遍，{b}兩遍都聽得很認真。', '我跟你說喔——', '第二遍結局不一樣', { rel: CLOSE, traits: ['scatterbrain'] }, { aff: 0.04 }),
  I('sunny_rain', '下雨天{b}悶悶的，{a}說：「雨停了就會有彩虹喔！」', '嘿嘿～', '那天其實沒有彩虹，但{b}笑了', { rel: FRIENDS, traits: ['sunny'], weather: ['rain', 'cloudy'] }, { aff: 0.04, moodletB: mo('sunny_words', '{a}讓我心情變好了', 'content', 0.1, 4) }),
  I('grumble_pair', '{a}和{b}一起抱怨天氣，抱怨完心情反而變好了。', '真是的……對吧？', '一致認為天氣不對', { rel: PALS, traits: ['grumbler', 'sulky'] }, { aff: 0.04, fam: 0.04, needs: { social: 0.08 } }),
  I('greenthumb_gift', '{a}把自己種的第一朵花摘下來送給了{b}。', '這、這個給你。', '花有點歪，但很香', { rel: CLOSE, traits: ['greenthumb'], season: ['spring', 'summer'] }, { aff: 0.06, moodletB: mo('first_flower', '收到{a}種的花', 'happy', 0.14, 12) }, { cooldown: 24 * 10 }),
  I('rain_walk', '{a}拉著{b}去雨裡散步，說雨聲是世界上最好聽的音樂。', '滴答滴答——', '{b}聽著聽著也喜歡上了', { rel: CLOSE, weather: ['rain'], traits: ['rainlover'] }, { aff: 0.05, needs: { comfort: 0.08, hygiene: -0.06 }, needsB: { curiosity: 0.06 } }),
  I('stargazer_wish', '流星劃過的時候，{a}和{b}同時閉上眼睛許願。', '……咻。', '兩個人都不肯說許了什麼', { rel: CLOSE, hours: [21, 3], weather: ['clear'], ...OUT }, { aff: 0.05, memory: { text: '和{b}一起對流星許願', importance: 0.7, emo: 'inspired', both: true } }, { cooldown: 24 * 15 }),
  I('jealous_ask', '{a}裝作不在意地問{b}：「你剛剛跟誰聊那麼開心？」', '……隨便問問而已。', '問完就一直盯著地板', { rel: CLOSE, traits: ['jealous', 'possessive', 'clingy'] }, { fam: 0.03, moodlet: mo('jealous_q', '有點在意', 'grumpy', -0.03, 2) }),
  I('touchshy_hug', '{b}想抱{a}，{a}僵了一下，最後還是輕輕回抱了。', '……一下下就好。', '其實抱了很久', { rel: CLOSE, traits: ['touchshy'], fam: 0.6 }, { aff: 0.08, moodlet: mo('hug_ok', '被抱也沒那麼可怕', 'content', 0.12, 6) }, { cooldown: 24 * 7 }),
  I('earlybird_sunrise', '{a}天還沒亮就把{b}叫起來看日出。', '快、快、要出來了！', '{b}看到太陽時醒了一半', { rel: CLOSE, hours: [4, 6], ...OUT, traits: ['earlybird'] }, { aff: 0.05, needsB: { energy: -0.08 }, memory: { text: '和{b}一起看日出', importance: 0.6, emo: 'inspired', both: true } }, { cooldown: 24 * 12 }),
  I('nightowl_lamp', '深夜，{a}的窗戶還亮著，{b}也還沒睡，兩個人隔著窗戶揮手。', '（揮揮）', '像在打暗號', { rel: FRIENDS, hours: [23, 3], ...HOME, traits: ['nightowl'] }, { aff: 0.04, needs: { social: 0.06 } }),
  I('healthy_stretch', '{a}帶著{b}做早操，{b}的骨頭響了好幾聲。', '一、二——喀啦。', '{b}說那是熱身的聲音', { rel: PALS, hours: [6, 10], traits: ['healthy', 'earlybird'] }, { fam: 0.03, needs: { energy: 0.05 }, needsB: { energy: 0.05, comfort: 0.04 } }),
  I('homebody_invite', '{a}難得邀請{b}來家裡，準備了三種茶。', '請、請進……', '{b}選了最普通的那一種', { rel: PALS, ...HOME, traits: ['homebody', 'shy'] }, { aff: 0.05, fam: 0.05, needs: { social: 0.1 } }),
  I('outdoor_drag', '{a}說要帶{b}去「一個很棒的地方」，結果走了兩個小時。', '快到了快到了！', '其實是一棵很普通的樹', { rel: FRIENDS, ...OUT, traits: ['outdoorsy', 'curious'], weather: DRY }, { fam: 0.04, needs: { fun: 0.1, energy: -0.1 }, needsB: { energy: -0.12 } }),
  I('generous_coins', '{a}看{b}盯著攤子上的小東西看了好久，偷偷買下來送給牠。', '叮鈴——給你。', '{b}愣了好久才說謝謝', { rel: CLOSE, traits: ['generous'] }, { aff: 0.07, moodletB: mo('present', '{a}送我想要的東西', 'happy', 0.15, 12) }, { cooldown: 24 * 10 }),
  I('disaster_help', '{b}想幫{a}做菜，結果兩個人一起把廚房炸了。', '轟——咳咳咳', '煙霧中兩個人笑得很開心', { rel: FRIENDS, ...HOME, traits: ['kitchendisaster'] }, { aff: 0.04, needs: { fun: 0.1, hygiene: -0.1 }, needsB: { hygiene: -0.1 } }),
  I('tsun_worry', '{b}晚歸了，{a}在門口等著，一看到牠就說「我才沒有在等你」。', '……哼，才沒有。', '手上的燈已經提了一個小時', { rel: CLOSE, traits: ['tsundere'], hours: [20, 24] }, { aff: 0.06, moodletB: mo('was_waited', '{a}在等我', 'happy', 0.12, 4) }),

  // ---- batch 2: love, further along
  I('confess_rehearse', '{a}對著{b}的背影小聲說了一句「喜歡你」，{b}回過頭：「你說什麼？」', '沒、沒事！', '跑得比兔子還快', { rel: ['crush'], aff: 0.4 }, { aff: 0.03, moodlet: mo('almost', '差一點就說出口了', 'embarrassed', 0.04, 4) }),
  I('crush_gift', '{a}在{b}的門口放了一顆漂亮的石頭，敲完門就躲起來。', '叩叩——咻！', '{b}捧著石頭東張西望', { rel: ['crush', 'close'], traits: ['shy', 'collector', 'tsundere', 'timid'] }, { aff: 0.05, moodletB: mo('mystery_gift', '門口有一顆石頭', 'excited', 0.1, 6) }),
  I('date_walk', '{a}和{b}沿著海邊散步，走到月亮出來了都還不想回家。', '沙、沙、沙……', '腳印一路並排', { rel: LOVE, ...OUT, hours: [17, 22], weather: ['clear', 'cloudy'] }, { aff: 0.05, needs: { comfort: 0.08, social: 0.1 }, needsB: { social: 0.1 } }),
  I('love_cook', '{a}偷偷學了{b}最喜歡的菜，第一次做就成功了。', '鏘鏘——！', '{b}吃了一口眼眶就紅了', { rel: LOVE, ...HOME, traits: ['chef', 'caring', 'workaholic'] }, { aff: 0.07, needsB: { hunger: 0.2 }, memory: { text: '為{b}學會了牠最喜歡的菜', importance: 0.7, emo: 'happy' } }, { cooldown: 24 * 15 }),
  I('jealous_pout', '{b}誇了別人一句，{a}整個晚上都不太理牠。', '……哼。', '{b}哄了好久才哄好', { rel: ['dating', 'engaged', 'married'], traits: ['jealous', 'possessive', 'sulky', 'tsundere'] }, { fam: 0.02, aff: -0.01, moodlet: mo('pout', '才沒有吃醋', 'grumpy', -0.05, 3) }),
  I('wedding_plan', '{a}和{b}為婚禮要用什麼花吵了一架，最後決定全部都要。', '向日葵！——玫瑰！——全部！', '花的預算爆了', { rel: ['engaged'] }, { aff: 0.04, fam: 0.04, needs: { fun: 0.08 } }),
  I('engaged_ring', '{a}一整天都在看自己手上的戒指，被{b}抓到了。', '……嘿嘿。', '「你已經看了第一百次了」', { rel: ['engaged'] }, { aff: 0.04, moodlet: mo('ring', '戒指好漂亮', 'happy', 0.12, 6) }),
  I('married_bicker', '{a}和{b}為了誰忘了關燈鬥嘴，鬥完一起去關燈。', '是你！——明明是你！', '燈其實是自己忘了關的', { rel: ['married'], ...HOME }, { fam: 0.03, needs: { fun: 0.04 } }),
  I('married_garden', '{a}和{b}一起整理院子，{a}拔草，{b}把拔掉的草種回去。', '……那是花。', '原來{a}拔的才是花', { rel: ['married', 'engaged'], ...OUT, traits: ['greenthumb', 'neat', 'scatterbrain'] }, { aff: 0.03, needs: { fun: 0.08 }, counter: 'garden' }),
  I('married_tired', '{a}累了一整天回家，{b}什麼都沒問，只是張開了手臂。', '……', '這樣就夠了', { rel: ['married', 'engaged'], ...HOME, needs: { energy: [0, 0.4] } }, { aff: 0.06, needs: { comfort: 0.15, energy: 0.05 } }),
  I('love_letter_reply', '{a}收到了{b}的回信，信紙上畫滿了歪歪的愛心。', '沙沙……', '把信讀到能背出來', { rel: LOVE, prereq: ['i:love_note'] }, { aff: 0.05, moodlet: mo('reply_letter', '收到回信了', 'happy', 0.15, 12) }, { cooldown: 24 * 10 }),
  I('rain_kiss', '雨下得好大，{a}和{b}躲在同一把傘下，傘不知道為什麼越來越歪。', '滴答……啾。', '兩個人的肩膀都濕了', { rel: LOVE, weather: ['rain'], ...OUT }, { aff: 0.07, memory: { text: '和{b}在雨裡的那一把傘', importance: 0.75, emo: 'happy', both: true } }, { cooldown: 24 * 10, star: true }),

  // ---- batch 2: friction and mending
  I('rival_study', '{a}偷偷觀察{b}練習，回家後練到半夜。', '……不能輸。', '第二天兩個人都有黑眼圈', { rel: ['rival'] }, { fam: 0.03, needs: { energy: -0.08, fun: 0.04 } }),
  I('rival_save', '{b}差點滑倒，{a}下意識地拉住了牠，兩個人都愣住了。', '……小心點啦。', '馬上放開手轉過頭去', { rel: ['rival', 'tense'] }, { aff: 0.08, moodletB: mo('saved_by_rival', '居然被{a}救了', 'embarrassed', 0.05, 4) }),
  I('rival_tie', '{a}和{b}比賽爬樹，同時抓到最高的那根樹枝。', '喀啦——！', '樹枝斷了，兩個人一起掉下來', { rel: ['rival'], ...OUT, weather: DRY }, { fam: 0.05, aff: 0.03, needs: { fun: 0.12, comfort: -0.05 }, needsB: { fun: 0.1 } }),
  I('tense_silence', '{a}和{b}被困在同一張長椅上等雨停，一句話都沒說。', '滴、滴、滴……', '雨停時兩個人同時鬆了口氣', { rel: ['tense'], weather: ['rain'] }, { fam: 0.03 }),
  I('tense_share', '{a}只剩一把傘，猶豫了一下，還是對{b}說：「……一起吧。」', '……一起吧。', '走的時候兩個人都看著前面', { rel: ['tense'], weather: ['rain', 'storm'], traits: ['gentle', 'caring', 'peacemaker', 'meek'] }, { aff: 0.1, fam: 0.04 }),
  I('ex_help', '{b}的東西卡在高處拿不到，{a}默默幫牠拿了下來，沒說話就走了。', '……', '{b}看著牠的背影好久', { rel: PAST, traits: ['caring', 'gentle', 'generous'] }, { aff: 0.05 }),
  I('ex_new_friend', '{a}看到{b}和新朋友有說有笑，發現自己是真心替牠高興。', '……太好了。', '心裡的結好像鬆了一點', { rel: PAST, emo: ['content', 'happy'] }, { moodlet: mo('let_go', '放下了一點', 'content', 0.08, 12) }, { cooldown: 24 * 15 }),
  I('stranger_help', '{a}迷路了，一個不認識的{b}幫牠指了路。', '往那邊，再左轉。', '{a}在心裡記下了牠的樣子', { rel: ['stranger'], ...OUT }, { fam: 0.06, aff: 0.04 }),
  I('stranger_stare', '{a}和{b}隔著一條小溪對看，好像在確認對方是不是同類。', '……？', '最後{b}先揮了手', { rel: ['stranger'], ...OUT, traits: ['shy', 'curious', 'timid', 'aloof'] }, { fam: 0.05 }),

  // ---- batch 2: home and the island
  I('rearrange', '{a}和{b}合力把家具重新擺了一遍，又擺回原樣。', '嘿——咻——……還是原本的好。', '花了一整個下午', { rel: CLOSE, ...HOME }, { fam: 0.03, needs: { energy: -0.08, fun: 0.05 }, needsB: { energy: -0.08 } }),
  I('door_knock_prank', '{a}敲了{b}家的門就跑，躲在樹後面偷笑。', '叩叩——噠噠噠！', '{b}開門時看到了牠的尾巴', { rel: FRIENDS, traits: ['jester', 'hasty'] }, { needs: { fun: 0.12 }, moodletB: mo('prank', '又是{a}吧', 'grumpy', -0.02, 1) }),
  I('borrow', '{a}跟{b}借了一本書，還的時候書裡多了一張書籤。', '借你喔。', '書籤上寫著「好看！」', { rel: PALS, traits: ['curious', 'dreamer', 'sharp'] }, { fam: 0.04, aff: 0.03, needs: { curiosity: 0.08 } }),
  I('window_talk', '{a}和{b}隔著窗戶說話，越說越大聲，最後乾脆出門了。', '什麼？——我說——！', '早知道一開始就出門', { rel: FRIENDS, ...HOME }, { fam: 0.03, needs: { social: 0.08 } }),
  I('lost_cat', '一隻小野貓跟著{a}回家，{a}和{b}幫牠取了名字。', '喵——', '名字吵了一個小時', { rel: FRIENDS, ...OUT, traits: ['caring', 'gentle', 'curious'] }, { aff: 0.04, needs: { fun: 0.1 }, memory: { text: '和{b}幫小野貓取名字', importance: 0.5, emo: 'happy', both: true } }, { cooldown: 24 * 20 }),
  I('rain_watch', '雨天，{a}和{b}趴在窗邊，看雨滴在玻璃上賽跑。', '那顆贏了！——不對，是這顆！', '下注下了一整個下午', { rel: FRIENDS, weather: ['rain', 'storm'], ...HOME }, { aff: 0.03, needs: { fun: 0.1, comfort: 0.06 }, needsB: { fun: 0.1 } }),
  I('fog_voice', '霧好濃，{a}聽到{b}的聲音，循著聲音一路找過去。', '你在哪——在這裡——', '找到時兩個人鼻子撞在一起', { rel: FRIENDS, weather: ['fog'], ...OUT }, { aff: 0.03, fam: 0.03, needs: { fun: 0.06 } }),
  I('snow_angel', '{a}和{b}並排躺在雪地上，揮手揮腳畫出兩個雪天使。', '唰、唰、唰', '起來時兩個人都冷到發抖', { rel: FRIENDS, weather: ['snow'], ...OUT }, { aff: 0.04, needs: { fun: 0.14, comfort: -0.06 }, needsB: { fun: 0.14, comfort: -0.06 } }),
  I('wind_hat', '一陣風把{b}的帽子吹走了，{a}追了半座島才追到。', '呼——等等！等等！', '帽子最後掛在一棵樹上', { rel: [...PALS, 'acquaint'], weather: ['wind'], ...OUT }, { aff: 0.04, fam: 0.04, needs: { energy: -0.06 } }),
  I('summer_splash', '天氣太熱，{a}直接拿水桶往{b}身上倒。', '嘩啦——！', '接著是一場打水仗', { rel: FRIENDS, season: ['summer'], ...OUT, weather: ['clear'] }, { aff: 0.03, needs: { fun: 0.15, hygiene: 0.05 }, needsB: { fun: 0.12, hygiene: 0.05 } }),
  I('autumn_chestnut', '{a}和{b}在火堆旁烤栗子，有一顆在{b}耳邊爆開。', '劈啪——！', '{b}跳了起來，栗子也跳了起來', { rel: FRIENDS, season: ['autumn', 'winter'], hours: [16, 22] }, { aff: 0.03, needs: { hunger: 0.1, fun: 0.08 }, needsB: { hunger: 0.1 } }),
  I('spring_seed', '{a}和{b}一起種下一排種子，約好誰的先發芽就請吃點心。', '埋、埋、拍拍。', '每天早上都跑去看', { rel: FRIENDS, season: ['spring'], ...OUT }, { fam: 0.04, needs: { fun: 0.06 }, counter: 'garden' }),
  I('dawn_fish', '天剛亮，{a}和{b}坐在碼頭邊，等第一條魚上鉤。', '……噗通。', '魚沒上鉤，太陽上來了', { rel: CLOSE, hours: [5, 8], ...OUT }, { aff: 0.04, needs: { comfort: 0.1, solitude: 0.05 }, needsB: { comfort: 0.1 } }),
  I('lights_out', '停電了，{a}和{b}點了一根蠟燭，影子在牆上晃來晃去。', '呼——（燭火晃了一下）', '說話的聲音不自覺變小了', { rel: CLOSE, weather: ['storm'], hours: [18, 24] }, { aff: 0.05, needs: { comfort: 0.05 }, memory: { text: '停電的晚上和{b}點著蠟燭聊天', importance: 0.55, emo: 'content', both: true } }, { cooldown: 24 * 10 }),
];
