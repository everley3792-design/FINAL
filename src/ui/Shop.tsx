/** 商店: buy (daily picks, festival goods, tools), furniture, sell, and the workshop stall. */
import { useEffect, useState } from 'preact/hooks';
import { game } from '../game';
import { bagOf, count, iconOf, nameOf, owns, shopToday, value } from '../econ/econ';
import { GOOD_KIND_ZH, type GoodKind } from '../econ/goods';
import { fair, MAX_LISTINGS, saleRate, stall } from '../econ/workshop';
import { ITEM } from '../sim/items';
import { FurnShop } from './Decor';

export function ShopPanel() {
  const [view, setView] = useState<'buy' | 'furn' | 'sell' | 'stall'>(game.shopAt.value === 'furn' ? 'furn' : 'buy');
  useEffect(() => { game.shopAt.value = null; }, []);
  return (
    <div class="shop">
      <div class="seg" role="tablist">
        {([['buy', '購買'], ['furn', '家具'], ['sell', '賣出'], ['stall', '工坊']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} class={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>
        ))}
      </div>
      {view === 'buy' ? <Buy /> : view === 'furn' ? <FurnShop /> : view === 'sell' ? <Sell /> : <Stall />}
    </div>
  );
}

type Offer = ReturnType<typeof shopToday>[number];

/** One shop row. Top-level so re-renders (coins, life ticks) patch the row
 *  instead of remounting it: a remount replaces the buy button under the
 *  player's finger. */
function Card({ o, coins }: { o: Offer; coins: number }) {
  const g = o.good;
  const has = g.once && owns(game.doc, g.id);
  return (
    <li class={`good ${o.featured ? 'feat' : ''}`}>
      <span class="g-ic" aria-hidden="true">{g.icon}</span>
      <div class="g-tx">
        <b>{g.name}{count(game.doc, g.id) > 0 && !g.once && <small> ・有 {count(game.doc, g.id)}</small>}</b>
        <small>{g.desc}</small>
      </div>
      {has ? <span class="q-tag">已擁有</span> : (
        <button class={`btn mini ${coins < o.price ? 'ghost' : ''}`} onClick={() => game.buy(g.id)} aria-label={`買${g.name}，${o.price} 金幣`}>
          {o.featured && <s>{g.price}</s>}🪙{o.price}
        </button>
      )}
    </li>
  );
}

const ORDER: GoodKind[] = ['festival', 'gift', 'food', 'garden', 'tool'];

function Buy() {
  void game.coins.value;
  void game.lifeVer.value;
  const coins = game.coins.value;
  const fest = game.festival();
  const offers = shopToday(game.day(), fest?.id);
  const featured = offers.filter((o) => o.featured);
  return (
    <div class="shop-body">
      <p class="hint">🪙 {coins} 金幣。精選商品每天換，打七折。</p>
      <h4>今日精選</h4>
      <ul class="goods">{featured.map((o) => <Card key={o.good.id} o={o} coins={coins} />)}</ul>
      {ORDER.map((k) => {
        const list = offers.filter((o) => o.good.kind === k && !o.featured);
        if (!list.length) return null;
        return (
          <section key={k}>
            <h4>{k === 'festival' && fest ? `${fest.icon} ${fest.name}限定` : GOOD_KIND_ZH[k]}</h4>
            <ul class="goods">{list.map((o) => <Card key={o.good.id} o={o} coins={coins} />)}</ul>
          </section>
        );
      })}
    </div>
  );
}

function sellable() {
  const cb = owns(game.doc, 'cookbook');
  return Object.entries(bagOf(game.doc)).filter(([id, n]) => n > 0 && value(id, cb) > 0).map(([id, n]) => ({ id, n, v: value(id, cb) }))
    .sort((a, b) => (ITEM.get(a.id)?.kind ?? 'z').localeCompare(ITEM.get(b.id)?.kind ?? 'z') || b.v - a.v);
}

function Sell() {
  void game.lifeVer.value;
  const list = sellable();
  if (!list.length) return <p class="hint shop-body">包包裡沒有能賣的東西。釣魚、撿貝殼、收成和做料理都能換到金幣。</p>;
  return (
    <div class="shop-body">
      <p class="hint">稀有的東西比較值錢。工坊上架可以賣得更好，只是要等人來買。</p>
      <ul class="goods">
        {list.map(({ id, n, v }) => (
          <li key={id} class="good">
            <span class="g-ic" aria-hidden="true">{iconOf(id)}</span>
            <div class="g-tx"><b>{nameOf(id)} <small>×{n}</small></b><small>每個 🪙{v}</small></div>
            <div class="g-btns">
              <button class="btn mini" onClick={() => game.sell(id, 1)}>賣 1</button>
              {n > 1 && <button class="btn mini ghost" onClick={() => game.sell(id, n)}>全賣 🪙{v * n}</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stall() {
  void game.lifeVer.value;
  const s = stall(game.doc);
  const list = sellable();
  const [item, setItem] = useState<string>('');
  const [price, setPrice] = useState<number>(0);
  const pick = item && list.some((x) => x.id === item) ? item : list[0]?.id ?? '';
  const p = price || (pick ? fair(game.doc, pick) : 0);
  return (
    <div class="shop-body">
      <p class="hint">把東西擺到廣場邊的小攤位上，路過的人會慢慢買走。定價越接近行情，賣得越快。最多 {MAX_LISTINGS} 樣。</p>
      <h4>攤位上 <small class="hint">{s.list.length}/{MAX_LISTINGS}</small></h4>
      {s.list.length === 0 ? <p class="hint">攤位還空空的。</p> : (
        <ul class="goods">
          {s.list.map((l) => {
            const r = saleRate(game.doc, l);
            return (
              <li key={l.id} class="good">
                <span class="g-ic" aria-hidden="true">{iconOf(l.item)}</span>
                <div class="g-tx"><b>{nameOf(l.item)} <small>🪙{l.price}</small></b><small>{r > 0.2 ? '很搶手，應該很快會賣掉' : r > 0.06 ? '有人在看' : '價格有點高，可能要等很久'}</small></div>
                <button class="btn mini ghost" onClick={() => game.unlist(l.id)}>下架</button>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 0 && s.list.length < MAX_LISTINGS && (
        <div class="stall-new">
          <h4>上架新商品</h4>
          <label class="field"><span>商品</span>
            <select class="text" value={pick} onChange={(e) => { setItem((e.target as HTMLSelectElement).value); setPrice(0); }}>
              {list.map((x) => <option key={x.id} value={x.id}>{iconOf(x.id)} {nameOf(x.id)}（有 {x.n}）</option>)}
            </select>
          </label>
          <label class="field"><span>定價（行情約 🪙{pick ? fair(game.doc, pick) : 0}）</span>
            <input class="text" type="number" inputMode="numeric" min={1} value={p} onInput={(e) => setPrice(Math.max(0, Math.round(+(e.target as HTMLInputElement).value)))} />
          </label>
          <button class="btn primary wide" disabled={!pick} onClick={() => { if (game.listItem(pick, p)) setPrice(0); }}>上架</button>
        </div>
      )}
    </div>
  );
}
