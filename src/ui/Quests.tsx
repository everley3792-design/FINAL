/** 任務: today, this week, the festival, wishes and achievements — one board, one claim button. */
import { useState } from 'preact/hooks';
import { game } from '../game';
import type { Quest } from '../econ/quests';
import { iconOf, nameOf, count } from '../econ/econ';
import { GOOD } from '../econ/goods';
import { nextFestival } from '../econ/festivals';
import { WISH_DAYS, WISH_REWARD } from '../econ/gifts';
import { ITEM, LOOT } from '../sim/items';

function Reward({ q }: { q: Quest }) {
  return (
    <span class="q-rew">
      {q.def.coins > 0 && <i>🪙{q.def.coins}</i>}
      {Object.entries(q.def.items ?? {}).map(([k, n]) => <i key={k}>{iconOf(k)}{n > 1 ? `×${n}` : ''}</i>)}
    </span>
  );
}

function Row({ q }: { q: Quest }) {
  const pct = Math.round((q.have / q.def.n) * 100);
  return (
    <li class={`quest ${q.claimed ? 'claimed' : q.done ? 'done' : ''}`}>
      <span class="q-ic" aria-hidden="true">{q.def.icon}</span>
      <div class="q-tx">
        <b>{q.def.title}</b>
        <small>{q.def.desc}</small>
        <span class="q-prog"><i class="bar"><i style={{ width: `${pct}%` }} /></i><em>{q.have}/{q.def.n}</em></span>
      </div>
      <div class="q-act">
        <Reward q={q} />
        {q.claimed ? <span class="q-tag">已領取 ✓</span>
          : q.done ? <button class="btn mini" onClick={() => game.claim(q.key)} aria-label={`領取「${q.def.title}」的獎勵`}>領取</button>
          : <span class="q-tag">進行中</span>}
      </div>
    </li>
  );
}

/** Where a wished-for thing can be had. */
function whereToGet(id: string) {
  const g = GOOD.get(id);
  if (g) return g.kind === 'festival' ? '節慶期間商店有賣' : `商店 ${g.price} 金幣`;
  if (ITEM.get(id)?.kind === 'dish') return '在家裡做料理';
  const act = Object.keys(LOOT).find((k) => LOOT[k].drops.some((d) => d.id === id));
  const PLACE: Record<string, string> = { bc: '海邊', fr: '森林', st: '商店街' };
  return act ? `${PLACE[act.slice(0, 2)] ?? '小島上'}找得到` : '到處找找看';
}

function Wishes() {
  const chars = game.roster.value.map((r) => ({ r, c: game.sim.life(r.id) })).filter((x) => x.c?.wish);
  if (!chars.length) return <p class="hint">現在沒有人許願。夥伴們偶爾會在日記裡說起想要的東西。</p>;
  const day = game.day();
  return (
    <ul class="quests">
      {chars.map(({ r, c }) => {
        const w = c!.wish!;
        const have = count(game.doc, w.item);
        return (
          <li key={r.id} class="quest wish">
            <span class="q-ic" aria-hidden="true">{iconOf(w.item)}</span>
            <div class="q-tx">
              <b>{r.name}想要{nameOf(w.item)}</b>
              <small>{whereToGet(w.item)}・還剩 {Math.max(0, WISH_DAYS - (day - w.since)) + 1} 天</small>
            </div>
            <div class="q-act">
              <span class="q-rew"><i>🪙{WISH_REWARD}</i></span>
              <button class="btn mini" disabled={!have} onClick={() => game.give(r.id, w.item)}>{have ? '送給牠' : '還沒有'}</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function QuestPanel() {
  void game.lifeVer.value;
  void game.coins.value;
  void game.clockView.value;
  const [showDone, setShowDone] = useState(false);
  const b = game.quests();
  const nf = nextFestival(game.clock.date());
  const ach = b.ach.filter((q) => showDone || !q.claimed).sort((x, y) => Number(y.done && !y.claimed) - Number(x.done && !x.claimed) || y.have / y.def.n - x.have / x.def.n);
  const got = b.ach.filter((q) => q.claimed).length;
  return (
    <div class="quest-board">
      {b.fest.length > 0 ? (
        <section class="fest-now">
          <h4>{nf.fest.icon} 今天是{nf.fest.name}</h4>
          <p class="hint">{nf.fest.desc}　晚上 {nf.fest.gather[0]}:00 起大家會到廣場集合。</p>
          <ul class="quests">{b.fest.map((q) => <Row key={q.key} q={q} />)}</ul>
        </section>
      ) : (
        <p class="fest-next">{nf.fest.icon} 下一個節慶：<b>{nf.fest.name}</b>，還有 {nf.days} 天</p>
      )}
      <section>
        <h4>今天的任務 <small class="hint">每天換一批</small></h4>
        <ul class="quests">{b.daily.map((q) => <Row key={q.key} q={q} />)}</ul>
      </section>
      <section>
        <h4>本週任務 <small class="hint">週一換新</small></h4>
        <ul class="quests">{b.weekly.map((q) => <Row key={q.key} q={q} />)}</ul>
      </section>
      <section>
        <h4>願望</h4>
        <Wishes />
      </section>
      <section>
        <h4>成就 <small class="hint">{got}/{b.ach.length}</small></h4>
        <ul class="quests">{ach.map((q) => <Row key={q.key} q={q} />)}</ul>
        {got > 0 && <button class="btn ghost wide" onClick={() => setShowDone(!showDone)}>{showDone ? '隱藏已領取的成就' : `顯示已領取的 ${got} 個成就`}</button>}
      </section>
    </div>
  );
}
