/**
 * 佈置 (V2): the house's decoration, edited live. Pick a spot, pick a piece;
 * the room redraws behind the dock and everyone at home has an opinion.
 * Also the shop's 家具 tab, which lists the whole catalogue.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { game } from '../game';
import { ACTION } from '../sim/actions';
import { DECO, DECO_BY, homeScore, KIND_ZH, kindOfSlot, placedIn, SLOT_ZH, STYLE_ZH, type DecoDef, type DecoKind, type SlotId } from '../world/decor';
import type { CharacterRecord } from '../sim/character';
import { swatch } from './Pals';

/** pieces first (they change the most), then the room's finishes */
const ORDER: SlotId[] = ['f0', 'f1', 'f2', 'w0', 'w1', 't0', 'wallpaper', 'flooring', 'rug', 'curtain', 'bedding'];
const isFinish = (k: DecoKind) => k !== 'wall' && k !== 'floor' && k !== 'table';

// ------------------------------------------------------------------ thumbnails

const urls = new Map<string, string>();
function artUrl(def: DecoDef): string | null {
  if (!def.art) return null;
  let u = urls.get(def.id);
  if (!u) {
    const svg = def.art.includes('xmlns') ? def.art : def.art.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    u = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    urls.set(def.id, u);
  }
  return u;
}

/** A finish has no picture of its own: show its colours the way the room wears them. */
function finishLook(def: DecoDef): string {
  const t = def.theme ?? {};
  switch (def.kind) {
    case 'wallpaper': {
      const [a, b] = t.wall ?? ['#eee', '#ddd'], d = t.dots?.[0] ?? b, w = t.wainscot?.[0] ?? b;
      const pat = def.wall === 'stripes' ? `repeating-linear-gradient(90deg, ${a} 0 6px, ${d} 6px 9px)`
        : def.wall === 'checks' ? `repeating-linear-gradient(0deg, transparent 0 7px, ${d}88 7px 9px), repeating-linear-gradient(90deg, ${a} 0 7px, ${d}88 7px 9px)`
          : def.wall === 'plain' ? `linear-gradient(${a}, ${b})`
            : `radial-gradient(circle, ${d} 0 1.6px, transparent 2px) 0 0/9px 9px, linear-gradient(${a}, ${b})`;
      return `linear-gradient(transparent 68%, ${w} 68%), ${pat}`;
    }
    case 'flooring': {
      const [a] = t.floor ?? ['#c9a', '#b98'], p = t.plank ?? '#865';
      return def.floor === 'checker' ? `repeating-conic-gradient(${a} 0 25%, ${p} 0 50%) 0 0/16px 16px`
        : def.floor === 'carpet' ? `radial-gradient(circle, ${p}66 0 1px, transparent 1.5px) 0 0/5px 5px, ${a}`
          : `repeating-linear-gradient(90deg, ${a} 0 13px, ${p} 13px 14.5px)`;
    }
    case 'rug': {
      const [a, b] = t.rug ?? ['#c66', '#eda'];
      return def.rug === 'stripes' ? `repeating-linear-gradient(0deg, ${a} 0 5px, ${b} 5px 10px)`
        : def.rug === 'plaid' ? `repeating-linear-gradient(0deg, ${a}aa 0 4px, transparent 4px 9px), repeating-linear-gradient(90deg, ${a} 0 4px, ${b} 4px 9px)`
          : def.rug === 'rainbow' ? `radial-gradient(circle, #f7f1e6 0 18%, ${a} 19% 34%, ${b} 35% 50%, #b9dcc4 51% 66%, #b8cfe8 67%)`
            : `radial-gradient(circle, ${b} 0 22%, ${a} 23% 54%, ${b} 55% 62%, ${a} 63%)`;
    }
    case 'curtain': {
      const c = t.curtain ?? '#ddd';
      return `linear-gradient(90deg, ${c} 0 30%, #cfe6f2 30% 70%, ${c} 70%)`;
    }
    default: {
      const [a, b] = t.quilt ?? ['#ccc', '#eee'];
      return `linear-gradient(#fbf7ee 0 26%, ${b} 26% 34%, ${a} 34%)`;
    }
  }
}

export function Thumb({ def }: { def: DecoDef }) {
  const u = artUrl(def);
  return u ? <img class="d-th" src={u} alt="" draggable={false} /> : <span class="d-th sw" style={{ background: finishLook(def) }} />;
}

const Stars = ({ n, label }: { n: number; label: string }) => (
  <span class="d-stars" aria-label={`${label} ${n} 顆星`}>{[0, 1, 2, 3, 4].map((i) => <i key={i} class={i < n ? 'on' : ''}>★</i>)}</span>
);

/** Who at home would be pleased with a piece (and whether it's what they wished for). */
function fansOf(def: DecoDef, pals: CharacterRecord[]) {
  return pals.map((r) => ({ r, v: game.sim.decoOpinion(r.id, def.id), want: game.sim.decoWant(r.id) === def.id }))
    .filter((x) => x.want || x.v >= 0.35).sort((a, b) => Number(b.want) - Number(a.want) || b.v - a.v);
}
const housemates = () => game.roster.value.filter((r) => game.sim.life(r.id));

/** What a piece is good for, in one line. */
function useLine(def: DecoDef) {
  const a = def.act ? ACTION.get(def.act) : undefined;
  return [`舒適 +${def.comfort}`, `美觀 +${def.beauty}`, a ? `大家會來${a.label}` : ''].filter(Boolean).join('・');
}

// ------------------------------------------------------------------ the dock

export function DecorDock({ onClose, onShop }: { onClose: () => void; onShop: () => void }) {
  void game.lifeVer.value;
  const [slot, setSlot] = useState<SlotId>('f0');
  const dock = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const look = () => {
      const el = dock.current;
      game.decorView(true, el ? Math.max(0, window.innerHeight - el.getBoundingClientRect().top + 8) : 0);
    };
    look();
    window.addEventListener('resize', look);
    return () => { window.removeEventListener('resize', look); game.decorView(false); };
  }, []);

  const doc = game.sim.doc;
  const st = game.deco();
  const sc = homeScore(doc);
  const kind = kindOfSlot(slot);
  const cur = st.set[slot] ? DECO_BY.get(st.set[slot]!) : undefined;
  // the household's own paintings hang beside what was bought
  const mine = [...DECO.filter((d) => d.kind === kind && st.own.includes(d.id)), ...st.own.filter((id) => id.startsWith('art:')).map((id) => DECO_BY.get(id)).filter((d): d is DecoDef => !!d && d.kind === kind)];
  const pals = housemates();
  const toast = game.toast.value;

  return (
    <div class="decor">
      {toast && <div key={toast.id} class={`toast ${toast.kind}`} role={toast.kind === 'warn' ? 'alert' : 'status'} onClick={() => (game.toast.value = null)}>{toast.text}</div>}
      <div class="decor-dock" ref={dock} role="dialog" aria-label="佈置小屋">
        <header class="dd-head">
          <div class="dd-score">
            <span><b>舒適</b><Stars n={sc.comfortLv} label="舒適" /></span>
            <span><b>美觀</b><Stars n={sc.beautyLv} label="美觀" /></span>
            {sc.main && <em class="dd-style">{STYLE_ZH[sc.main]}風 ×{sc.mainN}</em>}
          </div>
          <button class="btn mini" onClick={onClose}>完成</button>
        </header>
        <div class="dd-slots" role="tablist" aria-label="位置">
          {ORDER.map((s) => {
            const d = st.set[s] ? DECO_BY.get(st.set[s]!) : undefined;
            return (
              <button key={s} role="tab" aria-selected={slot === s} class={`dd-slot ${slot === s ? 'on' : ''}`} onClick={() => setSlot(s)}>
                {d ? <Thumb def={d} /> : <span class="d-th none" />}
                <small>{SLOT_ZH(s)}</small>
              </button>
            );
          })}
        </div>
        <div class="dd-items" role="listbox" aria-label={`${SLOT_ZH(slot)}可以放的東西`}>
          <button role="option" aria-selected={!cur} class={`dd-item ${!cur ? 'on' : ''}`} onClick={() => cur && game.clearDeco(slot)}>
            <span class="d-th none">{isFinish(kind) ? '↺' : '–'}</span>
            <b>{isFinish(kind) ? '原本的樣子' : '空著'}</b>
          </button>
          {mine.map((d) => {
            const at = placedIn(doc, d.id);
            const fans = fansOf(d, pals);
            return (
              <button key={d.id} role="option" aria-selected={cur?.id === d.id} class={`dd-item ${cur?.id === d.id ? 'on' : ''}`} onClick={() => cur?.id !== d.id && game.placeDeco(slot, d.id)}>
                <Thumb def={d} />
                <b>{d.name}</b>
                <small>{at && at !== slot ? `在${SLOT_ZH(at)}` : STYLE_ZH[d.style]}</small>
                {fans.length > 0 && <span class="dd-fans" aria-label={`${fans.map((f) => f.r.name).join('、')}喜歡`}>{fans.slice(0, 3).map((f) => <i key={f.r.id} class={f.want ? 'want' : ''} style={swatch(f.r)} />)}</span>}
              </button>
            );
          })}
          <button class="dd-item more" onClick={onShop}>
            <span class="d-th none">＋</span>
            <b>買更多</b>
            <small>{KIND_ZH[kind]}</small>
          </button>
        </div>
        <p class="hint dd-hint">{cur ? <><b>{cur.icon} {cur.name}</b>　{useLine(cur)}。{cur.desc}</> : mine.length ? `${SLOT_ZH(slot)}現在空著，從上面挑一樣放進去。` : `還沒有可以放在${SLOT_ZH(slot)}的東西，商店的「家具」買得到。`}</p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ shop tab

const GROUPS: [string, string, DecoKind[]][] = [
  ['floor', '家具', ['floor']], ['wall', '牆飾', ['wall']], ['table', '桌上', ['table']],
  ['room', '壁紙・地板', ['wallpaper', 'flooring']], ['soft', '地毯・窗簾・寢具', ['rug', 'curtain', 'bedding']],
];

/** One catalogue row; top-level so coin ticks patch it instead of remounting under the finger. */
function DecoRow({ d, coins, pals }: { d: DecoDef; coins: number; pals: CharacterRecord[] }) {
  const doc = game.sim.doc;
  const own = game.deco().own.includes(d.id);
  const fans = fansOf(d, pals);
  const wanted = fans.filter((f) => f.want);
  const liked = fans.filter((f) => !f.want);
  return (
    <li class={`good deco-row ${wanted.length ? 'feat' : ''}`}>
      <Thumb def={d} />
      <div class="g-tx">
        <b>{d.name} <i class="d-chip">{STYLE_ZH[d.style]}</i></b>
        <small>{d.desc}</small>
        <small class="d-meta">{useLine(d)}</small>
        {(wanted.length > 0 || liked.length > 0) && (
          <small class="d-fans">
            {wanted.length > 0 && <span class="want">💭 {wanted.map((f) => f.r.name).join('、')}想要</span>}
            {liked.length > 0 && <span>♡ {liked.slice(0, 3).map((f) => f.r.name).join('、')}會喜歡</span>}
          </small>
        )}
      </div>
      {own ? <span class="q-tag">{placedIn(doc, d.id) ? '擺著' : '已擁有'}</span> : (
        <button class={`btn mini ${coins < d.price ? 'ghost' : ''}`} onClick={() => game.buyDeco(d.id)} aria-label={`買${d.name}，${d.price} 金幣`}>🪙{d.price}</button>
      )}
    </li>
  );
}

export function FurnShop() {
  void game.lifeVer.value;
  const coins = game.coins.value;
  const pals = housemates();
  const st = game.deco();
  const wants = [...new Set(pals.map((r) => game.sim.decoWant(r.id)).filter((w): w is string => !!w && !st.own.includes(w)))];
  const [g, setG] = useState<string>(wants.length ? 'want' : 'floor');
  const tabs: [string, string][] = [...(wants.length ? [['want', '💭 心願'] as [string, string]] : []), ...GROUPS.map(([k, l]) => [k, l] as [string, string])];
  const kinds = GROUPS.find((x) => x[0] === g)?.[2];
  const list = (g === 'want' ? wants.map((id) => DECO_BY.get(id)!).filter(Boolean) : DECO.filter((d) => kinds?.includes(d.kind)))
    .slice().sort((a, b) => Number(st.own.includes(a.id)) - Number(st.own.includes(b.id)) || a.price - b.price);
  const sc = homeScore(game.sim.doc);
  return (
    <div class="shop-body furn-shop">
      <p class="hint">🪙 {coins} 金幣・收藏 {st.own.filter((id) => !id.startsWith('art:')).length}/{DECO.length} 件・家裡 舒適 {'★'.repeat(sc.comfortLv) || '－'} 美觀 {'★'.repeat(sc.beautyLv) || '－'}。買了會自動擺進空位，在屋內按「佈置」可以換位置。</p>
      <div class="d-tabs" role="tablist">
        {tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={g === k} class={`chip-btn ${g === k ? 'on' : ''}`} onClick={() => setG(k)}>{l}</button>)}
      </div>
      <ul class="goods">{list.map((d) => <DecoRow key={d.id} d={d} coins={coins} pals={pals} />)}</ul>
    </div>
  );
}
