import { useEffect, useState } from 'preact/hooks';
import { game } from '../game';
import { DEFAULT_VOLUMES, type Volumes } from '../audio/sound';
import { Sheet } from './Sheet';
import type { Weather, Season } from '../core/clock';
import type { Settings } from '../core/save';
import { DailyPanel } from './Daily';
import { PieMenu } from './PieMenu';
import { CamBar } from './CamBar';
import { MailPanel } from './Mail';
import { DecorDock } from './Decor';
import { Guide } from './Guide';
import { Onboarding } from './onboard/Onboarding';
import { Creator } from './onboard/Creator';
import { HomeEditor } from './onboard/HomeEditor';
import { recordFromDraft } from '../sim/create';
import { WorldPanel } from './World';
import { FurnMenu } from './FurnMenu';
import { PalsPanel, StatusPanel, swatch } from './Pals';
import { native } from '../bridge/native';

type Tab = 'home' | 'pals' | 'world' | 'create' | 'daily';
type Panel = null | 'clock' | 'settings' | 'pals' | 'world' | 'create' | 'daily' | 'mail';

const WEATHER: [Weather | 'auto', string][] = [['auto', '自動'], ['clear', '晴'], ['cloudy', '陰'], ['rain', '雨'], ['storm', '雷雨'], ['snow', '雪'], ['wind', '大風'], ['fog', '霧']];
const SEASON: [Season | 'auto', string][] = [['auto', '依日期'], ['spring', '春'], ['summer', '夏'], ['autumn', '秋'], ['winter', '冬']];
const MOON = 'M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z';
const WEATHER_ICON: Record<Weather, string> = {
  clear: 'M12 4v2M12 18v2M4 12h2M18 12h2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  cloudy: 'M7 17.5h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 9.6 3.9 3.9 0 0 0 7 17.5z',
  rain: 'M7 14.5h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 6.6 3.9 3.9 0 0 0 7 14.5zM9 17.5l-1 2.5M13 17.5l-1 2.5M17 17.5l-1 2.5',
  storm: 'M7 13.5h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 5.6 3.9 3.9 0 0 0 7 13.5zM12.5 14l-2 3.5h3l-2 3.5',
  snow: 'M7 13.5h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 8 5.6 3.9 3.9 0 0 0 7 13.5zM9 17h.01M12 19h.01M15 17h.01',
  wind: 'M4 9h10a2.5 2.5 0 1 0-2.5-2.5M4 13h14a2.5 2.5 0 1 1-2.5 2.5M4 17h7',
  fog: 'M5 9h14M4 12.5h16M6 16h12',
};

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);

const NAV: [Tab, string, string][] = [
  ['home', '家園', 'M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z'],
  ['pals', '夥伴', 'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11zM3.5 19.5c.6-3.3 2.9-5 5.5-5s4.9 1.7 5.5 5M16 11a2.7 2.7 0 1 0 0-5.4M17.5 14.6c1.8.5 3 1.9 3.4 4.4'],
  ['world', '世界', 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM15.5 8.5l-2 5-5 2 2-5z'],
  ['create', '創作', 'M14.5 5.5l4 4L9 19H5v-4zM12.5 7.5l4 4'],
  ['daily', '日常', 'M6 4.5h12a1 1 0 0 1 1 1v14l-3-2-3 2-3-2-3 2v-14a1 1 0 0 1 1-1zM9 9h6M9 12.5h4'],
];

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [panel, setPanel] = useState<Panel>(null);
  const cv = game.clockView.value;
  const st = game.settings.value;
  const migrated = game.migrated.value;
  const away = game.away.value;
  const ctlId = game.controlled.value;
  const ctl = game.roster.value.find((c) => c.id === ctlId);
  const statusId = game.statusOf.value;

  const [editHome, setEditHome] = useState(false);
  const [decor, setDecor] = useState(false);
  const phase = game.phase.value;
  // Android back button closes the open sheet first
  useEffect(() => {
    const onBack = (e: Event) => {
      if (editHome) { setEditHome(false); e.preventDefault(); }
      else if (decor) { setDecor(false); e.preventDefault(); }
      else if (panel) { setPanel(null); setTab('home'); e.preventDefault(); }
    };
    const onScene = () => { setPanel(null); setTab('home'); game.statusOf.value = null; game.menu.value = null; };
    window.addEventListener('ocs:back', onBack);
    window.addEventListener('ocs:scene', onScene);
    return () => { window.removeEventListener('ocs:back', onBack); window.removeEventListener('ocs:scene', onScene); };
  }, [panel, editHome, decor]);
  const go = (t: Tab) => {
    game.haptic(6);
    if (t === 'daily') game.guideEvent('daily');
    setTab(t);
    setPanel(t === 'home' ? null : t);
  };
  const close = () => {
    setPanel(null);
    setTab('home');
  };

  if (phase === 'loading') return null;
  if (phase === 'onboard') return <Onboarding />;
  if (editHome) return <HomeEditor onClose={() => setEditHome(false)} />;
  if (decor) return <div class="hud"><DecorDock onClose={() => setDecor(false)} onShop={() => { setDecor(false); game.shopAt.value = 'furn'; go('world'); }} /></div>;

  return (
    <div class={`hud ${game.theater.view.value ? 'cine' : ''}`}>
      <TheaterOverlay />
      {/* top-left: companion capsule */}
      <button class="chip pal-chip" onClick={() => (ctl ? (game.statusOf.value = ctl.id) : go('pals'))} aria-label="夥伴狀態">
        <span class="pal-dot" style={ctl ? swatch(ctl) : undefined} />
        <span class="pal-name">{ctl ? ctl.name : '自由觀察'}</span>
        <span class="coin"><Icon d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v8M9.5 10.5c0-1.1 1.1-2 2.5-2s2.5.9 2.5 2-1.1 1.6-2.5 1.6-2.5.6-2.5 1.7 1.1 2 2.5 2 2.5-.9 2.5-2" />{game.coins.value}</span>
      </button>

      {/* top-right: the ONLY time/weather display */}
      <button class="chip clock-chip" onClick={() => setPanel('clock')} aria-label="時間與天氣">
        <Icon d={cv.weather === 'clear' && (cv.hour < 6 || cv.hour >= 19) ? MOON : WEATHER_ICON[cv.weather]} />
        <span class="hm">{cv.hm}</span>
        <span class="ph">{cv.paused ? '暫停' : cv.speed !== 1 ? `${cv.speed}×` : cv.phase}</span>
      </button>

      {/* under the clock: the mailbox */}
      <button class="chip mail-chip" onClick={() => setPanel('mail')} aria-label={game.mailUnread.value ? `信箱：${game.mailUnread.value} 封新信` : '信箱'}>
        <span aria-hidden="true">📮</span>
        {game.mailUnread.value > 0 && <em class="badge">{game.mailUnread.value}</em>}
      </button>

      {away && !migrated && (
        <div class="toast-card" role="status" onClick={() => (game.away.value = null)}>{away}</div>
      )}
      {migrated && (
        <div class="toast-card" role="status" onClick={() => (game.migrated.value = null)}>{migrated}</div>
      )}
      {game.toast.value && (
        <div key={game.toast.value.id} class={`toast ${game.toast.value.kind}`} role={game.toast.value.kind === 'warn' ? 'alert' : 'status'} onClick={() => (game.toast.value = null)}>{game.toast.value.text}</div>
      )}

      <nav class="bottom-nav" aria-label="主選單">
        {NAV.map(([k, label, d]) => (
          <button key={k} class={`nav-btn ${tab === k ? 'on' : ''}`} onClick={() => go(k)} aria-current={tab === k}>
            <Icon d={d} />
            <span>{label}</span>
            {k === 'daily' && game.questReady.value > 0 && <em class="badge" aria-label={`${game.questReady.value} 個獎勵可以領`}>{game.questReady.value}</em>}
          </button>
        ))}
      </nav>

      {tab === 'home' && <CamBar onDecor={() => { game.haptic(6); setDecor(true); }} />}
      {tab === 'home' && !statusId && <Guide />}
      <PieMenu />
      <FurnMenu />
      <Sheet open={!!statusId} title="夥伴狀態" onClose={() => (game.statusOf.value = null)}>
        {statusId && <StatusPanel id={statusId} />}
      </Sheet>
      <Sheet open={panel === 'mail'} title="信箱" onClose={() => setPanel(null)}>
        <MailPanel />
      </Sheet>
      <Sheet open={panel === 'clock'} title="時間・天氣・季節" onClose={() => setPanel(null)}>
        <ClockPanel />
      </Sheet>
      <Sheet open={panel === 'settings'} title="設定" onClose={() => setPanel('daily')}>
        <SettingsPanel st={st} onEditHome={() => { setPanel(null); setTab('home'); setEditHome(true); }} />
      </Sheet>
      <Sheet open={panel === 'pals'} title="夥伴" onClose={close}>
        <PalsPanel />
      </Sheet>
      <Sheet open={panel === 'world'} title="世界" onClose={close}>
        <WorldPanel onGo={() => { setPanel(null); setTab('home'); }} />
      </Sheet>
      {panel === 'create' && (
        <Creator title="新夥伴" doneLabel="搬進小島" onCancel={close} onDone={async (d) => {
          close();
          const [a] = await game.welcome([recordFromDraft(d)]);
          if (a) { game.setControlled(a.rec.id, false); game.stage.setCamMode('follow', a.rec.id); }
        }} />
      )}
      <Sheet open={panel === 'daily'} title="日常" onClose={close}>
        <DailyPanel onSettings={() => setPanel('settings')} />
      </Sheet>
    </div>
  );
}

function ClockPanel() {
  const cv = game.clockView.value;
  return (
    <div class="form">
      <div class="big-clock">
        <b>{cv.hm}</b>
        <span>{cv.date}・{cv.phase}</span>
      </div>
      {(() => { const n = game.nextFestival(); return <p class="fest-next">{n.fest.icon} {n.days === 0 ? <>今天是<b>{n.fest.name}</b>！晚上 {n.fest.gather[0]}:00 廣場集合</> : <>距離<b>{n.fest.name}</b>還有 {n.days} 天</>}</p>; })()}
      <label class="field">
        <span>時刻</span>
        <input type="range" min={0} max={23.75} step={0.25} value={cv.hour}
          onInput={(e) => game.setHour(+(e.currentTarget as HTMLInputElement).value)} />
      </label>
      <div class="field">
        <span>流速</span>
        <div class="seg">
          <button class={cv.paused ? 'on' : ''} onClick={() => game.setPaused(!cv.paused)}>{cv.paused ? '繼續' : '暫停'}</button>
          {[1, 2, 4, 8].map((s) => (
            <button key={s} class={!cv.paused && cv.speed === s ? 'on' : ''} onClick={() => { game.setPaused(false); game.setSpeed(s); }}>{s}×</button>
          ))}
        </div>
      </div>
      <div class="field">
        <span>天氣</span>
        <div class="chips">
          {WEATHER.map(([k, l]) => (
            <button key={k} class={`pill ${(game.clock.s.weather === k) ? 'on' : ''}`} onClick={() => game.setWeather(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div class="field">
        <span>季節</span>
        <div class="chips">
          {SEASON.map(([k, l]) => (
            <button key={k} class={`pill ${(game.clock.s.season === k) ? 'on' : ''}`} onClick={() => game.setSeason(k)}>{l}</button>
          ))}
        </div>
      </div>
      <button class="btn ghost" onClick={() => game.resetClock()}>回到現實時間</button>
      <p class="hint">每日委託與獎勵以「遊戲日」計算，調整時間不會造成重複或遺失獎勵。</p>
    </div>
  );
}

function SettingsPanel({ st, onEditHome }: { st: Settings; onEditHome: () => void }) {
  const set = (p: Partial<Settings>) => game.updateSettings(p);
  const Q: [Settings['quality'], string, string][] = [
    ['quality', '高畫質', '完整光影與環境動態'],
    ['balanced', '平衡', '一般手機的預設'],
    ['saver', '省電', '30 FPS、較少特效'],
    ['custom', '自訂', '自行調整'],
  ];
  return (
    <div class="form">
      <div class="field">
        <span>畫質與效能</span>
        <div class="cards">
          {Q.map(([k, t, d]) => (
            <button key={k} class={`card-opt ${st.quality === k ? 'on' : ''}`} onClick={() => set({ quality: k })}>
              <b>{t}</b><em>{d}</em>
            </button>
          ))}
        </div>
      </div>
      {st.quality === 'custom' && (
        <>
          <div class="field"><span>FPS 上限</span>
            <div class="seg">{[30, 60].map((f) => <button key={f} class={st.custom.fps === f ? 'on' : ''} onClick={() => set({ custom: { ...st.custom, fps: f as 30 | 60 } })}>{f}</button>)}</div>
          </div>
          <label class="field"><span>渲染解析度 {Math.round(st.custom.resolution * 100)}%</span>
            <input type="range" min={0.5} max={1} step={0.05} value={st.custom.resolution} onChange={(e) => set({ custom: { ...st.custom, resolution: +(e.currentTarget as HTMLInputElement).value } })} />
          </label>
          <label class="field"><span>天氣粒子 {Math.round(st.custom.particles * 100)}%</span>
            <input type="range" min={0} max={1} step={0.05} value={st.custom.particles} onChange={(e) => set({ custom: { ...st.custom, particles: +(e.currentTarget as HTMLInputElement).value } })} />
          </label>
        </>
      )}
      <SoundField st={st} />
      <div class="field"><span>主題</span>
        <div class="seg">
          {([['system', '跟隨系統'], ['light', '淺色'], ['dark', '深色']] as const).map(([k, l]) => (
            <button key={k} class={st.theme === k ? 'on' : ''} onClick={() => set({ theme: k })}>{l}</button>
          ))}
        </div>
      </div>
      <div class="field"><span>減少動態效果</span>
        <div class="seg">
          {([['system', '跟隨系統'], ['on', '開'], ['off', '關']] as const).map(([k, l]) => (
            <button key={k} class={st.reducedMotion === k ? 'on' : ''} onClick={() => set({ reducedMotion: k })}>{l}</button>
          ))}
        </div>
      </div>
      <div class="field"><span>震動回饋</span>
        <div class="seg">
          <button class={st.haptics ? 'on' : ''} onClick={() => set({ haptics: true })}>開</button>
          <button class={!st.haptics ? 'on' : ''} onClick={() => set({ haptics: false })}>關</button>
        </div>
      </div>
      <div class="field"><span>戀愛關係</span>
        <div class="seg">
          <button class={st.romance !== false ? 'on' : ''} onClick={() => set({ romance: true })}>開</button>
          <button class={st.romance === false ? 'on' : ''} onClick={() => set({ romance: false })}>只當朋友</button>
        </div>
      </div>
      <div class="field"><span>小劇場自動拍照</span>
        <div class="seg">
          <button class={st.autoPhoto !== false ? 'on' : ''} onClick={() => set({ autoPhoto: true })}>開</button>
          <button class={st.autoPhoto === false ? 'on' : ''} onClick={() => set({ autoPhoto: false })}>關</button>
        </div>
      </div>
      {game.nativeState.value.available && <DesktopPetsField />}
      <div class="field"><span>家</span>
        <button class="btn ghost" onClick={onEditHome}>換房子或搬家</button>
      </div>
      <div class="field"><span>新手引導</span>
        <button class="btn ghost" onClick={() => game.guideReplay()}>重播新手引導</button>
      </div>
      <BackupField />
      <p class="hint ver">OC Shimeji {__APP_VERSION__}</p>
    </div>
  );
}

/** Three volume sliders: heard live while dragging, saved on release. */
function SoundField({ st }: { st: Settings }) {
  const v = st.sound ?? DEFAULT_VOLUMES;
  const rows: [keyof Volumes, string][] = [['master', '主音量'], ['sfx', '音效'], ['amb', '環境音']];
  const val = (e: Event) => +(e.currentTarget as HTMLInputElement).value;
  return (
    <div class="field sound"><span>聲音</span>
      {rows.map(([k, l]) => (
        <label key={k} class="vol">
          <em>{l}</em>
          <input type="range" min={0} max={1} step={0.05} value={v[k]} aria-label={l}
            onInput={(e) => game.sound.setVolumes({ ...v, [k]: val(e) })}
            onChange={(e) => { game.updateSettings({ sound: { ...v, [k]: val(e) } }); if (k !== 'amb') game.sound.play('coin', { gain: 0.6 }); }} />
          <b>{v[k] === 0 ? '靜音' : Math.round(v[k] * 100)}</b>
        </label>
      ))}
      <p class="hint">所有聲音都是即時合成的：鳥叫、海浪、雨、蟲鳴、咖啡館、節慶太鼓……依地點、時間與天氣變化。</p>
    </div>
  );
}

/** Android only: pick up to 3 characters to walk around on the phone's home screen. */
function DesktopPetsField() {
  const ns = game.nativeState.value;
  const saved = game.doc.desktopPets;
  const [ids, setIds] = useState<string[]>(saved?.ids ?? game.roster.value.slice(0, 1).map((c) => c.id));
  const [size, setSize] = useState<'s' | 'm' | 'l'>(saved?.size ?? 'm');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const toggle = (id: string) => setIds((v) => (v.includes(id) ? v.filter((x) => x !== id) : v.length >= 3 ? v : [...v, id]));
  const start = async () => {
    setBusy(true);
    setMsg('正在準備角色的桌面動畫……');
    const err = await game.startDesktopPets(ids, size);
    setBusy(false);
    setMsg(err ?? '已放到桌面上。回到主畫面就能看到牠們；打開這個 App 時，牠們會先回家。');
  };
  return (
    <div class="field"><span>桌面寵物（最多 3 隻）</span>
      <div class="chips">
        {game.roster.value.map((c) => (
          <button key={c.id} class={`pill ${ids.includes(c.id) ? "on" : ""}`} aria-pressed={ids.includes(c.id)} onClick={() => toggle(c.id)}>{c.name}</button>
        ))}
      </div>
      <div class="seg">
        {([['s', '小'], ['m', '中'], ['l', '大']] as const).map(([k, l]) => <button key={k} class={size === k ? 'on' : ''} onClick={() => setSize(k)}>{l}</button>)}
      </div>
      <div class="row2">
        <button class="btn ghost" disabled={!ns.running} onClick={() => { game.stopDesktopPets(); setMsg('桌面寵物已收回。'); }}>收回</button>
        <button class="btn primary" disabled={busy || !ids.length} onClick={start}>{ns.running ? '更新桌面寵物' : '放到桌面上'}</button>
      </div>
      {!ns.overlay && <p class="hint">需要「顯示在其他應用程式上層」權限；第一次按下時會帶你到系統設定。</p>}
      {msg && <p class="hint" role="status">{msg}</p>}
    </div>
  );
}

function BackupField() {
  const [msg, setMsg] = useState<string | null>(null);
  const exp = async () => {
    const b = await game.exportBackup();
    const d = new Date();
    const name = `ocshimeji-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    // Android WebView can't download blob: URLs → hand the bytes to the system "save as" picker
    if (native.available) {
      const url = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsDataURL(b); });
      native.saveFile(name, 'application/json', url.slice(url.indexOf(',') + 1));
      setMsg('請在系統視窗選擇要存放備份的位置。');
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setMsg('已匯出備份檔。');
  };
  const imp = async (f?: File) => {
    if (!f) return;
    if (!confirm('匯入會用備份取代目前的島（目前的存檔會先自動備份一份）。確定嗎？')) return;
    const err = await game.importBackup(await f.text());
    if (err) setMsg(err); else location.reload();
  };
  return (
    <div class="field"><span>備份</span>
      <div class="row2">
        <button class="btn ghost" onClick={exp}>匯出備份</button>
        <label class="btn ghost file-btn">匯入備份<input type="file" accept="application/json,.json" hidden onChange={(e) => imp((e.target as HTMLInputElement).files?.[0])} /></label>
      </div>
      {msg && <p class="hint" role="status">{msg}</p>}
    </div>
  );
}

/** 小劇場: letterbox, title and captions over the scene; tap 略過 to end it. */
function TheaterOverlay() {
  const v = game.theater.view.value;
  if (!v) return null;
  return (
    <div class="theater" role="dialog" aria-label={`小劇場：${v.title}`}>
      <div class="lb top">
        <span class="th-title">小劇場・{v.title}<small>{v.who}</small></span>
        <button class="th-skip" onClick={() => game.theater.skip()}>略過</button>
      </div>
      <div class="lb bottom" aria-live="polite">
        {v.cap && <p key={v.cap}>{v.cap}{v.sfx && <span class="sfx">{v.sfx}</span>}</p>}
      </div>
    </div>
  );
}
