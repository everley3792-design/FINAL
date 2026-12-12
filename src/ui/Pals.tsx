/** Companion roster + quick status. Profile/editor screens arrive in P4. */
import { game } from '../game';
import type { CharacterRecord } from '../sim/character';
import { useMemo, useState } from 'preact/hooks';
import { EMO, emotion, NEED_ZH, NEEDS, relKey, type Identity, type Rel } from '../sim/life';
import { chemistry, IDENTITY, nameFor, relLabel, romanceAllowed, STATE_ZH } from '../sim/social';
import { ACTION } from '../sim/actions';
import { LOC } from '../world/locations';
import { archetype, DIMS, TRAIT } from '../sim/personality';
import type { Choice } from '../sim/brain';
import { level, MAX_LV, SKILLS, xpFor } from '../econ/skills';
import { JOBS, JOB } from '../econ/jobs';
import { TASTE_ICON, TASTE_ZH, type Taste } from '../econ/gifts';
import { iconOf, nameOf } from '../econ/econ';
import { GOAL, slotName } from '../sim/mind';
import type { CharLife } from '../sim/life';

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

const NEED_IC: Record<string, string> = { hunger: '🍙', energy: '💤', fun: '🎈', social: '💬', solitude: '🌙', comfort: '🛋️', hygiene: '🫧', curiosity: '🔍' };
type StTab = 'now' | 'self' | 'rels' | 'can';
const ST_TABS: [StTab, string][] = [['now', '現在'], ['self', '個性'], ['rels', '關係'], ['can', '能力']];
/** the sheet remembers the last tab while the game runs (open another pal: same tab) */
let lastTab: StTab = 'now';

/**
 * A companion's status (V5 layout): a card that always shows who they are,
 * how they feel and what they are doing, then four tabs — now (needs, wants,
 * mood), self (personality, tastes, secrets), relationships and abilities
 * (skills, job) — instead of one long scroll.
 */
export function StatusPanel({ id }: { id: string }) {
  void game.lifeVer.value; // re-render on sim changes
  const [tab, setTabState] = useState<StTab>(lastTab);
  const setTab = (t: StTab) => { lastTab = t; setTabState(t); game.haptic(4); };
  const c = game.roster.value.find((x) => x.id === id);
  const a = game.actor(id);
  const life = game.sim.life(id);
  if (!c) return null;
  const p = c.persona;
  const emo = life ? EMO[emotion(life)] : null;
  const act = life?.act ? ACTION.get(life.act.id) : null;
  const town = a && a.place !== 'out' && a.place !== 'home' ? LOC.get(a.place)!.name + '・' : '';
  const doing = a?.hidden ? (act ? `在家・${act.label}` : '在家裡') : town + (act ? (life!.act!.phase === 'go' ? `正要去${act.label}` : act.label) : a ? BODY_ZH[a.body] : '不在島上');
  const arch = life ? archetype(life.pers.dims) : null;
  const well = life ? NEEDS.reduce((s, n) => s + life.needs[n], 0) / NEEDS.length : 0;
  const lowest = life ? [...NEEDS].sort((x, y) => life.needs[x] - life.needs[y])[0] : null;
  return (
    <div class="status">
      <div class="st-hero" style={{ '--pal': c.look.body, '--pal2': c.look.accent } as Record<string, string>}>
        <div class="st-head">
          <span class="pal-av big" style={swatch(c)} />
          <div>
            <b>{c.name}</b>
            <em>{arch ? arch.name : c.sub || p.species}</em>
          </div>
          {emo && <span class="st-emo" title={emo[0]}>{emo[1]}<small>{emo[0]}</small></span>}
        </div>
        <div class="st-now"><span>現在</span><b>{doing}</b></div>
        {life && (
          <div class="st-well" title="八項需求的平均">
            <i class="bar"><i style={{ width: `${Math.round(well * 100)}%`, background: barColor(well) }} /></i>
            <small>{well > 0.66 ? '過得很好' : well > 0.4 ? '還不錯' : '需要照顧'}{lowest && life.needs[lowest] < 0.3 ? `・最缺：${NEED_IC[lowest]} ${NEED_ZH[lowest]}` : ''}</small>
          </div>
        )}
      </div>
      {life?.ill && <div class="st-ill">🤧 {life.ill.kind === 'tummy' ? '吃壞肚子了' : '感冒中'}，多讓牠休息就會好起來。</div>}
      {life && (
        <div class="seg st-tabs" role="tablist">
          {ST_TABS.map(([k, zh]) => <button key={k} role="tab" aria-selected={tab === k} class={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{zh}</button>)}
        </div>
      )}
      {(!life || tab === 'now') && <NowTab id={id} />}
      {life && tab === 'self' && <SelfTab id={id} />}
      {life && tab === 'rels' && <RelsTab id={id} />}
      {life && tab === 'can' && <Skills id={id} />}
    </div>
  );
}

function NowTab({ id }: { id: string }) {
  void game.lifeVer.value; // its own subscription: with signals, a child whose props did not change is not redrawn
  const c = game.roster.value.find((x) => x.id === id)!;
  const life = game.sim.life(id);
  const wants = life ? dedupe(game.sim.choices(id)).slice(0, 3) : [];
  if (!life) return c.persona.bio ? <p class="st-bio">{c.persona.bio}</p> : null;
  return (
    <>
      <MindCard id={id} life={life} />
      <section>
        <h4>需求</h4>
        <div class="needs">
          {NEEDS.map((n) => (
            <div key={n} class={`need ${life.needs[n] < 0.25 ? 'low' : ''}`}>
              <span><i aria-hidden="true">{NEED_IC[n]}</i>{NEED_ZH[n]}</span>
              <i class="bar"><i style={{ width: `${Math.round(life.needs[n] * 100)}%`, background: barColor(life.needs[n]) }} /></i>
            </div>
          ))}
        </div>
      </section>
      {wants.length > 0 && (
        <section>
          <h4>現在想做的事<small>點一下就讓牠去做</small></h4>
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
      {life.moodlets.length > 0 && (
        <section>
          <h4>心情</h4>
          <div class="st-tags mood">{life.moodlets.map((m) => <i key={m.id} class={m.v >= 0 ? 'pos' : 'neg'}>{EMO[m.emo][1]} {m.text}</i>)}</div>
        </section>
      )}
      {life.memories.length > 0 && (
        <section>
          <h4>最近的記憶</h4>
          <ul class="mems">{life.memories.slice(0, 5).map((m) => <li key={m.id}><span>{EMO[m.emo][1]}</span>{m.text}</li>)}</ul>
        </section>
      )}
    </>
  );
}

function SelfTab({ id }: { id: string }) {
  void game.lifeVer.value; // its own subscription: with signals, a child whose props did not change is not redrawn
  const c = game.roster.value.find((x) => x.id === id)!;
  const p = c.persona;
  const life = game.sim.life(id)!;
  const arch = archetype(life.pers.dims);
  const dims = DIMS.map(([k, zh, hi, lo]) => ({ k, zh, hi, lo, v: life.pers.dims[k] })).sort((x, y) => Math.abs(y.v - 0.5) - Math.abs(x.v - 0.5)).slice(0, 5);
  return (
    <>
      {p.bio && <p class="st-bio">{p.bio}</p>}
      <section>
        <h4>個性</h4>
        <p class="st-arch"><b>{arch.name}</b>{arch.desc}</p>
        <div class="st-tags">{life.pers.traits.map((t) => <i key={t} title={TRAIT.get(t)?.desc}>{TRAIT.get(t)?.name ?? t}</i>)}</div>
        <div class="dims">
          {dims.map((d) => (
            <div key={d.k} class="dim">
              <span>{d.zh}</span>
              <i class="bar two"><i style={{ left: `${Math.round(Math.min(d.v, 0.5) * 100)}%`, width: `${Math.round(Math.abs(d.v - 0.5) * 100)}%` }} /></i>
              <em>{d.v >= 0.5 ? d.hi : d.lo}</em>
            </div>
          ))}
        </div>
      </section>
      {(p.likes.length > 0 || p.dislikes.length > 0) && (
        <section>
          <h4>設定上的好惡</h4>
          {p.likes.length > 0 && <div class="st-tags"><span>喜歡</span>{p.likes.map((x) => <i key={x}>{x}</i>)}</div>}
          {p.dislikes.length > 0 && <div class="st-tags neg"><span>不喜歡</span>{p.dislikes.map((x) => <i key={x}>{x}</i>)}</div>}
        </section>
      )}
      <Tastes id={id} />
      {life.secrets && life.secrets.length > 0 && (
        <section>
          <h4>祕密</h4>
          <ul class="mems">
            {life.secrets.map((x) => (
              <li key={x.id}><span>🔒</span>{x.text}<small class="hint"> — {x.known.length ? `${x.known.map((k) => game.sim.name(k)).join('、')}知道` : '只有自己知道'}</small></li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function RelsTab({ id }: { id: string }) {
  void game.lifeVer.value; // its own subscription: with signals, a child whose props did not change is not redrawn
  // closest first, ordered once when the tab opens: a card never jumps away while it is being edited
  const order = useMemo(() => {
    const close = (o: string) => { const r = game.sim.doc.rels[relKey(id, o)]; return (r?.aff ?? 0) + (r?.fam ?? 0); };
    return game.roster.value.filter((o) => o.id !== id).map((o) => o.id).sort((x, y) => close(y) - close(x));
  }, [id]);
  const rank = (o: string) => { const i = order.indexOf(o); return i < 0 ? order.length : i; };
  const rels = game.roster.value.filter((o) => o.id !== id).map((o) => ({ o, r: game.sim.doc.rels[relKey(id, o.id)] }))
    .sort((x, y) => rank(x.o.id) - rank(y.o.id));
  if (!rels.length) return <p class="hint">島上還沒有別的夥伴。</p>;
  return (
    <section>
      <h4>關係<small>點開可以看細節、改稱呼和身分</small></h4>
      {rels.map(({ o, r }) => <RelCard key={o.id} self={id} o={o} r={r} />)}
    </section>
  );
}

const DOW = ['日', '一', '二', '三', '四', '五', '六'];

/** Skills and the part-time job (P9), on the abilities tab. */
function Skills({ id }: { id: string }) {
  const life = game.sim.life(id)!;
  const [pickJob, setPickJob] = useState(false);
  const job = life.job ? JOB.get(life.job) : null;
  const sk = SKILLS.map((s) => { const xp = life.skills?.[s.id] ?? 0, l = level(xp); return { s, l, frac: l >= MAX_LV ? 1 : (xp - xpFor(l)) / (xpFor(l + 1) - xpFor(l)) }; });
  return (
    <>
      <section>
        <h4>技能</h4>
        <div class="skills">
          {sk.map(({ s, l, frac }) => (
            <div key={s.id} class={`skill ${l ? '' : 'zero'}`} title={s.perk}>
              <span>{s.icon} {s.name}</span>
              <i class="bar"><i style={{ width: `${Math.round(frac * 100)}%` }} /></i>
              <em>Lv{l}</em>
            </div>
          ))}
        </div>
        <p class="hint">做越多相關的事，技能越高：{sk.filter((x) => x.l > 0).map((x) => x.s.perk).slice(0, 2).join('；') || '釣魚、做菜、園藝、看書、表演……都會慢慢變厲害。'}</p>
      </section>
      <section>
        <h4>工作</h4>
        {job ? (
          <div class="job-card">
            <span class="q-ic">{job.icon}</span>
            <div><b>{job.name}</b><small>{LOC.get(job.place)!.name}・星期{job.days.map((d) => DOW[d]).join('')}・{job.hours[0]}:00–{job.hours[1]}:00・日薪 🪙{job.wage}{life.workedDay === game.day() ? '・今天上過班了' : ''}</small></div>
            <button class="btn mini ghost" onClick={() => setPickJob(!pickJob)}>換工作</button>
          </div>
        ) : <p class="hint">還沒有工作。有工作的夥伴會在上班時間自己出門，每天領一次薪水。<button class="btn mini" onClick={() => setPickJob(!pickJob)}>找工作</button></p>}
        {pickJob && (
          <ul class="jobs">
            {JOBS.map((j) => (
              <li key={j.id} class={life.job === j.id ? 'on' : ''}>
                <button onClick={() => { game.setJob(id, j.id); setPickJob(false); }}>
                  <span>{j.icon}</span><b>{j.name}</b><small>{LOC.get(j.place)!.name}・{j.hours[0]}–{j.hours[1]} 點・🪙{j.wage}/天・練{SKILLS.find((s) => s.id === j.skill)!.name}</small>
                </button>
              </li>
            ))}
            {life.job && <li><button onClick={() => { game.setJob(id, null); setPickJob(false); }}><span>🏖️</span><b>辭職</b><small>專心過日子</small></button></li>}
          </ul>
        )}
      </section>
    </>
  );
}

/** The wish and the gift tastes found so far (P9), on the personality tab. */
function Tastes({ id }: { id: string }) {
  void game.lifeVer.value; // its own subscription: with signals, a child whose props did not change is not redrawn
  const life = game.sim.life(id)!;
  const found = Object.entries(life.likesFound ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <>
      {(life.wish || found.length > 0) && (
        <section>
          <h4>喜好</h4>
          {life.wish && <p class="wish-line">🌠 最近一直想要<b>{iconOf(life.wish.item)}{nameOf(life.wish.item)}</b>——送給牠就能實現願望。</p>}
          {found.length > 0 && <div class="st-tags tastes">{found.map(([it, t]) => <i key={it} class={t > 0 ? 'pos' : t < 0 ? 'neg' : ''} title={TASTE_ZH[t as Taste]}>{iconOf(it)} {nameOf(it)} {TASTE_ICON[t as Taste]}</i>)}</div>}
          <p class="hint">送過的東西會記下牠的反應。每個夥伴都有自己的口味，有些喜好是猜不到的。</p>
        </section>
      )}
    </>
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

/** 5.0: what is on their mind — the goal, today's plan, the reasons, the tastes. */
function MindCard({ id, life }: { id: string; life: CharLife }) {
  const m = life.mind;
  const gv = game.sim.goalView(id);
  const hour = game.clock.hour();
  const today = game.day();
  const plan = m?.plan && m.plan.day === today ? m.plan.items : [];
  const act = life.act ? ACTION.get(life.act.id) : null;
  const th = m?.thought && act && m.thought.act === act.id ? m.thought : null;
  const tastes = Object.entries(m?.taste ?? {}).filter(([k]) => ACTION.get(k));
  const loves = tastes.filter(([, v]) => v > 0.12).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const meh = tastes.filter(([, v]) => v < -0.12).sort((a, b) => a[1] - b[1]).slice(0, 2);
  const done = (m?.done ?? []).slice(-6).reverse();
  return (
    <section class="mind">
      <div class="mind-goal">
        <h4>心願</h4>
        {gv ? (
          <div class="goal">
            <span class="g-ic" aria-hidden="true">{gv.def.icon}</span>
            <div class="g-tx">
              <b>{gv.def.name}{gv.who && <small>・和{game.sim.name(gv.who)}</small>}</b>
              <i class="bar"><i style={{ width: `${Math.round((gv.v / gv.target) * 100)}%` }} /></i>
              <small>{gv.def.unit ? `${Math.floor(gv.v)} / ${gv.target} ${gv.def.unit}` : gv.v >= 1 ? '達成！' : '感情越來越好了'}</small>
            </div>
          </div>
        ) : <p class="hint">正在想下一個心願……</p>}
        {done.length > 0 && <div class="st-tags done">{done.map((d, i) => <i key={d.id + i} title={`第 ${d.day} 天完成`}>{GOAL.get(d.id)?.icon} {GOAL.get(d.id)?.name}</i>)}</div>}
      </div>
      {plan.length > 0 && (
        <div class="mind-plan">
          <h4>今天的打算</h4>
          <ul class="todo">
            {plan.map((it) => {
              const state = it.done ? 'done' : hour >= it.to ? 'missed' : hour >= it.from ? 'now' : '';
              return (
                <li key={it.k + it.v} class={state}>
                  <span class="when">{slotName(it.from)}</span>
                  <span class="what">{it.label}</span>
                  <em>{it.done ? '✓ 做到了' : state === 'missed' ? '沒做到' : state === 'now' ? '正想去' : ''}</em>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {th && (
        <div class="mind-why">
          <h4>在想什麼</h4>
          <div class="thought">
            <b>{act!.label}{th.with && <small>・和{game.sim.name(th.with)}</small>}</b>
            <ul class="why">{th.why.map((w) => <li key={w}>{w}</li>)}</ul>
          </div>
        </div>
      )}
      {(loves.length > 0 || meh.length > 0) && (
        <div class="mind-taste">
          <h4>漸漸養成的口味</h4>
          <div class="st-tags">
            {loves.map(([k]) => <i key={k} class="pos">♥ {ACTION.get(k)!.label}</i>)}
            {meh.map(([k]) => <i key={k} class="neg">不太愛 {ACTION.get(k)!.label}</i>)}
          </div>
        </div>
      )}
    </section>
  );
}
