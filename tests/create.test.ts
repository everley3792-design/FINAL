import { describe, expect, it } from 'vitest';
import { QUIZ, linesFor, newDraft, profileFromQuiz, recordFromDraft, SPEECH } from '../src/sim/create';
import { HOUSE, HOUSES, themed } from '../src/world/houses';
import { houseGeometry, DEFAULT_HOME } from '../src/render/scene';
import { walkable } from '../src/world/space';

describe('character creation', () => {
  it('quiz: every answer is valid and sliders stay in range', () => {
    expect(QUIZ.length).toBe(6);
    for (const q of QUIZ) expect(q.a.length).toBe(4);
    for (let i = 0; i < 4; i++) {
      const p = profileFromQuiz(QUIZ.map(() => i));
      for (const v of Object.values(p.sliders)) { expect(v).toBeGreaterThanOrEqual(5); expect(v).toBeLessThanOrEqual(95); }
    }
  });
  it('quiz: answers move the right sliders and pick traits/quirks', () => {
    const p = profileFromQuiz([0, 0]);
    expect(p.sliders.lively).toBeGreaterThan(50);
    expect(p.sliders.social).toBeGreaterThan(50);
    expect(p.traits).toContain('earlybird');
    expect(p.quirks.greet).toBe('hop');
    const shy = profileFromQuiz([1, 1]);
    expect(shy.sliders.social).toBeLessThan(50);
    expect(shy.traits).toContain('shy');
  });
  it('lines: fill 稱謂 and name for every style', () => {
    for (const [style] of SPEECH) {
      const l = linesFor(style, '主人', '小咪');
      expect(Object.keys(l)).toEqual(expect.arrayContaining(['hello', 'idle', 'pet', 'wake']));
      const all = Object.values(l).flat().join('');
      expect(all).not.toMatch(/\{you\}|\{name\}/);
    }
    expect(linesFor('sweet', '  ', 'x').hello.join('')).not.toContain('{you}');
  });
  it('record: clamps input, keeps only locked traits that are chosen', () => {
    const d = { ...newDraft(), name: '  一個名字非常非常非常非常長的貓咪啊  ', traits: ['shy', 'sunny'], locked: ['shy', 'chatty'], callMe: '阿姐', speech: 'cool' as const };
    const r = recordFromDraft(d, 1000, () => 0.5);
    expect(r.id.startsWith('oc_')).toBe(true);
    expect(r.name.length).toBeLessThanOrEqual(16);
    expect(r.kind).toBe('custom');
    const x = r.persona.extra as Record<string, unknown>;
    expect(x.locked).toEqual(['shy']);
    expect(x.callMe).toBe('阿姐');
    expect(r.lines?.hello?.length).toBeGreaterThan(0);
    expect(recordFromDraft(newDraft()).name).toBe('小夥伴');
  });
});

describe('houses', () => {
  it('four houses with plans, sizes and themes', () => {
    expect(HOUSES.map((h) => h.kind)).toEqual(['cottage', 'seaside', 'dome', 'terrace']);
    for (const h of HOUSES) { expect(h.plan.length).toBeGreaterThan(1); expect(h.ping).toBeGreaterThan(0); }
  });
  it('themed() recolours without chained re-mapping', () => {
    const cot = HOUSE.get('cottage')!.theme, sea = HOUSE.get('seaside')!.theme;
    const src = `<rect fill="${cot.wall[0]}"/><rect fill="${cot.floor[0]}"/>`;
    const out = themed(src, sea);
    expect(out).toContain(sea.wall[0]);
    expect(out).toContain(sea.floor[0]);
    expect(themed(src, cot)).toBe(src); // identity theme is a no-op
  });
  it('geometry: the default home door is walkable and in front of the footprint', () => {
    const g = houseGeometry(DEFAULT_HOME);
    expect(walkable(g.door.x, g.door.y, 'out')).toBe(true);
    expect(g.door.y).toBeGreaterThan(g.foot.y);
    const moved = houseGeometry({ ...DEFAULT_HOME, x: DEFAULT_HOME.x + 100 });
    expect(moved.door.x - g.door.x).toBeCloseTo(100);
  });
});

describe('room layouts', () => {
  it('every indoor spot is walkable and reachable from the door, in every house', async () => {
    const { ROOMS } = await import('../src/world/rooms');
    const { OBSTACLES } = await import('../src/world/space');
    // the actor's movement: head for the target, slide along whatever blocks one axis
    const slideTo = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      let { x, y } = a;
      for (let i = 0; i < 600; i++) {
        const d = Math.hypot(b.x - x, b.y - y);
        if (d < 12) return true;
        const nx = x + ((b.x - x) / d) * 6, ny = y + ((b.y - y) / d) * 6;
        if (walkable(nx, ny, 'home')) { x = nx; y = ny; } else if (walkable(nx, y, 'home')) x = nx; else if (walkable(x, ny, 'home')) y = ny; else return false;
      }
      return false;
    };
    for (const [kind, room] of Object.entries(ROOMS)) {
      const keep = OBSTACLES.splice(0, OBSTACLES.length);
      OBSTACLES.push(...room.obstacles.map((o) => ({ ...o, place: 'home' as const })));
      const door = room.spots.idoor![0];
      for (const [id, uses] of Object.entries(room.spots)) {
        for (const p of uses!) {
          expect(walkable(p.x, p.y, 'home'), `${kind}.${id} walkable`).toBe(true);
          expect(slideTo(door, p), `${kind}.${id} ${p.x},${p.y} reachable`).toBe(true);
        }
      }
      expect(room.spots.bed!.length).toBeGreaterThanOrEqual(4);
      OBSTACLES.splice(0, OBSTACLES.length, ...keep);
    }
  });
});
