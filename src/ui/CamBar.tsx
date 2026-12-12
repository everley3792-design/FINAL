/**
 * Camera + place controls (right edge, above the nav):
 *   - camera button → popover: 跟隨 / 自由 / 全景 / 導播
 *   - door button: 進屋看看 / 回到戶外
 *   - 佈置 (inside only): rearrange the house
 */
import { useState } from 'preact/hooks';
import { LOC } from '../world/locations';
import { game } from '../game';
import type { CamMode } from '../render/stage';
import { QuickBag } from './QuickBag';

const MODES: [CamMode, string, string, string][] = [
  ['follow', '跟隨', '鏡頭跟著目前的夥伴，進屋也會一起進去', 'M12 12.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 19.5c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3'],
  ['free', '自由', '手指拖曳、雙指縮放，鏡頭不會自己動', 'M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5'],
  ['overview', '全景', '一次看完整個地方', 'M3 7l6-3 6 3 6-3v13l-6 3-6-3-6 3zM9 4v13M15 7v13'],
  ['auto', '導播', '自動在夥伴之間切換，看大家在做什麼', 'M4 7h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1zM16 10.5l5-3v9l-5-3'],
];
const DOOR_IN = 'M5 20V5.5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1V20M3 20h18M13 12.5h.01M19 9l2 3-2 3';
const CAMERA = 'M4 8.5a1.5 1.5 0 0 1 1.5-1.5h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5zM12 16.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z';
const DOOR_OUT = 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM8 13c1-2 2.5-3 4-3s3 1 4 3M10 8.5h.01M14 8.5h.01';

const SOFA = 'M5 11V8.5A2.5 2.5 0 0 1 7.5 6h9A2.5 2.5 0 0 1 19 8.5V11M3.5 11.5a1.5 1.5 0 0 1 3 0V14h11v-2.5a1.5 1.5 0 0 1 3 0V17a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM6 18v1.5M18 18v1.5';

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;

export function CamBar({ onDecor }: { onDecor: () => void }) {
  const [open, setOpen] = useState(false);
  const v = game.view.value;
  const cur = MODES.find((m) => m[0] === v.mode)!;
  const inside = v.place === 'home';
  const town = v.place !== 'home' && v.place !== 'out';
  return (
    <>
      <div class="cam-bar">
        <button class="round-btn" onClick={() => setOpen(!open)} aria-label={`鏡頭：${cur[1]}`} aria-expanded={open}>
          <Icon d={cur[3]} />
          <span>{cur[1]}</span>
        </button>
        <button class="round-btn" onClick={() => (inside || town ? game.goOutside(false) : game.goInside(false))} aria-label={inside ? '回到戶外' : town ? '回小島' : '進屋看看'}>
          <Icon d={inside || town ? DOOR_OUT : DOOR_IN} />
          <span>{inside ? '戶外' : town ? '小島' : '屋內'}</span>
        </button>
        {inside && (
          <button class="round-btn" onClick={onDecor} aria-label="佈置小屋">
            <Icon d={SOFA} />
            <span>佈置</span>
          </button>
        )}
        <button class="round-btn" onClick={() => void game.photo()} aria-label="拍照">
          <Icon d={CAMERA} />
          <span>拍照</span>
        </button>
        <QuickBag />
      </div>
      {game.flash.value > 0 && <div key={game.flash.value} class="flash" aria-hidden="true" />}
      {(inside || town) && <div class="place-tag">{LOC.get(v.place)!.name}</div>}
      {open && (
        <div class="cam-pop" role="menu" onClick={() => setOpen(false)}>
          {MODES.map(([k, label, hint, d]) => (
            <button key={k} role="menuitemradio" aria-checked={v.mode === k} class={v.mode === k ? 'on' : ''} onClick={() => game.setCamMode(k)}>
              <Icon d={d} />
              <span><b>{label}</b><small>{hint}</small></span>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
