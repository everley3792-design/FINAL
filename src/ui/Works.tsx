/** 作品: the paintings, songs and poems the characters made on their own. */
import { useState } from 'preact/hooks';
import { game } from '../game';
import { placedIn } from '../world/decor';
import { artId, paintingSvg } from '../world/workart';
import { SUBJECT_ZH, WORK_ZH, workValue, type Work, type WorkKind } from '../sim/works';

const urls = new Map<string, string>();
function paintUrl(w: Work): string {
  let u = urls.get(w.id);
  if (!u) {
    const f = w.with ? game.lookOf(w.with) : undefined;
    u = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(paintingSvg(w, { friend: f }))}`;
    urls.set(w.id, u);
  }
  return u;
}

const when = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const stars = (q: number) => '★'.repeat(q) + '☆'.repeat(5 - q);

/** A song drawn as its notes on a little staff (higher = higher). */
function Staff({ w, playing }: { w: Work; playing: boolean }) {
  const ns = w.notes ?? [];
  const total = ns.reduce((s, [, b]) => s + b, 0) || 1;
  let x = 6;
  const W = 168, H = 56;
  return (
    <svg class={`wk-staff ${playing ? 'playing' : ''}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => <line key={i} x1="2" x2={W - 2} y1={12 + i * 8} y2={12 + i * 8} />)}
      {ns.map(([s, b], i) => {
        const cx = x + 3;
        x += (b / total) * (W - 14);
        if (s === 99) return <rect key={i} class="rest" x={cx - 1.5} y={26} width="3" height="6" rx="1" />;
        const cy = 44 - s * 4;
        return <g key={i}><ellipse cx={cx} cy={cy} rx="3.2" ry="2.5" />{b < 2 && <line class="stem" x1={cx + 3} x2={cx + 3} y1={cy} y2={cy - 13} />}</g>;
      })}
    </svg>
  );
}

function Card({ w, onSell }: { w: Work; onSell: (w: Work) => void }) {
  const [playing, setPlaying] = useState(false);
  const by = game.whoName(w.by);
  const hungAt = w.kind === 'paint' ? placedIn(game.sim.doc, artId(w)) : null;
  const play = () => {
    const s = game.playWork(w.id);
    setPlaying(true);
    setTimeout(() => setPlaying(false), Math.max(800, s * 1000));
  };
  return (
    <article class={`wk-card ${w.kind} ${w.q >= 5 ? 'master' : ''}`}>
      {w.kind === 'paint' && <img class="wk-pic" src={paintUrl(w)} alt={`${by}畫的〈${w.title}〉`} loading="lazy" />}
      {w.kind === 'song' && <button class="wk-song" onClick={play} aria-label={`播放〈${w.title}〉`}><Staff w={w} playing={playing} /><span class="wk-play">{playing ? '♪' : '▶'}</span></button>}
      {w.kind === 'poem' && <blockquote class="wk-poem">{(w.lines ?? []).map((l, i) => <span key={i}>{l}</span>)}</blockquote>}
      <div class="wk-meta">
        <b>〈{w.title}〉</b>
        <small>{by}・{WORK_ZH[w.kind]}・{SUBJECT_ZH[w.about]}・{when(w.t)}</small>
        <span class="wk-q" aria-label={`完成度 ${w.q} 顆星`}>{stars(w.q)}</span>
      </div>
      <div class="wk-acts">
        <button class={`btn mini ghost wk-fav ${w.fav ? 'on' : ''}`} aria-pressed={!!w.fav} onClick={() => game.favWork(w.id)}>{w.fav ? '♥ 收藏' : '♡ 收藏'}</button>
        {w.lib ? (
          <><span class="q-tag wk-lib">📚 展出中</span><button class="btn mini ghost" onClick={() => game.lendWork(w.id, false)}>帶回家</button></>
        ) : (
          <>
            {w.kind === 'paint' && (hungAt ? <span class="q-tag">掛在牆上</span> : w.hung ? <span class="q-tag">收在家具裡</span> : <button class="btn mini" onClick={() => game.hangWork(w.id)}>掛上牆</button>)}
            {!hungAt && <button class="btn mini ghost" aria-label={`把〈${w.title}〉借給圖書館展出`} onClick={() => game.lendWork(w.id, true)}>📚 展出</button>}
            {!w.hung && !w.fav && <button class="btn mini ghost" onClick={() => onSell(w)}>賣 {workValue(w)}🪙</button>}
          </>
        )}
      </div>
    </article>
  );
}

export function WorksPanel() {
  void game.lifeVer.value;
  const [kind, setKind] = useState<WorkKind | 'all' | 'fav'>('all');
  const [sell, setSell] = useState<Work | null>(null);
  const all = game.works();
  const list = all.filter((w) => kind === 'all' || (kind === 'fav' ? w.fav : w.kind === kind)).slice().reverse();
  const n = (k: WorkKind) => all.filter((w) => w.kind === k).length;
  return (
    <div class="works">
      <p class="hint">大家畫畫、彈琴、寫字的時候，偶爾會完成一件作品——畫什麼、寫什麼，看牠們最近過得怎樣。畫可以掛上牆，歌可以點來聽，也可以借給鎮上的圖書館，掛到作品牆上讓大家看。</p>
      <div class="chips wk-filter" role="tablist" aria-label="作品分類">
        {([['all', `全部 ${all.length}`], ['paint', `畫 ${n('paint')}`], ['song', `歌 ${n('song')}`], ['poem', `詩 ${n('poem')}`], ['fav', '♥ 收藏']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={kind === k} class={`pill ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0 && <p class="hint empty">{all.length ? '這一類還沒有作品。' : '還沒有作品。家裡放一個畫架、一台鋼琴或一張書桌，或讓大家去野餐地寫生吧。'}</p>}
      <div class="wk-grid">{list.map((w) => <Card key={w.id} w={w} onSell={setSell} />)}</div>
      {sell && (
        <div class="wk-confirm" role="alertdialog" aria-label="確認賣出">
          <p>把{game.whoName(sell.by)}的〈{sell.title}〉賣給工坊，換 {workValue(sell)} 金幣？賣掉就拿不回來了。</p>
          <div class="row">
            <button class="btn mini" onClick={() => { game.sellWork(sell.id); setSell(null); }}>賣掉</button>
            <button class="btn mini ghost" onClick={() => setSell(null)}>留著</button>
          </div>
        </div>
      )}
    </div>
  );
}
