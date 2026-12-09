/**
 * New-player flow:
 * 開場 → 選擇方式（預設夥伴／自創／兩者／匯入）→ 創角 → 選家 → 擺放 → 角色登場.
 * Everything happens over the live island; the camera tells the story.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { game } from '../../game';
import { HOUSES, HOUSE, type HomeState, type HouseKind } from '../../world/houses';
import { DEFAULT_HOME } from '../../render/scene';
import { prepSvg } from '../../render/svgtex';
import { recordFromDraft, type Draft } from '../../sim/create';
import { X, Y } from '../../world/space';
import { Creator } from './Creator';

type Step = 'intro' | 'mode' | 'create' | 'house' | 'place';
type Mode = 'demo' | 'create' | 'both';

const CAPTIONS = ['在一座小小的島上……', '有風、有海、有一間會亮燈的屋子。', '現在，它在等你的夥伴搬進來。'];
const INTRO_SECS = 11;

export function Onboarding() {
  const [step, setStep] = useState<Step>('intro');
  const [mode, setMode] = useState<Mode>('demo');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [home, setHome] = useState<HomeState>({ ...game.stage.home });
  const [busy, setBusy] = useState(false);

  const pickMode = (m: Mode) => {
    setMode(m);
    setStep(m === 'demo' ? 'house' : 'create');
  };

  return (
    <div class="onb">
      {step === 'intro' && <Intro onDone={() => setStep('mode')} />}
      {step === 'mode' && <ModeStep onPick={pickMode} />}
      {step === 'create' && (
        <Creator title="創造你的夥伴" doneLabel="下一步：選家" initial={draft ?? undefined}
          onCancel={() => setStep('mode')} onDone={(d) => { setDraft(d); setStep('house'); }} />
      )}
      {step === 'house' && <HouseStep home={home} onBack={() => setStep(mode === 'demo' ? 'mode' : 'create')} onPick={(h) => { setHome(h); setStep('place'); }} />}
      {step === 'place' && (
        <PlaceStep home={home} busy={busy} onBack={() => setStep('house')} onDone={async (h) => {
          setBusy(true);
          const custom = mode !== 'demo' && draft ? [recordFromDraft(draft)] : [];
          await game.completeOnboarding({ demos: mode !== 'create', custom, home: h });
        }} />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ intro

function Intro({ onDone }: { onDone: () => void }) {
  const [t, setT] = useState(0);
  const [paused, setPaused] = useState(false);
  const tRef = useRef(0);
  const pausedRef = useRef(false);
  pausedRef.current = paused;
  useEffect(() => {
    const st = game.stage;
    st.setCamMode('free');
    let last = performance.now(), raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) tRef.current += dt;
      const k = Math.min(1, tRef.current / INTRO_SECS), e = k * k * (3 - 2 * k);
      // a slow drift across the island, easing in towards the house
      const c = st.cam;
      c.x = c.tx = X(-0.35) + (st.home.x - X(-0.35)) * e;
      c.y = c.ty = Y(0.98) + (st.home.y - Y(0.98)) * e;
      c.z = c.tz = 0.8 + e * 0.55;
      st.applyCamera();
      setT(tRef.current);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
  const cap = Math.min(CAPTIONS.length - 1, Math.floor((t / INTRO_SECS) * CAPTIONS.length * 1.1));
  const end = t >= INTRO_SECS * 0.92;
  return (
    <div class="intro" onClick={() => end && onDone()}>
      <div class="intro-ctl">
        <button class="btn mini ghost" onClick={(e) => { e.stopPropagation(); setPaused(!paused); }}>{paused ? '繼續' : '暫停'}</button>
        <button class="btn mini ghost" onClick={(e) => { e.stopPropagation(); onDone(); }}>跳過</button>
      </div>
      {!end && <p key={cap} class="intro-cap">{CAPTIONS[cap]}</p>}
      {end && (
        <div class="intro-title">
          <h1>OC Shimeji</h1>
          <p>你的原創角色，在小島上過日子。</p>
          <button class="btn primary" onClick={(e) => { e.stopPropagation(); onDone(); }}>開始</button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ mode

function ModeStep({ onPick }: { onPick: (m: Mode) => void }) {
  const [err, setErr] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const onFile = async (f?: File) => {
    if (!f) return;
    setErr(null);
    const res = await game.importBackup(await f.text());
    if (res) setErr(res);
    else location.reload();
  };
  return (
    <div class="onb-card">
      <h2>要怎麼開始？</h2>
      <p class="hint">之後都可以在「創作」再新增夥伴。</p>
      <div class="stack scroll">
        <button class="card-opt" onClick={() => onPick('demo')}><b>和預設夥伴一起住</b><em>星夢、葉風、暖眠三隻貓已經準備好了。</em></button>
        <button class="card-opt" onClick={() => onPick('create')}><b>創造自己的夥伴</b><em>回答幾個問題，捏出你的原創角色。</em></button>
        <button class="card-opt" onClick={() => onPick('both')}><b>兩者都要</b><em>自創一隻，再加上三隻預設夥伴，島上熱鬧一點。</em></button>
        <button class="card-opt" onClick={() => file.current?.click()}><b>匯入備份</b><em>從之前匯出的備份檔還原。匯入前會先檢查，失敗不會動到任何資料。</em></button>
        <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => onFile((e.target as HTMLInputElement).files?.[0])} />
        {err && <p class="err" role="alert">{err}</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ house

export function HouseStep({ home, onBack, onPick, backLabel = '上一步' }: { home: HomeState; onBack: () => void; onPick: (h: HomeState) => void; backLabel?: string }) {
  const [kind, setKind] = useState<HouseKind>(home.kind);
  const card = useRef<HTMLDivElement>(null);
  const look = () => { const st = game.stage; st.frameAt(st.home.x, st.home.y - 150, 0.8, cardInset(card.current)); };
  useEffect(() => { look(); return () => { game.stage.inset = 0; }; }, []);
  const choose = async (k: HouseKind) => {
    setKind(k);
    const h = findSpot({ ...home, kind: k });
    await game.stage.setHome(h);
    look();
  };
  return (
    <div class="onb-card tall" ref={card}>
      <h2>選一間家</h2>
      <div class="houses scroll">
        {HOUSES.map((h) => (
          <button key={h.kind} class={`house-card ${kind === h.kind ? 'on' : ''}`} onClick={() => choose(h.kind)} aria-pressed={kind === h.kind}>
            <span class="house-pic" dangerouslySetInnerHTML={{ __html: prepSvg(h.svg) }} />
            <span class="house-info">
              <b>{h.name}</b>
              <small>{h.ping} 坪・適合 {h.fits}</small>
              <em>{h.desc}</em>
            </span>
            {kind === h.kind && (
              <span class="plan" role="img" aria-label={`${h.name}平面圖`}>
                {h.plan.map(([x, y, w, hh, l]) => <i key={l} style={{ left: `${x}%`, top: `${(y / 70) * 100}%`, width: `${w}%`, height: `${(hh / 70) * 100}%` }}>{l}</i>)}
              </span>
            )}
          </button>
        ))}
      </div>
      <div class="row2">
        <button class="btn ghost" onClick={onBack}>{backLabel}</button>
        <button class="btn primary" onClick={() => onPick({ ...game.stage.home, kind })}>下一步：擺放</button>
      </div>
    </div>
  );
}

/** How much of the screen bottom a card covers (plus a little air). */
function cardInset(el: HTMLElement | null) {
  return el ? Math.max(0, window.innerHeight - el.getBoundingClientRect().top + 12) : 0;
}

/** Nearest valid spot to `h` (spiral search), falling back to the default. */
function findSpot(h: HomeState): HomeState {
  const st = game.stage;
  if (st.canPlace(h)) return h;
  for (let r = 60; r < 1400; r += 60) {
    for (let a = 0; a < 16; a++) {
      const c = { kind: h.kind, x: h.x + Math.cos((a / 16) * Math.PI * 2) * r, y: h.y + Math.sin((a / 16) * Math.PI * 2) * r * 0.5 };
      if (st.canPlace(c)) return c;
    }
  }
  return { ...DEFAULT_HOME, kind: h.kind };
}

// ------------------------------------------------------------------ place

export function PlaceStep({ home, busy, onBack, onDone }: { home: HomeState; busy: boolean; onBack: () => void; onDone: (h: HomeState) => void }) {
  const [pos, setPos] = useState<HomeState>(home);
  const [valid, setValid] = useState(true);
  const drag = useRef<{ ox: number; oy: number } | null>(null);
  const lastOk = useRef<HomeState>(home);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const st = game.stage;
    st.frameAt(X(0.5), Y(0.7), 0.7, cardInset(card.current));
    st.previewHouse(home.x, home.y, true);
    return () => { st.inset = 0; };
  }, []);

  const down = (e: PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const w = game.stage.toWorld(e.clientX, e.clientY);
    drag.current = { ox: pos.x - w.x, oy: pos.y - w.y };
    // a tap far from the house moves it there directly
    if (Math.hypot(drag.current.ox, drag.current.oy * 2) > 500) drag.current = { ox: 0, oy: 60 };
    move(e);
  };
  const move = (e: PointerEvent) => {
    if (!drag.current) return;
    const w = game.stage.toWorld(e.clientX, e.clientY);
    const h = { kind: home.kind, x: w.x + drag.current.ox, y: w.y + drag.current.oy };
    const ok = game.stage.canPlace(h);
    game.stage.previewHouse(h.x, h.y, ok);
    setPos(h);
    setValid(ok);
    if (ok) lastOk.current = h;
  };
  const up = () => {
    drag.current = null;
    if (!valid) { const h = lastOk.current; game.stage.previewHouse(h.x, h.y, true); setPos(h); setValid(true); }
  };

  return (
    <>
      <div class="place-layer" onPointerDown={down as any} onPointerMove={move as any} onPointerUp={up} onPointerCancel={up} aria-label="拖曳房子" />
      <div class="onb-card bottom" ref={card}>
        <h2>把{HOUSE.get(home.kind)?.name}放在喜歡的地方</h2>
        <p class={`hint ${valid ? '' : 'bad'}`}>{valid ? '用手指拖曳房子。草地上、不擋到其他東西的地方都可以。' : '這裡放不下（太靠海邊或擋到東西了）。'}</p>
        <div class="row2">
          <button class="btn ghost" onClick={onBack} disabled={busy}>上一步</button>
          <button class="btn primary" disabled={busy || !valid} onClick={() => onDone(lastOk.current)}>{busy ? '搬進去中……' : '就放這裡'}</button>
        </div>
      </div>
    </>
  );
}
