/**
 * In-world tutorial: one thing per step, each completes when the player
 * actually does it. Skippable; replayable from settings.
 */
import { useEffect, useState } from 'preact/hooks';
import { game, GUIDE_EVENTS } from '../game';

const TEXT: Record<(typeof GUIDE_EVENTS)[number], [string, string]> = {
  control: ['點一下夥伴', '就能操控牠，旁邊會出現環狀選單。'],
  pet: ['摸摸牠', '在夥伴身上上下滑動手指。'],
  walk: ['帶牠走走', '點一下草地，操控中的夥伴會走過去。'],
  camera: ['換個鏡頭', '右下的鏡頭按鈕：跟隨、自由、全景、導播。'],
  inside: ['進屋看看', '點小屋，或按右下的「屋內」。'],
  daily: ['看看日常', '底部的「日常」會記下大家發生的小事。'],
};

export function Guide() {
  const g = game.guide.value;
  const [doneMsg, setDoneMsg] = useState(false);
  useEffect(() => {
    if (g?.done && g.step > 0) { setDoneMsg(true); const t = setTimeout(() => setDoneMsg(false), 3200); return () => clearTimeout(t); }
  }, [g?.done]);
  if (doneMsg) return <div class="guide done" role="status">引導完成！想再看一次可以到「設定」重播。</div>;
  if (!g || g.done) return null;
  const k = GUIDE_EVENTS[g.step];
  const [title, body] = TEXT[k];
  return (
    <div class={`guide at-${k}`} role="status" aria-live="polite">
      <div class="guide-n">{g.step + 1}/{GUIDE_EVENTS.length}</div>
      <div class="guide-t"><b>{title}</b><span>{body}</span></div>
      <div class="guide-b">
        <button class="btn mini ghost" onClick={() => game.guideNext()}>下一步</button>
        <button class="btn mini ghost" onClick={() => game.guideSkip()}>略過引導</button>
      </div>
    </div>
  );
}
