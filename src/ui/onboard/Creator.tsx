/**
 * Character creator: 問答 → 性格 → 外觀 → 特質與小怪癖 → 說話與稱謂.
 * The preview cat performs every change (creation as a show, not a form).
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CAT_OPT } from '../../render/legacy/oc-art.js';
import { archetype, QUIRK_OPTS, TRAITS, MAX_TRAITS, type Quirks } from '../../sim/personality';
import { linesFor, newDraft, previewPersonality, profileFromQuiz, QUIZ, SLIDERS, SPEECH, type Draft } from '../../sim/create';
import { normLook, type Look } from '../../sim/character';
import { Preview, type Act } from './Preview';

type Step = 'quiz' | 'pers' | 'look' | 'traits' | 'voice';
const STEPS: [Step, string][] = [['quiz', '問答'], ['pers', '性格'], ['look', '外觀'], ['traits', '特質'], ['voice', '說話']];

const BODY_COLORS = ['#F4E8D7', '#F6E9E9', '#F4E6D6', '#F2D3B3', '#F7E1A8', '#E9E4DA', '#D9D2C5', '#BDC8E6', '#CFE3C9', '#E8C5D8', '#C9C2B8', '#8C8279', '#5E5853', '#3F3B3A'];
const ACCENT_COLORS = ['#C9A9A1', '#B8A5DC', '#A6B88E', '#C6AFCF', '#E7A9A0', '#8CC0E2', '#F2B9B9', '#E5C27A', '#9FC7B5', '#D98E73', '#7E8FB8', '#6E5F57'];
const GROUP: Record<string, string> = { social: '社交', temper: '脾氣', routine: '起居', work: '做事', special: '特殊' };
const QUIRK_ZH: Record<string, string> = { walk: '走路', idle: '發呆時', sleep: '睡姿', voice: '音量', greet: '打招呼' };
const LIKE_SETS: [string, string[]][] = [
  ['日常', ['甜點', '午睡', '散步', '下雨天', '曬太陽', '熱茶', '泡澡', '早餐']],
  ['興趣', ['看書', '星星', '花草', '音樂', '畫畫', '釣魚', '料理', '收集', '探險', '海邊']],
  ['相處', ['被摸頭', '聊天', '一起吃飯', '安靜陪伴', '驚喜', '惡作劇', '被稱讚', '撒嬌']],
];
const CALL_ME = ['你', '主人', '夥伴', '小可愛', '姊姊', '哥哥'];
const LOOK_SLIDERS: [keyof Look, string, number, number][] = [
  ['headSize', '頭的大小', 85, 115], ['eyeSize', '眼睛大小', 70, 140], ['eyeSpace', '眼距', 75, 125], ['earSize', '耳朵大小', 78, 128], ['cheeks', '腮紅', 0, 100], ['eyeY', '眼睛高低', -6, 10],
];

const Lock = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={on ? 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z' : 'M7 11V8a5 5 0 0 1 9.6-2M6 11h12v9H6z'} /></svg>
);

export function Creator({ initial, title, doneLabel = '完成', onDone, onCancel }: { initial?: Draft; title: string; doneLabel?: string; onDone: (d: Draft) => void; onCancel?: () => void }) {
  const [d, setD] = useState<Draft>(() => initial ?? newDraft());
  const [step, setStep] = useState<Step>('quiz');
  const [qi, setQi] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const host = useRef<HTMLDivElement>(null);
  const pv = useRef<Preview | null>(null);

  useEffect(() => {
    const p = new Preview();
    pv.current = p;
    p.mount(host.current!).then(() => { p.setLook(d.look); p.setQuirks(d.quirks); p.perform('wave', 1.8); });
    return () => p.destroy();
  }, []);
  useEffect(() => { pv.current?.setLook(d.look); }, [d.look]);
  useEffect(() => { pv.current?.setQuirks(d.quirks); }, [d.quirks]);

  const pers = useMemo(() => previewPersonality(d), [d.sliders, d.traits, d.quirks]);
  const arch = archetype(pers.dims);
  const act = (a: Act, s?: number) => pv.current?.perform(a, s);
  const patch = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const setLook = (p: Partial<Look>) => setD((x) => ({ ...x, look: normLook({ ...x.look, ...p }) }));

  const answer = (ai: number) => {
    const next = [...answers.slice(0, qi), ai];
    setAnswers(next);
    const prof = profileFromQuiz(next);
    patch({ sliders: prof.sliders, traits: prof.traits, quirks: { ...prof.quirks } });
    const a = QUIZ[qi].a[ai];
    const [k, v] = Object.entries(a.sl ?? {}).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0] ?? ['', 0];
    act(sliderAct(k, v > 0 ? 80 : 20));
    if (qi < QUIZ.length - 1) setTimeout(() => setQi(qi + 1), 260);
    else setTimeout(() => setStep('pers'), 420);
  };

  const toggleTrait = (id: string) => {
    const t = TRAITS.find((x) => x.id === id)!;
    if (d.traits.includes(id)) { patch({ traits: d.traits.filter((x) => x !== id), locked: d.locked.filter((x) => x !== id) }); return; }
    if (d.traits.length >= MAX_TRAITS) return;
    if (t.not && d.traits.includes(t.not)) return;
    patch({ traits: [...d.traits, id] });
    act(id === 'shy' || id === 'timid' ? 'shy' : id === 'hothead' || id === 'grumbler' || id === 'sharp' ? 'grumpy' : id === 'sleepy' || id === 'couch' ? 'sleep' : 'happy');
  };
  const cycleLike = (w: string) => {
    if (d.likes.includes(w)) { patch({ likes: d.likes.filter((x) => x !== w), dislikes: [...d.dislikes, w].slice(0, 10) }); act('grumpy', 1); }
    else if (d.dislikes.includes(w)) patch({ dislikes: d.dislikes.filter((x) => x !== w) });
    else if (d.likes.length < 10) { patch({ likes: [...d.likes, w] }); act('happy', 1); }
  };

  const idx = STEPS.findIndex((s) => s[0] === step);
  const sample = linesFor(d.speech, d.callMe, d.name.trim() || '我').hello[0];

  return (
    <div class="cas" role="dialog" aria-label={title}>
      <header class="cas-top">
        {onCancel && <button class="cas-x" onClick={onCancel} aria-label="取消">取消</button>}
        <b>{title}</b>
        <span class="cas-arch">{arch.name}</span>
      </header>
      <div class="cas-stage">
        <div class="cas-preview" ref={host} onClick={() => act((['hop', 'wave', 'happy', 'pet'] as Act[])[Math.floor(Math.random() * 4)])} />
        {step === 'voice' && <div class="cas-bubble">{sample}</div>}
      </div>
      <nav class="cas-steps" aria-label="創角步驟">
        {STEPS.map(([k, l], i) => <button key={k} class={k === step ? 'on' : i < idx ? 'done' : ''} onClick={() => setStep(k)} aria-current={k === step}>{l}</button>)}
      </nav>

      <div class="cas-body">
        {step === 'quiz' && (
          <div class="quiz">
            <div class="quiz-n">第 {qi + 1} / {QUIZ.length} 題</div>
            <h3>{QUIZ[qi].q}</h3>
            <div class="quiz-a">
              {QUIZ[qi].a.map((a, i) => <button key={i} class={`card-opt ${answers[qi] === i ? 'on' : ''}`} onClick={() => answer(i)}><b>{a.label}</b></button>)}
            </div>
            <div class="quiz-nav">
              <button class="btn mini ghost" disabled={qi === 0} onClick={() => setQi(qi - 1)}>上一題</button>
              <button class="btn mini ghost" onClick={() => setStep('pers')}>略過，直接自己調</button>
            </div>
          </div>
        )}

        {step === 'pers' && (
          <div class="stack">
            <p class="hint">拖動滑桿，牠會用動作告訴你這代表什麼。<b>{arch.name}</b>：{arch.desc}</p>
            {SLIDERS.map(([k, l, lo, hi]) => (
              <label class="slider" key={k}>
                <span><b>{l}</b><small>{lo} ↔ {hi}</small></span>
                <input type="range" min={0} max={100} value={d.sliders[k] ?? 50}
                  onInput={(e) => { const v = +(e.target as HTMLInputElement).value; patch({ sliders: { ...d.sliders, [k]: v } }); act(sliderAct(k, v), 1.2); }} />
              </label>
            ))}
          </div>
        )}

        {step === 'look' && (
          <div class="stack">
            <div class="field"><span>毛色</span>
              <div class="swatches">
                {BODY_COLORS.map((c) => <button key={c} class={`sw ${d.look.body === c ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setLook({ body: c })} />)}
                <input type="color" value={d.look.body} onInput={(e) => setLook({ body: (e.target as HTMLInputElement).value })} aria-label="自訂毛色" />
              </div>
            </div>
            <div class="field"><span>點綴色</span>
              <div class="swatches">
                {ACCENT_COLORS.map((c) => <button key={c} class={`sw ${d.look.accent === c ? 'on' : ''}`} style={{ background: c }} aria-label={c} onClick={() => setLook({ accent: c })} />)}
                <input type="color" value={d.look.accent} onInput={(e) => setLook({ accent: (e.target as HTMLInputElement).value })} aria-label="自訂點綴色" />
              </div>
            </div>
            {(['head', 'ears', 'eye', 'brow', 'mouth', 'cheekStyle', 'pattern', 'tail', 'tailSide', 'acc'] as const).map((k) => (
              <div class="field" key={k}><span>{({ head: '臉型', ears: '耳朵', eye: '眼睛', brow: '眉毛', mouth: '嘴巴', cheekStyle: '臉頰', pattern: '花紋', tail: '尾巴', tailSide: '尾巴方向', acc: '配件' } as Record<string, string>)[k]}</span>
                <div class="chips">
                  {(CAT_OPT[k] as [string, string][]).map(([v, l]) => <button key={v} class={`pill ${(d.look as any)[k] === v ? 'on' : ''}`} onClick={() => { setLook({ [k]: v } as Partial<Look>); act('happy', 0.8); }}>{l}</button>)}
                </div>
              </div>
            ))}
            {LOOK_SLIDERS.map(([k, l, mn, mx]) => (
              <label class="slider" key={k}><span><b>{l}</b></span>
                <input type="range" min={mn} max={mx} value={d.look[k] as number} onInput={(e) => setLook({ [k]: +(e.target as HTMLInputElement).value } as Partial<Look>)} />
              </label>
            ))}
          </div>
        )}

        {step === 'traits' && (
          <div class="stack">
            <p class="hint">最多 {MAX_TRAITS} 個（已選 {d.traits.length}）。互斥的特質不能同時選。點已選特質旁的鎖頭可以鎖定，之後成長時不會被改掉。</p>
            {Object.entries(GROUP).map(([g, gl]) => (
              <div class="field" key={g}><span>{gl}</span>
                <div class="chips">
                  {TRAITS.filter((t) => t.group === g).map((t) => {
                    const on = d.traits.includes(t.id), blocked = !on && ((t.not && d.traits.includes(t.not)) || d.traits.length >= MAX_TRAITS);
                    const locked = d.locked.includes(t.id);
                    return (
                      <span class={`trait ${on ? 'on' : ''} ${blocked ? 'off' : ''}`} key={t.id}>
                        <button onClick={() => toggleTrait(t.id)} title={t.desc} disabled={!!blocked}>{t.name}</button>
                        {on && <button class="lock" aria-label={locked ? '解除鎖定' : '鎖定'} aria-pressed={locked} onClick={() => patch({ locked: locked ? d.locked.filter((x) => x !== t.id) : [...d.locked, t.id] })}><Lock on={locked} /></button>}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
            <h4>小怪癖</h4>
            {(Object.keys(QUIRK_OPTS) as (keyof typeof QUIRK_OPTS)[]).map((k) => (
              <div class="field" key={k}><span>{QUIRK_ZH[k]}</span>
                <div class="seg">
                  {QUIRK_OPTS[k].map(([v, l]) => <button key={v} class={(pers.quirks as any)[k] === v ? 'on' : ''} onClick={() => { patch({ quirks: { ...d.quirks, [k]: v } as Partial<Quirks> }); act(k === 'walk' ? 'walk' : k === 'sleep' ? 'sleep' : k === 'greet' ? (v === 'hop' ? 'hop' : v === 'nod' ? 'happy' : 'wave') : 'happy', 1.4); }}>{l}</button>)}
                </div>
              </div>
            ))}
          </div>
        )}

        {step === 'voice' && (
          <div class="stack">
            <label class="field"><span>名字</span><input class="text" maxLength={16} value={d.name} placeholder="例如：小湯圓" onInput={(e) => patch({ name: (e.target as HTMLInputElement).value })} /></label>
            <label class="field"><span>一句話介紹（可不填）</span><input class="text" maxLength={24} value={d.sub} placeholder="例如：總是在找好吃的貓" onInput={(e) => patch({ sub: (e.target as HTMLInputElement).value })} /></label>
            <div class="field"><span>說話風格</span>
              <div class="grid2">
                {SPEECH.map(([k, l, desc]) => <button key={k} class={`card-opt ${d.speech === k ? 'on' : ''}`} onClick={() => { patch({ speech: k }); act(k === 'lively' ? 'hop' : k === 'cool' ? 'gaze' : k === 'sleepy' ? 'sleep' : k === 'tsun' ? 'grumpy' : 'wave', 1.3); }}><b>{l}</b><em>{desc}</em></button>)}
              </div>
            </div>
            <label class="field"><span>牠怎麼稱呼你</span>
              <input class="text" maxLength={12} value={d.callMe} placeholder="你" onInput={(e) => patch({ callMe: (e.target as HTMLInputElement).value })} />
              <div class="chips">{CALL_ME.map((c) => <button key={c} class={`pill ${d.callMe === c ? 'on' : ''}`} onClick={() => patch({ callMe: c })}>{c}</button>)}</div>
            </label>
            <div class="field"><span>喜歡／不喜歡（點一下喜歡，再點不喜歡，再點取消）</span>
              {LIKE_SETS.map(([g, ws]) => (
                <div key={g} class="likes"><small>{g}</small>
                  <div class="chips">{ws.map((w) => <button key={w} class={`pill like ${d.likes.includes(w) ? 'on' : d.dislikes.includes(w) ? 'no' : ''}`} onClick={() => cycleLike(w)}>{d.likes.includes(w) ? '♥ ' : d.dislikes.includes(w) ? '✕ ' : ''}{w}</button>)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <footer class="cas-foot">
        <button class="btn ghost" disabled={idx === 0} onClick={() => setStep(STEPS[idx - 1][0])}>上一步</button>
        {idx < STEPS.length - 1
          ? <button class="btn primary" onClick={() => setStep(STEPS[idx + 1][0])}>下一步</button>
          : <button class="btn primary" onClick={() => onDone({ ...d, name: d.name.trim() || arch.name.slice(0, 4) })}>{doneLabel}</button>}
      </footer>
    </div>
  );
}

/** What a slider movement looks like on the preview cat. */
function sliderAct(k: string, v: number): Act {
  switch (k) {
    case 'lively': return v > 55 ? 'hop' : 'sleep';
    case 'social': return v > 55 ? 'wave' : 'shy';
    case 'expr': return v > 55 ? 'happy' : 'gaze';
    case 'pace': return 'walk';
    case 'indep': return v > 55 ? 'gaze' : 'pet';
    case 'friendly': return v > 55 ? 'pet' : 'grumpy';
    default: return 'happy';
  }
}
