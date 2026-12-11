/**
 * Quick bag (bottom right): what the island has gathered or bought, ready to
 * hand out. Drag a thing onto a character to give it — or tap it and pick who.
 */
import { useRef, useState } from 'preact/hooks';
import { game } from '../game';
import { bagOf, iconOf, nameOf } from '../econ/econ';
import { giftable, TASTE_ICON, TASTE_ZH, type Taste } from '../econ/gifts';
import { swatch } from './Pals';

const BAG = 'M6 8h12l-1 11a1.5 1.5 0 0 1-1.5 1.4h-7A1.5 1.5 0 0 1 7 19zM9 8V6.5a3 3 0 0 1 6 0V8';
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function QuickBag() {
  void game.lifeVer.value;
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ item: string; x: number; y: number } | null>(null);
  const start = useRef<{ x: number; y: number; item: string; id: number } | null>(null);
  const bag = Object.entries(bagOf(game.doc)).filter(([id, n]) => n > 0 && giftable(id));
  const total = bag.reduce((s, [, n]) => s + n, 0);

  const down = (e: PointerEvent, item: string) => {
    start.current = { x: e.clientX, y: e.clientY, item, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    if (!drag && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 10) return;
    setDrag({ item: s.item, x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!drag) { setSel(sel === s.item ? null : s.item); return; }
    setDrag(null);
    const a = game.stage.pickActor(e.clientX, e.clientY);
    if (a) { game.give(a.rec.id, s.item); setSel(null); }
    else game.say('拖到夥伴身上就能送給牠', 'warn');
  };

  const roster = game.roster.value.filter((r) => game.actor(r.id));
  return (
    <>
      <button class={`round-btn bag-btn ${open ? 'on' : ''}`} onClick={() => { setOpen(!open); setSel(null); }} aria-label={`包包（${total} 樣）`} aria-expanded={open}>
        <Icon d={BAG} />
        <span>包包</span>
        {total > 0 && <em class="badge">{total > 99 ? '99+' : total}</em>}
      </button>
      {open && (
        <div class={`bag-pop ${drag ? 'dragging' : ''}`} role="dialog" aria-label="包包">
          {bag.length === 0 ? <p class="hint">包包是空的。撿到、釣到、做出來或在商店買的東西都會放在這裡。</p> : (
            <>
              <p class="hint">按住拖到夥伴身上送給牠，或點一下選擇要送給誰。</p>
              <div class="bag-grid">
                {bag.map(([id, n]) => (
                  <button key={id} class={`bag-cell ${sel === id ? 'on' : ''}`} aria-label={`${nameOf(id)} ×${n}`} aria-pressed={sel === id}
                    onPointerDown={(e) => down(e as unknown as PointerEvent, id)} onPointerMove={(e) => move(e as unknown as PointerEvent)}
                    onPointerUp={(e) => up(e as unknown as PointerEvent)} onPointerCancel={() => { start.current = null; setDrag(null); }}>
                    <span>{iconOf(id)}</span><i>{n}</i>
                  </button>
                ))}
              </div>
              {sel && (
                <div class="bag-give">
                  <b>{iconOf(sel)} {nameOf(sel)}・送給</b>
                  <div class="chips">
                    {roster.map((r) => {
                      const known = game.sim.life(r.id)?.likesFound?.[sel] as Taste | undefined;
                      return (
                        <button key={r.id} class="chip give-chip" onClick={() => { game.give(r.id, sel); if (!(bagOf(game.doc)[sel] > 0)) setSel(null); }}>
                          <span class="pal-av sm" style={swatch(r)} />{r.name}
                          {known !== undefined && <small title={TASTE_ZH[known]}>{TASTE_ICON[known]}</small>}
                          {game.sim.life(r.id)?.wish?.item === sel && <small>🌠</small>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
      {drag && <div class="drag-ghost" style={{ transform: `translate(${drag.x - 24}px, ${drag.y - 24}px)` }} aria-hidden="true">{iconOf(drag.item)}</div>}
    </>
  );
}
