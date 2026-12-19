'use strict';

// ---------------------------------------------------------------------------
// Capes (game/ACCOUNT_PLAN.md「披风设计」): all original designs, none of Mojang's or Bilibili's. Four static ones
// (三连) drawn pixel by pixel, three animated ones (following the UP) worked out frame by frame. Each is a texture in
// vanilla's cape layout (64 x 32: the cape 10 x 16 x 1 at 0,0; the elytra 10 x 20 x 2 at 22,0), so a player wearing
// an elytra wears the design's wings, as in vanilla - each design has its own (outline and picture, WINGS), they are
// not the cape stretched. Animated capes are 16 frames made once; the current
// one is copied into the cape's texture only when it changes (8 a second), nothing is made per frame.
// The cape hangs from the top of the back and swings like vanilla's (CapeLayer): it trails a lagging point that
// follows the player, swings more when moving forward or falling, sways while walking, and moves out over a
// chestplate. Not drawn in first person.
// ---------------------------------------------------------------------------
const Capes = (() => {
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  // ---- the static designs: 10 x 16 pixels, the outside of the cape ----
  const ART = {
    potato: {
      pal: {
        c: '#FFF1D6',
        o: '#F4A340',
        d: '#D07A28',
        p: '#F5A5B8',
        k: '#2A1A10',
        w: '#FFF8EC'
      },
      rows: ['cccccccccc', 'copoccopoc', 'coooccoooc', 'oooooooooo', 'oodoooodoo', 'oooooooooo', 'ookkoookko', 'ookkoookko', 'oooooooooo', 'oowwwwwwoo', 'oowwkkwwoo', 'oowwppwwoo', 'odowwwwodo', 'oooooooooo', 'cooooooooc', 'cccccccccc']
    },
    sakura: {
      pal: {
        s: '#F9D3E2',
        S: '#F3B4CC',
        w: '#FFFFFF',
        p: '#E86A9A',
        b: '#6A4434',
        k: '#4A2E24'
      },
      rows: ['ssSsssSsss', 'sspwpsssSs', 'spwpbbsSss', 'ssbbkspwps', 'sbksspwwps', 'bkSsssppss', 'kssSpssSss', 'ssspwpssSs', 'sSsspssbbs', 'sssSssbkSs', 'spssSbkspw', 'pwpsbkssSp', 'spsbkSsssS', 'ssbkssSpss', 'sbkssspwps', 'bkSsssspss']
    },
    starry: {
      pal: {
        n: '#0B1636',
        N: '#16245A',
        w: '#FFFFFF',
        y: '#FFE58A',
        m: '#F5F1C8',
        b: '#2B3A7A',
        c: '#5468B8'
      },
      rows: ['nNnnnwnnNn', 'nnnNnnnnnn', 'nwnnnnmmnn', 'nnnnnmmnnn', 'nnNnnmmnnN', 'nnnnnnmmny', 'Nnnynnnnnn', 'nnnnnNnnnn', 'nnwnnnnnwn', 'nnnnnnnNnn', 'nNnnnynnnn', 'nnnnnnnnnn', 'nnnNnnnnwn', 'nwnnnnNnnn', 'cnncnncnnc', 'bbbbbbbbbb']
    },
    ocean: {
      pal: {
        l: '#8FDBF5',
        w: '#EEF9FF',
        m: '#2C7CC4',
        d: '#114780',
        D: '#0B3462',
        s: '#F2D79B'
      },
      rows: ['llllllllll', 'lwwllllwwl', 'wmmwllwmmw', 'mmmmwwmmmm', 'mmmmmmmmmm', 'mwwmmmmwwm', 'wddwmmwddw', 'dddddddddd', 'dwwddddwwd', 'wDDwddwDDw', 'DDDDDDDDDD', 'DDsDDDDDsD', 'DDDDDDDDDD', 'DDDDsDDDDD', 'ssDDDDDsss', 'ssssssssss']
    },
    // the sign-in event's (day 2, COMMUNITY_PLAN.md): a penguin on a pale blue winter sky, light snow, on a snowbank
    penguin: {
      pal: {
        b: '#BFE6FF',
        w: '#FFFFFF',
        k: '#1E1E26',
        e: '#FFFFFF',
        o: '#F29A2E',
        W: '#F7F7F2',
        g: '#F4FAFF',
        G: '#D6ECFA'
      },
      rows: ['bwbbbbbwbb', 'bbbkkkkbbb', 'wbkkkkkkbb', 'bbkekkekbw', 'bbkkookkbb', 'bbkkWWkkbb', 'bkkWWWWkkb', 'bkkWWWWkkb', 'wkkWWWWkkb', 'bbkWWWWkbb', 'bbkWWWWkbw', 'bbkkWWkkbb', 'bwbkkkkbbb', 'bboobboobb', 'gggggggggg', 'gGgggGgggG']
    }
  };
  // (the same penguin as a sprite for the animated one: '.' is the sky behind it; its feet are drawn on their own)
  const PENGUIN = ['...kkkk...', '..kkkkkk..', '..kekkek..', '..kkookk..', '..kkWWkk..', '.kkWWWWkk.', '.kkWWWWkk.', '.kkWWWWkk.', '..kWWWWk..', '..kWWWWk..', '..kkWWkk..', '...kkkk...'];
  // the golden apple (8 x 9): stem and leaf, a dent at the top, lit from the top left
  const GOLDAPPLE = ['....b...', '...bgG..', '.yy.byy.', 'yWYyyyyy', 'yYYyyyyo', 'yYyyyyyo', 'yyyyyyoo', '.yyyyoo.', '..yo.oo.'];
  // ---- the animated designs: colour at (u, v) of the cape (0-1 across, 0-1 down) at time t (0-1, one loop) ----
  const TAU = Math.PI * 2;
  const mix = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  const STAR = (u, v, seed) => {
    const h = Math.sin(Math.floor(u * 10) * 12.9898 + Math.floor(v * 16) * 78.233 + seed) * 43758.5453;
    return h - Math.floor(h);
  };
  const ANIM = {
    // a summer sunset by the sea: the sun low in an orange sky, its light glittering on the water, waves running up the sand
    sunset(u, v, t) {
      const x = Math.min(9, Math.floor(u * 10)),
        y = Math.min(15, Math.floor(v * 16));
      const rnd = s => {
        const h = Math.sin(x * 12.9898 + y * 78.233 + s) * 43758.5453;
        return h - Math.floor(h);
      };
      if (y < 8) {
        let c = mix(hex('#FF7A59'), hex('#FFD27A'), y / 7);
        const r = Math.hypot(x - 4.5, (y - 6.2) * 1.1);
        if (r < 2.4) c = hex(r < 1.4 ? '#FFF6C8' : '#FFE27A');
        if (y < 3 && rnd(2) > 0.86) c = mix(c, hex('#FFB8A0'), 0.6); // a few pink clouds
        return c;
      }
      if (y < 13) {
        // the sun's path on the water: glints that change every frame
        let c = y === 8 ? hex('#4AA3E0') : hex(y < 11 ? '#2B7FD1' : '#1F64B0');
        if (Math.abs(x - 4.5) < 1.6 - (y - 8) * 0.15 && rnd(Math.floor(t * 16)) > 0.4) c = hex(y === 8 ? '#FFF2B0' : '#FFD27A');
        return c;
      }
      const foam = 13 + Math.round(0.9 * Math.sin(t * TAU + x * 0.4));
      if (y === foam) return hex('#F5FBFF');
      if (y < foam) return hex('#5BB7E8');
      return hex(y === 15 ? '#E8C77E' : '#F2D79B');
    },
    lava(u, v, t) {
      const flow = Math.sin(u * 7 + Math.sin(v * 5 + t * TAU) * 1.5) * Math.cos(v * 6 - t * TAU * 2) + 0.6 * Math.sin((u + v) * 9 + t * TAU);
      let c = flow > 0.9 ? hex('#FFE27A') : flow > 0.35 ? hex('#FF9A2A') : flow > -0.3 ? hex('#E0461A') : flow > -0.9 ? hex('#7A1A0A') : hex('#2E0A04');
      return c;
    },
    nebula(u, v, t) {
      const a = Math.sin(u * 4 + t * TAU) + Math.sin(v * 5 - t * TAU) + Math.sin((u - v) * 6 + 1.3) * 0.7 + Math.sin(u * 9 + v * 3 + t * TAU * 2) * 0.4;
      const f = (a + 3) / 6;
      let c = f < 0.4 ? mix(hex('#0A0420'), hex('#2A1060'), f / 0.4) : f < 0.7 ? mix(hex('#2A1060'), hex('#7A3AB8'), (f - 0.4) / 0.3) : mix(hex('#7A3AB8'), hex('#F08AD8'), Math.min(1, (f - 0.7) / 0.3));
      const s = STAR(u, v, 7);
      if (s > 0.9) c = mix(c, [255, 255, 255], Math.max(0, Math.sin(t * TAU * 3 + s * 60)));
      return c;
    }
  };
  // the administrators' crown (选项 → 账号 → 管理员), in eight colourings they pick from: a diamond weave, a border
  // with a light running round it, a crown set with two jewels that glint, a star below that breathes, sparks, and a
  // sheen sweeping across now and then. A colouring: background top / bottom, weave, border and its light, crown
  // light / mid / dark, the two jewels, the star's light, the sparks
  const CROWN = ['#.##.#', '######', '#R##B#', '######'];
  const STARP = ['.##.', '####', '.##.'];
  const GOLDS = {
    rim: '#E8B830',
    rimL: '#FFF6C0',
    crL: '#FFE27A',
    cr: '#F2C94C',
    crD: '#C8961E',
    star: '#FFF0A0'
  };
  const SILVER = {
    rim: '#B8C0CC',
    rimL: '#FFFFFF',
    crL: '#F2F5FA',
    cr: '#C8D0DC',
    crD: '#8A94A4',
    star: '#FFFFFF'
  };
  const CROWNS = {
    admin: ['紫金', {
      ...GOLDS,
      bg1: '#2A0A4A',
      bg2: '#4A1478',
      weave: '#7A3AB8',
      j1: '#E0303A',
      j2: '#3A6AE0',
      spark: '#FFF0C8'
    }],
    admblack: ['黑金', {
      ...GOLDS,
      bg1: '#0C0C10',
      bg2: '#1E1E26',
      weave: '#3C3A30',
      j1: '#E0303A',
      j2: '#2FC4A0',
      spark: '#FFE08A'
    }],
    admred: ['酒红金', {
      ...GOLDS,
      bg1: '#3A0610',
      bg2: '#6E1020',
      weave: '#A8303E',
      j1: '#2FB0E0',
      j2: '#3AD07A',
      spark: '#FFE6C0'
    }],
    admblue: ['宝蓝金', {
      ...GOLDS,
      bg1: '#08163E',
      bg2: '#123072',
      weave: '#2E5AB8',
      j1: '#E0303A',
      j2: '#3AD07A',
      spark: '#DDEBFF'
    }],
    admgreen: ['翡翠金', {
      ...GOLDS,
      bg1: '#052A1A',
      bg2: '#0C5434',
      weave: '#1F8A55',
      j1: '#E0303A',
      j2: '#3A6AE0',
      spark: '#E6FFE0'
    }],
    admivory: ['象牙白金', {
      ...GOLDS,
      rim: '#C8961E',
      bg1: '#F4F0E6',
      bg2: '#DCD2BE',
      weave: '#FFFFFF',
      j1: '#D0283A',
      j2: '#2A5AD0',
      spark: '#FFFFFF',
      star: '#FFE27A'
    }],
    admsilver: ['黑银', {
      ...SILVER,
      bg1: '#0C0C10',
      bg2: '#1C1E26',
      weave: '#3A3E4A',
      j1: '#E0303A',
      j2: '#3A8AE0',
      spark: '#E6F0FF'
    }],
    admnavy: ['午夜蓝银', {
      ...SILVER,
      star: '#EAF2FF',
      bg1: '#060A1E',
      bg2: '#101C44',
      weave: '#26386E',
      j1: '#8A3AE0',
      j2: '#3AD0E0',
      spark: '#CFE0FF'
    }]
  };
  const crownCape = P => (u, v, t) => {
    const x = Math.min(9, Math.floor(u * 10)),
      y = Math.min(15, Math.floor(v * 16));
    const RIM = hex(P.rim),
      LIGHT = hex(P.rimL);
    if (x === 0 || x === 9 || y === 0 || y === 15) {
      // (48 pixels round the edge; the light goes round once a loop)
      const k = y === 0 ? x : x === 9 ? 9 + y : y === 15 ? 24 + (9 - x) : 33 + (15 - y);
      const d = Math.abs(((k - t * 48) % 48 + 48) % 48),
        near = Math.min(d, 48 - d);
      return near < 1.5 ? LIGHT : near < 3.5 ? mix(RIM, LIGHT, 0.45) : RIM;
    }
    const sheen = c => {
      const s = (x + y * 0.6) / 15,
        p = t * 1.6 % 1.6 - 0.2;
      return Math.abs(s - p) < 0.07 ? mix(c, [255, 255, 255], 0.3) : c;
    };
    const cr = y >= 2 && y <= 5 && x >= 2 && x <= 7 ? CROWN[y - 2][x - 2] : '.';
    if (cr === 'R' || cr === 'B') return mix(hex(cr === 'R' ? P.j1 : P.j2), [255, 255, 255], Math.max(0, Math.sin(t * TAU * 2 + (cr === 'R' ? 0 : 2))) * 0.5);
    if (cr === '#') return sheen(hex(y === 2 ? P.crL : y === 5 ? P.crD : P.cr));
    const st = y >= 9 && y <= 11 && x >= 3 && x <= 6 ? STARP[y - 9][x - 3] : '.';
    if (st === '#') return mix(hex(P.crD), hex(P.star), 0.5 + 0.5 * Math.sin(t * TAU));
    let c = mix(hex(P.bg1), hex(P.bg2), y / 15);
    if ((x + y) % 4 === 0 && ((x - y) % 4 + 4) % 4 === 0) c = mix(c, hex(P.weave), 0.55);
    const sp = STAR(u, v, 11);
    if (sp > 0.92) c = mix(c, hex(P.spark), Math.max(0, Math.sin(t * TAU * 3 + sp * 60)) * 0.9);
    return sheen(c);
  };
  for (const id in CROWNS) ANIM[id] = crownCape(CROWNS[id][1]);
  // more of the administrators' designs (ids start with adm: the room service lets only administrators wear them)
  const px = (u, v) => [Math.min(9, Math.floor(u * 10)), Math.min(15, Math.floor(v * 16))];
  const rndc = (x, y, s) => {
    const h = Math.sin(x * 12.9898 + y * 78.233 + s) * 43758.5453;
    return h - Math.floor(h);
  };
  // the Ender dragon's: black and violet, ender particles rising, a pair of eyes that glow and blink, a violet edge
  ANIM.admender = (u, v, t) => {
    const [x, y] = px(u, v);
    if (x === 0 || x === 9 || y === 0 || y === 15) return mix(hex('#3A0F55'), hex('#B040E0'), 0.5 + 0.5 * Math.sin(t * TAU + (x + y) * 0.5));
    if (y === 3 && (x === 3 || x === 6)) {
      const blink = (t * 16 | 0) % 16 === 9;
      return blink ? hex('#1A0826') : mix(hex('#CC33FF'), hex('#FFD0FF'), 0.5 + 0.5 * Math.sin(t * TAU * 2));
    }
    let c = mix(hex('#0B0410'), hex('#1E0A30'), y / 15);
    for (let k = 0; k < 2; k++) {
      // two particles a column, rising and wrapping
      const py = ((rndc(x, k, 3) * 16 - t * 16 * (1 + k)) % 16 + 16) % 16;
      if (Math.abs(py - y) < 0.6) c = hex(k ? '#FF66FF' : '#CC33FF');else if (Math.abs(py - y) < 1.4) c = mix(c, hex('#7A1AA0'), 0.6);
    }
    return c;
  };
  // the aurora: a night sky, two ribbons of light waving (green to cyan, violet below), stars, snowy mountains
  ANIM.admaurora = (u, v, t) => {
    const [x, y] = px(u, v);
    const MT = [12, 11, 10, 11, 12, 11, 10, 9, 10, 11];
    if (y >= MT[x]) return hex(y === MT[x] ? '#F2F8FF' : y < 14 ? '#9DB4D0' : '#6E86A8');
    let c = mix(hex('#03101C'), hex('#0B2540'), y / 12);
    const y1 = 3.5 + 1.6 * Math.sin(x * 0.7 + t * TAU),
      y2 = 7 + 1.2 * Math.sin(x * 0.55 - t * TAU + 1);
    const d1 = Math.abs(y - y1),
      d2 = Math.abs(y - y2);
    if (d1 < 1.6) c = mix(c, mix(hex('#3BFF9A'), hex('#4AE0FF'), x / 9), 1 - d1 / 1.6);
    if (d2 < 1.2) c = mix(c, hex('#9A5BFF'), (1 - d2 / 1.2) * 0.8);
    const s = rndc(x, y, 9);
    if (s > 0.93 && d1 > 1.6) c = mix(c, [255, 255, 255], Math.max(0, Math.sin(t * TAU * 2 + s * 40)));
    return c;
  };
  // the red river (for 有问题的红河): a crimson river winding down between dark stone banks, flowing, gold along its banks
  ANIM.admriver = (u, v, t) => {
    const [x, y] = px(u, v);
    const mid = 4.5 + 2.2 * Math.sin(y * 0.45),
      half = 1.6;
    const d = Math.abs(x - mid);
    if (d < half) {
      const flow = ((y - t * 16) % 4 + 4) % 4;
      return flow < 1 ? hex('#FF5A5A') : flow < 2 ? hex('#E0283A') : hex('#B3122E');
    }
    if (d < half + 0.9) return (y + Math.floor(t * 8)) % 3 ? hex('#E8B830') : hex('#FFE27A');
    const s = rndc(x, y, 4);
    return s > 0.8 ? hex('#4A4A4A') : s > 0.4 ? hex('#353535') : hex('#262626');
  };
  // liquid gold: a gold band at the shoulders running down in drips of different lengths over black, a sheen
  ANIM.admgold = (u, v, t) => {
    const [x, y] = px(u, v);
    const base = 3 + Math.floor(rndc(x, 0, 6) * 4),
      len = 3 + Math.floor((0.5 + 0.5 * Math.sin(t * TAU + x * 1.3)) * 7);
    let c = y < 2 ? hex('#E8B830') : y <= base + len ? y === base + len ? hex('#FFE27A') : hex(y % 2 ? '#D9A520' : '#E8B830') : mix(hex('#141414'), hex('#222222'), y / 15);
    const s = (x + y * 0.6) / 15,
      p = t * 1.4 % 1.4 - 0.2;
    if (Math.abs(s - p) < 0.06 && y <= base + len) c = mix(c, [255, 255, 255], 0.5);
    return c;
  };
  // the void: deep black, a spiral galaxy turning in the middle (violet and blue arms, a white core), far stars
  ANIM.admvoid = (u, v, t) => {
    const [x, y] = px(u, v);
    const dx = x - 4.5,
      dy = (y - 7.5) * 0.7,
      r = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx);
    let c = hex('#03020A');
    if (r < 0.9) return hex('#FFFFFF');
    if (r < 1.6) c = hex('#C8B8FF');else if (r < 5.2) {
      const arm = Math.cos(2 * (a - r * 0.9 - t * TAU));
      if (arm > 0.55) c = mix(hex('#3A2AA0'), hex('#B060FF'), (arm - 0.55) / 0.45 * (1 - r / 6));
    }
    const s = rndc(x, y, 12);
    if (s > 0.92) c = mix(c, [255, 255, 255], 0.4 + 0.6 * Math.max(0, Math.sin(t * TAU * 2 + s * 50)));
    return c;
  };
  // the sign-in event's animated penguin (day 5): the same penguin waddling from side to side - leaning one way it
  // lifts the other foot and rises a pixel - while snow falls past it (16 frames: two steps each way)
  ANIM.penguinwalk = (u, v, t) => {
    const [x, y] = px(u, v),
      f = Math.floor(t * 16) % 16,
      step = (f >> 1) % 4;
    const dx = [0, 1, 0, -1][step],
      lift = step === 1 ? 0 : step === 3 ? 1 : -1,
      dy = lift >= 0 ? -1 : 0;
    if (y >= 14) return hex(y === 15 && x % 4 === 1 ? '#D6ECFA' : '#F4FAFF');
    const sy = y - 1 - dy,
      sx = x - dx;
    const ch = sy >= 0 && sy < 12 && sx >= 0 && sx < 10 ? PENGUIN[sy][sx] : '.';
    if (ch !== '.') return hex({
      k: '#1E1E26',
      e: '#FFFFFF',
      o: '#F29A2E',
      W: '#F7F7F2'
    }[ch]);
    // the feet, each under its side of the body (s 0 the left): the lifted one a row up, the other on the snow
    for (let s = 0; s < 2; s++) {
      const fx = (s ? 6 : 2) + dx,
        top = lift === s || dy ? 12 : 13,
        bot = lift === s ? 12 : 13;
      if ((x === fx || x === fx + 1) && y >= top && y <= bot) return hex('#F29A2E');
    }
    for (let k = 0; k < 7; k++) {
      const fy = (k * 7 + f) % 16,
        fx = ((k * 3 + 1) % 10 + ((fy >> 2) + k & 1)) % 10;
      if (x === fx && y === fy) return hex('#FFFFFF');
    }
    return hex(y < 7 ? '#BFE6FF' : '#C8EAFF');
  };
  // the launch gift (the first announcement's, 2026-11-02): a golden apple on deep crimson in a gold frame - a light
  // runs round the frame, a sheen sweeps across the apple, the glow behind it breathes, gold sparks twinkle
  ANIM.goldapple = (u, v, t) => {
    const [x, y] = px(u, v);
    if (x === 0 || x === 9 || y === 0 || y === 15) {
      // (where round the frame, clockwise from the top left: 0-48)
      const p = y === 0 ? x : x === 9 ? 9 + y : y === 15 ? 33 - x : 48 - y,
        d = ((p - t * 48) % 48 + 48) % 48;
      return d < 2 || d > 46 ? hex('#FFF6C8') : d < 4 || d > 44 ? hex('#FFD860') : hex('#C8901E');
    }
    const ax = x - 1,
      ay = y - 3,
      ch = ay >= 0 && ay < GOLDAPPLE.length && ax >= 0 && ax < 8 ? GOLDAPPLE[ay][ax] : '.';
    if (ch !== '.') {
      let c = hex({
        b: '#6B3E12',
        g: '#4FB83A',
        G: '#2E7F28',
        W: '#FFFDF0',
        Y: '#FFE98A',
        y: '#F5C431',
        o: '#C98A12'
      }[ch]);
      const sh = Math.abs(x + y - (t * 30 - 4)); // (the sheen: a band across, once a loop)
      if ('WYyo'.includes(ch) && sh < 1.5) c = mix(c, [255, 255, 240], sh < 0.5 ? 0.7 : 0.35);
      return c;
    }
    const r = Math.hypot(x - 4.5, (y - 7) * 0.9),
      glow = Math.max(0, 1 - r / 5.5) * (0.35 + 0.25 * Math.sin(t * TAU));
    let c = mix(mix(hex('#6E1426'), hex('#3A0814'), y / 15), hex('#E07A28'), glow);
    if (y === 13) c = mix(c, hex('#C8901E'), x % 2 ? 0.5 : 0.25); // (a gold hem)
    const s = rndc(x, y, 21);
    if (s > 0.86) c = mix(c, hex('#FFE27A'), Math.max(0, Math.sin(t * TAU * 2 + s * 60)) * 0.9);
    return c;
  };
  // the smeltery (匠魂, 11-13): a frame of seared bricks, molten metal pouring down inside - streams of their own speed,
  // hot white where they run fastest, a pool at the hem - the metal slowly turning copper, cobalt, manyullyn and back
  // round (48 frames, 6 s: SMELT the colours), sparks now and then in the bricks
  const SMELT = [['#8A3A12', '#D8641E', '#FFB060'], ['#123A8A', '#2A6FE0', '#8FC4FF'], ['#4A167A', '#8A3FD0', '#DE9AFF']];
  const smeltCol = (t, k) => {
    const s = t * 3 % 3,
      i = Math.floor(s),
      f = s - i,
      e = f < 0.7 ? 0 : (f - 0.7) / 0.3,
      sm = e * e * (3 - 2 * e);
    return mix(hex(SMELT[i][k]), hex(SMELT[(i + 1) % 3][k]), sm);
  };
  const seared = (x, y, s) => {
    // (bricks two wide, every other row shifted; mortar between)
    const row = y % 2,
      edge = (x + row) % 2 === 0 && s !== 'h';
    const r = rndc(x, y, 31);
    if (edge && r > 0.55) return hex('#2A2624');
    return r > 0.8 ? hex('#57504B') : r > 0.35 ? hex('#45403C') : hex('#3A3532');
  };
  ANIM.smeltery = (u, v, t) => {
    const [x, y] = px(u, v);
    if (x === 0 || x === 9 || y === 0 || y === 15) {
      const c = seared(x, y);
      const sp = rndc(x, y, 77); // (a spark glinting in the bricks now and then)
      const k = Math.max(0, Math.sin(t * TAU * 3 + sp * 40)) ** 6 * (sp > 0.7 ? 1 : 0);
      return k > 0.05 ? mix(c, hex('#FFC060'), k) : c;
    }
    if (y <= 2) return y === 2 ? mix(seared(x, y), smeltCol(t, 0), 0.35) : seared(x, y, 'h'); // (the drain at the top)
    const dark = smeltCol(t, 0),
      mid = smeltCol(t, 1),
      lite = smeltCol(t, 2);
    if (y >= 13) {
      // the pool: a slow shimmer along it
      const w = 0.5 + 0.5 * Math.sin(t * TAU * 2 + x * 0.9);
      return y === 13 ? mix(mid, lite, 0.35 + 0.4 * w) : mix(dark, mid, 0.5 + 0.3 * w);
    }
    // the streams: each column's own speed (whole loops in the 6 s) and phase
    const sp = 2 + Math.floor(rndc(x, 1, 9) * 3),
      ph = rndc(x, 2, 9) * 8;
    const f = ((y - t * 8 * sp + ph) % 8 + 8) % 8;
    let c = f < 1 ? lite : f < 3 ? mix(lite, mid, (f - 1) / 2) : f < 6 ? mid : mix(mid, dark, (f - 6) / 2);
    if (f < 0.6 && sp >= 4) c = mix(c, hex('#FFF4D8'), 0.6); // (hot white at the head of a fast one)
    return c;
  };
  // ---- the elytra: every design has wings of its own, outline and picture, not the cape stretched over them ----
  // On one wing's 10 x 20 face: i across from the spine (0) to the outer edge (9), j down from the shoulder (0) to the
  // bottom (19). top / bot: where each column starts and ends (the rest is cut away, like vanilla's elytra); color:
  // the pixel at i, j (t: 0-1 through an animated design's loop; rim: on the outline). bot may depend on t (lava drips).
  const MOON = new Set([[6, 2], [7, 2], [5, 3], [6, 3], [5, 4], [5, 5], [6, 5], [6, 6], [7, 6]].map(([i, j]) => i * 100 + j)); // a crescent
  const rnd2 = (i, j, s) => {
    const h = Math.sin(i * 12.9898 + j * 78.233 + s) * 43758.5453;
    return h - Math.floor(h);
  };
  const WINGS = {
    // a potato leaf: rounded, a gold rim, the midrib running out and down, a little potato at the shoulder
    potato: {
      top: [2, 1, 1, 0, 0, 0, 0, 0, 1, 2],
      bot: [19, 19, 19, 18, 17, 16, 15, 13, 11, 8],
      color(i, j, t, rim) {
        if (rim) return hex('#E8B830');
        const pot = Math.hypot((i - 2.5) / 1.6, (j - 6) / 2.4);
        if (pot < 1) return hex(i === 2 && j === 6 ? '#6E4522' : i + j < 7 ? '#E8BB80' : i >= 3 && j >= 7 ? '#A06A33' : '#C8914F');
        const mid = Math.round(4 + i * 1.4);
        if (j === mid || i > 3 && i < 8 && j === mid + 3 - i % 2) return hex(j === mid ? '#7BC24F' : '#5E9E45');
        return hex((i + j) % 2 ? '#3F7A3A' : '#356B32');
      }
    },
    // cherry blossom: a scalloped hem like petals, a branch along the shoulder with flowers
    sakura: {
      top: [3, 2, 1, 1, 0, 0, 0, 0, 0, 1],
      bot: [19, 18, 19, 18, 17, 15, 16, 14, 12, 13],
      color(i, j, t, rim) {
        const FL = [[3, 6], [7, 5], [5, 10], [2, 13], [7, 12], [4, 16]];
        for (const [a, b] of FL) {
          const d = Math.abs(i - a) + Math.abs(j - b);
          if (d === 0) return hex('#E86A9A');
          if (d === 1) return hex('#FFFFFF');
        }
        if (j === 2 + Math.round(i * 0.45) || i > 2 && i < 6 && j === 5 + Math.round((i - 3) * 0.8)) return hex(i % 3 ? '#6A4434' : '#4A2E24');
        if (rim) return hex('#E86A9A');
        return mix(hex('#FCE4EE'), hex('#F3B4CC'), j / 19);
      }
    },
    // the night sky: feathers ending in points, a crescent moon, stars getting brighter towards the hem
    starry: {
      top: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0],
      bot: [19, 17, 19, 16, 18, 15, 16, 12, 13, 9],
      color(i, j, t, rim) {
        if (MOON.has(i * 100 + j)) return hex('#F5F1C8');
        if (rim) return hex('#5468B8');
        const s = rnd2(i, j, 3);
        if (s > 0.93) return hex(s > 0.97 ? '#FFE58A' : '#FFFFFF');
        return mix(hex('#0B1636'), hex('#2B3A7A'), Math.min(1, j / 16));
      }
    },
    // the sea: light at the shoulder, deep at the hem, wave lines, the hem a run of breaking crests
    ocean: {
      top: [3, 2, 1, 1, 0, 0, 0, 0, 0, 1],
      bot: [19, 19, 18, 18, 19, 17, 16, 16, 14, 12],
      color(i, j, t, rim) {
        const bot = this.bot[i];
        if (rim && j >= bot - 1) return hex('#EEF9FF');
        if (rim) return hex('#0B3462');
        if ((j + Math.round(1.4 * Math.sin(i * 0.9))) % 6 === 3) return hex('#EEF9FF');
        const f = j / 19;
        return f < 0.45 ? mix(hex('#8FDBF5'), hex('#2C7CC4'), f / 0.45) : mix(hex('#2C7CC4'), hex('#114780'), (f - 0.45) / 0.55);
      }
    },
    // the sunset by the sea: the sun out at the wing's edge, its light glittering on the water, waves on the sand
    sunset: {
      top: [3, 2, 1, 1, 0, 0, 0, 0, 0, 1],
      bot: [19, 19, 19, 18, 18, 17, 16, 15, 13, 11],
      color(i, j, t, rim) {
        const bot = this.bot[i];
        if (j < 9) {
          const r = Math.hypot(i - 6.5, (j - 5.5) * 1.1);
          if (r < 2.3) return hex(r < 1.3 ? '#FFF6C8' : '#FFE27A');
          const c = mix(hex('#FF7A59'), hex('#FFD27A'), j / 8);
          return rim ? mix(c, hex('#E0503A'), 0.5) : j < 3 && rnd2(i, j, 2) > 0.85 ? mix(c, hex('#FFB8A0'), 0.6) : c;
        }
        const foam = bot - 2 + Math.round(0.8 * Math.sin(t * TAU + i * 0.6));
        if (j === foam) return hex('#F5FBFF');
        if (j > foam) return hex(j === bot ? '#E8C77E' : '#F2D79B');
        if (Math.abs(i - 6.5) < 1.8 - (j - 9) * 0.12 && rnd2(i, j, Math.floor(t * 16)) > 0.45) return hex('#FFD27A');
        return hex(j === 9 ? '#4AA3E0' : j < 12 ? '#2B7FD1' : '#1F64B0');
      }
    },
    // lava: a dark crust at the shoulder with glowing cracks, molten below, drips running off the hem
    lava: {
      top: [2, 1, 1, 0, 0, 0, 0, 0, 1, 2],
      hem: [17, 17, 16, 16, 15, 15, 14, 13, 12, 10],
      bot(i, t) {
        return this.hem[i] + (i % 3 === 1 ? Math.round(2.5 * (0.5 + 0.5 * Math.sin(t * TAU + i * 1.7))) : 0);
      },
      color(i, j, t, rim) {
        if (j > this.hem[i]) return hex(j === this.bot(i, t) ? '#FFE27A' : '#FF9A2A');
        if (j <= this.top[i] + 1) return hex(rnd2(i, j, 5) > 0.7 ? '#FF6A1A' : '#2E0A04');
        const c = ANIM.lava(i / 9, j / 19, t);
        return rim ? mix(c, hex('#2E0A04'), 0.5) : c;
      }
    },
    // a nebula: wisps at the edges, glowing clouds, twinkling stars
    nebula: {
      top: [3, 2, 1, 0, 0, 0, 0, 0, 1, 2],
      bot: [19, 18, 19, 17, 18, 16, 17, 14, 15, 11],
      color(i, j, t, rim) {
        const c = ANIM.nebula(i / 9, j / 19, t);
        return rim ? mix(c, hex('#F08AD8'), 0.45) : c;
      }
    },
    // the penguins': a flipper's outline (black, rounded at the tip), the pale winter sky inside with snowflakes, a
    // snowbank along the hem; the animated one's snow falls (a row a frame, 16 rows a loop)
    penguin: {
      top: [3, 2, 1, 1, 0, 0, 0, 0, 1, 2],
      bot: [19, 19, 19, 18, 18, 17, 16, 15, 13, 10],
      color(i, j, t, rim) {
        if (rim) return hex('#1E1E26');
        const bot = this.bot[i];
        if (j >= bot - 2) return hex(j === bot - 2 && i % 3 === 1 ? '#D6ECFA' : '#F4FAFF');
        if (rnd2(i, this.fall ? ((j - Math.floor(t * 16)) % 16 + 16) % 16 : j, 13) > 0.9) return hex('#FFFFFF');
        return mix(hex('#BFE6FF'), hex('#A8D8F5'), j / 19);
      }
    }
  };
  WINGS.penguinwalk = {
    ...WINGS.penguin,
    fall: true
  };
  // the smeltery's: seared-brick rims, molten metal running down the feathers in the cape's colours
  WINGS.smeltery = {
    top: [2, 1, 0, 0, 0, 0, 0, 0, 1, 2],
    bot: [19, 19, 19, 18, 18, 17, 16, 15, 13, 10],
    color(i, j, t, rim) {
      if (rim || j <= this.top[i] + 1) return seared(i, j);
      const f = ((j - t * 8 * (2 + i % 3) + i * 1.7) % 8 + 8) % 8;
      return f < 1 ? smeltCol(t, 2) : f < 4 ? smeltCol(t, 1) : mix(smeltCol(t, 1), smeltCol(t, 0), (f - 4) / 4);
    }
  };
  // the golden apple's: crimson feathers with a gold rim a light runs along, gold feather lines, sparks
  WINGS.goldapple = {
    top: [2, 1, 0, 0, 0, 0, 0, 0, 1, 2],
    bot: [19, 19, 19, 18, 18, 17, 16, 15, 13, 10],
    color(i, j, t, rim) {
      if (rim) {
        const d = Math.abs(i + j - t * 30);
        return d < 1.5 ? hex('#FFF6C8') : d < 3 ? hex('#FFD860') : hex('#C8901E');
      }
      let c = mix(hex('#6E1426'), hex('#3A0814'), j / 19);
      if (j > 4 && (j - Math.round(i * 0.8)) % 4 === 0) c = mix(c, hex('#C8901E'), 0.55);
      const s = rnd2(i, j, 21);
      if (s > 0.88) c = mix(c, hex('#FFE27A'), Math.max(0, Math.sin(t * TAU * 2 + s * 60)) * 0.9);
      return c;
    }
  };
  // the crowns' wings: long feathers ending in points, the rim lit by a light running from the shoulder out to the
  // tips, feather lines in the weave's colour, the crown at the shoulder and a jewel at the tip that glints (the wings
  // also glow, are drawn larger, and leave a trail of sparks - drawWings, wingFx)
  for (const id in CROWNS) {
    const P = CROWNS[id][1];
    WINGS[id] = {
      top: [2, 1, 0, 0, 0, 0, 0, 0, 1, 2],
      bot: [19, 19, 19, 18, 19, 17, 18, 16, 17, 13],
      color(i, j, t, rim) {
        if (rim) {
          const d = Math.abs(i + j - t * 30);
          return d < 1.5 ? hex(P.rimL) : d < 3 ? mix(hex(P.rim), hex(P.rimL), 0.5) : hex(P.rim);
        }
        const cr = j >= 3 && j <= 6 && i >= 2 && i <= 7 ? CROWN[j - 3][i - 2] : '.';
        if (cr === 'R' || cr === 'B') return hex(cr === 'R' ? P.j1 : P.j2);
        if (cr === '#') return hex(j === 3 ? P.crL : P.cr);
        if (i === 8 && j === 15) return mix(hex(P.j1), [255, 255, 255], Math.max(0, Math.sin(t * TAU * 2)) * 0.6); // (the jewel at the tip)
        let c = mix(hex(P.bg1), hex(P.bg2), j / 19);
        if (j > 7 && (j - Math.round(i * 0.8)) % 4 === 0) c = mix(c, hex(P.weave), 0.7); // (feather lines)
        const s = rnd2(i, j, 11);
        if (s > 0.92) c = mix(c, hex(P.spark), Math.max(0, Math.sin(t * TAU * 3 + s * 60)) * 0.9);
        return c;
      }
    };
  }
  // the other administrators' designs: long pointed feathers (the wings are drawn larger too - drawWings), the picture
  // from the cape's own design, each its own rim
  const ADM_RIM = {
    admender: '#B040E0',
    admaurora: '#4AE0FF',
    admriver: '#E8B830',
    admgold: '#FFE27A',
    admvoid: '#6A5AE0'
  };
  for (const id in ADM_RIM) WINGS[id] = {
    top: [2, 1, 0, 0, 0, 0, 0, 0, 1, 3],
    bot: [19, 19, 19, 18, 19, 17, 18, 15, 16, 12],
    color(i, j, t, rim) {
      const c = ANIM[id](i / 9, Math.min(1, j / 19), t);
      return rim ? mix(c, hex(ADM_RIM[id]), 0.7) : c;
    }
  };
  // a wing as a 10 x 20 grid of colours (null: cut away) for loop time t
  function wingGrid(w, t) {
    const bot = i => typeof w.bot === 'function' ? w.bot(i, t) : w.bot[i];
    const inside = (i, j) => i >= 0 && i < 10 && j >= w.top[i] && j <= bot(i) && j < 20;
    const g = [];
    for (let j = 0; j < 20; j++) for (let i = 0; i < 10; i++) {
      if (!inside(i, j)) {
        g.push(null);
        continue;
      }
      const rim = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
      g.push(w.color(i, j, t, rim));
    }
    return g;
  }
  // ---- 与《猫猫激战》同步的 5 款动态披风：原版像素帧图集（每帧 10×16，10 列排布，已从原版渲染）----
  const SYNC_HD = {"fireworks":{"name":"烟花夜空","n":48,"fps":8,"cols":10,"src":"data:image/png;base64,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"},"whalesong":{"name":"星海鲸歌","n":96,"fps":12,"cols":10,"src":"data:image/png;base64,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"},"auroranight":{"name":"极光","n":96,"fps":12,"cols":10,"src":"data:image/png;base64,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rqGDluONSJuFts1Zy+ul/2HaK6P55u43HNyg/mUOrulIPSe3HWbJl9McG3Fez7uV+R9NciRJ79Kh1Q5u56JNbJ+3HunLzP7h1wM5cqV41jqXUDjOZbe4gwy66rr8ha5817H1evESIDvPcc436KrvOtZfpaanz8E536Crvut4crgQk3XQlefceLrz58Z6eFAryMWDxbk8XVzX8Vz5npoGenFSOf/sP7lMLsc7xRnp2JV6x/1buuvcY5Td5xLbi5Of5zQhXIBzOld2nuv7eySdel1c8zleTs/vseruV9415vOc2rO1u80fOEUnxz/8T67UunJixXFHLF46l1LvOL1Xd92ZzZ17NiRGSr047Xmufk9Dd5u/4pr6/B5Jl57CSS3ae4vk6kiSIyjpdCV1wBEk30ThpBL157mW020i39lGYs9zSpSaTu4ffj2QIztBY5/f5zjdw5eo338+7t94eN3fxvMden1+P+TP9dZeUE/t40n9gR79HlrTmzvn16h9vPpwq/+E8z7P/cOviFz9d35IQ/P/GX+g/iL7/R/k/uHXg//r9of80y/I/wMAAP//vNkSagAAAAZJREFUAwBgn1axK4waaAAAAABJRU5ErkJggg=="},"coinchest":{"name":"金币宝箱","n":96,"fps":12,"cols":10,"src":"data:image/png;base64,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"},"frost":{"name":"霜华 · 冰晶","n":96,"fps":12,"cols":10,"src":"data:image/png;base64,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"}};
  const LIST = [{
    id: 'potato',
    name: '猫猫',
    anim: false
  }, {
    id: 'sakura',
    name: '樱花',
    anim: false
  }, {
    id: 'starry',
    name: '星空',
    anim: false
  }, {
    id: 'ocean',
    name: '海浪',
    anim: false
  }, {
    id: 'sunset',
    name: '海边日落',
    anim: true
  }, {
    id: 'lava',
    name: '熔岩',
    anim: true
  }, {
    id: 'nebula',
    name: '星云',
    anim: true
  },
  // (the administrators' only - not even shown to anyone else; the room service checks too: ids starting with adm)
  ...Object.entries(CROWNS).map(([id, [cn]]) => ({
    id,
    name: '王冠·' + cn,
    anim: true,
    admin: true
  })), {
    id: 'admender',
    name: '管理员·末影',
    anim: true,
    admin: true
  }, {
    id: 'admaurora',
    name: '管理员·极光',
    anim: true,
    admin: true
  }, {
    id: 'admriver',
    name: '管理员·红河',
    anim: true,
    admin: true
  }, {
    id: 'admgold',
    name: '管理员·流金',
    anim: true,
    admin: true
  }, {
    id: 'admvoid',
    name: '管理员·虚空',
    anim: true,
    admin: true
  },
  // the sign-in event's rewards (ev: owned by the account, COMMUNITY_PLAN.md - cosmetics.js); last, so the unlock
  // screen's sample capes (account.js: the first four of each kind) stay the same
  {
    id: 'penguin',
    name: '企鹅',
    anim: false,
    ev: true
  }, {
    id: 'penguinwalk',
    name: '摇摆企鹅',
    anim: true,
    ev: true
  },
  // (the first announcement's gift: news.js, community.js)
  {
    id: 'goldapple',
    name: '金苹果',
    anim: true,
    ev: true
  },
  // (the mods update, 11-13: cosmetics.js says how it is got)
  {
    id: 'smeltery',
    name: '冶炼炉',
    anim: true,
    ev: true
  },
  // ---- 与《猫猫激战》同步的 5 款动态披风（原版自带）----
  { id: 'fireworks', name: '烟花夜空', anim: true, ev: true },
  { id: 'whalesong', name: '星海鲸歌', anim: true, ev: true },
  { id: 'auroranight', name: '极光', anim: true, ev: true },
  { id: 'coinchest', name: '金币宝箱', anim: true, ev: true },
  { id: 'frost', name: '霜华 · 冰晶', anim: true, ev: true }];
  // the colours an administrator's wings throw off as sparks (wingFx): the crowns' sparks, border light and jewels
  const fx = id => {
    const c = CROWNS[id];
    if (c) {
      const P = c[1];
      return [P.spark, P.rimL, P.j1, P.j2].map(hex);
    }
    const r = ADM_RIM[id];
    return r ? [hex(r), [255, 255, 255]] : null;
  };
  const FRAMES = 16,
    FPS = 8;
  // (designs with a longer loop: the smeltery's colours turn slowly - 48 frames, 6 s)
  const NFRAMES = {
    smeltery: 48
  };
  // the texture of one design (one frame): colour at (u, v) painted over the cape's and the elytra's faces
  // inset: the edges (the cape's 1-pixel thickness, the elytra's sides) take the colour a pixel in from the border -
  // an animated design's outer row can be its darkest and read as a black strip along the top
  function paint(colorAt, inset, wing, t) {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 32;
    const x = cv.getContext('2d'),
      id = x.createImageData(64, 32),
      d = id.data;
    const put = (px, py, c, dim = 1) => {
      const i = (py * 64 + px) * 4;
      d[i] = c[0] * dim;
      d[i + 1] = c[1] * dim;
      d[i + 2] = c[2] * dim;
      d[i + 3] = 255;
    };
    const rect = (x0, y0, w, h, f) => {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f(x0 + i, y0 + j, (i + 0.5) / w, (j + 0.5) / h);
    };
    const e0 = inset ? 0.15 : 0,
      e1 = 1 - e0,
      rim = (u, v) => colorAt(Math.min(e1, Math.max(e0, u)), Math.min(e1, Math.max(e0, v)));
    const edge = rim(0.5, 0.97);
    rect(1, 1, 10, 16, (px, py, u, v) => put(px, py, colorAt(u, v))); // outside
    rect(12, 1, 10, 16, (px, py, u, v) => put(px, py, colorAt(1 - u, v), 0.62)); // inside (against the back)
    rect(0, 1, 1, 16, (px, py, u, v) => put(px, py, rim(0, v), 0.8));
    rect(11, 1, 1, 16, (px, py, u, v) => put(px, py, rim(1, v), 0.8));
    rect(1, 0, 10, 1, (px, py, u) => put(px, py, rim(u, 0), 0.9));
    rect(11, 0, 10, 1, (px, py, u) => put(px, py, edge, 0.8));
    // the elytra (vanilla's box 10 x 20 x 2 at 22, 0; the left wing, the right one mirrored): this design's own wing.
    // The outside (seen from behind) is the face at 36 (u 36 the outer edge, 45 the spine), the inside the face at 24
    // (the other way round, darker); the sides, top and bottom only where the outline reaches them
    const W = wingGrid(wing, t),
      at = (i, j) => W[j * 10 + i];
    for (let j = 0; j < 20; j++) for (let i = 0; i < 10; i++) {
      const c = at(i, j);
      if (!c) continue;
      put(45 - i, 2 + j, c);
      put(24 + i, 2 + j, c, 0.7);
      if (i === 0) {
        put(22, 2 + j, c, 0.8);
        put(23, 2 + j, c, 0.8);
      }
      if (i === 9) {
        put(34, 2 + j, c, 0.8);
        put(35, 2 + j, c, 0.8);
      }
    }
    for (let i = 0; i < 10; i++) {
      if (at(i, 0)) {
        put(24 + i, 0, at(i, 0), 0.9);
        put(24 + i, 1, at(i, 0), 0.9);
      }
      if (at(i, 19)) {
        put(34 + i, 0, at(i, 19), 0.8);
        put(34 + i, 1, at(i, 19), 0.8);
      }
    }
    x.putImageData(id, 0, 0);
    return cv;
  }
  const artAt = a => (u, v) => {
    const r = a.rows[Math.min(15, Math.floor(v * 16))],
      ch = r[Math.min(9, Math.floor(u * 10))];
    return hex(a.pal[ch] || '#FF00FF');
  };
  const made = new Map(); // id -> { frames: [canvas], tex, shown }
  // (a design replaced by another: whoever wore it wears the new one)
  const ALIAS = {
      aurora: 'sunset'
    },
    norm = id => ALIAS[id] || id;
  function hdFrames(def) {
    const c = { frames: [], fps: def.fps || FPS, ready: false };
    const img = new Image();
    img.onload = () => {
      const cols = def.cols || 10;
      const face = document.createElement('canvas');
      face.width = 10;
      face.height = 16;
      const fx = face.getContext('2d');
      for (let f = 0; f < def.n; f++) {
        fx.clearRect(0, 0, 10, 16);
        fx.drawImage(img, (f % cols) * 10, Math.floor(f / cols) * 16, 10, 16, 0, 0, 10, 16);
        const px = fx.getImageData(0, 0, 10, 16).data;
        const at = (i, j) => {
          i = Math.max(0, Math.min(9, i));
          j = Math.max(0, Math.min(15, j));
          const k = (j * 10 + i) * 4;
          return [px[k], px[k + 1], px[k + 2]];
        };
        const cv = document.createElement('canvas');
        cv.width = 64;
        cv.height = 32;
        const x = cv.getContext('2d'),
          idata = x.createImageData(64, 32),
          d = idata.data;
        const put = (X, Y, col, dim = 1) => {
          const k = (Y * 64 + X) * 4;
          d[k] = col[0] * dim;
          d[k + 1] = col[1] * dim;
          d[k + 2] = col[2] * dim;
          d[k + 3] = 255;
        };
        const rect = (x0, y0, w, h, fn) => {
          for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) fn(x0 + i, y0 + j, (i + 0.5) / w, (j + 0.5) / h);
        };
        const rim = (u, v) => at(Math.round(u * 9), Math.round(v * 15));
        rect(1, 1, 10, 16, (X, Y, u, v) => put(X, Y, at(Math.floor(u * 10), Math.floor(v * 16))));
        rect(12, 1, 10, 16, (X, Y, u, v) => put(X, Y, at(9 - Math.floor(u * 10), Math.floor(v * 16)), 0.62));
        rect(0, 1, 1, 16, (X, Y, u, v) => put(X, Y, rim(0, v), 0.8));
        rect(11, 1, 1, 16, (X, Y, u, v) => put(X, Y, rim(1, v), 0.8));
        rect(1, 0, 10, 1, (X, Y, u) => put(X, Y, rim(u, 0), 0.9));
        rect(11, 0, 10, 1, (X, Y, u) => put(X, Y, rim(u, 1), 0.8));
        // 鞘翅翅膀：按披风图案延展（10×20）
        for (let j = 0; j < 20; j++) for (let i = 0; i < 10; i++) {
          const col = at(i, Math.min(15, Math.round(j * 15 / 19)));
          put(45 - i, 2 + j, col);
          put(24 + i, 2 + j, col, 0.7);
          if (i === 0) { put(22, 2 + j, col, 0.8); put(23, 2 + j, col, 0.8); }
          if (i === 9) { put(34, 2 + j, col, 0.8); put(35, 2 + j, col, 0.8); }
        }
        x.putImageData(idata, 0, 0);
        c.frames.push(cv);
      }
      c.ready = true;
    };
    img.src = def.src;
    return c;
  }
  function get(id) {
    id = norm(id);
    let c = made.get(id);
    if (c) return c;
    if (SYNC_HD[id]) { c = hdFrames(SYNC_HD[id]); made.set(id, c); return c; }
    if (ART[id]) c = {
      frames: [paint(artAt(ART[id]), false, WINGS[id], 0)]
    };else if (ANIM[id]) {
      const n = NFRAMES[id] || FRAMES;
      c = {
        frames: Array.from({
          length: n
        }, (_, f) => paint((u, v) => ANIM[id](u, v, f / n), true, WINGS[id], f / n))
      };
    } else return null;
    made.set(id, c);
    return c;
  }
  const frameNow = c => c.frames.length > 1 ? Math.floor(performance.now() / 1000 * (c.fps || FPS)) % c.frames.length : 0;
  // the renderer's texture key of a cape, its current frame uploaded
  function texKey(r, id) {
    id = norm(id);
    const c = get(id);
    if (!c || !c.frames.length) return null;
    const key = 'cape_' + id,
      gl = r.gl,
      f = frameNow(c);
    if (!r.entityTex[key]) {
      r.entityTex[key] = r.tex2D(c.frames[f], false);
      c.shown = f;
    } else if (c.shown !== f) {
      gl.bindTexture(gl.TEXTURE_2D, r.entityTex[key]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c.frames[f]);
      c.shown = f;
    }
    return key;
  }
  // the model: an empty part that follows the body, and the cape (vanilla PlayerCapeModel: the box turned around)
  function initModel(r) {
    if (r.models.cape) return;
    const parts = [{
      name: 'body',
      pivot: [0, 12, 0],
      boxes: []
    }, {
      name: 'cape',
      parent: 'body',
      pivot: [0, 12, 2],
      boxes: [[0, 0, -5, -16, -1, 10, 16, 1]],
      rotY: Math.PI
    }];
    for (const p of parts) p.mesh = r.makeModelPart(p.boxes, 64, 32);
    r.models.cape = {
      parts
    };
  }
  // a design's wings: vanilla's elytra boxes (the same texture layout, equip.js eq_elytra) pressed to one pixel thick,
  // half a pixel off the back. Vanilla's are four thick (2, inflated 1 each way) - with a design's own outline they
  // read as slabs
  function initWings(r) {
    if (r.models.cape_wings) return;
    const thin = data => {
      for (let k = 2; k < data.length; k += 8) data[k] = (1 + (data[k] * 16 - 1) * 0.25) / 16;
    };
    const parts = [{
      name: 'lw',
      pivot: [-5, 24, 2],
      boxes: [[22, 0, 0, -20, 0, 10, 20, 2, 1]]
    }, {
      name: 'rw',
      pivot: [5, 24, 2],
      boxes: [[22, 0, -10, -20, 0, 10, 20, 2, 1, true]]
    }];
    for (const p of parts) p.mesh = r.makeModelPart(p.boxes, 64, 32, thin);
    r.models.cape_wings = {
      parts
    };
  }
  // the swing (vanilla CapeLayer / Player cloak): a point trailing the player, eased per frame (0.25 a tick). It
  // trails where the model is drawn (ip, between two ticks) and turns with the drawn body: the tick position jumps
  // 20 times a second, and trailing that made the cape twitch on every tick while moving
  function swing(g, e, a, sneaking, ip) {
    var _ref, _e$bodyYaw;
    const now = performance.now(),
      p = ip || e.pos;
    if (!e.cloak || now - (e.cloakT || 0) > 1000) {
      e.cloak = [p[0], p[1], p[2]];
      e.cloakT = now;
    }
    const dt = Math.min(0.25, (now - e.cloakT) / 1000);
    e.cloakT = now;
    const k = 1 - Math.pow(0.75, dt * 20);
    for (let i = 0; i < 3; i++) {
      if (Math.abs(p[i] - e.cloak[i]) > 10) e.cloak[i] = p[i];
      e.cloak[i] += (p[i] - e.cloak[i]) * k;
    }
    let by = (_ref = (_e$bodyYaw = e.bodyYaw) !== null && _e$bodyYaw !== void 0 ? _e$bodyYaw : e.yaw) !== null && _ref !== void 0 ? _ref : 0;
    if (e === g.player && g.playerBodyYaw) by = g.playerBodyYaw(a);else if (e.prevBodyYaw !== undefined) {
      let d = by - e.prevBodyYaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      by = e.prevBodyYaw + d * a;
    }
    const dx = e.cloak[0] - p[0],
      dy = e.cloak[1] - p[1],
      dz = e.cloak[2] - p[2];
    // behind the body (this game's yaw 0 faces -z): how far back and to the side the trailing point is
    const back = dx * Math.sin(by) + dz * Math.cos(by),
      side = dx * Math.cos(by) - dz * Math.sin(by);
    let up = clamp(dy * 10, -6, 32);
    const f2 = clamp(back * 100, 0, 150),
      f3 = clamp(side * 100, -20, 20);
    // the sway while walking: vanilla sin(walkDist * 6) * 32 * bob, walkDist 0.6 a block walked and bob the eased
    // ground speed (at most 0.1). This player keeps both (the view bobbing's bob / bobAmt); another player only its
    // legs' swing, which goes on 4 a block (walkDist about 0.15 of it, bob about a quarter of the swing speed)
    let walk, bob;
    if (e.bobAmt !== undefined) {
      walk = lerp(e.prevBob || 0, e.bob || 0, a) * 0.6;
      bob = lerp(e.prevBobAmt || 0, e.bobAmt, a);
    } else {
      walk = ((e.limbSwing || 0) - (e.limbAmt || 0) * (1 - a)) * 0.15;
      bob = e.flying ? 0 : Math.min(0.1, (e.limbAmt || 0) / 4);
    }
    up += Math.sin(walk * 6) * 32 * bob;
    if (sneaking) up += 25;
    const D = Math.PI / 180;
    return {
      rx: -(6 + f2 / 2 + up) * D,
      rz: f3 / 2 * D,
      ry: -f3 / 2 * D
    };
  }
  // which cape a player wears: this player's from the account (if unlocked), another player's from what the room sent
  function of(g, e) {
    let id = null;
    if (e === g.player) {
      const pv = typeof Skins !== 'undefined' && Skins.preview(),
        s = pv || Account.data && Account.data.skin;
      id = s && s.cape;
      if (id && !unlocked(id)) id = null;
    } else if (e.look) id = e.look.cape;
    return id && get(id) ? norm(id) : null;
  }
  const info = id => LIST.find(c => c.id === norm(id));
  // (the event's capes: owned by the account - a super administrator owns them all, the room service says so)
  const isAdmin = () => typeof Account !== 'undefined' && !!Account.isAdmin;
  const evOwned = id => isAdmin() || !!(Account.loggedIn && (typeof Cosmetics !== 'undefined' ? Cosmetics.owned() : Account.data && Account.data.owned || []).includes('cape:' + id));
  const unlocked = id => {
    const c = info(id);
    return !!c && (c.ev ? evOwned(c.id) : c.admin ? isAdmin() || !!(Account.data && Account.data.super) : Account.has(c.anim ? 'anim' : 'static'));
  };
  // the display setting (选项 → 皮肤与装饰, cosmetics.js): whose capes are drawn. The wardrobe's and the inventory's
  // previews always show this player's
  const shown = (g, e, opts) => typeof Cosmetics === 'undefined' || Cosmetics.shown(g, e, opts);
  // drawn with the player model (game.js drawMob, the inventory preview): m is the model matrix, poses the player's.
  // The decorations worn on the model (a hat; a pet in the wardrobe's preview) come with it
  function draw(g, e, m, poses, lt, env, opts) {
    if (shown(g, e, opts)) drawCape(g, e, m, poses, lt, env, opts);
    if (typeof Cosmetics !== 'undefined') Cosmetics.drawOn(g, e, m, poses, lt, env, opts);
  }
  function drawCape(g, e, m, poses, lt, env, opts) {
    const id = of(g, e);
    if (!id) return;
    const r = g.renderer;
    initModel(r);
    const key = texKey(r, id);
    if (!key) return;
    const chest = e.inv ? e.inv.slots[38 - 1] : (e.armorItems || [])[1];
    const elytra = chest && keyOfStack(chest) === 'elytra';
    if (elytra) return; // (the design is on the wings instead)
    const s = opts && opts.still ? {
      rx: -6 * Math.PI / 180,
      rz: 0,
      ry: 0
    } : swing(g, e, opts && opts.a != null ? opts.a : g.frameA || 1, e.sneaking && !e.flying, opts && opts.ip);
    const armoured = !!(chest && ITEMS[chest.id].armor && ITEMS[chest.id].armor.mat !== 'elytra');
    const P = {
      body: poses && poses.body ? poses.body : undefined,
      cape: {
        rx: s.rx,
        rz: s.rz,
        ry: s.ry,
        t: armoured ? [0, 0, 1 / 16] : undefined
      }
    };
    const gl = r.gl,
      cull = gl.isEnabled(gl.CULL_FACE);
    gl.disable(gl.CULL_FACE);
    r.drawModel('cape', key, m, P, lt, env, opts || {});
    if (cull) gl.enable(gl.CULL_FACE);
  }
  // a cape flat on a menu: its outside, s screen pixels a texel, greyed when locked
  function drawFlat(c, id, x, y, s, locked) {
    const cp = get(id);
    if (!cp || !cp.frames.length) return;
    const f = frameNow(cp);
    c.drawImage(cp.frames[f], 1, 1, 10, 16, x, y, 10 * s, 16 * s);
    if (locked) {
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(x, y, 10 * s, 16 * s);
    }
  }
  return {
    list: LIST,
    get,
    texKey,
    draw,
    drawFlat,
    of,
    info,
    unlocked,
    shown,
    initModel,
    initWings,
    fx
  };
})();

// the player models draw their capes; an elytra worn by a caped player shows the cape (vanilla WingsLayer)
(() => {
  const dm = Game.prototype.drawMob;
  Game.prototype.drawMob = function (e, ip, a, env, l) {
    dm.call(this, e, ip, a, env, l);
    if ((e === this.player || e.type === 'player') && !e.dead && !(e.invisible || e.hasEffect && e.hasEffect('invisibility')) && this.lastPlayerModel) {
      try {
        Capes.draw(this, e, this.lastPlayerModel.m, this.lastPlayerModel.poses, this.lastPlayerModel.lt, env, {
          ip,
          a
        });
      } catch (err) {
        this.reportError('cape', err, true);
      }
    }
    this.lastPlayerModel = null;
  };
  // (drawMob keeps the matrix and poses of the player model it drew: game.js)
  const dw = Game.prototype.drawWings;
  if (dw) Game.prototype.drawWings = function (e, m, lt, env, overlay, vp) {
    // (a design hidden by the display setting: vanilla's elytra; the previews pass vp and always show it)
    const id = Capes.shown(this, e, vp ? {
        inv: true
      } : null) ? Capes.of(this, e) : null,
      r = this.renderer;
    if (!id) return dw.call(this, e, m, lt, env, overlay, vp);
    // the design's texture on its own thin wings (the vanilla ones stay for an elytra without a cape)
    const k = Capes.texKey(r, id),
      bt = r.beTex;
    r.initEquipModels();
    Capes.initWings(r);
    const em = r.models.eq_elytra;
    // (an administrator's: 1.3 times as large, grown out from the shoulders, and glowing - lit in the dark too)
    const adm = !!(Capes.info(id) && Capes.info(id).admin),
      rdm = r.drawModel;
    if (adm) {
      m = new Float32Array(m);
      M4.translate(m, 0, 1.5, 0.125);
      M4.scale(m, 1.3, 1.3, 1.3);
      M4.translate(m, 0, -1.5, -0.125);
      r.drawModel = function (n, t, mm, ps, l2, e2, o) {
        return rdm.call(this, n, t, mm, ps, l2, e2, {
          ...(o || {}),
          bright: true
        });
      };
    }
    r.beTex = n => n === 'elytra_wings' ? k : bt.call(r, n);
    r.models.eq_elytra = r.models.cape_wings;
    try {
      dw.call(this, e, m, lt, env, overlay, vp);
    } finally {
      r.beTex = bt;
      r.models.eq_elytra = em;
      r.drawModel = rdm;
    }
  };
  // an administrator's elytra throws off sparks in its design's colours: a trail from both wing tips while gliding,
  // thicker with bursts in the jewels' colours under a rocket's boost, now and then one while standing (anyone wearing
  // one: this player, and others in a room)
  // (white particles, coloured: the critical-hit star, floating instead of falling; the potion swirl)
  const spark = (g, type, x, y, z, vx, vy, vz, col) => {
    const L = g.particles.list,
      n = L.length;
    g.particles.spawn(type, x, y, z, vx, vy, vz, {
      col
    });
    if (L.length > n) {
      const q = L[L.length - 1];
      q.col = col;
      q.bright = true;
      if (type === 'crit') {
        q.grav = 0;
        q.life = 14 + Math.random() * 8;
      }
    }
  };
  function wingFx(g, e, cols) {
    var _ref2, _e$bodyYaw2;
    const by = (_ref2 = (_e$bodyYaw2 = e.bodyYaw) !== null && _e$bodyYaw2 !== void 0 ? _e$bodyYaw2 : e.yaw) !== null && _ref2 !== void 0 ? _ref2 : 0,
      bk = [Math.sin(by), Math.cos(by)],
      sd = [Math.cos(by), -Math.sin(by)],
      R = Math.random;
    const v = e === g.player ? e.vel : e.netVel || [0, 0, 0],
      pick = () => cols[R() * cols.length | 0];
    if (e.gliding) {
      const boost = e === g.player ? e.boostT > 0 : Math.hypot(v[0], v[1], v[2]) > 1.2;
      for (const s of [-1, 1]) {
        // (the tips of the spread wings: out to the sides and a little up and back; somewhere along the outer edge)
        const f = 0.8 + R() * 0.2,
          x = e.pos[0] + sd[0] * s * 1.75 * f + bk[0] * 0.5,
          y = e.pos[1] + 0.75 * f,
          z = e.pos[2] + sd[1] * s * 1.75 * f + bk[1] * 0.5;
        spark(g, 'crit', x, y, z, -v[0] * 0.15 + (R() - 0.5) * 0.02, -v[1] * 0.15 + (R() - 0.5) * 0.02, -v[2] * 0.15 + (R() - 0.5) * 0.02, pick());
        if (boost) for (let k = 0; k < 2; k++) spark(g, 'effect', x, y, z, (R() - 0.5) * 0.2, (R() - 0.5) * 0.2, (R() - 0.5) * 0.2, cols[2 + (R() * (cols.length - 2) | 0)] || pick());
      }
    } else if (g.tickCount % 7 === 0) {
      const s = R() < 0.5 ? -1 : 1,
        up = 0.6 + R() * 0.8;
      spark(g, 'crit', e.pos[0] + sd[0] * s * 0.45 + bk[0] * 0.35, e.pos[1] + up, e.pos[2] + sd[1] * s * 0.45 + bk[1] * 0.35, 0, 0.01, 0, pick());
    }
  }
  const tk = Game.prototype.tick;
  Game.prototype.tick = function () {
    const r = tk.apply(this, arguments);
    if (this.state !== 'play' || !this.world || this.ui.screen && this.ui.screen.pauses && !this.net) return r;
    for (const e of [this.player, ...this.entities]) {
      if (!e || e.dead || e !== this.player && e.type !== 'player') continue;
      const id = Capes.shown(this, e) && Capes.of(this, e),
        cols = id && Capes.info(id) && Capes.info(id).admin && Capes.fx(id);
      if (!cols) continue;
      if (keyOfStack(e.inv ? e.inv.slots[37] : (e.armorItems || [])[1]) !== 'elytra') continue;
      wingFx(this, e, cols);
    }
    return r;
  };
})();