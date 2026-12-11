/** Companion roster + quick status. Profile/editor screens arrive in P4. */
import { game } from '../game';
import type { CharacterRecord } from '../sim/character';
import { useState } from 'preact/hooks';
import { EMO, emotion, NEED_ZH, NEEDS, relKey, type Identity, type Rel } from '../sim/life';
import { chemistry, IDENTITY, nameFor, relLabel, romanceAllowed, STATE_ZH } from '../sim/social';
import { ACTION } from '../sim/actions';
import { LOC } from '../world/locations';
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
  const town = a && a.place !== 'out' && a.place !== 'home' ? LOC.get(a.place)!.name + '・' : '';
  const doing = a?.hidden ? (act ? `在家・${act.label}` : '在家裡') : town + (act ? (life!.act!.phase === 'go' ? `正要去${act.label}` : act.label) : a ? BODY_ZH[a.body] : '不在島上');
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
          {rels.map(({ o, r }) => <RelCard key={o.id} self={id} o={o} r={r} />)}
        </section>
      )}

      {life?.secrets && life.secrets.length > 0 && (
        <section>
          <h4>祕密</h4>
          <ul class="mems">
            {life.secrets.map((x) => (
              <li key={x.id}>🔒 {x.text}<small class="hint"> — {x.known.length ? `${x.known.map((k) => game.sim.name(k)).join('、')}知道` : '只有自己知道'}</small></li>
            ))}
          </ul>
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

const WHY_ZH: Record<string, string> = {
  met: '認識', warmth: '變熟', friction: '起摩擦', drift: '漸行漸遠', spark: '心動', trust: '交心', cooled: '降溫',
  confess: '告白', engage: '訂婚', wed: '結婚', breakup: '分手', divorce: '離婚', cut: '絕交', reconcile: '重新開始', rekindle: '舊情復燃',
};
const fmtDay = (t: number) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };

/** One relationship: summary row, tap to open the details the player can shape. */
function RelCard({ self, o, r }: { self: string; o: CharacterRecord; r: Rel | undefined }) {
  const [open, setOpen] = useState(false);
  const a = game.sim.life(self), b = game.sim.life(o.id);
  const me = game.sim.name(self);
  const callIt = nameFor(game.sim.social(), self, o.id);
  const calledBy = nameFor(game.sim.social(), o.id, self);
  const chem = a && b ? chemistry(a, b, r) : null;
  const aff = r?.aff ?? 0;
  const love = r ? romanceAllowed(game.sim.social(), r) : game.sim.romanceOn();
  const ids = r?.ids ?? [];
  const toggleId = (i: Identity) => game.sim.editRel(self, o.id, { ids: ids.includes(i) ? ids.filter((x) => x !== i) : [...ids, i] });
  const romance = r?.romance ?? {};
  const trust = r?.trust ?? {};
  return (
    <div class={`rel ${open ? 'open' : ''}`}>
      <button class="rel-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span class="pal-av" style={swatch(o)} />
        <b>{o.name}{callIt !== o.name && <small>「{callIt}」</small>}</b>
        <em>{relLabel(r)}{ids.length > 0 && `・${ids.map((i) => IDENTITY[i].zh).join('・')}`}</em>
        <i class="bar"><i style={{ width: `${Math.round((aff + 1) * 50)}%`, background: aff < 0 ? 'var(--warn)' : undefined }} /></i>
      </button>
      {open && (
        <div class="rel-body">
          {chem && <p class="hint">相性：<b>{chem.label}</b>{chem.notes.length > 0 && `（${chem.notes.join('、')}）`}</p>}
          <div class="rel-meters">
            <span>熟悉</span><i class="bar"><i style={{ width: `${Math.round((r?.fam ?? 0) * 100)}%` }} /></i>
            <span>{me}的信任</span><i class="bar"><i style={{ width: `${Math.round((trust[self] ?? 0) * 100)}%` }} /></i>
            {love && <><span>{me}的心動</span><i class="bar"><i style={{ width: `${Math.round((romance[self] ?? 0) * 100)}%`, background: 'var(--love, #e48aa6)' }} /></i></>}
          </div>
          {calledBy !== me && <p class="hint">{o.name}叫{me}「{calledBy}」</p>}
          <label class="field"><span>{me}怎麼叫{o.name}</span>
            <input class="text" maxLength={10} value={r?.nick?.[self] ?? ''} placeholder={o.name} onChange={(e) => game.sim.editRel(self, o.id, { nick: (e.target as HTMLInputElement).value })} />
          </label>
          <div class="field"><span>身分設定</span>
            <div class="chips">
              {(Object.keys(IDENTITY) as Identity[]).map((i) => (
                <button key={i} class={`pill ${ids.includes(i) ? 'on' : ''}`} aria-pressed={ids.includes(i)} onClick={() => toggleId(i)}>{IDENTITY[i].zh}</button>
              ))}
            </div>
          </div>
          {game.sim.romanceOn() && !ids.some((i) => IDENTITY[i].family) && (
            <div class="field"><span>戀愛</span>
              <div class="seg">
                <button class={!r?.noRomance ? 'on' : ''} onClick={() => game.sim.editRel(self, o.id, { noRomance: false })}>順其自然</button>
                <button class={r?.noRomance ? 'on' : ''} onClick={() => game.sim.editRel(self, o.id, { noRomance: true })}>只當朋友</button>
              </div>
            </div>
          )}
          {r?.hist && r.hist.length > 0 && (
            <ul class="mems">
              {[...r.hist].reverse().slice(0, 5).map((h, k) => <li key={k}><small class="hint">{fmtDay(h.t)}</small> {WHY_ZH[h.why] ?? h.why} → {STATE_ZH[h.s]}</li>)}
            </ul>
          )}
          {(r?.fights ?? 0) > 0 && <p class="hint">吵過 {r!.fights} 次架{r?.fight ? (r.fight.cold ? '，現在正在冷戰' : '，還在氣頭上') : ''}。</p>}
        </div>
      )}
    </div>
  );
}

function dedupe(ch: Choice[]) {
  const seen = new Set<string>();
  return ch.filter((c) => (seen.has(c.act.id) ? false : (seen.add(c.act.id), true)));
}
