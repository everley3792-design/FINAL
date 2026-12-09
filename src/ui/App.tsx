import { useState } from 'preact/hooks';
import { game } from '../game';
import { Sheet } from './Sheet';
import type { Weather, Season } from '../core/clock';
import type { Settings } from '../core/save';
import { PieMenu } from './PieMenu';
import { PalsPanel, StatusPanel, swatch } from './Pals';

type Tab = 'home' | 'pals' | 'world' | 'create' | 'daily';
type Panel = null | 'clock' | 'settings' | 'pals' | 'world' | 'create' | 'daily';

const WEATHER: [Weather | 'auto', string][] = [['auto', '自動'], ['clear', '晴'], ['cloudy', '陰'], ['rain', '雨'], ['storm', '雷雨'], ['snow', '雪'], ['wind', '大風'], ['fog', '霧']];
const SEASON: [Season | 'auto', string][] = [['auto', '依日期'], ['spring', '春'], ['summer', '夏'], ['autumn', '秋'], ['winter', '冬']];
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

/** Honest placeholder: states which phase rebuilds this area. */
const Pending = ({ phase, what }: { phase: string; what: string }) => (
  <div class="pending">
    <b>{what}</b>
    <p>這一區正在新引擎上重建（{phase}）。舊版資料已完整保留，重建完成後會自動接上。</p>
  </div>
);

export function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [panel, setPanel] = useState<Panel>(null);
  const cv = game.clockView.value;
  const st = game.settings.value;
  const migrated = game.migrated.value;
  const ctlId = game.controlled.value;
  const ctl = game.roster.value.find((c) => c.id === ctlId);
  const statusId = game.statusOf.value;

  const go = (t: Tab) => {
    game.haptic(6);
    setTab(t);
    setPanel(t === 'home' ? null : t);
  };
  const close = () => {
    setPanel(null);
    setTab('home');
  };

  return (
    <div class="hud">
      {/* top-left: companion capsule */}
      <button class="chip pal-chip" onClick={() => (ctl ? (game.statusOf.value = ctl.id) : go('pals'))} aria-label="夥伴狀態">
        <span class="pal-dot" style={ctl ? swatch(ctl) : undefined} />
        <span class="pal-name">{ctl ? ctl.name : '自由觀察'}</span>
        <span class="coin"><Icon d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 8v8M9.5 10.5c0-1.1 1.1-2 2.5-2s2.5.9 2.5 2-1.1 1.6-2.5 1.6-2.5.6-2.5 1.7 1.1 2 2.5 2 2.5-.9 2.5-2" />{game.coins.value}</span>
      </button>

      {/* top-right: the ONLY time/weather display */}
      <button class="chip clock-chip" onClick={() => setPanel('clock')} aria-label="時間與天氣">
        <Icon d={WEATHER_ICON[cv.weather]} />
        <span class="hm">{cv.hm}</span>
        <span class="ph">{cv.paused ? '暫停' : cv.speed !== 1 ? `${cv.speed}×` : cv.phase}</span>
      </button>

      {migrated && (
        <div class="toast-card" role="status" onClick={() => (game.migrated.value = null)}>{migrated}</div>
      )}

      <nav class="bottom-nav" aria-label="主選單">
        {NAV.map(([k, label, d]) => (
          <button key={k} class={`nav-btn ${tab === k ? 'on' : ''}`} onClick={() => go(k)} aria-current={tab === k}>
            <Icon d={d} />
            <span>{label}</span>
          </button>
        ))}
      </nav>

      <PieMenu />
      <Sheet open={!!statusId} title="夥伴狀態" onClose={() => (game.statusOf.value = null)}>
        {statusId && <StatusPanel id={statusId} />}
      </Sheet>
      <Sheet open={panel === 'clock'} title="時間・天氣・季節" onClose={() => setPanel(null)}>
        <ClockPanel />
      </Sheet>
      <Sheet open={panel === 'settings'} title="設定" onClose={() => setPanel('daily')}>
        <SettingsPanel st={st} />
      </Sheet>
      <Sheet open={panel === 'pals'} title="夥伴" onClose={close}>
        <PalsPanel />
      </Sheet>
      <Sheet open={panel === 'world'} title="世界" onClose={close}>
        <Pending phase="P8" what="世界地圖與多地點探索" />
      </Sheet>
      <Sheet open={panel === 'create'} title="創作" onClose={close}>
        <Pending phase="P9" what="工坊、服裝、家具與動畫創作" />
      </Sheet>
      <Sheet open={panel === 'daily'} title="日常" onClose={close}>
        <div class="list">
          <button class="row-btn" onClick={() => setPanel('settings')}>
            <Icon d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7 7 0 0 0-2-1.2L14.2 3h-4l-.4 2.6a7 7 0 0 0-2 1.2l-2.4-.9-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.4-.9a7 7 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7 7 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" />
            <span>設定</span><em>畫質、主題、動態效果</em>
          </button>
        </div>
        <Pending phase="P9" what="任務、商店、圖鑑、日誌" />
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

function SettingsPanel({ st }: { st: Settings }) {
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
    </div>
  );
}
