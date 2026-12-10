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
];
