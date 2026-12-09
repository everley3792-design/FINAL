/** Companion roster + quick status. Profile/editor screens arrive in P4. */
import { game } from '../game';
import type { CharacterRecord } from '../sim/character';

export const swatch = (c: CharacterRecord) => ({ background: `linear-gradient(135deg, ${c.look.body} 55%, ${c.look.accent} 55%)` });

const BODY_ZH: Record<string, string> = { idle: '發呆中', walk: '散步中', sit: '坐著休息', sleep: '睡覺中', pet: '被摸摸', hop: '蹦蹦跳', wave: '打招呼' };

export function PalsPanel() {
  const ctl = game.controlled.value;
  return (
    <div class="pals">
      <p class="hint">點一下小島上的夥伴即可切換操控並打開互動選單；在夥伴身上上下滑動可以摸摸。</p>
      {game.roster.value.map((c) => {
        const a = game.actor(c.id);
        const on = ctl === c.id;
        return (
          <div key={c.id} class={`pal-row ${on ? 'on' : ''}`}>
            <span class="pal-av" style={swatch(c)} />
            <div class="pal-tx">
              <b>{c.name}</b>
              <em>{a ? BODY_ZH[a.body] ?? '' : '不在島上'}{on ? '・操控中' : ''}</em>
            </div>
            <button class="btn mini" onClick={() => game.setControlled(on ? null : c.id)}>{on ? '自由行動' : '操控'}</button>
            <button class="btn mini ghost" onClick={() => (game.statusOf.value = c.id)}>狀態</button>
          </div>
        );
      })}
    </div>
  );
}

export function StatusPanel({ id }: { id: string }) {
  const c = game.roster.value.find((x) => x.id === id);
  const a = game.actor(id);
  if (!c) return null;
  const p = c.persona;
  return (
    <div class="status">
      <div class="st-head">
        <span class="pal-av big" style={swatch(c)} />
        <div>
          <b>{c.name}</b>
          <em>{c.sub || p.species}</em>
        </div>
      </div>
      {p.bio && <p class="st-bio">{p.bio}</p>}
      <div class="st-grid">
        <div><span>現在</span><b>{a ? BODY_ZH[a.body] : '不在島上'}</b></div>
        <div><span>心情</span><b>{a ? (a.mood > 0.75 ? '很開心' : a.mood > 0.45 ? '平穩' : '有點低落') : '—'}</b></div>
      </div>
      {p.likes.length > 0 && <div class="st-tags"><span>喜歡</span>{p.likes.map((x) => <i key={x}>{x}</i>)}</div>}
      {p.dislikes.length > 0 && <div class="st-tags neg"><span>不喜歡</span>{p.dislikes.map((x) => <i key={x}>{x}</i>)}</div>}
      <p class="hint">需求、性格維度、記憶與關係會在 P3 加入這裡。</p>
    </div>
  );
}
