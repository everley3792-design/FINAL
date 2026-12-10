/**
 * 心情小卡 — moodlets that come from the world and from who a character is,
 * not from an action. They don't write to the journal; they show up on the
 * status sheet and colour the day (and the AI's choices through mood).
 */
import type { Emotion } from '../sim/life';
import type { EventDef, EventWhen } from './schema';

const M = (id: string, text: string, emo: Emotion, v: number, hours: number, when: EventWhen, cooldown = 20, cast: 1 | 2 = 1): EventDef => ({
  id: `m:${id}`, category: 'mood', cast, weight: 1, cooldown, when,
  text, sfx: '…', note: text,
  effect: { moodlet: { id: `m_${id}`, text, emo, v, hours } },
});

export const MOODS: EventDef[] = [
  // weather & seasons
  M('sunny_day', '天氣好好，心情也跟著晴朗', 'happy', 0.1, 5, { weather: ['clear'], hours: [8, 17], place: ['out'] }),
  M('rain_cozy', '下雨天窩在家裡好舒服', 'content', 0.12, 4, { weather: ['rain'], place: ['home'] }),
  M('rain_gloom', '一直下雨，有點悶', 'bored', -0.08, 4, { weather: ['rain', 'storm'], notTraits: ['rainlover'] }),
  M('rain_love', '最喜歡雨的味道了', 'happy', 0.15, 5, { weather: ['rain'], traits: ['rainlover'] }),
  M('storm_scared', '雷聲好大，心臟跳好快', 'scared', -0.15, 2, { weather: ['storm'], traits: ['timid', 'fragile', 'shy'] }),
  M('storm_thrill', '暴風雨好刺激！', 'excited', 0.08, 2, { weather: ['storm'], traits: ['hasty', 'showoff', 'curious'], notTraits: ['timid'] }),
  M('wind_wild', '風好大，耳朵一直被吹翻', 'grumpy', -0.04, 2, { weather: ['wind'], place: ['out'] }),
  M('fog_mystery', '霧濛濛的，好像在童話裡', 'inspired', 0.08, 3, { weather: ['fog'], traits: ['dreamer', 'curious'] }),
  M('snow_joy', '下雪了！', 'excited', 0.15, 6, { weather: ['snow'] }),
  M('snow_cold', '好冷好冷', 'tired', -0.06, 3, { weather: ['snow'], place: ['out'], traits: ['fragile', 'homebody', 'couch'] }),
  M('spring_air', '春天的空氣甜甜的', 'happy', 0.08, 6, { season: ['spring'], place: ['out'] }, 48),
  M('summer_lazy', '熱到只想躺著', 'tired', -0.05, 4, { season: ['summer'], hours: [12, 16], place: ['out'] }),
  M('autumn_wistful', '秋天的風讓人有點想念什麼', 'content', 0.04, 6, { season: ['autumn'], traits: ['dreamer', 'gentle', 'sulky'] }, 48),
  M('winter_warm', '冬天的被窩是全世界最好的地方', 'content', 0.12, 6, { season: ['winter'], place: ['home'], hours: [20, 9] }),
  M('stars_out', '滿天星星，好想一直看', 'inspired', 0.12, 4, { weather: ['clear'], hours: [20, 3], place: ['out'], traits: ['stargazer', 'dreamer'] }),
  // time of day & body clock
  M('early_bird', '早起的感覺真好', 'content', 0.1, 5, { hours: [5, 8], traits: ['earlybird'] }),
  M('morning_grump', '早上……不要跟我說話', 'grumpy', -0.08, 3, { hours: [6, 10], traits: ['nightowl', 'sleepy'] }),
  M('night_alive', '晚上才是我的時間', 'excited', 0.1, 4, { hours: [21, 2], traits: ['nightowl'] }),
  M('afternoon_slump', '下午好睏……', 'tired', -0.05, 2, { hours: [13, 16], needs: { energy: [0, 0.55] } }),
  M('late_tired', '好晚了，眼皮好重', 'tired', -0.06, 3, { hours: [23, 4], notTraits: ['nightowl'], needs: { energy: [0, 0.5] } }),
  // needs & body
  M('hangry', '肚子餓到有點生氣', 'grumpy', -0.12, 2, { needs: { hunger: [0, 0.2] } }, 6),
  M('full_happy', '吃得好飽，好幸福', 'content', 0.12, 3, { needs: { hunger: [0.9, 1] }, traits: ['foodie'] }, 8),
  M('clean_fresh', '洗得香香的，渾身清爽', 'happy', 0.1, 4, { needs: { hygiene: [0.92, 1] } }, 12),
  M('messy_meh', '身上黏黏的，好想洗澡', 'grumpy', -0.06, 3, { needs: { hygiene: [0, 0.25] }, traits: ['neat'] }, 8),
  M('restless', '好無聊，想做點什麼', 'bored', -0.08, 2, { needs: { fun: [0, 0.25] } }, 6),
  M('craving_people', '好想有人陪', 'lonely', -0.1, 3, { needs: { social: [0, 0.2] }, notTraits: ['loner'] }, 8),
  M('need_alone', '想一個人靜一靜', 'tired', -0.06, 2, { needs: { solitude: [0, 0.2] } }, 8),
  M('curious_itch', '好想知道那邊有什麼', 'excited', 0.04, 2, { needs: { curiosity: [0, 0.25] }, traits: ['curious'] }, 8),
  M('well_rested', '睡得好飽，精神滿滿', 'excited', 0.12, 5, { needs: { energy: [0.92, 1] }, hours: [6, 12] }, 16),
  // who they are
  M('showoff_stage', '好想讓大家看看我的厲害', 'excited', 0.06, 3, { traits: ['showoff'], hours: [10, 18], place: ['out'] }, 30),
  M('shy_crowd', '人好多，有點不知所措', 'embarrassed', -0.06, 2, { traits: ['shy', 'timid'], needs: { social: [0.75, 1] } }, 16),
  M('loner_peace', '一個人的時間最自在了', 'content', 0.1, 4, { traits: ['loner', 'aloof'], needs: { solitude: [0.7, 1] } }, 24),
  M('caring_urge', '大家今天都好嗎？', 'content', 0.04, 3, { traits: ['caring', 'gentle'], hours: [8, 20] }, 30),
  M('sulky_cloud', '不知道為什麼就是有點不開心', 'sad', -0.06, 3, { traits: ['sulky', 'grumbler'] }, 30),
  M('sunny_spirit', '今天也是充滿希望的一天！', 'happy', 0.1, 6, { traits: ['sunny'], hours: [6, 12] }, 24),
  M('perfectionist', '這裡好像有點歪……', 'grumpy', -0.03, 2, { traits: ['neat'], place: ['home'] }, 20),
  M('chef_pride', '今天想挑戰新菜色', 'inspired', 0.08, 4, { traits: ['chef'], hours: [9, 19] }, 30),
  M('workaholic_itch', '有事情沒做完，坐不住', 'tired', -0.04, 3, { traits: ['workaholic'], needs: { fun: [0.5, 1] } }, 24),
  M('homesick', '想回家窩著', 'tired', -0.05, 2, { traits: ['homebody'], place: ['out'], hours: [15, 20] }, 24),
  M('outdoor_call', '外面在叫我！', 'excited', 0.08, 3, { traits: ['outdoorsy'], place: ['home'], weather: ['clear', 'cloudy', 'wind'], hours: [7, 18] }, 20),
  M('daydream_float', '腦袋裡在下一場彩色的雨', 'inspired', 0.06, 3, { traits: ['dreamer'] }, 30),
  M('collector_glee', '收藏又多了一樣', 'happy', 0.08, 4, { traits: ['collector'], counters: { shiny: 1 } }, 40),
  M('gossip_itch', '好想知道大家最近怎麼了', 'excited', 0.04, 2, { traits: ['gossip'] }, 30),
  M('clingy_miss', '想黏著喜歡的人', 'lonely', -0.05, 2, { traits: ['clingy'], needs: { social: [0, 0.5] } }, 16),
  // habits
  M('garden_pride', '花圃越來越漂亮了', 'content', 0.1, 6, { counters: { garden: 3 } }, 48),
  M('explorer_pride', '這座島我已經熟門熟路了', 'content', 0.08, 6, { counters: { explore: 4 } }, 48),
  M('stargazer_calm', '數星星讓心靜下來', 'content', 0.08, 6, { counters: { stars: 3 } }, 48),
  M('fit_body', '最近身體好輕盈', 'happy', 0.08, 6, { counters: { exercise: 4 } }, 48),
  M('homebody_nest', '家裡被我整理得好舒服', 'content', 0.1, 6, { counters: { tidy: 3 }, place: ['home'] }, 48),
  M('social_butterfly', '最近認識好多朋友', 'happy', 0.08, 6, { counters: { social: 6 } }, 48),
];
