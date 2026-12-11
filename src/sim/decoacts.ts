/**
 * Actions that decoration brings (V2). Each exists only while its piece is
 * in place (`w.deco` lists the usable pieces in the room), and happens at the
 * piece itself: the spot `deco.<id>` follows the piece from slot to slot.
 * Table-top pieces (radio, chess, jigsaw) are used at the dining table.
 */
import type { ActionDef, WorldView } from './actions';

const has = (id: string) => (w: WorldView) => !!w.deco?.has(id);
const and = (id: string, f: (w: WorldView) => boolean) => (w: WorldView) => !!w.deco?.has(id) && f(w);
const cold = (w: WorldView) => w.season === 'winter' || w.weather === 'rain' || w.weather === 'snow' || w.weather === 'storm' || w.hour >= 19 || w.hour < 7;

export const DECO_ACTS: ActionDef[] = [
  { id: 'deco_record', label: '聽唱片', at: 'deco.record', body: 'gaze', face: 'happy', secs: [16, 28], gain: { fun: 0.3, comfort: 0.2, solitude: 0.15 }, tags: ['music', 'home', 'rest', 'solo'], when: has('record'),
    emotes: ['🎶', '💿', '🎵'], narr: ['{a}放了一張老唱片，閉上眼睛跟著輕輕搖晃。', '{a}翻了好久的唱片，最後還是放了最喜歡的那一張。', '留聲機沙沙地轉著，{a}窩在旁邊聽到出神。'], sfx: ['沙沙……', '♪～'] },
  { id: 'deco_piano', label: '彈鋼琴', at: 'deco.piano', body: 'busy', secs: [16, 26], gain: { fun: 0.35, curiosity: 0.1, comfort: 0.05 }, tags: ['music', 'perform', 'home', 'create'], when: and('piano', (w) => w.hour >= 7 && w.hour < 22),
    emotes: ['🎹', '🎶', '✨'], importance: 0.2,
    narr: ['{a}坐在鋼琴前彈了一首練了很久的曲子，彈錯一個音也不在意。', '{a}在鋼琴上一個鍵一個鍵地找一首歌的旋律。', '{a}彈起輕快的小曲，屋子裡一下子熱鬧起來。'], sfx: ['叮——咚——', '噹噹噹', '♪'] },
  { id: 'deco_paint', label: '畫畫', at: 'deco.easel', body: 'busy', secs: [18, 30], gain: { fun: 0.3, curiosity: 0.2, solitude: 0.15 }, tags: ['art', 'create', 'home', 'solo'], when: and('easel', (w) => !w.night),
    emotes: ['🎨', '🖌️', '✨'], narr: ['{a}站在畫架前，畫窗外的那片天空。', '{a}把顏料調了又調，就是調不出想要的那種藍。', '{a}畫了一隻有點歪的貓，看了很久，決定它很可愛。'], sfx: ['刷刷', '沙沙'] },
  { id: 'deco_tank', label: '看魚缸', at: 'deco.aquarium', body: 'gaze', secs: [14, 24], gain: { comfort: 0.25, solitude: 0.2, fun: 0.1 }, tags: ['fish', 'gaze', 'home', 'solo', 'nature'], when: has('aquarium'),
    emotes: ['🐠', '🫧', '…'], narr: ['{a}趴在魚缸前，看小魚追著自己吐的泡泡。', '{a}幫魚缸裡的兩條魚取了名字，還認真地介紹給大家。', '{a}盯著魚缸看到發呆，連自己在想什麼都忘了。'], sfx: ['咕嘟', '啵'] },
  { id: 'deco_armchair', label: '窩沙發看書', at: 'deco.armchair', body: 'sit', secs: [20, 32], gain: { comfort: 0.35, curiosity: 0.2, solitude: 0.2 }, tags: ['books', 'rest', 'home', 'solo'], when: has('armchair'),
    emotes: ['📖', '☕', '💭'], narr: ['{a}陷在扶手沙發裡看書，看到一半睡著了，書蓋在臉上。', '{a}窩在沙發裡，蓋著毯子讀一本很厚的小說。', '{a}在沙發上換了好幾個姿勢，終於找到最適合看書的那一個。'], sfx: ['沙沙'] },
  { id: 'deco_hammock', label: '躺吊床', at: 'deco.hammock', body: 'sleep', secs: [24, 40], gain: { energy: 0.35, comfort: 0.35 }, tags: ['rest', 'home', 'nature'], when: and('hammock', (w) => !w.night),
    emotes: ['💤', '🍃'], narr: ['{a}躺在吊床上晃啊晃，晃著晃著就睡著了。', '{a}在吊床上翻了個身，差一點掉下來。'], sfx: ['嘎吱……', '呼——'] },
  { id: 'deco_rocking', label: '坐搖椅', at: 'deco.rocking', body: 'sit', secs: [16, 28], gain: { comfort: 0.4, solitude: 0.15, energy: 0.05 }, tags: ['rest', 'home', 'cozy'], when: has('rocking'),
    emotes: ['☕', '🧶', '😌'], narr: ['{a}坐在搖椅上一前一後地搖，搖椅嘎吱嘎吱地響。', '{a}在搖椅上織了一小段圍巾，又拆掉重織。'], sfx: ['嘎吱', '嘎吱'] },
  { id: 'deco_tower', label: '爬貓跳台', at: 'deco.cattower', body: 'hop', secs: [8, 14], gain: { fun: 0.4, energy: -0.08, comfort: 0.05 }, tags: ['play', 'exercise', 'home'], when: has('cattower'),
    emotes: ['🐾', '😆', '⚡'], narr: ['{a}一口氣爬上貓跳台最上層，得意地往下看。', '{a}在貓跳台上拍那顆毛球，拍了好久都不膩。', '{a}鑽進貓跳台的小洞窩，只露出一條尾巴。'], sfx: ['咚咚', '啪啪'] },
  { id: 'deco_scope', label: '用望遠鏡看星星', at: 'deco.telescope', body: 'gaze', secs: [20, 34], gain: { fun: 0.3, curiosity: 0.3, solitude: 0.2 }, tags: ['stars', 'gaze', 'night', 'home', 'solo'], importance: 0.3,
    when: and('telescope', (w) => w.night && (w.weather === 'clear' || w.weather === 'wind')),
    emotes: ['🔭', '🪐', '✨'], narr: ['{a}把望遠鏡對準窗外，第一次看到土星的環，忍不住叫了出來。', '{a}在望遠鏡裡找到了獵戶座，興奮地數著腰帶上的三顆星。', '{a}用望遠鏡看月亮上的坑坑洞洞，看了好久好久。'] },
  { id: 'deco_write', label: '寫日記', at: 'deco.desk', body: 'busy', secs: [16, 26], gain: { curiosity: 0.2, solitude: 0.25, fun: 0.15 }, tags: ['books', 'write', 'create', 'home', 'solo'], when: has('desk'),
    emotes: ['✒️', '📝', '💭'], narr: ['{a}坐在寫字桌前寫日記，寫到一半偷笑。', '{a}咬著筆桿想了很久，最後只寫了一行字。', '{a}把今天發生的事一件一件寫進日記裡。'], sfx: ['沙沙', '唰唰'] },
  { id: 'deco_sew', label: '用縫紉機', at: 'deco.sewing', body: 'busy', secs: [18, 28], gain: { fun: 0.25, curiosity: 0.15, comfort: 0.1 }, tags: ['craft', 'create', 'home'], when: and('sewing', (w) => w.hour >= 7 && w.hour < 22),
    emotes: ['🧵', '🪡', '✨'], narr: ['{a}踩著縫紉機做了一個小抱枕。', '{a}幫自己縫了一條新的小圍巾，針腳歪歪的。', '縫紉機噠噠噠地響，{a}專心得連頭都沒抬。'], sfx: ['噠噠噠', '咔嚓'] },
  { id: 'deco_beanbag', label: '窩懶骨頭', at: 'deco.beanbag', body: 'sit', face: 'closed', secs: [18, 30], gain: { comfort: 0.4, solitude: 0.2, energy: 0.1 }, tags: ['rest', 'home', 'solo'], when: has('beanbag'),
    emotes: ['😌', '💤'], narr: ['{a}整個陷進懶骨頭裡，說什麼都不肯起來。', '{a}在懶骨頭上滾來滾去，終於找到最舒服的姿勢。'] },
  { id: 'deco_stove', label: '烤暖爐', at: 'deco.stove', body: 'sit', secs: [18, 30], gain: { comfort: 0.45, energy: 0.05 }, tags: ['rest', 'home', 'cozy'], when: and('stove', cold),
    emotes: ['🔥', '☕', '🍠'], narr: ['{a}坐在暖爐邊烤手，壺裡的水開始咕嘟咕嘟響。', '{a}把淋濕的襪子掛在暖爐邊烘乾。', '{a}在暖爐上烤了一顆地瓜，整間屋子都是甜甜的味道。'], sfx: ['劈啪', '咕嘟'] },
  { id: 'deco_yoga', label: '做瑜伽', at: 'deco.yogamat', body: 'busy', secs: [12, 20], gain: { comfort: 0.25, energy: 0.1, solitude: 0.1 }, tags: ['exercise', 'home', 'calm'], when: and('yogamat', (w) => w.hour >= 5 && w.hour < 21),
    emotes: ['🧘', '🌿', '💪'], narr: ['{a}在瑜伽墊上慢慢拉筋，呼吸越來越長。', '{a}學了一個新的瑜伽動作，結果差點跌倒。'], sfx: ['呼——', '吸——'] },
  { id: 'deco_tea', label: '泡下午茶', at: 'deco.teacart', body: 'eat', face: 'happy', secs: [14, 22], gain: { hunger: 0.2, comfort: 0.3, fun: 0.1 }, tags: ['eat', 'home', 'rest', 'cozy'], when: and('teacart', (w) => w.hour >= 14 && w.hour < 18),
    emotes: ['🫖', '🍰', '😋'], narr: ['{a}泡了一壺紅茶，配一塊瑪德蓮，很有儀式感。', '{a}把小蛋糕排成一排，猶豫了很久要先吃哪一個。'], sfx: ['咕嘟咕嘟', '叮'] },
  { id: 'deco_globe', label: '轉地球儀', at: 'deco.globe', body: 'busy', secs: [10, 16], gain: { curiosity: 0.35, fun: 0.1 }, tags: ['explore', 'learn', 'home', 'solo'], when: has('globe'),
    emotes: ['🌍', '❓', '✈️'], narr: ['{a}閉著眼睛轉地球儀，手指停在一個沒聽過的國家，開始想像那裡的早餐。', '{a}在地球儀上找到自己住的小島，小到看不見。'], sfx: ['咕嚕咕嚕'] },
  { id: 'deco_toys', label: '翻玩具箱', at: 'deco.toybox', body: 'busy', secs: [10, 16], gain: { fun: 0.4, comfort: 0.05 }, tags: ['play', 'home'], when: has('toybox'),
    emotes: ['🧸', '⚽', '😆'], narr: ['{a}把玩具箱整個翻出來，最後抱著小熊玩了一下午。', '{a}在玩具箱底找到一顆很久以前的彈珠。'], sfx: ['嘩啦', '咚'] },
  { id: 'deco_darts', label: '射飛鏢', at: 'deco.dart', body: 'wave', secs: [8, 14], gain: { fun: 0.35, curiosity: 0.05 }, tags: ['play', 'games', 'home'], when: has('dart'),
    emotes: ['🎯', '😤', '🎉'], narr: ['{a}射了三支飛鏢，一支中紅心、一支在牆上、一支不知道飛去哪了。', '{a}對著飛鏢靶瞄了很久，射出去還是偏了。'], sfx: ['咻——咚', '咚！'] },
  // at the dining table
  { id: 'deco_radio', label: '聽收音機', at: 'table', body: 'sit', secs: [14, 24], gain: { fun: 0.2, comfort: 0.25, solitude: 0.1 }, tags: ['music', 'home', 'rest'], when: has('radio'),
    emotes: ['📻', '🎶'], narr: ['{a}轉著收音機的旋鈕，停在一首很老的情歌。', '{a}邊聽收音機邊跟著哼，歌詞全都記錯了。'], sfx: ['滋滋……', '♪'] },
  { id: 'deco_chess', label: '研究棋譜', at: 'table', body: 'sit', secs: [18, 28], gain: { curiosity: 0.3, solitude: 0.2, fun: 0.1 }, tags: ['games', 'learn', 'home', 'solo'], when: has('chess'),
    emotes: ['♟️', '🤔', '💡'], narr: ['{a}一個人擺棋譜，自己跟自己下，還是輸了。', '{a}盯著棋盤想了很久，終於想通一步好棋。'], sfx: ['喀', '喀'] },
  { id: 'deco_jigsaw', label: '拼拼圖', at: 'table', body: 'busy', secs: [16, 26], gain: { fun: 0.3, solitude: 0.15, comfort: 0.05 }, tags: ['games', 'play', 'home', 'solo'], when: has('jigsaw'),
    emotes: ['🧩', '✨', '🤏'], narr: ['{a}又拼好了一小塊天空，滿意地拍了拍手。', '{a}找最後一片拼圖找了半天，原來掉在椅子底下。'], sfx: ['喀', '啪'] },
];
