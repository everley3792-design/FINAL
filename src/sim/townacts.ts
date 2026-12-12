/**
 * Town actions (P8): what characters do at each place's smart objects.
 * Every place offers 8+ different interactions — different spot, body,
 * needs, conditions and narration, never the same action under a new name.
 * Pure data, merged into ACTIONS; the brain weighs the walk there in hops.
 */
import type { ActionDef, WorldView } from './actions';
import type { Place } from '../world/locations';

const dry = (w: WorldView) => w.weather !== 'rain' && w.weather !== 'storm' && w.weather !== 'snow';
const day = (w: WorldView) => w.hour >= 6 && w.hour < 19;
const warm = (w: WorldView) => w.season !== 'winter';
const T = (a: ActionDef, place: Place): ActionDef => ({ ...a, tags: ['town', place, ...a.tags], ...(a.at === 'wander' || a.at === 'partner' || a.at === 'here' ? { only: place } : {}) });

const plaza: ActionDef[] = [
  { id: 'pz_coin', label: '對噴水池許願', at: 'plaza.fountain', body: 'gaze', secs: [8, 12], gain: { comfort: 0.3, fun: 0.1, curiosity: 0.05 }, tags: ['gaze', 'wish'],
    emotes: ['🪙', '✨', '🙏'], narr: ['{a}往噴水池丟了一枚硬幣，閉著眼睛許願，許好久。', '{a}在噴水池邊許願，許完偷偷看了一眼水底有沒有自己的硬幣。'], sfx: ['叮——咚', '噗通'] },
  { id: 'pz_splash', label: '噴水池邊玩水', at: 'plaza.fountain', body: 'hop', secs: [7, 11], gain: { fun: 0.4, comfort: 0.15, hygiene: -0.05 }, tags: ['play', 'water'], when: (w) => dry(w) && day(w) && warm(w),
    emotes: ['💦', '😆'], narr: ['{a}伸手去接噴泉的水柱，被噴得滿臉都是。', '{a}繞著噴水池跑，濺起的水花閃閃發亮。'], sfx: ['嘩——', '啪嗒啪嗒'] },
  { id: 'pz_board', label: '看布告欄', at: 'plaza.board', body: 'gaze', secs: [9, 14], gain: { curiosity: 0.35, social: 0.05 }, tags: ['news'],
    emotes: ['📌', '👀', '❓'], narr: ['{a}在布告欄前看了半天：失物招領、二手腳踏車、週末市集。', '{a}在布告欄上發現一張「徵求會吹口琴的人」，想了一下。'], sfx: ['沙沙'] },
  { id: 'pz_clock', label: '在鐘樹下等人', at: 'plaza.tree', body: 'idle', secs: [12, 20], gain: { solitude: 0.3, comfort: 0.15 }, tags: ['gaze', 'solo'],
    emotes: ['🕰️', '💭'], narr: ['{a}靠著大鐘樹，一直抬頭看時間，好像在等誰。', '{a}在鐘樹下聽整點的鐘聲，一下、兩下、三下。'], sfx: ['噹——', '滴答滴答'] },
  { id: 'pz_people', label: '坐長椅看人', at: 'plaza.bench', body: 'sit', secs: [16, 26], gain: { comfort: 0.3, curiosity: 0.2, social: 0.1 }, tags: ['rest', 'gaze'],
    emotes: ['👀', '☁️'], narr: ['{a}坐在廣場長椅上看來來往往的人，幫每個人編故事。', '{a}在長椅上晃腳，看一隻狗牽著主人跑過去。'] },
  { id: 'pz_flowers', label: '在花車買花', at: 'plaza.stall', body: 'busy', secs: [8, 12], gain: { comfort: 0.3, fun: 0.2, social: 0.1 }, tags: ['shop', 'flowers'], when: (w) => w.hour >= 8 && w.hour < 18,
    emotes: ['💐', '🌼'], narr: ['{a}在花車挑了一小束雛菊，老闆多送了一枝。', '{a}在花車前猶豫要買粉紅色還是黃色的花，最後兩種都買了。'], sfx: ['沙沙', '叮鈴'] },
  { id: 'pz_stage', label: '上小舞台表演', at: 'plaza.stage', body: 'wave', face: 'happy', secs: [10, 16], gain: { fun: 0.4, social: 0.28, energy: -0.06 }, tags: ['perform'], when: (w) => dry(w) && !w.night,
    emotes: ['🎤', '🎶', '👏'], narr: ['{a}站上小舞台唱了一首歌，台下兩隻鴿子很捧場。', '{a}在小舞台上表演一個不太成功的魔術，自己先笑場。'], sfx: ['啦啦啦～', '啪啪啪'], importance: 0.3 },
  { id: 'pz_hop', label: '跳格子', at: 'plaza.hopscotch', body: 'hop', secs: [6, 10], gain: { fun: 0.45, energy: -0.06 }, tags: ['play', 'exercise'], when: dry,
    emotes: ['🔢', '😆'], narr: ['{a}單腳跳完整排格子，最後一格差點跌倒。', '{a}丟了顆小石頭，跳格子跳到第七格就出界了。'], sfx: ['咚、咚、咚', '噠'] },
  { id: 'pz_pigeons', label: '餵鴿子', at: 'plaza.pigeons', body: 'busy', secs: [9, 14], gain: { fun: 0.3, comfort: 0.2, solitude: 0.15 }, tags: ['animals'], when: day,
    emotes: ['🕊️', '🍞'], narr: ['{a}撒了一把麵包屑，鴿子咕咕咕地圍了一圈。', '{a}想摸一隻鴿子，鴿子很有禮貌地走開了。'], sfx: ['咕咕咕', '啪啦啪啦'] },
];

const street: ActionDef[] = [
  { id: 'st_bread', label: '買剛出爐的麵包', at: 'street.bakery', body: 'eat', secs: [10, 16], gain: { hunger: 0.5, fun: 0.1 }, tags: ['eat', 'shop'], when: (w) => w.hour >= 7 && w.hour < 19,
    emotes: ['🥐', '🍞', '😋'], narr: ['{a}買了一個剛出爐的可頌，站在店門口就忍不住咬了一口。', '{a}聞著麵包香走進麵包店，出來時抱著一整袋。'], sfx: ['咔滋', '叮鈴——'] },
  { id: 'st_grocer', label: '逛蔬果攤', at: 'street.grocer', body: 'busy', secs: [10, 14], gain: { hunger: 0.3, social: 0.15, curiosity: 0.1 }, tags: ['shop', 'eat'], when: (w) => w.hour >= 7 && w.hour < 18,
    emotes: ['🍅', '🥕', '🍎'], narr: ['{a}在蔬果攤挑番茄，一顆一顆捏過去。', '{a}跟蔬果攤的阿姨聊天，多拿到一顆橘子。'], sfx: ['咚咚', '沙沙'] },
  { id: 'st_florist', label: '聞花店的花', at: 'street.florist', body: 'gaze', secs: [8, 12], gain: { comfort: 0.3, curiosity: 0.15 }, tags: ['flowers', 'gaze'], when: (w) => w.hour >= 9 && w.hour < 19,
    emotes: ['🌷', '🌹', '😌'], narr: ['{a}在花店門口一朵一朵聞過去，打了個噴嚏。', '{a}問花店老闆這是什麼花，記了一個很長的名字。'], sfx: ['哈啾！'] },
  { id: 'st_toys', label: '看玩具店櫥窗', at: 'street.toyshop', body: 'gaze', secs: [10, 16], gain: { fun: 0.25, curiosity: 0.2 }, tags: ['gaze', 'play'],
    emotes: ['🧸', '🚂', '🤩'], narr: ['{a}貼在玩具店櫥窗上看小火車繞圈圈，鼻子壓扁了。', '{a}盯著櫥窗裡的熊娃娃看了好久，走了又回頭看一眼。'], sfx: ['嘟嘟——'] },
  { id: 'st_gacha', label: '轉扭蛋', at: 'street.gacha', body: 'busy', secs: [6, 9], gain: { fun: 0.4, curiosity: 0.1 }, tags: ['play', 'luck'],
    emotes: ['🎰', '🎁', '😱', '🎉'], narr: ['{a}轉了一顆扭蛋，打開是……重複的那隻。', '{a}轉到了隱藏版，原地蹦了三下。', '{a}對著扭蛋機祈禱了三秒才轉。'], sfx: ['喀啦喀啦——叩', '啪！'] },
  { id: 'st_letter', label: '寄一封信', at: 'street.mailbox', body: 'busy', secs: [6, 9], gain: { social: 0.35, comfort: 0.1 }, tags: ['letter'],
    emotes: ['✉️', '💌'], narr: ['{a}把一封信投進郵筒，又不放心地往投信口看了一眼。', '{a}寄了一張明信片，收件人寫的是「未來的自己」。'], sfx: ['喀噠'], importance: 0.2 },
  { id: 'st_bench', label: '街角吃點心', at: 'street.bench', body: 'eat', secs: [12, 18], gain: { hunger: 0.25, comfort: 0.2, energy: 0.05 }, tags: ['eat', 'rest'],
    emotes: ['🍡', '🧋'], narr: ['{a}坐在街角長椅上吃糰子，看店家一間一間開門。', '{a}坐在街角喝珍奶，珍珠卡在吸管裡。'], sfx: ['啾——', '咕嚕'] },
  { id: 'st_tailor', label: '去裁縫店試衣', at: 'street.tailor', body: 'wave', face: 'happy', secs: [10, 14], gain: { fun: 0.25, comfort: 0.25 }, tags: ['shop', 'style'], when: (w) => w.hour >= 10 && w.hour < 19,
    emotes: ['👗', '🎀', '✨'], narr: ['{a}在裁縫店試了一頂帽子，對著鏡子轉了一圈。', '{a}請裁縫幫忙把鬆掉的鈕扣縫回去。'], sfx: ['咔嚓咔嚓'] },
  { id: 'st_window', label: '逛街', at: 'wander', body: 'gaze', secs: [8, 12], gain: { curiosity: 0.2, fun: 0.15 }, tags: ['shop', 'explore'], when: (w) => w.hour >= 8 && w.hour < 21,
    emotes: ['🛍️', '👀'], narr: ['{a}沿著商店街一間一間看，什麼都沒買，很滿足。'] },
];

const beach: ActionDef[] = [
  { id: 'bc_fish', label: '在棧橋釣魚', at: 'beach.pier', body: 'sit', secs: [22, 36], gain: { solitude: 0.3, comfort: 0.15, fun: 0.15 }, tags: ['fish', 'solo'], when: (w) => w.weather !== 'storm',
    emotes: ['🎣', '🐟', '…'], narr: ['{a}在棧橋末端釣魚，浮標一動也不動，人也一動也不動。', '{a}拉起釣竿，掛著一隻很生氣的小螃蟹。'], sfx: ['咻——噗通', '嘩啦'] },
  { id: 'bc_tidepool', label: '翻潮池', at: 'beach.rocks', body: 'busy', secs: [10, 16], gain: { curiosity: 0.45, fun: 0.1, hygiene: -0.1 }, tags: ['explore', 'nature'], when: (w) => dry(w) && day(w),
    emotes: ['🦀', '⭐', '🐚'], narr: ['{a}在潮池裡找到一隻海星，蹲著看了好久不敢碰。', '{a}翻開一塊石頭，三隻小螃蟹同時橫著逃走。'], sfx: ['嘩', '喀喀'] },
  { id: 'bc_parasol', label: '陽傘下休息', at: 'beach.parasol', body: 'sit', secs: [16, 28], gain: { comfort: 0.35, energy: 0.15 }, tags: ['rest'], when: (w) => dry(w) && day(w),
    emotes: ['⛱️', '😌', '🧃'], narr: ['{a}躺在陽傘下的海灘巾上，聽著海浪快睡著了。', '{a}在陽傘下喝果汁，把腳埋進沙子裡。'], sfx: ['嘩——嘩——'] },
  { id: 'bc_castle', label: '堆沙堡', at: 'beach.sandcastle', body: 'busy', secs: [14, 22], gain: { fun: 0.4, curiosity: 0.1, hygiene: -0.15 }, tags: ['play', 'craft'], when: (w) => dry(w) && day(w),
    emotes: ['🏰', '🚩'], narr: ['{a}堆了一座有護城河的沙堡，浪一來就沒了一半。', '{a}在沙堡頂端插了一根羽毛當旗子。'], sfx: ['沙沙', '啪啪'], importance: 0.2 },
  { id: 'bc_shells', label: '撿貝殼', at: 'beach.shells', body: 'busy', secs: [10, 16], gain: { curiosity: 0.3, solitude: 0.15 }, tags: ['collect', 'nature'], when: day,
    emotes: ['🐚', '✨'], narr: ['{a}沿著沙灘撿貝殼，口袋鼓鼓的。', '{a}撿到一枚粉紅色的螺貝，放在耳邊聽海的聲音。'], sfx: ['喀', '沙沙'] },
  { id: 'bc_waves', label: '追浪花', at: 'beach.shore', body: 'hop', secs: [7, 11], gain: { fun: 0.45, hygiene: -0.15, energy: -0.08 }, tags: ['play'], when: (w) => dry(w) && day(w) && warm(w),
    emotes: ['🌊', '😆', '💦'], narr: ['{a}追著浪跑出去，又被下一道浪追回來。', '{a}站在浪花邊，等浪蓋過腳背就尖叫。'], sfx: ['嘩啦——', '呀啊！'] },
  { id: 'bc_tower', label: '登上瞭望台', at: 'beach.tower', body: 'gaze', secs: [12, 18], gain: { curiosity: 0.25, solitude: 0.2, comfort: 0.05 }, tags: ['gaze', 'solo'], when: (w) => w.weather !== 'storm',
    emotes: ['🔭', '⛵', '🌅'], narr: ['{a}爬上救生員瞭望台，把整片海看了一遍。', '{a}在瞭望台上看夕陽沉進海裡，一直看到天黑。'], sfx: ['咿呀——'] },
  { id: 'bc_driftwood', label: '坐漂流木看海', at: 'beach.driftwood', body: 'sit', secs: [16, 26], gain: { solitude: 0.3, comfort: 0.2 }, tags: ['gaze', 'solo', 'rest'],
    emotes: ['🌊', '💭'], narr: ['{a}坐在漂流木上看海，想著這根木頭是從哪裡漂來的。', '{a}在漂流木上刻了一個小小的記號。'] },
  { id: 'bc_bonfire', label: '海邊看星星', at: 'beach.driftwood', body: 'gaze', secs: [18, 28], gain: { fun: 0.25, solitude: 0.25, curiosity: 0.15 }, tags: ['stars', 'night', 'gaze'], when: (w) => w.night && w.weather === 'clear',
    emotes: ['⭐', '🌙'], narr: ['{a}躺在海邊看星星，海浪聲把星星搖得一閃一閃的。'], importance: 0.3 },
];

const forest: ActionDef[] = [
  { id: 'fr_owl', label: '找貓頭鷹', at: 'forest.tree', body: 'gaze', secs: [10, 16], gain: { curiosity: 0.35, fun: 0.1 }, tags: ['animals', 'nature'],
    emotes: ['🦉', '👀', '❓'], narr: ['{a}在大樹下仰著頭找貓頭鷹，脖子都痠了。', '{a}跟樹洞裡的貓頭鷹對看了十秒，貓頭鷹先眨眼。'], sfx: ['咕——咕——'] },
  { id: 'fr_stream', label: '溪邊洗手', at: 'forest.stream', body: 'busy', secs: [8, 12], gain: { hygiene: 0.4, comfort: 0.2, solitude: 0.1 }, tags: ['tidy', 'nature'], when: (w) => w.weather !== 'storm',
    emotes: ['💧', '🐸'], narr: ['{a}蹲在小溪邊洗手，水冰得「嘶」了一聲。', '{a}在溪邊看到一隻青蛙，青蛙也看到了{a}。'], sfx: ['淙淙', '噗通'] },
  { id: 'fr_skip', label: '打水漂', at: 'forest.stream', body: 'wave', secs: [7, 10], gain: { fun: 0.35, curiosity: 0.05 }, tags: ['play'], when: dry,
    emotes: ['🪨', '😆'], narr: ['{a}打了一個水漂，跳了四下！', '{a}的石頭「咚」一聲直接沉了，假裝沒發生。'], sfx: ['啪、啪、啪', '咚'] },
  { id: 'fr_mush', label: '觀察蘑菇圈', at: 'forest.mushrooms', body: 'busy', secs: [10, 15], gain: { curiosity: 0.4, solitude: 0.1 }, tags: ['explore', 'nature', 'collect'], when: (w) => w.season === 'autumn' || w.weather === 'rain' || w.weather === 'cloudy' || w.season === 'spring',
    emotes: ['🍄', '🔍'], narr: ['{a}數了數蘑菇圈，剛好十三朵，覺得有點神祕。', '{a}趴在地上看一朵蘑菇，蘑菇上停了一隻蝸牛。'], sfx: ['窸窣'] },
  { id: 'fr_log', label: '坐倒木吃便當', at: 'forest.log', body: 'eat', secs: [14, 22], gain: { hunger: 0.4, comfort: 0.15 }, tags: ['eat', 'nature'], when: (w) => dry(w) && day(w),
    emotes: ['🍱', '🍃'], narr: ['{a}坐在長滿青苔的倒木上吃便當，松鼠在旁邊盯著。', '{a}在倒木上吃飯糰，掉了一粒米，被螞蟻搬走了。'], sfx: ['啊姆'] },
  { id: 'fr_berries', label: '摘莓果', at: 'forest.berries', body: 'busy', secs: [9, 14], gain: { hunger: 0.35, fun: 0.2 }, tags: ['forage', 'collect', 'nature'], when: (w) => w.season === 'summer' || w.season === 'autumn',
    emotes: ['🫐', '😋'], narr: ['{a}摘了一把藍莓，一邊摘一邊吃，手指都紫了。', '{a}被莓果叢的刺勾到袖子，還是摘到了最大顆的。'], sfx: ['啪', '嘶——'] },
  { id: 'fr_clearing', label: '在空地曬太陽', at: 'forest.clearing', body: 'sleep', secs: [22, 34], gain: { energy: 0.3, comfort: 0.25, solitude: 0.15 }, tags: ['rest', 'nature'], when: (w) => dry(w) && day(w),
    narr: ['{a}在林間空地躺成大字形，陽光從樹葉縫裡灑下來。', '{a}在空地上睡著了，一隻蝴蝶停在頭上。'], sfx: ['zzZ', '啾啾'] },
  { id: 'fr_acorns', label: '撿橡實', at: 'forest.acorns', body: 'busy', secs: [8, 13], gain: { curiosity: 0.3, fun: 0.2 }, tags: ['collect', 'nature'], when: (w) => w.season === 'autumn' || w.season === 'winter',
    emotes: ['🌰', '🐿️'], narr: ['{a}撿了一口袋橡實，分了一半給松鼠。', '{a}找到一顆戴著帽子的橡實，捨不得放下。'], sfx: ['喀', '窸窣'] },
  { id: 'fr_bugs', label: '找昆蟲', at: 'forest.tree', body: 'busy', secs: [12, 20], gain: { curiosity: 0.32, fun: 0.1, solitude: 0.1 }, tags: ['nature', 'animals', 'collect'],
    when: (w) => w.season !== 'winter' && w.weather !== 'storm',
    emotes: ['🪲', '✨', '🔍'], narr: ['{a}繞著大樹找了一圈，在樹皮裂縫裡看見一對發亮的大角。', '{a}蹲在樹根旁不出聲，等草叢裡的聲音自己靠過來。', '{a}拿手電筒照樹幹，照到的東西比想像中多。'], sfx: ['唧唧', '窸窣'] },
  { id: 'fr_hike', label: '森林散步', at: 'forest.path', body: 'gaze', secs: [10, 16], gain: { curiosity: 0.2, comfort: 0.2, energy: -0.05 }, tags: ['explore', 'nature', 'exercise'], when: (w) => w.weather !== 'storm',
    emotes: ['🌲', '🍃', '🐦'], narr: ['{a}沿著小徑走，踩到落葉沙沙作響。', '{a}在森林裡聽到啄木鳥的聲音，循著聲音找了半天。'], sfx: ['沙沙', '叩叩叩'] },
];

const cafe: ActionDef[] = [
  { id: 'cf_order', label: '點一杯咖啡', at: 'cafe.counter', body: 'idle', secs: [8, 12], gain: { energy: 0.3, comfort: 0.2, social: 0.1, hunger: 0.05 }, tags: ['eat', 'shop'],
    emotes: ['☕', '🧾'], narr: ['{a}在吧台點了一杯拿鐵，店員拉了一隻歪歪的熊。', '{a}在吧台前研究菜單，最後還是點了跟上次一樣的。'], sfx: ['嘶——', '叮'] },
  { id: 'cf_barista', label: '看咖啡師沖咖啡', at: 'cafe.counter', body: 'gaze', secs: [10, 15], gain: { curiosity: 0.3, comfort: 0.1 }, tags: ['gaze', 'craft'],
    emotes: ['👀', '☕', '✨'], narr: ['{a}趴在吧台看咖啡師手沖，熱水一圈一圈地繞。', '{a}問咖啡師豆子是哪裡來的，聽了一段很長的故事。'], sfx: ['咕嚕咕嚕', '滴答'] },
  { id: 'cf_cake', label: '挑一塊蛋糕', at: 'cafe.pastry', body: 'eat', secs: [12, 18], gain: { hunger: 0.4, fun: 0.15, comfort: 0.1 }, tags: ['eat', 'sweet'],
    emotes: ['🍰', '🍮', '😋'], narr: ['{a}在甜點櫃前挑了五分鐘，選了草莓蛋糕。', '{a}吃布丁吃到最後一口，捨不得吃。'], sfx: ['啊姆', '叮'] },
  { id: 'cf_window', label: '窗邊發呆', at: 'cafe.window', body: 'sit', secs: [18, 30], gain: { solitude: 0.35, comfort: 0.25 }, tags: ['gaze', 'solo', 'rest'],
    emotes: ['☕', '🌧️', '💭'], narr: ['{a}坐在窗邊看外面的雨，咖啡都涼了。', '{a}靠窗坐著，看街上的人撐著各種顏色的傘。'] },
  { id: 'cf_write', label: '在咖啡桌寫日記', at: 'cafe.table', body: 'busy', secs: [16, 24], gain: { solitude: 0.25, curiosity: 0.15, comfort: 0.1 }, tags: ['solo', 'work', 'write'],
    emotes: ['📝', '☕'], narr: ['{a}在咖啡館寫日記，寫到一半停下來咬筆。', '{a}在餐巾紙上畫了一隻貓，畫得還不錯。'], sfx: ['沙沙沙'] },
  { id: 'cf_brunch', label: '吃早午餐', at: 'cafe.table', body: 'eat', secs: [14, 22], gain: { hunger: 0.6, comfort: 0.15 }, tags: ['eat'], when: (w) => w.hour >= 8 && w.hour < 14,
    emotes: ['🥞', '🍳', '😋'], narr: ['{a}點了一份鬆餅早午餐，楓糖淋了好多。', '{a}吃著半熟蛋吐司，蛋黃流了一盤子。'], sfx: ['滋滋', '啊姆'] },
  { id: 'cf_piano', label: '彈舊鋼琴', at: 'cafe.piano', body: 'busy', secs: [12, 18], gain: { fun: 0.35, solitude: 0.1 }, tags: ['perform', 'music'],
    emotes: ['🎹', '🎵', '🎶'], narr: ['{a}在舊鋼琴上彈了一首小星星，有一個鍵是啞的。', '{a}試著彈一首記不太得的曲子，客人們都轉過頭來。'], sfx: ['叮咚叮咚', '噹～'], importance: 0.2 },
  { id: 'cf_puzzle', label: '拿桌遊玩', at: 'cafe.games', body: 'busy', secs: [12, 18], gain: { fun: 0.3, curiosity: 0.2 }, tags: ['play', 'games'],
    emotes: ['🧩', '🎲', '🤔'], narr: ['{a}從桌遊架拿了一盒拼圖，一個人拼了半天。', '{a}在桌遊架前看規則書，看著看著就看完了一整本。'], sfx: ['喀啦喀啦'] },
  { id: 'cf_gamenight', label: '桌遊之夜', at: 'partner', body: 'busy', secs: [14, 20], gain: { fun: 0.5, social: 0.4 }, tags: ['games', 'social', 'together'], social: 'play', when: (w) => w.hour >= 18 && w.hour < 22,
    emotes: ['🎲', '🃏', '😂'], narr: ['{a}和{b}在咖啡館玩桌遊，{b}一直贏，{a}一直說再一局。', '{a}和{b}玩到最後一張牌，兩個人同時大叫。'], sfx: ['喀啦', '啪！'], importance: 0.35 },
];

const library: ActionDef[] = [
  { id: 'lb_browse', label: '逛書架', at: 'library.shelves', body: 'gaze', secs: [10, 16], gain: { curiosity: 0.35, solitude: 0.15 }, tags: ['books'],
    emotes: ['📚', '👀'], narr: ['{a}在書架間慢慢走，手指劃過一排書背。', '{a}踮腳拿最上層的書，結果拿到一本食譜。'], sfx: ['沙——'] },
  { id: 'lb_read', label: '在閱讀桌看書', at: 'library.table', body: 'sit', secs: [20, 32], gain: { curiosity: 0.4, solitude: 0.25, fun: 0.1 }, tags: ['books', 'solo'],
    emotes: ['📖', '💭', '😮'], narr: ['{a}在閱讀桌看小說，看到結局倒抽一口氣，被瞪了一眼。', '{a}在圖書館看書看得太入迷，連館員走過都沒發現。'], sfx: ['沙沙', '噓——'] },
  { id: 'lb_study', label: '自習', at: 'library.desk', body: 'busy', secs: [20, 30], gain: { curiosity: 0.45, comfort: -0.05, energy: -0.05 }, tags: ['work', 'solo', 'study'],
    emotes: ['✏️', '📐', '💡'], narr: ['{a}在自習桌寫筆記，寫到想不起來就看天花板。', '{a}在檯燈下解一道題，解出來的時候小小握了拳。'], sfx: ['刷刷刷', '喀噠'] },
  { id: 'lb_globe', label: '轉地球儀', at: 'library.globe', body: 'busy', secs: [7, 11], gain: { curiosity: 0.3, fun: 0.15 }, tags: ['play', 'travel'],
    emotes: ['🌍', '✈️'], narr: ['{a}閉著眼睛轉地球儀，手指停在一個沒聽過的國家。', '{a}在地球儀上找自己的小島，沒找到。'], sfx: ['咻嚕嚕——'] },
  { id: 'lb_picture', label: '看繪本', at: 'library.kids', body: 'sit', secs: [14, 22], gain: { comfort: 0.25, fun: 0.2 }, tags: ['books', 'cozy'],
    emotes: ['🐻', '📕', '🥹'], narr: ['{a}坐在繪本角的小椅子上看繪本，膝蓋頂到下巴。', '{a}看了一本很短的繪本，最後一頁讓眼眶有點熱。'] },
  { id: 'lb_borrow', label: '借書', at: 'library.checkout', body: 'idle', secs: [7, 10], gain: { curiosity: 0.3, social: 0.2, comfort: 0.1 }, tags: ['books'],
    emotes: ['📗', '🔖'], narr: ['{a}抱著三本書去借書櫃台，館員蓋章「啪」的一聲。', '{a}還書的時候順便又借了兩本。'], sfx: ['啪', '嗶'] },
  { id: 'lb_maps', label: '看舊地圖', at: 'library.maps', body: 'gaze', secs: [12, 18], gain: { curiosity: 0.45 }, tags: ['explore', 'travel', 'history'],
    emotes: ['🗺️', '🧭', '❓'], narr: ['{a}翻舊地圖，發現小島以前的名字不一樣。', '{a}在一張泛黃的地圖上找到一個打了叉的地方。'], sfx: ['沙啦'], importance: 0.25 },
  { id: 'lb_show', label: '看作品牆', at: 'library.show', body: 'gaze', secs: [10, 16], gain: { curiosity: 0.3, fun: 0.2, comfort: 0.05 }, tags: ['art', 'gaze', 'books'],
    emotes: ['🖼️', '📌', '👀'], narr: ['{a}在作品牆前一件一件慢慢看，看到喜歡的就多站一下。', '{a}歪著頭研究牆上的畫是怎麼畫的，手指在空中比劃。', '{a}小聲念著作品牆上的小卡片，念到一半笑了。'], sfx: ['……', '嗯——'] },
  { id: 'lb_nook', label: '窩在窗邊小窩打盹', at: 'library.nook', body: 'sleep', secs: [20, 30], gain: { energy: 0.3, comfort: 0.25 }, tags: ['rest', 'cozy'], when: (w) => w.hour >= 12,
    narr: ['{a}窩在窗邊小窩看書，書蓋在臉上睡著了。', '{a}在圖書館的軟墊上打盹，午後的陽光暖暖的。'], sfx: ['zzZ'] },
  { id: 'lb_whisper', label: '圖書館悄悄話', at: 'partner', body: 'idle', secs: [9, 13], gain: { social: 0.35, fun: 0.15 }, tags: ['social', 'books'], social: 'chat',
    emotes: ['🤫', '📖', '😳'], narr: ['{a}和{b}在書架後面講悄悄話，忍笑忍到肩膀發抖。', '{a}偷偷推薦一本書給{b}，用氣音說「超好看」。'], sfx: ['噓——', '嘻嘻'] },
];

/** Which place's table an action belongs to (for tests and the world sheet). */
export const TOWN_ACTIONS: Record<string, ActionDef[]> = {
  plaza: plaza.map((a) => T(a, 'plaza')),
  street: street.map((a) => T(a, 'street')),
  beach: beach.map((a) => T(a, 'beach')),
  forest: forest.map((a) => T(a, 'forest')),
  cafe: cafe.map((a) => T(a, 'cafe')),
  library: library.map((a) => T(a, 'library')),
};
export const TOWN_ACTS: ActionDef[] = Object.values(TOWN_ACTIONS).flat();
