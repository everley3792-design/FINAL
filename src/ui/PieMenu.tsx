/**
 * Sims-style pie menu anchored above the tapped character. Items are laid out
 * on an arc, clamped inside the screen, and animate in with a small stagger.
 * Only exists in the DOM while open.
 */
import { useEffect, useState } from 'preact/hooks';
import { game } from '../game';

interface Item { k: string; label: string; icon: string; run: () => void }

const I = {
  pet: 'M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z',
  hop: 'M12 19V7M7.5 11.5 12 7l4.5 4.5M7 21h10',
  sit: 'M7 4v8h9v8M7 12v8M16 12h2',
  sleep: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  wake: 'M12 4v2M12 18v2M4 12h2M18 12h2M12 8.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z',
  wave: 'M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-2.6-3.5a1.6 1.6 0 0 1 2.4-2L8 14',
  info: 'M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 11v5M12 7.6h.01',
  free: 'M5 12h14M13 6l6 6-6 6',
};

export function PieMenu() {
  const m = game.menu.value;
  const [shown, setShown] = useState(false);
  // Ghost-click guard: the browser's compatibility click from the opening tap
  // lands at the same spot ~0–300ms later. Ignore input until armed.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    setShown(false);
    setArmed(false);
    if (!m) return;
    const id = requestAnimationFrame(() => setShown(true));
    const t = setTimeout(() => setArmed(true), 350);
    return () => { cancelAnimationFrame(id); clearTimeout(t); };
  }, [m?.id, m?.x, m?.y]);
  if (!m) return null;
  const a = game.actor(m.id);
  if (!a) return null;

  const asleep = a.body === 'sleep';
  const items: Item[] = [
    { k: 'pet', label: '摸摸', icon: I.pet, run: () => { game.command(m.id, { k: 'pet' }); a.say(a.line(asleep ? 'wake' : 'pet')); } },
    asleep
      ? { k: 'wake', label: '叫醒', icon: I.wake, run: () => { game.command(m.id, { k: 'wake' }); a.say(a.line('wake')); } }
      : { k: 'sleep', label: '睡覺', icon: I.sleep, run: () => game.command(m.id, { k: 'sleep', dur: 60 }) },
    { k: 'sit', label: '坐下', icon: I.sit, run: () => game.command(m.id, { k: 'sit', dur: 20 }) },
    { k: 'hop', label: '跳一跳', icon: I.hop, run: () => game.command(m.id, { k: 'hop' }) },
    { k: 'wave', label: '打招呼', icon: I.wave, run: () => { game.command(m.id, { k: 'wave' }); a.say(a.line('idle')); } },
    { k: 'info', label: '狀態', icon: I.info, run: () => { game.menu.value = null; game.statusOf.value = m.id; } },
    { k: 'free', label: '自由行動', icon: I.free, run: () => { game.menu.value = null; game.setControlled(null); } },
  ];

  // Full ring around the character, starting at the top, clockwise.
  // Spacing 2πR/n ≥ 80px keeps 64px items (icon + label) from overlapping.
  const W = window.innerWidth, H = window.innerHeight;
  const n = items.length;
  const R = Math.max(96, (82 * n) / (2 * Math.PI));
  const cx = Math.max(R + 34, Math.min(W - R - 34, m.x));
  const cy = Math.max(R + 80, Math.min(H - R - 120, m.y));
  const pos = items.map((_, i) => {
    const ang = -Math.PI / 2 + (i / n) * Math.PI * 2;
    return { x: cx + Math.cos(ang) * R, y: cy + Math.sin(ang) * R };
  });

  return (
    <div class={`pie ${shown ? 'in' : ''} ${armed ? 'armed' : ''}`} onPointerDown={(e) => { if (armed && e.target === e.currentTarget) game.menu.value = null; }}>
      <div class="pie-name" style={{ left: `${cx}px`, top: `${cy + R + 34}px` }}>{a.rec.name}</div>
      {items.map((it, i) => (
        <button
          key={it.k}
          class="pie-item"
          style={{ left: `${pos[i].x}px`, top: `${pos[i].y}px`, transitionDelay: `${i * 22}ms`, '--ox': `${cx - pos[i].x}px`, '--oy': `${cy - pos[i].y}px` } as any}
          onClick={() => { if (!armed) return; game.haptic(6); it.run(); }}
        >
          <span class="pie-ic"><svg viewBox="0 0 24 24"><path d={it.icon} /></svg></span>
          <span class="pie-l">{it.label}</span>
        </button>
      ))}
    </div>
  );
}
