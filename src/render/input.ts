/**
 * Gesture recogniser for the world canvas.
 *
 *  - tap on a character            → onActorTap (select + control + pie menu)
 *  - up/down strokes on a character → onPet (continuous, per move)
 *  - long-press on a character      → onActorTap as well
 *  - drag anywhere else             → camera pan
 *  - two fingers                    → pinch zoom (+ pan)
 *  - tap on the ground              → onGroundTap
 *  - long-press on the ground       → onGroundLong (furniture)
 *
 * A stroke becomes "pet" when vertical travel dominates and reverses at least
 * once, or exceeds 36px while mostly vertical; horizontal drags starting on a
 * character fall back to panning, so characters never block the camera.
 */
export interface InputHooks {
  pickActor(sx: number, sy: number): string | null;
  onActorTap(id: string, sx: number, sy: number): void;
  onPet(id: string, dy: number): void;
  onPetEnd(id: string): void;
  onGroundTap(sx: number, sy: number): void;
  /** long-press on the ground (not on a character): furniture menu */
  onGroundLong?(sx: number, sy: number): boolean;
  pan(dx: number, dy: number): void;
  zoom(factor: number, cx: number, cy: number): void;
  onAnyPointer(): void;
}

interface P { id: number; x: number; y: number; x0: number; y0: number; t0: number }

export function attachInput(el: HTMLElement, h: InputHooks) {
  const pts = new Map<number, P>();
  let mode: 'none' | 'actor' | 'pet' | 'pan' | 'pinch' | 'held' = 'none';
  let actor: string | null = null;
  let travelY = 0, travelX = 0, lastDir = 0, reversals = 0;
  let pinchD = 0;
  let longT: ReturnType<typeof setTimeout> | undefined;

  const reset = () => { mode = 'none'; actor = null; travelX = travelY = 0; lastDir = 0; reversals = 0; clearTimeout(longT); };

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    h.onAnyPointer();
    pts.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
    if (pts.size === 2) {
      if (mode === 'pet' && actor) h.onPetEnd(actor);
      clearTimeout(longT);
      mode = 'pinch';
      const [a, b] = [...pts.values()];
      pinchD = Math.hypot(a.x - b.x, a.y - b.y);
      return;
    }
    if (pts.size > 2) return;
    actor = h.pickActor(e.clientX, e.clientY);
    mode = actor ? 'actor' : 'none';
    if (!actor && h.onGroundLong) {
      const x = e.clientX, y = e.clientY;
      longT = setTimeout(() => { if (mode === 'none' && pts.size === 1 && h.onGroundLong!(x, y)) mode = 'held'; }, 520);
    }
    if (actor) {
      const id = actor;
      longT = setTimeout(() => {
        if (mode === 'actor' && actor === id) { h.onActorTap(id, e.clientX, e.clientY); mode = 'none'; }
      }, 480);
    }
  });

  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId);
    if (!p) return;
    h.onAnyPointer();
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;

    if (mode === 'pinch' && pts.size >= 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchD > 0) h.zoom(d / pinchD, (a.x + b.x) / 2, (a.y + b.y) / 2);
      pinchD = d;
      h.pan(dx / 2, dy / 2);
      return;
    }
    const totX = Math.abs(p.x - p.x0), totY = Math.abs(p.y - p.y0);

    if (mode === 'actor') {
      travelY += Math.abs(dy);
      travelX += Math.abs(dx);
      const dir = Math.sign(dy);
      if (dir && lastDir && dir !== lastDir && Math.abs(dy) > 1) reversals++;
      if (dir) lastDir = dir;
      if (totX + totY > 10) clearTimeout(longT); // a moving finger is never a long-press
      if (totX > 14 && travelX > travelY * 1.3) { clearTimeout(longT); mode = 'pan'; }
      else if ((travelY > 36 && travelY > travelX * 1.5) || (reversals >= 1 && travelY > 18)) { clearTimeout(longT); mode = 'pet'; }
      else return;
    }
    if (mode === 'pet' && actor) { h.onPet(actor, dy); return; }
    if (mode === 'none' && totX + totY > 8) { clearTimeout(longT); mode = 'pan'; }
    if (mode === 'pan') h.pan(dx, dy);
  });

  const up = (e: PointerEvent) => {
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!p) return;
    if (mode === 'pinch') { if (pts.size === 0) reset(); return; }
    const short = performance.now() - p.t0 < 350 && Math.hypot(p.x - p.x0, p.y - p.y0) < 10;
    if (mode === 'actor' && actor && short) h.onActorTap(actor, p.x, p.y);
    else if (mode === 'none' && short && e.type === 'pointerup') h.onGroundTap(p.x, p.y);
    if (mode === 'pet' && actor) h.onPetEnd(actor);
    reset();
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('wheel', (e) => { e.preventDefault(); h.zoom(e.deltaY < 0 ? 1.1 : 0.9, e.clientX, e.clientY); }, { passive: false });
}
