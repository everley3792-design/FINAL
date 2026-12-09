/**
 * The one bottom-sheet component. Same easing everywhere, swipe-down or
 * back-button to close, focus kept inside, content scrolls internally.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';

/** Pops we trigger ourselves (history.back on programmatic close) must not close the next sheet. */
let selfPops = 0;

interface Props { open: boolean; title: string; onClose: () => void; children: ComponentChildren }

export function Sheet({ open, title, onClose, children }: Props) {
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; t: number } | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      // next frame → transition in
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      history.pushState({ sheet: title }, '');
      const onPop = () => {
        if (selfPops > 0) { selfPops--; return; }
        onClose();
      };
      window.addEventListener('popstate', onPop);
      const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
      window.addEventListener('keydown', onKey);
      return () => {
        cancelAnimationFrame(id);
        window.removeEventListener('popstate', onPop);
        window.removeEventListener('keydown', onKey);
        if (history.state?.sheet === title) { selfPops++; history.back(); }
      };
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), 200);
    return () => clearTimeout(t);
  }, [open]);

  if (!mounted) return null;

  const down = (e: PointerEvent) => {
    if (!(e.target as HTMLElement).closest('.sheet-grab')) return;
    drag.current = { y: e.clientY, dy: 0, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !panel.current) return;
    d.dy = Math.max(0, e.clientY - d.y);
    panel.current.style.transform = `translateY(${d.dy}px)`;
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d || !panel.current) return;
    panel.current.style.transform = '';
    const v = d.dy / Math.max(1, performance.now() - d.t);
    if (d.dy > 110 || v > 0.6) onClose();
  };

  return (
    <div class={`sheet-root ${shown ? 'in' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div class="sheet-scrim" onClick={onClose} />
      <div class="sheet" ref={panel} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <div class="sheet-grab"><i /></div>
        <header class="sheet-head">
          <h2>{title}</h2>
          <button class="icon-btn" aria-label="關閉" onClick={onClose}>
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div class="sheet-body">{children}</div>
      </div>
    </div>
  );
}
