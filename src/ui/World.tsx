/** 世界 sheet: every place, who is there right now, and ways to go. */
import { useState } from 'preact/hooks';
import { game } from '../game';
import { hops, isOpen, LOCS, type Place } from '../world/locations';
import { swatch } from './Pals';

export function WorldPanel({ onGo }: { onGo: () => void }) {
  void game.lifeVer.value;
  void game.clockView.value;
  const [who, setWho] = useState<string | null>(game.controlled.value);
  const hour = game.clock.date().getHours();
  const here = game.view.value.place;
  const roster = game.roster.value;
  const mover = who ? game.actor(who) : undefined;
  const go = (p: Place, take: boolean) => { game.visit(p, take ? who ?? undefined : undefined); onGo(); };
  return (
    <div class="world">
      <p class="hint">點「去看看」切換鏡頭；選一位夥伴後按「帶過去」，他們會沿路走過去（門、街口都會真的走一趟）。</p>
      <div class="world-who" role="radiogroup" aria-label="要帶誰去">
        {roster.map((c) => (
          <button key={c.id} class={`chip ${who === c.id ? 'on' : ''}`} role="radio" aria-checked={who === c.id} onClick={() => setWho(c.id)}>
            <span class="pal-av sm" style={swatch(c)} />{c.name}
          </button>
        ))}
      </div>
      {LOCS.map((l) => {
        const open = isOpen(l.id, hour);
        const ppl = game.stage.actors.filter((a) => a.place === l.id);
        const far = mover ? hops(mover.place, l.id) : 0;
        return (
          <div key={l.id} class={`world-row ${here === l.id ? 'on' : ''} ${open ? '' : 'closed'}`} data-place={l.id}>
            <div class="world-tx">
              <b>{l.name}{here === l.id && <small> ・鏡頭在這</small>}</b>
              <p>{l.blurb}</p>
              <small>
                {l.hours ? `營業 ${l.hours[0]}:00–${l.hours[1]}:00${open ? '' : '（打烊中）'}` : '全天開放'}
                {ppl.length ? `・${ppl.map((a) => a.rec.name).join('、')}在這裡` : '・現在沒人'}
              </small>
            </div>
            <div class="world-act">
              <button class="btn ghost" onClick={() => go(l.id, false)}>去看看</button>
              {mover && mover.place !== l.id && (
                <button class="btn" disabled={!open} onClick={() => go(l.id, true)} title={`${far} 段路`}>帶{mover.rec.name}過去</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
