/** 日常: today's little things (journal) + growth proposals the player decides on. */
import { Fragment } from 'preact';
import { game } from '../game';
import { TRAIT } from '../sim/personality';
import type { RelAct } from '../sim/life';
import { useState } from 'preact/hooks';
import { EventEditor, Line, partOfDay, Timeline } from './Memories';
import { QuestPanel } from './Quests';
import { AlbumPanel } from './Album';
import { WorksPanel } from './Works';

const REL_BTN: Record<RelAct, [string, string]> = {
  confess: ['讓牠告白', '再等等'], propose: ['讓牠求婚', '再等等'], wed: ['辦婚禮', '再等等'],
  breakup: ['讓他們分開', '勸和'], divorce: ['讓他們離婚', '勸和'], cut: ['讓他們絕交', '勸和'],
};

export function DailyPanel({ onSettings }: { onSettings: () => void }) {
  void game.lifeVer.value;
  const [view, setView] = useState<'today' | 'quests' | 'album' | 'works' | 'memories' | 'custom'>('today');
  const life = game.sim.doc;
  if (!life) return null;
  const props = life.proposals;
  const entries = [...life.journal].reverse().slice(0, 60);
  const seg = (
    <div class="seg daily-seg" role="tablist">
      {([['today', '今天'], ['quests', '任務'], ['album', '相簿'], ['works', '作品'], ['memories', '回憶'], ['custom', '自訂']] as const).map(([k, l]) => (
        <button key={k} role="tab" aria-selected={view === k} class={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}{k === 'quests' && game.questReady.value > 0 && <em class="badge">{game.questReady.value}</em>}</button>
      ))}
    </div>
  );
  if (view === 'quests') return <div class="daily">{seg}<QuestPanel /></div>;
  if (view === 'album') return <div class="daily">{seg}<AlbumPanel /></div>;
  if (view === 'works') return <div class="daily">{seg}<WorksPanel /></div>;
  if (view === 'memories') return <div class="daily">{seg}<Timeline /></div>;
  if (view === 'custom') return <div class="daily">{seg}<EventEditor /></div>;
  const fav = (e: (typeof entries)[number]) => { e.fav = !e.fav; game.lifeVer.value++; game.save(); };
  return (
    <div class="daily">
      {seg}
      {props.length > 0 && (
        <section>
          <h4>需要你決定的事</h4>
          {props.map((p) => {
            if (p.kind === 'rel' && p.act) {
              const [yes, no] = REL_BTN[p.act];
              return (
                <div key={p.id} class={`proposal rel-prop ${p.status}`}>
                  <p>{p.reason}</p>
                  <p class="hint">{game.sim.name(p.char)} × {game.sim.name(p.other!)}・關係的重大轉折由你決定</p>
                  <div class="row">
                    <button class="btn mini" onClick={() => game.sim.resolveProposal(p.id, 'accept')}>{yes}</button>
                    <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'later')}>稍後</button>
                    <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'decline')}>{no}</button>
                    <button class="btn mini ghost" onClick={() => game.sim.resolveProposal(p.id, 'never')}>永不提議</button>
                  </div>
                </div>
              );
            }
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
          {entries.map((e, i) => {
            // a divider where the part of the day (or the day) changes: the newest first, read top to bottom
            const d = new Date(e.t), today = new Date(game.clock.now()).toDateString() === d.toDateString();
            const part = (today ? '' : `${d.getMonth() + 1}/${d.getDate()}・`) + partOfDay(e.t);
            const prev = i > 0 ? entries[i - 1] : null;
            const pd = prev ? new Date(prev.t) : null;
            const same = prev && pd!.toDateString() === d.toDateString() && partOfDay(prev.t) === partOfDay(e.t);
            return (
              <Fragment key={e.t + ':' + i}>
                {!same && <li class="part">{part}</li>}
                <Line e={e} onFav={() => fav(e)} />
              </Fragment>
            );
          })}
        </ul>
      </section>
      <button class="btn ghost wide" onClick={onSettings}>設定</button>
    </div>
  );
}
