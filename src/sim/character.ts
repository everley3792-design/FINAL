/**
 * Character record (v4). Appearance uses the v3 "look" vocabulary so every
 * legacy character and the in-game creator stay compatible.
 */
export interface Look {
  body: string;
  accent: string;
  head: 'pebble' | 'puff' | 'tall' | 'wide';
  ears: 'upright' | 'soft' | 'wide' | 'tuft';
  eye: 'bean' | 'round' | 'sleepy' | 'spark' | 'droop' | 'smile';
  brow: 'none' | 'flat' | 'soft' | 'arched' | 'sad';
  cheekStyle: 'blush' | 'stripes' | 'heart' | 'spark' | 'paw' | 'none';
  mouth: 'w' | 'smile' | 'tiny' | 'caret' | 'open';
  pattern: 'none' | 'cap' | 'mask' | 'patch' | 'tabby' | 'calico' | 'socks';
  tail: 'curl' | 'straight' | 'fluffy';
  tailSide: 'left' | 'right';
  acc: string;
  cheeks: number; // 0..100
  eyeSize: number; // 70..140
  eyeSpace: number; // 75..125
  earSize: number; // 78..128
  headSize: number; // 85..115
  eyeY: number;
  mouthY: number;
}

export interface Persona {
  bio: string;
  species: string;
  likes: string[];
  dislikes: string[];
  /** v3 personality sliders 0..100 (expanded to 20 dimensions in P3). */
  sliders: Record<string, number>;
  traits: string[];
  /** Everything else from v3 Persona.norm kept verbatim. */
  extra: Record<string, unknown>;
}

export interface CharacterRecord {
  id: string;
  name: string;
  sub: string;
  kind: 'demo' | 'custom';
  look: Look;
  /** Imported 2D art (asset-store id) — rendered with the sprite rig. */
  art?: { asset: string; w: number; h: number };
  scale: number;
  persona: Persona;
  lines: Record<string, string[]>;
  onIsland: boolean;
  /** Last known island position, restored on load. */
  pos?: { x: number; y: number };
  /** where the character was last: on the island or inside the house */
  place?: import('../world/locations').Place;
  createdAt: number;
}

const LOOK_BASE: Look = {
  body: '#F4E8D7', accent: '#C9A9A1', head: 'wide', ears: 'upright', eye: 'droop', brow: 'none',
  cheekStyle: 'blush', mouth: 'caret', pattern: 'none', tail: 'curl', tailSide: 'right', acc: 'none',
  cheeks: 35, eyeSize: 100, eyeSpace: 100, earSize: 100, headSize: 100, eyeY: 2, mouthY: 0,
};
const OPTS: Partial<Record<keyof Look, string[]>> = {
  head: ['pebble', 'puff', 'tall', 'wide'],
  ears: ['upright', 'soft', 'wide', 'tuft'],
  eye: ['bean', 'round', 'sleepy', 'spark', 'droop', 'smile'],
  brow: ['none', 'flat', 'soft', 'arched', 'sad'],
  cheekStyle: ['blush', 'stripes', 'heart', 'spark', 'paw', 'none'],
  mouth: ['w', 'smile', 'tiny', 'caret', 'open'],
  pattern: ['none', 'cap', 'mask', 'patch', 'tabby', 'calico', 'socks'],
  tail: ['curl', 'straight', 'fluffy'],
  tailSide: ['left', 'right'],
};
const RANGES: Partial<Record<keyof Look, [number, number]>> = {
  cheeks: [0, 100], eyeSize: [70, 140], eyeSpace: [75, 125], earSize: [78, 128], headSize: [85, 115], eyeY: [-6, 10], mouthY: [-5, 9],
};
const ALIAS: Record<string, Record<string, string>> = {
  ears: { pointy: 'upright', round: 'soft', long: 'wide' },
  acc: { sprout: 'leaf', star: 'crescent', scarf: 'bandana' },
};

export function normLook(l: any): Look {
  l = l && typeof l === 'object' ? l : {};
  const o: any = { ...LOOK_BASE };
  for (const [k, opts] of Object.entries(OPTS)) {
    const v = ALIAS[k]?.[l[k]] ?? l[k];
    if (opts!.includes(v)) o[k] = v;
  }
  if (typeof l.acc === 'string') o.acc = ALIAS.acc[l.acc] ?? l.acc.slice(0, 24);
  for (const k of ['body', 'accent']) if (typeof l[k] === 'string' && /^#[0-9a-f]{6}$/i.test(l[k])) o[k] = l[k];
  for (const [k, [mn, mx]] of Object.entries(RANGES)) {
    const v = Number(l[k]);
    if (l[k] !== null && l[k] !== '' && Number.isFinite(v)) o[k] = Math.max(mn!, Math.min(mx!, Math.round(v)));
  }
  return o;
}

export function normPersona(d: any): Persona {
  d = d && typeof d === 'object' ? d : {};
  const arr = (v: any) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 24) : []);
  const { bio, species, likes, dislikes, pers, ...extra } = d;
  const sl: Record<string, number> = {};
  for (const [k, v] of Object.entries(pers?.sl ?? {})) if (Number.isFinite(+(v as number))) sl[k] = Math.max(0, Math.min(100, +(v as number)));
  return {
    bio: typeof bio === 'string' ? bio.slice(0, 400) : '',
    species: typeof species === 'string' ? species.slice(0, 16) : '',
    likes: arr(likes),
    dislikes: arr(dislikes),
    sliders: sl,
    traits: arr(pers?.traits),
    extra: { ...extra, persCustom: pers?.custom ?? [] },
  };
}

// ------------------------------------------------------------ the three demo cats

const DEMOS: Omit<CharacterRecord, 'onIsland' | 'createdAt' | 'scale' | 'kind'>[] = [
  {
    id: 'mochi', name: 'Starlet 星夢', sub: '閃亮亮的奶油星夢貓',
    look: normLook({ body: '#F6E9E9', accent: '#B8A5DC', ears: 'upright', head: 'wide', eye: 'droop', cheekStyle: 'blush', mouth: 'caret', acc: 'starlet', tail: 'fluffy', tailSide: 'left', cheeks: 34, eyeSize: 108, earSize: 106, headSize: 103, eyeY: 0 }),
    persona: normPersona({ species: '貓咪', bio: '星夢貓。總是把心事藏進閃亮的星星裡，有點小傲嬌，卻很喜歡被陪伴。', likes: ['星光', '蝴蝶結', '甜點'], dislikes: ['突然的巨響'], pers: { sl: { lively: 59, social: 57, expr: 64, pace: 47, indep: 48, friendly: 69 }, traits: ['dreamer'] } }),
    lines: { idle: ['今天星星也在閃閃發光耶。', '唔……想蒐集漂亮的夢。', '陪我一起看星星嘛！'], pet: ['嘿嘿，星光都變得暖暖的。', '再摸一下下好不好？'], wake: ['嗯？我剛剛夢到流星！'] },
  },
  {
    id: 'yuzu', name: 'Leafy 葉風', sub: '總是帶著小花的森林貓',
    look: normLook({ body: '#F4E6D6', accent: '#A6B88E', ears: 'upright', head: 'wide', eye: 'smile', cheekStyle: 'blush', mouth: 'caret', acc: 'leafy', tail: 'fluffy', tailSide: 'right', cheeks: 54, eyeSize: 111, earSize: 99, headSize: 103, eyeY: 0 }),
    persona: normPersona({ species: '貓咪', bio: '葉風貓。愛護花草的安靜小夥伴，散步時總會發現新奇的小東西。', likes: ['植物', '小花', '散步'], dislikes: ['髒亂'], pers: { sl: { lively: 45, social: 53, expr: 52, pace: 37, indep: 49, friendly: 90 }, traits: ['gentle', 'curious'] } }),
    lines: { idle: ['葉子在跟我說悄悄話。', '聽……今天的風很輕。', '想出去找一朵小花嗎？'], pet: ['呼嚕嚕……好像春天喔。', '小花也喜歡你！'], wake: ['咦？森林已經醒來了嗎？'] },
  },
  {
    id: 'sora', name: 'Snoozy 暖眠', sub: '喜歡窩著打盹的藍紫貓',
    look: normLook({ body: '#BDC8E6', accent: '#C6AFCF', ears: 'upright', head: 'wide', eye: 'sleepy', cheekStyle: 'none', mouth: 'caret', acc: 'snoozy', tail: 'fluffy', tailSide: 'right', cheeks: 22, eyeSize: 103, earSize: 105, headSize: 103, eyeY: 0 }),
    persona: normPersona({ species: '貓咪', bio: '暖眠貓。喜歡軟軟的毛毯與涼涼的雲影，總想把快樂的夢分給你。', likes: ['打盹', '毛毯', '雨聲'], dislikes: ['被吵醒'], pers: { sl: { lively: 24, social: 40, expr: 40, pace: 30, indep: 53, friendly: 75 }, traits: ['sleepy', 'dreamer'] } }),
    lines: { idle: ['嗯……再窩五分鐘就好。', '這裡好暖和喔……', '你有沒有聽見雲朵在打呼？'], pet: ['唔……暖暖的，好安心。', '就這樣摸著我吧……'], wake: ['啊……再睡一下下……'] },
  },
];

export function demoCharacters(now = Date.now()): CharacterRecord[] {
  return DEMOS.map((d) => ({ ...structuredClone(d), kind: 'demo', scale: 1, onIsland: true, createdAt: now }));
}

/**
 * Build the v4 roster from a legacy snapshot: demo cats with the player's
 * overrides (name, look, persona) plus every custom character.
 */
export function charactersFromLegacy(ls: Record<string, any>, idb: Record<string, any[]>, now = Date.now()): CharacterRecord[] {
  const cfg = ls['ocs.v1'] ?? {};
  const ov: Record<string, any> = cfg.overrides ?? {};
  const out = demoCharacters(now).map((c) => {
    const o = ov[c.id];
    if (!o) return c;
    return {
      ...c,
      name: typeof o.name === 'string' && o.name ? o.name.slice(0, 16) : c.name,
      look: normLook({ ...c.look, ...o.look, body: o.look?.body || o.body || c.look.body }),
      persona: o.data ? normPersona({ ...o.data, species: '貓咪' }) : c.persona,
      scale: Number.isFinite(o.scale) ? o.scale : 1,
    };
  });
  const recs = (idb['oc-shimeji/chars'] ?? []).slice().sort((a, b) => (a.created || 0) - (b.created || 0));
  for (const r of recs) {
    if (!r || typeof r.id !== 'string') continue;
    out.push({
      id: r.id,
      name: String(r.name || '新夥伴').slice(0, 16),
      sub: '',
      kind: 'custom',
      look: normLook(r.look),
      art: r.blob && r.blob.$asset ? { asset: r.blob.$asset, w: r.w || 1, h: r.h || 1 } : undefined,
      scale: Number.isFinite(r.scale) ? r.scale : 1,
      persona: normPersona(r.data),
      lines: (r.data?.lines as Record<string, string[]>) ?? {},
      onIsland: true,
      createdAt: r.created || now,
    });
  }
  // v3 "order" = roster order chosen by the player
  if (Array.isArray(cfg.order) && cfg.order.length) {
    const rank = new Map<string, number>(cfg.order.map((id: string, i: number) => [id, i]));
    out.sort((a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999));
  }
  return out;
}
