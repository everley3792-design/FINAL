/**
 * 小劇場 scripts: short staged scenes for the big moments of a relationship.
 * Pure data. `{a}` / `{b}` = names, `{na}` = what b calls a, `{nb}` = what a
 * calls b. Times are seconds from the start of the scene (after the two have
 * walked up to each other). Each kind has several takes so a second wedding
 * on the island doesn't replay the first one word for word.
 */
import type { Body, Face } from '../render/rig';

export type SceneKind =
  | 'confess_yes' | 'confess_no' | 'propose_yes' | 'propose_wait' | 'wedding'
  | 'breakup' | 'cut' | 'reconcile' | 'makeup';

export interface Beat {
  t: number;
  /** who acts: a, b, both, or the guests (everybody else on the island) */
  who?: 'a' | 'b' | 'both' | 'guests';
  say?: string;
  emote?: string;
  body?: Body;
  face?: Face;
  /** how long the pose holds (s) */
  dur?: number;
  /** step closer to (+) or away from (−) the other, in world units */
  step?: number;
  /** narration under the letterbox */
  cap?: string;
  /** sound word shown with the caption */
  sfx?: string;
  /** camera zoom change (relative to the scene's zoom) */
  zoom?: number;
}

export interface Script {
  kind: SceneKind;
  title: string;
  /** framing */
  zoom: number;
  /** distance the two stand apart */
  gap: number;
  /** everyone on the island comes to watch */
  guests?: boolean;
  beats: Beat[];
  /** total length (s) */
  len: number;
}

const S = (kind: SceneKind, title: string, len: number, beats: Beat[], o: Partial<Script> = {}): Script => ({ kind, title, len, beats, zoom: 2, gap: 96, ...o });

export const SCRIPTS: Script[] = [
  // ---------------------------------------------------------------- confession
  S('confess_yes', '告白', 14, [
    { t: 0, cap: '{a}深呼吸了好幾次，手心都是汗。', who: 'a', face: 'shy', dur: 3 },
    { t: 2.4, who: 'a', say: '那、那個……{nb}。' },
    { t: 4, who: 'b', emote: '❓', face: 'surprised', dur: 1.5 },
    { t: 5.4, who: 'a', step: 24, say: '我喜歡你！一直都是！', face: 'shy', dur: 3, sfx: '噗通噗通——' },
    { t: 8, cap: '風停了一下，好像整座島都在等答案。', zoom: 0.25 },
    { t: 10, who: 'b', face: 'shy', say: '……我也是。', dur: 3 },
    { t: 11.8, who: 'both', body: 'hop', emote: '💕', cap: '{a}和{b}開始交往了。', sfx: '啾——' },
  ]),
  S('confess_yes', '告白', 14, [
    { t: 0, cap: '{a}把{b}叫到沒人的地方，支支吾吾了好久。', who: 'a', face: 'shy', dur: 4 },
    { t: 3, who: 'b', say: '你今天怪怪的耶。' },
    { t: 5, who: 'a', say: '因為……我想一直跟你在一起。', face: 'shy', dur: 3, sfx: '噗通' },
    { t: 7.6, who: 'b', face: 'surprised', emote: '!!', dur: 1.5 },
    { t: 9, who: 'b', step: 20, face: 'happy', say: '笨蛋，早就在一起了啊。', dur: 3 },
    { t: 11.6, who: 'both', body: 'hop', emote: '💗', cap: '從今天起，是情侶了。', sfx: '嘿嘿' },
  ]),
  S('confess_no', '告白', 13, [
    { t: 0, cap: '{a}鼓起了這輩子最大的勇氣。', who: 'a', face: 'shy', dur: 3 },
    { t: 2.4, who: 'a', step: 20, say: '{nb}，我喜歡你。', dur: 2.5, sfx: '噗通' },
    { t: 5, who: 'b', face: 'sad', dur: 3, cap: '{b}低下頭，沉默了好一會兒。' },
    { t: 8, who: 'b', say: '對不起……我們還是當好朋友吧。' },
    { t: 10.4, who: 'a', face: 'sad', say: '嗯……謝謝你聽我說。', dur: 2.5, sfx: '啪嚓' },
  ]),
  S('confess_no', '告白', 12, [
    { t: 0, who: 'a', face: 'shy', say: '{nb}，我有話想說……', dur: 2.5 },
    { t: 2.6, who: 'b', emote: '💭' },
    { t: 4, who: 'a', say: '我好像，喜歡上你了。', face: 'shy', dur: 2.5 },
    { t: 6.6, who: 'b', face: 'surprised', say: '欸？！我、我沒想過這件事……', dur: 2.5 },
    { t: 9.2, who: 'a', step: -24, face: 'sad', cap: '{a}笑著說沒關係，轉身的時候尾巴垂了下來。', sfx: '……' },
  ]),
  // ---------------------------------------------------------------- proposal
  S('propose_yes', '求婚', 15, [
    { t: 0, cap: '夕陽把兩個影子拉得好長。{a}的口袋裡藏著一個小盒子。', who: 'a', face: 'shy', dur: 3 },
    { t: 3, who: 'a', body: 'sit', dur: 3.5, say: '{nb}，以後的每一天……', sfx: '喀噠' },
    { t: 6.4, who: 'a', say: '都讓我陪著你，好嗎？', face: 'shy', dur: 3 },
    { t: 8.6, who: 'b', face: 'surprised', emote: '💍', zoom: 0.3, dur: 2 },
    { t: 10.6, who: 'b', face: 'happy', say: '……好！', step: 22, dur: 3, sfx: '噗通！' },
    { t: 12.4, who: 'both', body: 'hop', emote: '💖', cap: '{a}和{b}訂婚了。' },
  ]),
  S('propose_wait', '求婚', 12, [
    { t: 0, who: 'a', body: 'sit', face: 'shy', dur: 3, cap: '{a}拿出了戒指，手還在發抖。', sfx: '喀噠' },
    { t: 3, who: 'a', say: '{nb}，嫁給我……不、跟我結婚好嗎？' },
    { t: 5.6, who: 'b', face: 'surprised', dur: 2.5, emote: '!!' },
    { t: 8, who: 'b', say: '再給我一點時間，好嗎？', face: 'shy', dur: 2.5 },
    { t: 10.2, who: 'a', face: 'happy', say: '嗯，我等你。', cap: '戒指又回到了口袋裡。' },
  ]),
  // ---------------------------------------------------------------- wedding
  S('wedding', '婚禮', 18, [
    { t: 0, cap: '島上的大家都來了。海風帶著花香。', who: 'guests', emote: '🌸', zoom: -0.4 },
    { t: 3, who: 'a', face: 'shy', say: '{nb}，謝謝你選了我。', dur: 3 },
    { t: 6, who: 'b', face: 'happy', say: '以後也請多多指教。', dur: 3 },
    { t: 9, who: 'both', step: 26, face: 'shy', emote: '💍', cap: '兩個人交換了用貝殼做的戒指。', sfx: '叮——', zoom: 0.4 },
    { t: 12, who: 'guests', body: 'hop', emote: '🎉', sfx: '叮咚——叮咚——' },
    { t: 13.4, who: 'guests', say: '恭喜！！' },
    { t: 15, who: 'both', body: 'wave', emote: '💕', cap: '{a}和{b}結婚了。' },
  ], { guests: true, zoom: 1.6, gap: 80 }),
  S('wedding', '婚禮', 17, [
    { t: 0, cap: '沒有禮堂，只有一片草地和一圈好朋友。', who: 'guests', body: 'sit', dur: 4, zoom: -0.4 },
    { t: 3.4, who: 'a', say: '我會把最好吃的點心都留給你。', face: 'happy', dur: 3 },
    { t: 6.4, who: 'b', say: '……那我會把被窩分你一半。', face: 'shy', dur: 3 },
    { t: 9, who: 'guests', emote: '🤭', cap: '大家偷偷笑了出來。' },
    { t: 11, who: 'both', step: 24, emote: '💍', sfx: '叮——', zoom: 0.4 },
    { t: 13, who: 'guests', body: 'hop', emote: '🎊', say: '恭喜～！', sfx: '啪啪啪啪' },
    { t: 14.6, who: 'both', body: 'hop', emote: '💕', cap: '從今天起，是一家人了。' },
  ], { guests: true, zoom: 1.6, gap: 80 }),
  // ---------------------------------------------------------------- endings
  S('breakup', '分手', 12, [
    { t: 0, cap: '兩個人都知道，這次的話題不一樣。', who: 'both', face: 'sad', dur: 3 },
    { t: 3, who: 'a', say: '我們……是不是該分開了？' },
    { t: 5.6, who: 'b', face: 'sad', say: '……嗯。', dur: 3 },
    { t: 8, who: 'both', step: -30, cap: '{a}和{b}分手了。', sfx: '啪嚓' },
    { t: 10, who: 'b', emote: '💧' },
  ]),
  S('cut', '絕交', 10, [
    { t: 0, who: 'a', face: 'grumpy', say: '我再也不要跟你說話了！', dur: 3, sfx: '砰！' },
    { t: 3, who: 'b', face: 'grumpy', say: '好啊！誰稀罕！', dur: 3 },
    { t: 5.6, who: 'both', step: -50, face: 'grumpy', cap: '{a}和{b}背對背走開了。', dur: 3 },
    { t: 8, who: 'a', emote: '💢' },
  ], { zoom: 1.8 }),
  // ---------------------------------------------------------------- the way back
  S('reconcile', '重新開始', 13, [
    { t: 0, cap: '好幾天沒說話了。{a}在{b}面前停下腳步。', who: 'both', face: 'sad', dur: 3 },
    { t: 3, who: 'a', say: '……那個，好久不見。' },
    { t: 5.4, who: 'b', face: 'shy', say: '嗯……好久不見。', dur: 2.5 },
    { t: 8, who: 'a', step: 20, say: '我們重新開始，好不好？', face: 'shy', dur: 2.5 },
    { t: 10.4, who: 'b', face: 'happy', body: 'hop', emote: '🌱', cap: '兩個人都有點不好意思地笑了。', sfx: '那個……' },
  ]),
  S('makeup', '和好', 11, [
    { t: 0, who: 'a', face: 'shy', cap: '冷戰了好幾天，{a}先走了過來。', dur: 3 },
    { t: 2.6, who: 'a', say: '{nb}……之前是我不好。' },
    { t: 5, who: 'b', face: 'grumpy', say: '……哼。', dur: 2 },
    { t: 7, who: 'b', face: 'happy', say: '我也有不對啦。', step: 18, dur: 2.5 },
    { t: 9, who: 'both', body: 'hop', emote: '🤝', cap: '{a}和{b}和好了。', sfx: '呼——' },
  ]),
  S('makeup', '和好', 11, [
    { t: 0, who: 'a', cap: '{a}手裡拿著一顆最大的果子。', face: 'shy', dur: 3 },
    { t: 2.8, who: 'a', step: 22, say: '這個……給你。', dur: 2.4 },
    { t: 5.2, who: 'b', face: 'surprised', emote: '🍐', dur: 1.6 },
    { t: 7, who: 'b', face: 'happy', say: '……笨蛋，哪有人這樣道歉的。', dur: 2.5 },
    { t: 9.2, who: 'both', body: 'hop', cap: '兩個人分著吃了那顆果子。', sfx: '咔滋' },
  ]),
];

export const scriptsFor = (kind: SceneKind) => SCRIPTS.filter((s) => s.kind === kind);

export function fill(text: string, v: { a: string; b: string; na: string; nb: string }) {
  return text.replace(/\{(na|nb|a|b)\}/g, (_m, k: 'a' | 'b' | 'na' | 'nb') => v[k]);
}
