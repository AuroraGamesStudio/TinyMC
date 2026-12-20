'use strict';
// ---------------------------------------------------------------------------
// 新鲜动画（Fresh Animations v1.11.2，MC 26.4）：把材质包 js/fa_data.js 里的动作表达式翻译成 JS
// 表达式，每帧求值后加到我们自己的生物模型上（模型形状还是原来的，只借用它的动作）。
//
// 为什么不是照搬 .jem：包里那套是 OptiFine CEM 模型（自带眼睛、瞳孔、耳朵等新部件），但它的坐标是
// y 朝上的 CEM 空间、部件骨架也和我们不一样。这里只取 .jpm 里的动作曲线，再减掉"静止姿态"的值，
// 剩下的就是纯动作——静止时生物不动，走起来才有包里的那股劲。
// 实验性功能里的开关（默认关）：设置 → 实验性功能 → 新鲜动画。
// ---------------------------------------------------------------------------
const FreshAnim = (() => {
  const D = typeof window !== 'undefined' ? window.FRESH_ANIM : null;
  const M = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, sqrt: Math.sqrt, exp: Math.exp, log: Math.log, pow: Math.pow, atan2: Math.atan2,
    asin: Math.asin, acos: Math.acos, min: Math.min, max: Math.max, sign: Math.sign,
    iff: (c, a, b) => (c ? a : b),
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    torad: (v) => v * 0.017453292519943295,
    todeg: (v) => v * 57.29577951308232,
    // OptiFine 的 random(seed)：同一个种子每帧同一个值
    rand: (x) => { const s = Math.sin(x * 12.9898) * 43758.5453; return s - Math.floor(s); },
    eq: (a, b, e) => Math.abs(a - b) <= (e === undefined ? 1e-4 : e),
    btw: (v, a, b) => v >= a && v <= b,
    mod: (a, b) => ((a % b) + b) % b,
    pr: () => 0,
  };
  const FN = {
    sin: 'M.sin', cos: 'M.cos', tan: 'M.tan', abs: 'M.abs', floor: 'M.floor', ceil: 'M.ceil',
    round: 'M.round', sqrt: 'M.sqrt', exp: 'M.exp', log: 'M.log', pow: 'M.pow', atan2: 'M.atan2',
    asin: 'M.asin', acos: 'M.acos', min: 'M.min', max: 'M.max', sign: 'M.sign', if: 'M.iff',
    clamp: 'M.clamp', torad: 'M.torad', todeg: 'M.todeg', random: 'M.rand', equals: 'M.eq',
    between: 'M.btw', mod: 'M.mod', print: 'M.pr',
  };

  // ---- 表达式 → JS 源码（OptiFine CEM 的数学：if()/clamp()/torad()/random()/part.rx …） ----------------
  const EX = new Map();
  function compile(src) {
    if (EX.has(src)) return EX.get(src);
    let i = 0;
    const s = String(src);
    const isI = (c) => (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || (c >= '0' && c <= '9');
    const skip = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\n' || s[i] === '\t' || s[i] === '\r')) i++; };
    const eat = (t) => { skip(); if (s.startsWith(t, i)) { i += t.length; return true; } return false; };
    function or() {
      let a = and();
      for (;;) { skip(); if (eat('||')) a = '(' + a + '||' + and() + ')'; else return a; }
    }
    function and() {
      let a = cmp();
      for (;;) { skip(); if (eat('&&')) a = '(' + a + '&&' + cmp() + ')'; else return a; }
    }
    function cmp() {
      let a = add();
      for (;;) {
        skip();
        const op = ['==', '!=', '<=', '>=', '<', '>'].find((t) => s.startsWith(t, i));
        if (!op) return a;
        i += op.length; a = '(' + a + op + add() + ')';
      }
    }
    function add() {
      let a = mul();
      for (;;) {
        skip(); const c = s[i];
        if (c === '+') { i++; a = '(' + a + '+' + mul() + ')'; } else if (c === '-') { i++; a = '(' + a + '-' + mul() + ')'; } else return a;
      }
    }
    function mul() {
      let a = unary();
      for (;;) {
        skip(); const c = s[i];
        if (c === '*') { i++; a = '(' + a + '*' + unary() + ')'; } else if (c === '/') { i++; a = '(' + a + '/' + unary() + ')'; } else if (c === '%') { i++; a = '(' + a + '%' + unary() + ')'; } else return a;
      }
    }
    function unary() {
      skip(); const c = s[i];
      if (c === '-') { i++; return '(-' + unary() + ')'; }
      if (c === '+') { i++; return unary(); }
      if (c === '!') { i++; return '(!' + unary() + ')'; }
      return pow();
    }
    function pow() {
      let a = atom();
      skip();
      if (s[i] === '^') { i++; a = 'Math.pow(' + a + ',' + unary() + ')'; }
      return a;
    }
    function atom() {
      skip();
      if (eat('(')) { const e = or(); eat(')'); return e; }
      const c = s[i];
      if ((c >= '0' && c <= '9') || c === '.') {
        let j = i; while (j < s.length && ((s[j] >= '0' && s[j] <= '9') || s[j] === '.')) j++;
        const n = s.slice(i, j); i = j; return '(' + n + ')';
      }
      if (isI(c) && !(c >= '0' && c <= '9')) {
        let j = i; while (j < s.length && (isI(s[j]) || s[j] === '.')) j++;
        const id = s.slice(i, j); i = j;
        skip();
        if (s[i] === '(') {
          i++;
          const args = [];
          skip();
          if (s[i] !== ')') { for (;;) { args.push(or()); skip(); if (s[i] === ',') { i++; continue; } break; } }
          skip(); if (s[i] === ')') i++;
          const f = FN[id];
          if (!f) throw new Error('fresh animations: unknown function ' + id);
          return f + '(' + args.join(',') + ')';
        }
        if (id === 'pi') return '(' + Math.PI + ')';
        if (id.startsWith('var.')) return '(S.v.' + id.slice(4) + '||0)';
        if (id.startsWith('varb.')) return '(S.b.' + id.slice(5) + ')';
        const d = id.indexOf('.');
        if (d > 0) {
          // 部件通道：还没算出来的当 0（包里的写法都是先父后子）
          const p = id.slice(0, d), ch = id.slice(d + 1);
          return '((S.p.' + p + '&&S.p.' + p + '.' + ch + ')||0)';
        }
        return '(S.' + id + '||0)';
      }
      throw new Error('fresh animations: bad expression "' + src + '" at ' + i);
    }
    let code;
    try {
      code = or();
      skip();
      if (i < s.length) throw new Error('trailing "' + s.slice(i) + '"');
    } catch (err) {
      code = '0';
    }
    let fn;
    try { fn = new Function('S', 'M', 'return (' + code + ');'); } catch (err) { fn = null; }
    EX.set(src, fn);
    return fn;
  }

  // ---- 每个生物的动作程序（所有 var 链 + 我们模型上有的那些部件通道） -----------------------------------
  const PROGS = new Map();
  function prog(type) {
    if (PROGS.has(type)) return PROGS.get(type);
    const def = D && D.mobs && D.mobs[type];
    if (!def) { PROGS.set(type, null); return null; }
    const blocks = [];
    for (const blk of def.blocks) {
      const list = [];
      for (const k in blk) list.push([k, compile(blk[k])]);
      blocks.push(list);
    }
    const P = { map: def.map, parent: def.parent || {}, blocks, rest: new Map() };
    PROGS.set(type, P);
    return P;
  }
  // 跑一遍整段程序，把 var/varb 和部件通道写进 st
  function run(P, S, st) {
    const p = {};
    for (const blk of P.blocks) {
      for (let k = 0; k < blk.length; k++) {
        const key = blk[k][0], f = blk[k][1];
        if (!f) continue;
        let v = 0;
        try { v = f(S, M); } catch (err) { v = 0; }
        if (typeof v !== 'number' || !isFinite(v)) v = 0;
        if (key.charCodeAt(0) === 118) { // 'v'
          if (key.startsWith('var.')) st.v[key.slice(4)] = v;
          else if (key.startsWith('varb.')) st.b[key.slice(5)] = v;
          else setCh(p, key, v);
        } else setCh(p, key, v);
      }
    }
    return p;
  }
  function setCh(p, key, v) {
    const d = key.indexOf('.');
    if (d < 0) return;
    const part = key.slice(0, d), ch = key.slice(d + 1);
    (p[part] || (p[part] = {}))[ch] = v;
  }

  // ---- 一帧：把动作加到 md（EM 模型）的部件上 ------------------------------------------------------------
  // rx/ry/rz：CEM 的 y 轴朝上，我们的模型 y 朝下，三个轴向的转角都要反号；ty 同理。
  const SGN = { rx: -1, ry: -1, rz: -1, tx: -1, ty: -1, tz: 1 };
  const dbg = {}; // 最近一次 pose 的通道差（控制台 FreshAnim.dbg 看）
  const DEG = 57.29577951308232;
  const last = { t: 0 };

  function enabled(g) { return !!(g && g.settings && g.settings.freshAnim === true); }
  function has(type) { return !!(D && D.mobs && D.mobs[type]); }

  const stat = { calls: 0, ok: 0, err: 0 };
  function pose(g, md, e, a) {
    stat.calls++;
    if (!g || !md || !e.babyFake) { /* (没有这回事，写在这只是提醒：幼崽用另一层模型) */ }
    const P = prog(e.type);
    if (!P) { stat.err++; return false; }
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    let dt = last.t ? (now - last.t) / 1000 : 0.016;
    dt = dt < 0.001 ? 0.001 : dt > 0.1 ? 0.1 : dt;
    last.t = now;
    const st = e.__fa && e.__fa.t === P ? e.__fa : (e.__fa = { t: P, v: {}, b: {}, p: {}, n: 0, rest: null, restS: null });
    st.p = {};
    const pl = g.player;
    const pos = e.pos || [0, 0, 0];
    const S = {
      age: (e.age || 0) + a, limb_swing: e.limbSwing || 0, limb_speed: Math.min(1, e.limbAmt || 0),
      head_yaw: (e.headYaw || 0) * DEG, head_pitch: (e.pitch || 0) * DEG,
      // 我们的模型矩阵已经按身体朝向转过了，包里再把 rot_y 转一次就会转两遍（猪会歪着跑），这里给 0
      rot_y: 0,
      pos_x: pos[0], pos_y: pos[1], pos_z: pos[2],
      player_pos_x: pl && pl.pos ? pl.pos[0] : 0, player_pos_y: pl && pl.pos ? pl.pos[1] : 0, player_pos_z: pl && pl.pos ? pl.pos[2] : 0,
      is_child: e.baby ? 1 : 0, is_on_ground: e.onGround ? 1 : 0,
      is_in_water: e.inWater || e.inLava || e.pose === 'swim' ? 1 : 0,
      is_riding: e.riding ? 1 : 0, is_ridden: e.riddenBy ? 1 : 0,
      is_hurt: e.hurtTime > 0 ? 1 : 0, hurt_time: e.hurtTime || 0,
      health: e.health === undefined ? 20 : e.health, is_alive: e.dead ? 0 : 1, death_time: e.deathTime || 0,
      frame_time: dt, frame_counter: st.n++, id: e.faId || (e.faId = (e.id || 0) + 1),
      time: g.world ? (g.world.time || 0) : 0, is_sneaking: 0, is_swimming: 0, is_burning: e.fire > 0 ? 1 : 0,
      is_sleeping: 0, is_glowing: 0, is_invisible: 0, is_spectator: 0,
    };
    S.v = st.v; S.b = st.b; S.p = st.p;
    // 静止姿态：同一个体、同一套 var（随机相位也对得上），动作全归零
    if (!st.rest) {
      const S0 = Object.assign({}, S);
      S0.age = 0; S0.limb_swing = 0; S0.limb_speed = 0; S0.head_yaw = 0; S0.head_pitch = 0;
      S0.rot_y = 0; S0.is_hurt = 0; S0.hurt_time = 0; S0.death_time = 0; S0.frame_time = 0; S0.frame_counter = 0;
      const st0 = { v: {}, b: {}, p: {} };
      S0.v = st0.v; S0.b = st0.b; S0.p = st0.p;
      st.rest = run(P, S0, st0);
      st.restS = S0;
    }
    const p = run(P, S, st);
    st.p = p;
    for (const k in dbg) delete dbg[k];
    const rest = st.rest;
    const part = (fa) => md.parts[P.map[fa]];
    const val = (o, part, ch) => (o[part] && o[part][ch]) || 0;
    for (const fa in P.map) {
      const n = part(fa);
      if (!n) continue;
      let rx = val(p, fa, 'rx') - val(rest, fa, 'rx');
      let ry = val(p, fa, 'ry') - val(rest, fa, 'ry');
      let rz = val(p, fa, 'rz') - val(rest, fa, 'rz');
      let tx = val(p, fa, 'tx') - val(rest, fa, 'tx');
      let ty = val(p, fa, 'ty') - val(rest, fa, 'ty');
      let tz = val(p, fa, 'tz') - val(rest, fa, 'tz');
      // 包里挂在这个部件下面的兄弟件（头挂在身体里、翅膀挂在身体里）会跟着父级的动作走，
      // 而我们的模型里它们是兄弟：把父级的差补上，头和翅膀才跟得上身体
      for (let pn = P.parent[fa]; pn; pn = P.parent[pn]) {
        rx += val(p, pn, 'rx') - val(rest, pn, 'rx');
        ry += val(p, pn, 'ry') - val(rest, pn, 'ry');
        rz += val(p, pn, 'rz') - val(rest, pn, 'rz');
        tx += val(p, pn, 'tx') - val(rest, pn, 'tx');
        ty += val(p, pn, 'ty') - val(rest, pn, 'ty');
        tz += val(p, pn, 'tz') - val(rest, pn, 'tz');
      }
      dbg[fa] = { rx: rx, ry: ry, rz: rz, tx: tx, ty: ty, tz: tz };
      // 包里的腿还带 tx/ty/tz 平移（蹄子落地的滑动）：它那边的腿以蹄子为轴，我们这边以胯为轴，
      // 照搬会把腿从肚子上扯下来，所以腿只取旋转
      const leg = /leg|foot|wing/.test(fa);
      // 包里的腿以蹄子为轴、摆幅能到 60°，我们的腿以胯为轴，照抄会劈叉：只取一半多一点
      const K = leg ? 0.55 : 1;
      n.xRot += rx * SGN.rx * K;
      n.yRot += ry * SGN.ry * K;
      n.zRot += rz * SGN.rz * K;
      if (!leg) {
        n.x += tx * SGN.tx / 16;
        n.y += ty * SGN.ty / 16;
        n.z += tz * SGN.tz / 16;
      }
      // 缩放：包里的 sx/sy/sz 是倍率，静止时多半是 1，用比值叠上去
      const sx = val(p, fa, 'sx'), rsx = val(rest, fa, 'sx');
      const sy = val(p, fa, 'sy'), rsy = val(rest, fa, 'sy');
      const sz = val(p, fa, 'sz'), rsz = val(rest, fa, 'sz');
      if (sx && rsx) n.xScale *= sx / rsx;
      if (sy && rsy) n.yScale *= sy / rsy;
      if (sz && rsz) n.zScale *= sz / rsz;
    }
    stat.ok++;
    return true;
  }

  // 调试：把某个生物当前的动作通道打出来（浏览器控制台）
  function dump(type) {
    const P = prog(type);
    return P ? Object.keys(P.map).map((k) => k + '->' + P.map[k]) : null;
  }

  return { enabled, has, pose, dump, dbg, stat, version: D ? D.version : null, mobs: D ? Object.keys(D.mobs) : [] };
})();
if (typeof window !== 'undefined') window.FreshAnim = FreshAnim;