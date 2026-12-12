/**
 * 回憶: replay the island's journal from any day at 1×–1024× (1× = one game
 * minute per second), filtered by character or to 名場面 only; and 自訂事件:
 * the player's own events, one line at a time or as JSON.
 */
import { Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { game } from '../game';
import { exportCustom, FREQ_ZH, freqOf, importCustom, quickEvent, type Freq } from '../content/custom';
import type { Problem } from '../content/schema';
import type { JournalEntry } from '../sim/life';
import { swatch } from './Pals';

const SPEEDS = [1, 4, 16, 64, 256, 1024];
const MIN = 60_000;
const pad = (n: number) => String(n).padStart(2, '0');
const hm = (t: number) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dayKey = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** time-of-day buckets the journal is divided into (V5) */
export const partOfDay = (t: number) => {
  const h = new Date(t).getHours();
  return h < 5 ? '深夜' : h < 8 ? '清晨' : h < 11 ? '上午' : h < 13 ? '中午' : h < 17 ? '下午' : h < 19 ? '傍晚' : '晚上';
};

export function Line({ e, onFav }: { e: JournalEntry; onFav?: () => void }) {
  const pals = e.who.map((id) => game.roster.value.find((c) => c.id === id)).filter((c) => !!c).slice(0, 3);
  return (
    <li class={`${e.star ? 'star' : ''} ${e.fav ? 'fav' : ''}`}>
      <time>{hm(e.t)}</time>
      <div>
        <p>
          {pals.length > 0 && <span class="j-who" aria-hidden="true">{pals.map((c) => <i key={c!.id} class="pal-av sm" style={swatch(c!)} />)}</span>}
          {e.note && <small>{e.note}・</small>}
          {e.text}
          {e.sfx && <span class="sfx">{e.sfx}</span>}
        </p>
        {(!!e.cmt || !!e.dur) && (
          <p class="cmt">
            {e.cmt && <span>——{e.cmt}</span>}
            {e.dur ? <span class="dur">{e.dur >= 60 ? `${Math.floor(e.dur / 60)} 小時${e.dur % 60 ? ` ${e.dur % 60} 分` : ''}` : `${e.dur} 分鐘`}</span> : null}
          </p>
        )}
      </div>
      {onFav && <button class={`fav-btn ${e.fav ? 'on' : ''}`} onClick={onFav} aria-label={e.fav ? '取消名場面' : '標記為名場面'} aria-pressed={!!e.fav}>{e.fav ? '★' : '☆'}</button>}
    </li>
  );
}

export function Timeline() {
  void game.lifeVer.value;
  const life = game.sim.doc;
  const roster = game.roster.value;
  const all = life?.journal ?? [];
  const days = useMemo(() => [...new Set(all.map((e) => dayStart(e.t)))].sort((a, b) => a - b), [all.length]);
  const [from, setFrom] = useState<number | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [speed, setSpeed] = useState(64);
  const [cursor, setCursor] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const start = from ?? days[days.length - 1] ?? 0;
  const list = all.filter((e) => e.t >= start && (!who || e.who.includes(who)) && (!favOnly || e.fav || e.star));
  const end = list.length ? list[list.length - 1].t : start;
  const cur = cursor ?? end;
  const shown = list.filter((e) => e.t <= cur);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      setCursor((c) => {
        let n = (c ?? start) + dt * speed * MIN;
        // skip the long quiet stretches: jump to just before the next line
        const next = list.find((e) => e.t > (c ?? start));
        if (next && next.t - n > 20 * speed * MIN) n = next.t - 2 * speed * MIN;
        if (n >= end) { setPlaying(false); return end; }
        return n;
      });
    }, 100);
    return () => clearInterval(id);
  }, [playing, speed, start, list.length]);

  useEffect(() => { listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' }); }, [shown.length]);

  if (!life) return null;
  const fav = (e: JournalEntry) => { e.fav = !e.fav; game.lifeVer.value++; game.save(); };
  const play = () => { if (cur >= end) setCursor(start); setPlaying(!playing); };
  return (
    <div class="timeline">
      <div class="tl-controls">
        <label class="tl-row"><span>從</span>
          <select value={String(start)} onChange={(ev) => { setFrom(Number((ev.target as HTMLSelectElement).value)); setCursor(null); setPlaying(false); }}>
            {days.map((d) => <option key={d} value={String(d)}>{dayKey(d)} 開始</option>)}
          </select>
        </label>
        <div class="chips" role="group" aria-label="播放速度">
          {SPEEDS.map((s) => <button key={s} class={`pill ${speed === s ? 'on' : ''}`} onClick={() => setSpeed(s)}>{s}×</button>)}
        </div>
        <div class="chips" role="group" aria-label="只看">
          <button class={`pill ${!who ? 'on' : ''}`} onClick={() => setWho(null)}>大家</button>
          {roster.map((r) => <button key={r.id} class={`pill ${who === r.id ? 'on' : ''}`} onClick={() => setWho(who === r.id ? null : r.id)}>{r.name}</button>)}
          <button class={`pill ${favOnly ? 'on' : ''}`} onClick={() => setFavOnly(!favOnly)}>★ 名場面</button>
        </div>
        <div class="row tl-play">
          <button class="btn mini" onClick={play}>{playing ? '暫停' : cur >= end && cursor !== null ? '重播' : '▶ 回放'}</button>
          <button class="btn mini ghost" onClick={() => { setPlaying(false); setCursor(null); }}>全部顯示</button>
          <span class="hint tl-now">{list.length ? `${dayKey(cur)} ${hm(cur)}・${shown.length}/${list.length}` : '這段時間沒有紀錄'}</span>
        </div>
        <div class="tl-bar" aria-hidden="true"><i style={{ width: `${list.length ? (100 * shown.length) / list.length : 0}%` }} /></div>
      </div>
      <ul class="journal" ref={listRef}>
        {shown.map((e, i) => (
          <Fragment key={e.t + ':' + i}>
            {(i === 0 || dayKey(shown[i - 1].t) !== dayKey(e.t)) && <li class="day">{dayKey(e.t)}</li>}
            <Line e={e} onFav={() => fav(e)} />
          </Fragment>
        ))}
      </ul>
    </div>
  );
}

export function EventEditor() {
  void game.lifeVer.value;
  const life = game.sim.doc;
  const roster = game.roster.value;
  const [text, setText] = useState('');
  const [sfx, setSfx] = useState('♪');
  const [freq, setFreq] = useState<Freq>('sometimes');
  const [who, setWho] = useState('');
  const [json, setJson] = useState('');
  const [problems, setProblems] = useState<Problem[] | null>(null);
  const [msg, setMsg] = useState('');
  if (!life) return null;
  const mine = life.custom ?? [];
  const commit = (list: typeof mine, m: string) => { game.sim.setCustomEvents(list); game.save(); setMsg(m); };
  const add = () => {
    if (!text.trim()) return;
    const ev = quickEvent({ text, sfx, freq, who: who || undefined }, [...mine.map((e) => e.id)]);
    const res = importCustom(JSON.stringify([ev]), mine);
    if (!res.ok) { setProblems(res.problems); return; }
    setProblems(null); setText('');
    commit(res.list, '已加入');
  };
  const doImport = () => {
    const res = importCustom(json, mine);
    if (!res.ok) { setProblems(res.problems); setMsg('匯入失敗，存檔沒有任何改變。'); return; }
    setProblems(null); setJson('');
    commit(res.list, `匯入了 ${res.added} 條事件`);
  };
  const preview = text.trim() ? (/\{a\}/.test(text) ? text : `{a}${text.trim()}`).replace(/\{a\}/g, who ? game.sim.name(who) : '（某隻）') : '';
  return (
    <div class="ev-editor">
      <section>
        <h4>一句話新增</h4>
        <p class="hint">寫下牠會做的一件小事，用 {'{a}'} 代表角色名字（不寫就放在句首）。</p>
        <input class="ev-text" value={text} maxLength={120} placeholder="例：在窗邊數雨滴，數到一半睡著了" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
        {preview && <p class="ev-preview">{preview}<span class="sfx">{sfx}</span></p>}
        <div class="ev-row">
          <label>泡泡<input class="ev-sfx" value={sfx} maxLength={12} onInput={(e) => setSfx((e.target as HTMLInputElement).value)} /></label>
          <label>誰<select value={who} onChange={(e) => setWho((e.target as HTMLSelectElement).value)}>
            <option value="">大家都會</option>
            {roster.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select></label>
        </div>
        <div class="seg" role="group" aria-label="頻率">
          {(Object.keys(FREQ_ZH) as Freq[]).map((f) => <button key={f} class={freq === f ? 'on' : ''} onClick={() => setFreq(f)}>{FREQ_ZH[f]}</button>)}
        </div>
        <button class="btn wide" disabled={!text.trim()} onClick={add}>加入</button>
      </section>
      <section>
        <h4>我的事件（{mine.length}）</h4>
        {mine.length === 0 && <p class="hint">還沒有自訂事件。</p>}
        <ul class="ev-list">
          {mine.map((e) => (
            <li key={e.id}>
              <p>{e.text.replace(/\{a\}/g, e.when?.who ? game.sim.name(e.when.who) : '某隻').replace(/\{b\}/g, '誰')}<span class="sfx">{e.sfx}</span></p>
              <small>{e.id}・{FREQ_ZH[freqOf(e)]}</small>
              <button class="btn mini ghost" onClick={() => commit(mine.filter((x) => x !== e), '已刪除')} aria-label={`刪除 ${e.id}`}>刪除</button>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4>進階：JSON 匯入／匯出</h4>
        <p class="hint">匯入前會逐條檢查格式、id 是否重複、引用的事件是否存在；有任何問題就整批不匯入。</p>
        <textarea class="ev-json" value={json} rows={6} spellcheck={false} placeholder='[{"id":"u:hello","category":"daily","cast":1,"weight":1,"cooldown":12,"text":"{a}…","sfx":"…","note":"…"}]' onInput={(e) => setJson((e.target as HTMLTextAreaElement).value)} />
        <div class="row">
          <button class="btn mini" disabled={!json.trim()} onClick={doImport}>匯入</button>
          <button class="btn mini ghost" onClick={() => { setJson(exportCustom(mine)); setMsg('已匯出到上方文字框'); navigator.clipboard?.writeText(exportCustom(mine)).catch(() => {}); }}>匯出</button>
        </div>
        {msg && <p class="hint ev-msg" role="status">{msg}</p>}
        {problems && (
          <ul class="ev-problems" role="alert">
            {problems.slice(0, 12).map((p, i) => <li key={i}><b>{p.id}</b>：{p.msg}</li>)}
            {problems.length > 12 && <li>……還有 {problems.length - 12} 個問題</li>}
          </ul>
        )}
      </section>
    </div>
  );
}
