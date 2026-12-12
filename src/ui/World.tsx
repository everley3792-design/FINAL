/** 世界 sheet: every place, who is there right now, and ways to go. */
import { useState } from 'preact/hooks';
import { game } from '../game';
import { hops, isOpen, LOCS, type Place } from '../world/locations';
import { swatch } from './Pals';
import { ShopPanel } from './Shop';
import { CRAFTS, GOOD } from '../econ/goods';
import { canMake, growth, ITEM, ITEMS, KIND_ZH, progress, RECIPES, STAGE_ZH, stageOf, stuff, type ItemKind } from '../sim/items';

export function WorldPanel({ onGo }: { onGo: () => void }) {
  const [view, setView] = useState<'places' | 'shop' | 'dex' | 'home'>(game.shopAt.value ? 'shop' : 'places');
  const seg = (
    <div class="seg daily-seg" role="tablist">
      {([['places', '地點'], ['shop', '商店'], ['dex', '圖鑑'], ['home', '菜園']] as const).map(([k, l]) => (
        <button key={k} role="tab" aria-selected={view === k} class={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>
      ))}
    </div>
  );
  if (view === 'shop') return <div class="world">{seg}<ShopPanel /></div>;
  if (view === 'dex') return <div class="world">{seg}<Dex /></div>;
  if (view === 'home') return <div class="world">{seg}<Kitchen /></div>;
  return <Places seg={seg} onGo={onGo} />;
}

function Places({ seg, onGo }: { seg: preact.JSX.Element; onGo: () => void }) {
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
      {seg}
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
              <button class="btn mini ghost" onClick={() => go(l.id, false)}>去看看</button>
              {mover && mover.place !== l.id && (
                <button class="btn mini" disabled={!open} onClick={() => go(l.id, true)} title={`${far} 段路`}>帶{mover.rec.name}過去</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

const STARS = ['', '★', '★★', '★★★', '★★★★'];
const day = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

/** 圖鑑: everything found so far, the rest as silhouettes. */
function Dex() {
  void game.lifeVer.value;
  const doc = game.sim.doc;
  const s = stuff(doc);
  const pr = progress(doc);
  const [sel, setSel] = useState<string | null>(null);
  const it = sel ? ITEM.get(sel) : null;
  const name = (id: string) => game.roster.value.find((c) => c.id === id)?.name ?? '某人';
  return (
    <div class="dex">
      <div class="dex-total"><b>{pr.found}</b> / {pr.total} 已收集<div class="bar"><i style={{ width: `${(pr.found / pr.total) * 100}%` }} /></div></div>
      {(Object.keys(KIND_ZH) as ItemKind[]).map((k) => (
        <section key={k}>
          <h4>{KIND_ZH[k]} <small>{pr.by[k]?.[0] ?? 0}/{pr.by[k]?.[1] ?? 0}</small></h4>
          <div class="dex-grid">
            {ITEMS.filter((i) => i.kind === k).map((i) => {
              const got = s.dex[i.id];
              return (
                <button key={i.id} class={`dex-cell ${got ? 'got' : ''} ${sel === i.id ? 'on' : ''}`} data-item={i.id} onClick={() => setSel(got ? i.id : null)} aria-label={got ? i.name : '尚未發現'}>
                  <span class="ic">{got ? i.icon : '？'}</span>
                  {got && (s.bag[i.id] ?? 0) > 0 && <span class="n">{s.bag[i.id]}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      {it && s.dex[it.id] && (
        <div class="dex-card" role="status">
          <b>{it.icon} {it.name}</b> <small class="rare">{STARS[it.rare]}</small>
          <p>{it.desc}</p>
          <small>{day(s.dex[it.id].t)} 由{name(s.dex[it.id].by)}第一次{it.kind === 'bug' ? '看到' : '發現'}・{it.kind === 'bug' ? `累計看到 ${s.dex[it.id].n} 次（看完就放走了）` : `累計 ${s.dex[it.id].n} 個・家裡有 ${s.bag[it.id] ?? 0} 個`}</small>
        </div>
      )}
      <p class="hint">釣魚在海灘棧橋、貝殼在貝殼灘和潮池、莓果和蘑菇在森林、扭蛋在商店街；蟲蟲在小島的花圃和森林的大樹，看完就放走，只記進圖鑑。稀有的東西和天氣、季節、時段有關，菜園照顧得好偶爾會長出特別的。</p>
    </div>
  );
}

/** Garden plots growing in game time, and what the kitchen can make. */
function Kitchen() {
  void game.lifeVer.value;
  void game.clockView.value;
  const doc = game.sim.doc;
  const s = stuff(doc);
  const now = game.clock.now();
  const who = game.controlled.value ?? game.roster.value[0]?.id;
  const ask = (act: string) => { if (who && game.sim.doAction(who, act)) game.save(); };
  const dishes = RECIPES.filter((r) => (s.bag[r.id] ?? 0) > 0);
  return (
    <div class="kitchen">
      <h4>菜園 <small>小島的花圃旁</small></h4>
      <div class="plots">
        {s.garden.map((p, i) => {
          const st = stageOf(p, now), c = p.crop ? ITEM.get(p.crop) : null;
          return (
            <div key={i} class={`plot st${st}`} data-plot={i}>
              <span class="ic">{st < 0 ? '🟫' : st === 4 ? c!.icon : ['🌰', '🌱', '🌿', '🪴'][st]}</span>
              <b>{c ? c.name : '空地'}</b>
              <small>{st < 0 ? '還沒種' : STAGE_ZH[st]}</small>
              {st >= 0 && <div class="bar"><i style={{ width: `${growth(p, now) * 100}%` }} /></div>}
              {st >= 0 && st < 4 && (p.fert ? <small class="fert">🌾 已施肥</small>
                : (s.bag.fertilizer ?? 0) > 0 && <button class="btn mini ghost" onClick={() => game.fertilize(i)}>施肥</button>)}
            </div>
          );
        })}
      </div>
      <button class="btn primary wide" onClick={() => ask('garden')}>請{game.actor(who ?? '')?.rec.name ?? '夥伴'}去照顧菜園</button>
      <h4>廚房 <small>材料夠的菜裡挑一道：好菜比較常做，最近做過的會換換口味</small></h4>
      <ul class="recipes">
        {[...RECIPES].sort((a, b) => +canMake(doc, b) - +canMake(doc, a)).map((r) => {
          const it = ITEM.get(r.id)!, ok = canMake(doc, r);
          return (
            <li key={r.id} class={ok ? 'ok' : ''}>
              <span class="ic">{it.icon}</span><b>{it.name}{s.cooked?.includes(r.id) && <i class="recent">最近做過</i>}</b>
              <small>{Object.entries(r.needs).map(([id, n]) => `${ITEM.get(id)!.name}×${n}（有${s.bag[id] ?? 0}）`).join('、') || '不需要材料'}</small>
            </li>
          );
        })}
      </ul>
      <button class="btn primary wide" onClick={() => ask('cook')}>請{game.actor(who ?? '')?.rec.name ?? '夥伴'}去做飯</button>
      <h4>手作 <small>材料夠的時候，夥伴會自己在桌上做</small></h4>
      <ul class="recipes">
        {[...CRAFTS].sort((a, b) => +canMake(doc, b) - +canMake(doc, a)).map((c) => {
          const g = GOOD.get(c.id)!, ok = canMake(doc, c);
          return (
            <li key={c.id} class={ok ? 'ok' : ''}>
              <span class="ic">{g.icon}</span><b>{g.name}</b>
              <small>{Object.entries(c.needs).map(([id, n]) => `${ITEM.get(id)!.name}×${n}（有${s.bag[id] ?? 0}）`).join('、')}・做過 {s.bag[c.id] ?? 0} 個在包包</small>
            </li>
          );
        })}
      </ul>
      <button class="btn primary wide" onClick={() => ask('craft')} disabled={!CRAFTS.some((c) => canMake(doc, c))}>請{game.actor(who ?? '')?.rec.name ?? '夥伴'}做手作</button>
      <p class="hint">{dishes.length ? `家裡有：${dishes.map((r) => `${ITEM.get(r.id)!.name}×${s.bag[r.id]}`).join('、')}。肚子餓的人回家吃飯時會先吃掉。` : '還沒有做好的料理。'}</p>
    </div>
  );
}
