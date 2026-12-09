/** 日常: today's little things (journal) + growth proposals the player decides on. */
import { game } from '../game';
import { TRAIT } from '../sim/personality';

const fmt = (t: number) => {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export function DailyPanel({ onSettings }: { onSettings: () => void }) {
  void game.lifeVer.value;
  const life = game.sim.doc;
  if (!life) return null;
  const props = life.proposals;
  const entries = [...life.journal].reverse().slice(0, 60);
  return (
    <div class="daily">
      {props.length > 0 && (
        <section>
          <h4>成長提案</h4>
          {props.map((p) => {
            const t = TRAIT.get(p.trait);
            return (
              <div key={p.id} class={`proposal ${p.status}`}>
                <p>{p.reason}</p>
                <p class="hint">要讓 <b>{game.sim.name(p.char)}</b> 獲得特質「{t?.name}」嗎？——{t?.desc}</p>
                <div class="row">
                  <button class="btn mini" onClick={() => game.sim.resolveProposal(p.id, 'accept')}>接受</button>
                  <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'later')}>稍後</button>
                  <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'decline')}>不要</button>
                  <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'never')}>永不提議</button>
                </div>
              </div>
            );
          })}
        </section>
      )}
      <section>
        <h4>今天的小事</h4>
        {entries.length === 0 && <p class="hint">島上的大家正在過日子，有趣的事會記在這裡。</p>}
        <ul class="journal">
          {entries.map((e, i) => (
            <li key={e.t + ':' + i} class={e.star ? 'star' : ''}>
              <time>{fmt(e.t)}</time>
              <p>
                {e.note && <small>{e.note}・</small>}
                {e.text}
                {e.sfx && <span class="sfx">{e.sfx}</span>}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <button class="btn ghost wide" onClick={onSettings}>設定</button>
    </div>
  );
}
