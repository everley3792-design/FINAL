/** Companion roster + quick status. Profile/editor screens arrive in P4. */
import { game } from '../game';
import type { CharacterRecord } from '../sim/character';
import { EMO, emotion, NEED_ZH, NEEDS, relKey } from '../sim/life';
import { ACTION } from '../sim/actions';
import { archetype, DIMS, TRAIT } from '../sim/personality';
import type { Choice } from '../sim/brain';

export const swatch = (c: CharacterRecord) => ({ background: `linear-gradient(135deg, ${c.look.body} 55%, ${c.look.accent} 55%)` });

const BODY_ZH: Record<string, string> = { idle: '發呆中', walk: '散步中', sit: '坐著休息', sleep: '睡覺中', pet: '被摸摸', hop: '蹦蹦跳', wave: '打招呼', eat: '吃東西', busy: '忙著', gaze: '望著遠方' };

export function PalsPanel() {
  const ctl = game.controlled.value;
  return (
    <div class="pals">
      <p class="hint">點一下小島上的夥伴即可切換操控並打開互動選單；在夥伴身上上下滑動可以摸摸。</p>
      {game.roster.value.map((c) => {
        void game.lifeVer.value;
        const a = game.actor(c.id);
        const on = ctl === c.id;
        const life = game.sim.life(c.id);
        const act = life?.act ? ACTION.get(life.act.id)?.label : null;
        return (
          <div key={c.id} class={`pal-row ${on ? 'on' : ''}`}>
            <span class="pal-av" style={swatch(c)} />
            <div class="pal-tx">
              <b>{c.name}</b>
              <em>{life ? EMO[emotion(life)][1] + ' ' : ''}{a ? (act ?? BODY_ZH[a.body] ?? '') : '不在島上'}{on ? '・操控中' : ''}</em>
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
  void game.lifeVer.value; // re-render on sim changes
  const c = game.roster.value.find((x) => x.id === id);
  const a = game.actor(id);
  const life = game.sim.life(id);
  if (!c) return null;
  const p = c.persona;
  const emo = life ? EMO[emotion(life)] : null;
  const act = life?.act ? ACTION.get(life.act.id) : null;
  const doing = a?.hidden ? (act ? `在家・${act.label}` : '在家裡') : act ? (life!.act!.phase === 'go' ? `正要去${act.label}` : act.label) : a ? BODY_ZH[a.body] : '不在島上';
  const wants = life ? dedupe(game.sim.choices(id)).slice(0, 3) : [];
  const arch = life ? archetype(life.pers.dims) : null;
  const dims = life ? DIMS.map(([k, zh, hi, lo]) => ({ k, zh, hi, lo, v: life.pers.dims[k] })).sort((x, y) => Math.abs(y.v - 0.5) - Math.abs(x.v - 0.5)).slice(0, 5) : [];
  const rels = life ? game.roster.value.filter((o) => o.id !== id).map((o) => ({ o, r: game.sim.doc.rels[relKey(id, o.id)] })) : [];
  return (
    <div class="status">
      <div class="st-head">
        <span class="pal-av big" style={swatch(c)} />
        <div>
          <b>{c.name}</b>
          <em>{arch ? arch.name : c.sub || p.species}</em>
        </div>
        {emo && <span class="st-emo" title={emo[0]}>{emo[1]}<small>{emo[0]}</small></span>}
      </div>
      <div class="st-now"><span>現在</span><b>{doing}</b></div>
      {life?.ill && <div class="st-ill">🤧 {life.ill.kind === 'tummy' ? '吃壞肚子了' : '感冒中'}，多讓他休息就會好起來。</div>}

      {life && (
        <section>
          <h4>需求</h4>
          <div class="needs">
            {NEEDS.map((n) => (
              <div key={n} class="need">
                <span>{NEED_ZH[n]}</span>
                <i class="bar"><i style={{ width: `${Math.round(life.needs[n] * 100)}%`, background: barColor(life.needs[n]) }} /></i>
              </div>
            ))}
          </div>
        </section>
      )}

      {wants.length > 0 && (
        <section>
          <h4>現在想做的事</h4>
          <div class="wants">
            {wants.map((w) => (
              <button key={w.act.id + (w.partner ?? '')} class="want" onClick={() => game.doAction(id, w.act.id)}>
                <b>{w.act.label}</b>
                {w.partner && <em>和{game.sim.name(w.partner)}</em>}
              </button>
            ))}
          </div>
        </section>
      )}

      {life && life.moodlets.length > 0 && (
        <section>
          <h4>心情</h4>
          <div class="st-tags mood">{life.moodlets.map((m) => <i key={m.id} class={m.v >= 0 ? 'pos' : 'neg'}>{EMO[m.emo][1]} {m.text}</i>)}</div>
        </section>
      )}

      {p.bio && <p class="st-bio">{p.bio}</p>}

      {life && (
        <section>
          <h4>個性</h4>
          {arch && <p class="hint">{arch.desc}</p>}
          <div class="st-tags">{life.pers.traits.map((t) => <i key={t} title={TRAIT.get(t)?.desc}>{TRAIT.get(t)?.name ?? t}</i>)}</div>
          <div class="dims">
            {dims.map((d) => (
              <div key={d.k} class="dim">
                <span>{d.zh}</span>
                <i class="bar"><i style={{ width: `${Math.round(d.v * 100)}%` }} /></i>
                <em>{d.v >= 0.5 ? d.hi : d.lo}</em>
              </div>
            ))}
          </div>
        </section>
      )}

      {rels.length > 0 && (
        <section>
          <h4>關係</h4>
          {rels.map(({ o, r }) => (
            <div key={o.id} class="rel">
              <span class="pal-av" style={swatch(o)} />
              <b>{o.name}</b>
              <em>{relLabel(r?.fam ?? 0, r?.aff ?? 0)}</em>
              <i class="bar"><i style={{ width: `${Math.round(((r?.aff ?? 0) + 1) * 50)}%`, background: (r?.aff ?? 0) < 0 ? 'var(--warn)' : undefined }} /></i>
            </div>
          ))}
        </section>
      )}

      {life && life.memories.length > 0 && (
        <section>
          <h4>記憶</h4>
          <ul class="mems">{life.memories.slice(0, 5).map((m) => <li key={m.id}>{EMO[m.emo][1]} {m.text}</li>)}</ul>
        </section>
      )}

      {p.likes.length > 0 && <div class="st-tags"><span>喜歡</span>{p.likes.map((x) => <i key={x}>{x}</i>)}</div>}
      {p.dislikes.length > 0 && <div class="st-tags neg"><span>不喜歡</span>{p.dislikes.map((x) => <i key={x}>{x}</i>)}</div>}
    </div>
  );
}

const barColor = (v: number) => (v > 0.55 ? 'var(--ok)' : v > 0.25 ? 'var(--mid)' : 'var(--warn)');

function relLabel(fam: number, aff: number) {
  if (aff < -0.3) return '鬧彆扭中';
  if (aff < -0.05) return '有點疙瘩';
  if (fam < 0.08) return '還不太熟';
  if (aff > 0.5) return '好朋友';
  if (aff > 0.2) return '合得來';
  return '認識';
}

function dedupe(ch: Choice[]) {
  const seen = new Set<string>();
  return ch.filter((c) => (seen.has(c.act.id) ? false : (seen.add(c.act.id), true)));
}
