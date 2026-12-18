// 猫猫激战：把仍是土豆造型的 3D 物品模型（猫猫包、搜打撤猫猫藏品）替换成猫头体素模型
(function () {
  'use strict';
  const M3 = self.XZE_M3;
  if (!M3 || !M3.m || !Array.isArray(M3.pal)) return;
  const pal = M3.pal, cache = {};
  function pi(hex) {
    if (cache[hex] !== undefined) return cache[hex];
    let i = pal.indexOf(hex);
    if (i < 0) i = 0;
    return (cache[hex] = i + 1);
  }
  function enc(g) {
    const b = [];
    for (let i = 0; i < g.length;) {
      const v = g[i];
      let n = 1;
      while (i + n < g.length && g[i + n] === v && n < 255) n++;
      b.push(v, n);
      i += n;
    }
    let s = '';
    for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode.apply(null, b.slice(i, i + 4096));
    return btoa(s);
  }
  function cat(opt) {
    opt = opt || {};
    const X = 11, Y = 10, Z = 6, g = new Uint8Array(X * Y * Z);
    const set = (x, y, z, c) => { if (x >= 0 && x < X && y >= 0 && y < Y && z >= 0 && z < Z && c) g[x + X * (z + Z * y)] = c; };
    const P = {
      O: pi(opt.O || 'c86a2e'), D: pi(opt.D || '8a3e1a'), P: pi(opt.P || 'ff8a9a'),
      W: pi(opt.W || 'fff0b4'), K: pi(opt.K || '141519'), G: pi(opt.G || 'ffd23a'),
      R: pi(opt.R || 'ff4a3a'), B: pi(opt.B || '4a94d8'), L: pi(opt.light || '4ad8f0')
    };
    // 头部（2..9 行）与耳朵（0..1 行），深度 0..5
    for (let y = 2; y <= 9; y++) for (let z = 0; z < Z; z++) for (let x = 0; x < X; x++) {
      if ((x === 0 || x === 10) && (y === 2 || y === 9)) continue;
      let c = P.O;
      const face = (z === 0 || z === 5);
      if (face) {
        if ((y === 4 || y === 5) && ((x >= 2 && x <= 3) || (x >= 7 && x <= 8))) c = P.K;        // 眼睛
        else if (y === 6 && x >= 3 && x <= 7) c = P.W;                                         // 口鼻白毛
        else if (y === 7 && x >= 3 && x <= 7) c = (x === 5) ? P.P : P.W;                       // 粉鼻子
        else if (y === 8 && x >= 4 && x <= 6) c = P.W;
        else if ((y === 3 || y === 6) && (x === 1 || x === 2 || x === 8 || x === 9)) c = P.D;  // 橘猫条纹
        else if (y === 8 && (x === 1 || x === 2 || x === 8 || x === 9)) c = P.D;
        else if (y === 2 && (x === 0 || x === 10)) c = P.D;
      } else {
        if (y === 3 && (x === 0 || x === 10)) c = P.D;
      }
      set(x, y, z, c);
    }
    for (let z = 1; z <= 4; z++) {
      set(2, 0, z, P.O); set(8, 0, z, P.O);
      for (const x of [1, 2, 3, 7, 8, 9]) set(x, 1, z, ((z === 2 || z === 3) && (x === 2 || x === 8)) ? P.P : P.O);
    }
    if (opt.crown) {
      for (let z = 2; z <= 3; z++) {
        for (const x of [3, 4, 6, 7]) { set(x, 1, z, P.G); set(x, 0, z, P.G); }
        set(5, 1, z, P.G); set(5, 0, z, P.R);
      }
    }
    if (opt.light) {
      for (let z = 2; z <= 3; z++) { set(5, 1, z, P.K); set(5, 0, z, P.L); }
    }
    return { d: [X, Y, Z], v: enc(g) };
  }
  const V = {
    pickled_potato: { O: '3fa6c0', D: '1f6f86', P: 'ff8cc4', W: 'eaffff', K: '0a1a1e' },
    golden_potato: { O: 'ffd23a', D: 'd99a2b', P: 'ff8a9a', W: 'fff3b8', K: '4a2a14' },
    crown_potato: { O: 'fff0b4', D: 'e0aa18', P: 'ff8a9a', W: 'ffffff', K: '3a1e12', crown: true },
    potato_brooch: { O: 'ffd23a', D: 'd99a2b', P: 'ff8a9a', W: 'fff3b8', K: '4a2a14' },
    diamond_potato: { O: 'd8f6ff', D: '7ab8f0', P: 'ff8cc4', W: 'ffffff', K: '1f4a8a' },
    potato_painting: { O: 'e6ba7e', D: 'a8701c', P: 'ff8a9a', W: 'fffaea', K: '3a1e12' },
    potato_heart: { O: 'e85a44', D: 'c01a1a', P: 'ffb6da', W: 'ff8a9a', K: '3a0e12' },
    potato_sat: { O: 'c3c9da', D: '737781', P: 'ff9a8a', W: 'e9ecf0', K: '141519' },
    spud_bot: { O: '969ba8', D: '5b5f69', P: 'ff9a8a', W: 'e9ecf0', K: '141519', light: '4ad8f0' },
    ice_potato: { O: 'b8dcff', D: '4a94d8', P: 'd8f6ff', W: 'ffffff', K: '18243a' },
    treasure_basin: { O: 'ffd23a', D: 'd99a2b', P: 'ff8a9a', W: 'fff3b8', K: '4a2a14', crown: true },
    jade_potato_vine: { O: '6cc46a', D: '2aa860', P: 'ffb6da', W: 'd6f2da', K: '2a3a1e' },
    potato_plush: { O: 'ff9a5c', D: 'd07a3a', P: 'ffb6da', W: 'fffaea', K: '2a2d34' },
    bomb_potato: { O: 'ff9a5c', D: '8a3e1a', P: 'ff8a9a', W: 'fff0b4', K: '141519', light: 'ff4a3a' },
    bomb_potato_on: { O: 'ff9a5c', D: '8a3e1a', P: 'ff8a9a', W: 'fff0b4', K: '141519', light: '4ad8f0' },
    'potato_heart~stone': { O: 'b8a888', D: '8f7750', P: 'ffb6da', W: 'f6eed6', K: '2e1e10' },
    'potato_heart~gold': { O: 'ffd23a', D: 'd99a2b', P: 'ff8a9a', W: 'fff3b8', K: '4a2a14' },
    'potato_heart~core': { O: 'ff8a9a', D: 'c03040', P: 'ffb6da', W: 'fff0b4', K: '3a0e12', light: 'ff4a3a' }
  };
  for (const id in V) if (Object.prototype.hasOwnProperty.call(M3.m, id)) M3.m[id] = cat(V[id]);
})();
