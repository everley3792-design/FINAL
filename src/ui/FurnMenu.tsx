/** Long-press menu for a piece of furniture: its state, what you can do, who could use it. */
import { game } from '../game';
import { defOf, options, stateText, type FurnKey } from '../world/furniture';
import { ACTION } from '../sim/actions';

const USE: Partial<Record<FurnKey, string>> = { table: 'eat_home', tub: 'bath', kitchen: 'cook', shelf: 'tidy', bed: 'sleep_home' };

export function FurnMenu() {
  const m = game.furnMenu.value;
  void game.lifeVer.value;
  if (!m) return null;
  const doc = game.sim.doc;
  const d = defOf(m.k);
  const ctl = game.controlled.value;
  const who = ctl ? game.actor(ctl) : undefined;
  const hour = game.clock.date().getHours();
  const use = USE[m.k] && !(m.k === 'bed' && hour >= 7 && hour < 20) ? USE[m.k] : undefined;
  const broken = doc.furn?.[m.k]?.broken;
  const close = () => (game.furnMenu.value = null);
  const left = Math.max(12, Math.min(window.innerWidth - 232, m.x - 110));
  const top = Math.max(80, m.y - 170);
  return (
    <div class="furn-menu" role="dialog" aria-label={d.name} style={{ left: `${left}px`, top: `${top}px` }}>
      <b>{d.name}</b>
      <small data-state>{stateText(doc, m.k)}</small>
      <div class="furn-acts">
        {options(doc, m.k).map((o) => (
          <button key={o.act} class="btn mini" data-act={o.act} onClick={() => { game.furnDo(m.k, o.act); close(); }}>{o.label}</button>
        ))}
        {use && who && !broken && (
          <button class="btn mini ghost" onClick={() => { game.sim.doAction(who.rec.id, use); close(); }}>請{who.rec.name}去{ACTION.get(use)!.label}</button>
        )}
      </div>
    </div>
  );
}
