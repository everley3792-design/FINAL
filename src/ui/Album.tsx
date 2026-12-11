/** 相簿: every photo taken (by hand or at a 小劇場 moment), with captions and favourites. */
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { game } from '../game';
import { LOC } from '../world/locations';

const urls = new Map<string, string>();
/** object URL for a stored photo (cached for the session) */
function usePhoto(id: string | null) {
  const [url, setUrl] = useState<string | null>(id ? urls.get(id) ?? null : null);
  useEffect(() => {
    if (!id || urls.has(id)) { setUrl(id ? urls.get(id) ?? null : null); return; }
    let live = true;
    void game.photoBlob(id).then((b) => {
      if (!b || !live) return;
      const u = URL.createObjectURL(b);
      urls.set(id, u);
      setUrl(u);
    });
    return () => { live = false; };
  }, [id]);
  return url;
}

const when = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function Thumb({ id, fav, auto, onOpen }: { id: string; fav?: boolean; auto?: string; onOpen: () => void }) {
  const url = usePhoto(id);
  return (
    <button class="ph-thumb" onClick={onOpen} aria-label={auto ? `小劇場：${auto}` : '照片'}>
      {url ? <img src={url} alt="" loading="lazy" /> : <span class="ph-wait" />}
      {fav && <i class="ph-fav" aria-hidden="true">♥</i>}
      {auto && <i class="ph-auto" aria-hidden="true">🎬</i>}
    </button>
  );
}

function Viewer({ id, onClose }: { id: string; onClose: () => void }) {
  void game.lifeVer.value;
  const p = game.sim.doc.album?.find((x) => x.id === id);
  const url = usePhoto(id);
  const [sure, setSure] = useState(false);
  // a local draft: the sim re-renders this panel often, and a controlled input would lose what is being typed
  const [draft, setDraft] = useState<string | null>(null);
  // the back button / Escape close the photo first, not the sheet behind it.
  // The latest onClose is read through a ref so the layer registers once, not
  // on every re-render (the sim re-renders this panel each tick).
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const off = game.pushBack(() => close.current());
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close.current(); } };
    window.addEventListener('keydown', key);
    return () => { off(); window.removeEventListener('keydown', key); };
  }, []);
  if (!p) return null;
  const commit = () => { if (draft !== null && draft !== (p.cap ?? '')) game.editPhoto(id, { cap: draft }); setDraft(null); };
  const names = p.who.map((w) => game.sim.name(w)).filter(Boolean).join('、');
  // portalled to <body>: the sheet's backdrop-filter would otherwise trap a fixed overlay inside it
  return createPortal(
    <div class="ph-view" role="dialog" aria-label="照片">
      <div class="ph-frame">{url && <img src={url} alt={p.cap || names || '照片'} />}</div>
      <div class="ph-meta">
        <small>{when(p.t)}・{LOC.get(p.place as never)?.name ?? ''}{names && `・${names}`}{p.auto && `・🎬 ${p.auto}`}</small>
        <input class="text" maxLength={60} placeholder="寫一句話……" value={draft ?? p.cap ?? ''}
          onInput={(e) => setDraft((e.target as HTMLInputElement).value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
        <div class="row">
          <button class={`btn mini ${p.fav ? '' : 'ghost'}`} aria-pressed={!!p.fav} onClick={() => game.editPhoto(id, { fav: !p.fav })}>{p.fav ? '♥ 最愛' : '♡ 加入最愛'}</button>
          {url && <a class="btn mini ghost" href={url} download={`ocs-${p.id}.jpg`}>存到裝置</a>}
          {sure
            ? <button class="btn mini danger" onClick={() => { void game.deletePhoto(id); onClose(); }}>確定刪除？</button>
            : <button class="btn mini ghost" onClick={() => setSure(true)}>刪除</button>}
          <button class="btn mini ghost" onClick={onClose}>關閉</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function AlbumPanel() {
  void game.lifeVer.value;
  const [open, setOpen] = useState<string | null>(null);
  const [only, setOnly] = useState<'all' | 'fav' | 'auto'>('all');
  const all = game.sim.doc.album ?? [];
  const list = all.filter((p) => only === 'all' || (only === 'fav' ? p.fav : !!p.auto));
  return (
    <div class="album">
      <div class="chips">
        {([['all', `全部 ${all.length}`], ['fav', '♥ 最愛'], ['auto', '🎬 小劇場']] as const).map(([k, l]) => (
          <button key={k} class={`pill ${only === k ? 'on' : ''}`} aria-pressed={only === k} onClick={() => setOnly(k)}>{l}</button>
        ))}
      </div>
      {list.length === 0
        ? <p class="hint">{all.length ? '這裡還沒有照片。' : '按右下角的「拍照」把喜歡的畫面收進來；小劇場的精彩時刻也會自動拍下。'}</p>
        : <div class="ph-grid">{list.map((p) => <Thumb key={p.id} id={p.id} fav={p.fav} auto={p.auto} onOpen={() => setOpen(p.id)} />)}</div>}
      {open && <Viewer id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
