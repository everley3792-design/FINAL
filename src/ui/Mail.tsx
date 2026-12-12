/** 信箱: letters from the characters and the town (V4). */
import { useState } from 'preact/hooks';
import { game } from '../game';
import { LETTER_ZH, type Letter } from '../sim/mail';
import { iconOf, nameOf } from '../econ/econ';

const when = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

function giftText(l: Letter) {
  const g = l.gift;
  if (!g) return '';
  return [g.coins ? `🪙 ${g.coins}` : '', ...Object.entries(g.items ?? {}).map(([k, n]) => `${iconOf(k)} ${nameOf(k)}×${n}`)].filter(Boolean).join('　');
}

function Open({ l, onBack }: { l: Letter; onBack: () => void }) {
  return (
    <div class="ml-open">
      <button class="btn mini ghost ml-back" onClick={onBack}>← 信箱</button>
      <article class="ml-paper" style={{ background: l.paper }}>
        <span class="ml-stamp" aria-hidden="true">{l.stamp}</span>
        <h4>{l.title}</h4>
        {l.body.map((p, i) => <p key={i} class={i === 0 && l.from ? 'ml-hi' : ''}>{p}</p>)}
        {l.sign && <p class="ml-sign">{l.sign}</p>}
        <small class="ml-date">{when(l.t)}</small>
      </article>
      {l.gift && (
        <div class="ml-gift">
          <span>隨信附上：{giftText(l)}</span>
          {l.claimed ? <span class="q-tag">已收下</span> : <button class="btn mini" onClick={() => game.claimLetter(l.id)}>收下</button>}
        </div>
      )}
      {!!l.replies?.length && (
        <div class="ml-reply">
          {l.replied !== undefined ? <p class="hint">你回了：「{l.replies[l.replied]}」</p> : (
            <>
              <p class="hint">回信給{l.fromName}：</p>
              <div class="ml-choices">{l.replies.map((r, i) => <button key={i} class="btn mini ghost" onClick={() => game.answerLetter(l.id, i)}>{r}</button>)}</div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export function MailPanel() {
  void game.lifeVer.value;
  void game.mailUnread.value;
  const [open, setOpen] = useState<string | null>(null);
  const box = game.letters().slice().reverse();
  const cur = open ? box.find((l) => l.id === open) : undefined;
  if (cur) return <Open l={cur} onBack={() => setOpen(null)} />;
  const gifts = box.filter((l) => l.gift && !l.claimed).length;
  return (
    <div class="mail">
      <p class="hint">每天早上郵差會來一趟：大家寫給你的近況、謝卡，小鎮的來信，偶爾還有海邊撿到的瓶中信。{gifts > 0 && <b>　還有 {gifts} 封附了東西沒收。</b>}</p>
      {box.length === 0 && <p class="hint empty">信箱還是空的。明天早上再來看看吧。</p>}
      <ul class="ml-list">
        {box.map((l) => (
          <li key={l.id}>
            <button class={`ml-row ${l.read ? '' : 'new'}`} onClick={() => { game.readLetter(l.id); setOpen(l.id); }}>
              <span class="ml-env" style={{ background: l.paper }} aria-hidden="true">{l.stamp}</span>
              <span class="ml-txt">
                <b>{l.title}</b>
                <small>{l.fromName}・{LETTER_ZH[l.kind]}・{when(l.t)}</small>
              </span>
              {l.gift && !l.claimed && <i class="ml-clip" aria-label="附了東西">🎁</i>}
              {!l.read && <i class="ml-dot" aria-label="未讀" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
