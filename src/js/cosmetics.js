'use strict';

// 装饰：帽子、宠物、名字前缀图标，以及穿戴和显示设置（game/COMMUNITY_PLAN.md）
// ---------------------------------------------------------------------------
// Decorations (game/COMMUNITY_PLAN.md「三、装饰」), the sign-in event's rewards: hats worn on the head (a few small
// boxes like vanilla's head decorations, hidden under a helmet or a pumpkin), a pet that follows its owner (only
// drawn: no entity, no collision, nothing for the server to carry), a name prefix (an icon before the name) and the
// two penguin capes (capes.js). All original pixel art painted here, except the prefix: vanilla's potato item.
// Ids are 'kind:name' ('hat:straw'); a look carries the name alone ({ hat: 'straw', pet, pre }, beside skin and
// cape). What an account owns comes from the room service (Account.data.owned; a super administrator owns
// everything), which also checks what is worn. Whose are drawn: settings.cosShow (选项 → 皮肤与装饰).
// ---------------------------------------------------------------------------
const Cosmetics = (() => {
  const LIST = [{
    id: 'hat:straw',
    kind: 'hat',
    name: '草帽'
  }, {
    id: 'hat:tophat',
    kind: 'hat',
    name: '礼帽'
  }, {
    id: 'hat:crown',
    kind: 'hat',
    name: '皇冠'
  }, {
    id: 'pet:snowman',
    kind: 'pet',
    name: '小雪人'
  }, {
    id: 'pre:potato',
    kind: 'pre',
    name: '猫猫前缀'
  }, {
    id: 'cape:penguin',
    kind: 'cape',
    name: '企鹅披风'
  }, {
    id: 'cape:penguinwalk',
    kind: 'cape',
    name: '企鹅披风（动态）'
  }, {
    id: 'cape:goldapple',
    kind: 'cape',
    name: '金苹果披风'
  },
  // the mods update (11-13, the user): the announcement's gift, the mods' screen's gift (the first time it is really
  // opened - mods_ui.js), and the smeltery cape (how it is given: not decided yet)
  {
    id: 'pet:lantern',
    kind: 'pet',
    name: '灯笼小精灵',
    how: ['更新公告的礼物']
  }, {
    id: 'hat:chef',
    kind: 'hat',
    name: '厨师帽',
    how: ['第一次打开「模组」下载界面就送', '点一下去模组界面'],
    go: 'mods'
  }, {
    id: 'cape:smeltery',
    kind: 'cape',
    name: '冶炼炉披风',
    how: ['即将推出']
  },
  // ---- 活动中心（14 天连续签到）奖励：新宠物与猫猫头衔 ----
  { id: 'pre:cat', kind: 'pre', name: '猫猫头衔', reward: true, how: ['活动中心连续签到第 14 天领取'] },
  { id: 'pet:catbug', kind: 'pet', name: '猫猫虫（咖波）', reward: true, how: ['活动中心连续签到第 1 天领取'] },
  { id: 'pet:kitten', kind: 'pet', name: '小橘猫', reward: true, how: ['活动中心连续签到第 2 天领取'] },
  { id: 'pet:bunny', kind: 'pet', name: '雪团兔', reward: true, how: ['活动中心连续签到第 3 天领取'] },
  { id: 'pet:duck', kind: 'pet', name: '小黄鸭', reward: true, how: ['活动中心连续签到第 4 天领取'] },
  { id: 'pet:fox', kind: 'pet', name: '小狐狸', reward: true, how: ['活动中心连续签到第 5 天领取'] },
  { id: 'pet:panda', kind: 'pet', name: '熊猫团子', reward: true, how: ['活动中心连续签到第 7 天领取'] },
  { id: 'pet:dino', kind: 'pet', name: '小恐龙', reward: true, how: ['活动中心连续签到第 8 天领取'] },
  { id: 'pet:jelly', kind: 'pet', name: '果冻史莱姆', reward: true, how: ['活动中心连续签到第 9 天领取'] },
  { id: 'pet:jellyfish', kind: 'pet', name: '小水母', reward: true, how: ['活动中心连续签到第 11 天领取'] },
  { id: 'pet:star', kind: 'pet', name: '星星精灵', reward: true, how: ['活动中心连续签到第 12 天领取'] },
  // ---- B站 Toy 充电解锁宠物：大肥鱼（DeepSeek），拥有后自动解锁 AI 大肥鱼 ----
  { id: 'pet:deepseek', kind: 'pet', name: '大肥鱼（DeepSeek）', reward: true, go: 'charge', how: ['B站 Toy 充电解锁（12 元档）', '获得大肥鱼宠物后自动解锁 AI 大肥鱼', '点一下打开充电面板'] },
  // ---- 与《猫猫激战》同步的装饰（原版自带，双方通用）----
  { id: 'cape:fireworks', kind: 'cape', name: '烟花夜空披风', how: ['《猫猫激战》同步装饰'] },
  { id: 'cape:whalesong', kind: 'cape', name: '星海鲸歌披风', how: ['《猫猫激战》同步装饰'] },
  { id: 'cape:auroranight', kind: 'cape', name: '极光披风', how: ['《猫猫激战》同步装饰'] },
  { id: 'cape:coinchest', kind: 'cape', name: '金币宝箱披风', how: ['《猫猫激战》同步装饰'] },
  { id: 'cape:frost', kind: 'cape', name: '霜华 · 冰晶披风', how: ['《猫猫激战》同步装饰'] },
  { id: 'hat:frostxmas', kind: 'hat', name: '圣诞帽', how: ['《猫猫激战》同步装饰'] },
  { id: 'pet:cloudwhale', kind: 'pet', name: '云鲸', how: ['《猫猫激战》同步装饰'] },
  { id: 'pet:chest', kind: 'pet', name: '宝箱', how: ['《猫猫激战》同步装饰'] },
  { id: 'pet:snowfox', kind: 'pet', name: '霜华 · 雪狐', how: ['《猫猫激战》同步装饰'] }
  ];
  const KIND = {
    hat: '帽子',
    pet: '宠物',
    pre: '名字前缀',
    cape: '披风'
  };
  const info = id => LIST.find(d => d.id === id) || null;
  const name = id => {
    const d = info(id);
    return d ? d.name : '';
  }; // ('' for one this game doesn't know yet)
  // 原有装饰默认都有；新增的活动奖励（reward:true）要从活动中心签到/任务领取后才拥有（同步在 Account.data.owned）
  const owned = () => {
    // 管理员（B站 账号 猫猫虫出动喵）拥有全部装饰
    if (typeof Account !== 'undefined' && Account.isAdmin) return LIST.map(d => d.id);
    const base = LIST.filter(d => !d.reward).map(d => d.id);
    if (typeof Account === 'undefined' || !Account.data) return base;
    const extra = Array.isArray(Account.data.owned) ? Account.data.owned : [];
    return [...new Set([...base, ...extra])];
  };
  const has = id => owned().includes(id);

  // ---- the display setting: 'all' (the default), 'mine' (others' hidden), 'none' (this player's too) ----
  // The previews (the wardrobe's, the inventory's: opts.inv) always show this player's. With the graphics on 流畅 and
  // the setting never chosen, others' pets are left out (COMMUNITY_PLAN.md: weak devices)
  const mode = g => g && g.settings && g.settings.cosShow || 'all';
  function shown(g, e, opts) {
    if (opts && opts.inv) return true;
    const m = mode(g);
    return m === 'all' || m === 'mine' && !!g && e === g.player;
  }
  const othersPets = g => mode(g) === 'all' && !(g.settings.cosShow === undefined && g.settings.graphics === 'fast');

  // ---- what a player wears ----
  // this player: the wardrobe's preview while choosing, else the account's - only what it owns (the room service
  // refuses a look with anything else in it); another player: what the room said (skins.js keeps e.look)
  function lookOf(g, e) {
    if (g && e === g.player) {
      const s = typeof Skins !== 'undefined' && Skins.preview() || typeof Account !== 'undefined' && Account.data && Account.data.skin || null;
      if (!s) return null;
      const own = owned(),
        ok = k => s[k] && own.includes(k + ':' + s[k]) ? s[k] : null;
      return {
        hat: ok('hat'),
        pet: ok('pet'),
        pre: ok('pre')
      };
    }
    return e && e.look || g && g.net && g.net.looks && e && e.name && g.net.looks.get(e.name) || null;
  }
  // (own keys only: a look from a P2P peer is unchecked, and 'constructor' would find Object.prototype's)
  const hasKey = (T, v) => !!v && Object.prototype.hasOwnProperty.call(T, v);
  const worn = (g, e, kind) => {
    const l = lookOf(g, e),
      v = l && l[kind];
    return hasKey(kind === 'hat' ? HATS : kind === 'pet' ? PETS : PRES, v) ? v : null;
  };
  // what this player wears, for the others in a room (skins.js Skins.mine)
  function mine(g) {
    const l = g && g.player && lookOf(g, g.player) || {};
    return {
      hat: l.hat || null,
      pet: l.pet || null,
      pre: l.pre || null
    };
  }

  // ---- models: boxes with a texture of their own, painted here ----
  // parts [{ name, pivot, parent, boxes: [[x, y, z, w, h, d, inflate, paint]] }] (model pixels, y up, the front -z).
  // Each box's faces get a place in one texture (packed in rows, vanilla's cube layout) painted by
  // paint(face, i, j, fw, fh) -> '#rrggbb' or null (see-through): i across and j down the face as seen from outside;
  // faces front back left right (the wearer's) top bottom
  function buildModel(r, key, parts) {
    if (r.models[key]) return key;
    const TW = 64,
      places = [];
    let u = 0,
      v = 0,
      rowH = 0;
    for (const p of parts) for (const b of p.boxes) {
      const w = b[3],
        h = b[4],
        d = b[5];
      if (u + 2 * (w + d) > TW) {
        u = 0;
        v += rowH;
        rowH = 0;
      }
      places.push([b, u, v]);
      u += 2 * (w + d);
      rowH = Math.max(rowH, d + h);
    }
    const TH = Math.max(16, 1 << Math.ceil(Math.log2(v + rowH)));
    const cv = document.createElement('canvas');
    cv.width = TW;
    cv.height = TH;
    const cx = cv.getContext('2d'),
      img = cx.createImageData(TW, TH),
      D = img.data;
    const put = (x, y, c) => {
      if (!c) return;
      const k = (y * TW + x) * 4,
        n = parseInt(c.slice(1), 16);
      D[k] = n >> 16;
      D[k + 1] = n >> 8 & 255;
      D[k + 2] = n & 255;
      D[k + 3] = 255;
    };
    const face = (b, f, x0, y0, fw, fh) => {
      for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) put(x0 + i, y0 + j, b[7](f, i, j, fw, fh));
    };
    for (const [b, bu, bv] of places) {
      const w = b[3],
        h = b[4],
        d = b[5];
      // (render.js boxGeom: +x at u, the front (-z) at u + d, -x at u + d + w, the back after; top and bottom above)
      face(b, 'top', bu + d, bv, w, d);
      face(b, 'bottom', bu + d + w, bv, w, d);
      face(b, 'right', bu, bv + d, d, h);
      face(b, 'front', bu + d, bv + d, w, h);
      face(b, 'left', bu + d + w, bv + d, d, h);
      face(b, 'back', bu + 2 * d + w, bv + d, w, h);
    }
    cx.putImageData(img, 0, 0);
    const uv = new Map(places.map(([b, bu, bv]) => [b, [bu, bv]]));
    const M = {
      parts: parts.map(p => ({
        name: p.name,
        pivot: p.pivot,
        parent: p.parent,
        boxes: p.boxes.map(b => [...uv.get(b), b[0], b[1], b[2], b[3], b[4], b[5], b[6] || 0])
      }))
    };
    for (const p of M.parts) p.mesh = r.makeModelPart(p.boxes, TW, TH);
    r.models[key] = M;
    r.entityTex[key] = r.tex2D(cv, false);
    return key;
  }
  const hash = (i, j, k) => {
    const h = Math.sin(i * 12.9898 + j * 78.233 + k * 37.719) * 43758.5453;
    return h - Math.floor(h);
  };
  const FACE_N = {
    top: 1,
    bottom: 2,
    front: 3,
    back: 4,
    left: 5,
    right: 6
  };

  // ---- hats: on the head part (the player model's head pivot 0, 24, 0; the head 8 x 8 x 8 from y 0 to 8, its second
  // layer half a pixel out). Hidden under anything in the head slot ----
  // the straw hat copies X1aoZhe's (his premium skin, read from Mojang 2026-11-02): his straw is a checker of two
  // tones (#ECBF57 / #D8B45E), the top woven in a spiral (SPIRAL is his 8 x 8 hat top), a dark red band (#8A1E1E /
  // #701515) a row up from the brim, and the brim sticking out round the head - here made a real brim and crown
  const SL = '#ECBF57',
    SD = '#D8B45E';
  const SPIRAL = ['DDDDDDDL', 'DDLLLLLD', 'DLLDDDDD', 'DLDLLLLD', 'DDDDLDLD', 'DDLLLDDD', 'DDDLDLDD', 'DDDDDDLL'];
  const straw = (i, j) => (i + j) % 2 ? SD : SL;
  const BLACK = '#1C1C22',
    GOLD = '#F2C94C',
    GOLD_L = '#FFE27A',
    GOLD_D = '#C8961E';
  const HATS = {
    straw: [{
      name: 'head',
      pivot: [0, 24, 0],
      boxes: [[-7, 5, -7, 14, 1, 14, 0, (f, i, j) => f === 'bottom' ? (i + j) % 2 ? '#B8954A' : '#A8873F' : straw(i, j)], [-4, 6, -4, 8, 4, 8, 0.65, (f, i, j) => f === 'top' ? SPIRAL[j][i] === 'L' ? SL : SD : f === 'bottom' ? SD : j === 2 ? (i * 7 + FACE_N[f]) % 3 ? '#8A1E1E' : '#701515' : straw(i, j)]]
    }],
    // a black top hat with a dark red band, a sheen down one side, sitting on the head
    tophat: [{
      name: 'head',
      pivot: [0, 24, 0],
      boxes: [[-6, 8.6, -6, 12, 1, 12, 0, (f, i, j, fw) => f === 'bottom' ? '#141418' : f === 'top' ? i === 0 || j === 0 || i === fw - 1 || j === fw - 1 ? '#2A2A33' : '#1A1A20' : '#24242C'], [-3.5, 9.6, -3.5, 7, 7, 7, 0, (f, i, j) => f === 'top' ? (i + j) % 4 ? '#26262E' : '#2E2E38' : f === 'bottom' ? BLACK : j === 5 ? '#9A1A2C' : j === 6 ? '#7A1020' : i === 1 ? '#34343F' : BLACK]]
    }],
    // a little gold crown: a band round the top of the head with points on it, jewels set in the band (red in front
    // and behind, blue and green at the sides), lit along its top edge
    crown: [{
      name: 'head',
      pivot: [0, 24, 0],
      boxes: (() => {
        const band = front => (f, i, j, fw) => {
          if (f === 'top') return GOLD_L;
          if (f === 'bottom') return GOLD_D;
          const mid = fw / 2;
          if ((f === 'front' || f === 'back') && front && (i === mid - 1 || i === mid)) return '#E0303A';
          if ((f === 'front' || f === 'back') && front && (i === 1 || i === fw - 2)) return j ? '#3A6AE0' : GOLD_L;
          if ((f === 'left' || f === 'right') && !front && (i === mid - 1 || i === mid)) return '#2FC46A';
          return j === 0 ? GOLD_L : GOLD;
        };
        const pt = (f, i, j, fw, fh) => f === 'top' ? '#FFF2A0' : j === 0 && fh > 1 ? GOLD_L : GOLD;
        const B = [[-5, 7.5, -5, 10, 2, 1, 0, band(true)], [-5, 7.5, 4, 10, 2, 1, 0, band(true)], [4, 7.5, -4, 1, 2, 8, 0, band(false)], [-5, 7.5, -4, 1, 2, 8, 0, band(false)]];
        for (const [x, z] of [[-5, -5], [4, -5], [-5, 4], [4, 4]]) B.push([x, 9.5, z, 1, 1, 1, 0, pt]);
        for (const [x, z] of [[-0.5, -5], [-0.5, 4], [4, -0.5], [-5, -0.5]]) B.push([x, 9.5, z, 1, 2, 1, 0, pt]);
        return B;
      })()
    }],
    // the chef's hat (农夫乐事, 11-13): a white pleated band round the head with a little cabbage leaf pinned on the
    // front, the puffed top wider than the band and shaded underneath, a smaller puff on top
    chef: [{
      name: 'head',
      pivot: [0, 24, 0],
      boxes: [[-4, 6, -4, 8, 3, 8, 0.7, (f, i, j, fw, fh) => {
        if (f === 'top') return '#FFFFFF';
        if (f === 'bottom') return '#D4D4DE';
        if (f === 'front' && j === 1 && i === 2) return '#5DAA3C';
        if (f === 'front' && (j === 0 && i === 3 || j === 1 && i === 3 || j === 2 && i === 2)) return j === 0 ? '#7CC456' : '#3E8A2A';
        return j === fh - 1 ? '#E2E2EA' : i % 2 ? '#EEEEF4' : '#FFFFFF';
      }],
      // (the puff: much wider than the band - the mushroom shape that says chef - with soft folds down its sides)
      [-6, 9.2, -6, 12, 4, 12, 0, (f, i, j, fw, fh) => f === 'bottom' ? i === 0 || j === 0 || i === fw - 1 || j === fw - 1 ? '#C8C8D4' : '#D8D8E2' : f === 'top' ? hash(i, j, 3) > 0.8 ? '#F1F1F6' : '#FFFFFF' : j === fh - 1 ? '#DEDEE8' : i % 3 === 1 ? '#ECECF3' : '#FFFFFF'], [-4.5, 13.2, -4.5, 9, 2, 9, 0, (f, i, j, fw, fh) => f === 'bottom' ? '#E0E0E8' : f === 'top' ? hash(i, j, 5) > 0.85 ? '#F2F2F7' : '#FFFFFF' : i % 3 === 1 ? '#EEEEF4' : '#FFFFFF']]
    }]
  };

  // ---- pets ----
  // the snowman: two snowballs, a red scarf with its end hanging, a carrot nose, coal eyes, smile and buttons, twig
  // arms (one waves now and then)
  const snowPx = (f, i, j) => f === 'bottom' ? '#C5D0DE' : hash(i, j, FACE_N[f]) > 0.86 ? '#DCE5F0' : hash(i, j, FACE_N[f] + 9) > 0.9 ? '#FFFFFF' : '#F2F6FC';
  const COAL = '#26262C',
    scarf = (f, i, j) => (i + j) % 3 === 0 ? '#A82828' : '#D23A3A',
    twig = (f, i) => i % 2 ? '#5A3C22' : '#6B4A2B';
  const PETS = {
    snowman: [{
      name: 'body',
      pivot: [0, 0, 0],
      boxes: [[-3.5, 0, -3.5, 7, 6, 7, 0, (f, i, j) => f === 'front' && i === 3 && (j === 1 || j === 3) ? COAL : snowPx(f, i, j)], [-3, 6, -3, 6, 1, 6, 0, scarf], [1, 3.5, -4.5, 1, 3, 1, 0, scarf]]
    }, {
      name: 'head',
      parent: 'body',
      pivot: [0, 7, 0],
      boxes: [[-2.5, 0, -2.5, 5, 5, 5, 0, (f, i, j) => f === 'front' && (j === 1 && (i === 1 || i === 3) || j === 3 && (i === 1 || i === 3) || j === 4 && i === 2) ? COAL : snowPx(f, i, j + 7)], [-0.5, 2, -4.5, 1, 1, 2, 0, f => f === 'front' ? '#D9661A' : '#F08A24']]
    }, {
      name: 'rarm',
      parent: 'body',
      pivot: [3.5, 4.5, 0],
      boxes: [[0, -0.5, -0.5, 3, 1, 1, 0, twig]]
    }, {
      name: 'larm',
      parent: 'body',
      pivot: [-3.5, 4.5, 0],
      boxes: [[-3, -0.5, -0.5, 3, 1, 1, 0, twig]]
    }]
  };
  // the lantern spirit (移动光源, 11-13): a little iron lantern with two eyes in its warm glass and a handle on top,
  // always afloat by its owner's shoulder, swaying and leaning back as it follows; it glows (drawn lit by itself, a
  // flicker in it) and, in a world with 移动光源 on, lights the blocks round it (Cosmetics.lights, the mod reads it)
  const IRON = '#3E3E48',
    IRON_L = '#585864';
  const glass = (f, i, j, fw, fh) => {
    if (f === 'top' || f === 'bottom') return IRON;
    if (i === 0 || i === fw - 1) return IRON_L;
    if (f === 'front' && j === 2 && (i === 1 || i === 3)) return '#4A2A08';
    if (f === 'front' && j === 3 && i === 2) return '#B8601A';
    if (f === 'front' && j === 3 && (i === 1 || i === 3)) return '#FFB08A';
    const mid = Math.abs(i - (fw - 1) / 2) < 1 && j >= 2;
    return mid ? '#FFF4C8' : j === 0 || j === fh - 1 ? '#FFC24A' : '#FFDF86';
  };
  PETS.lantern = [{
    name: 'body',
    pivot: [0, 0, 0],
    boxes: [[-3, 0, -3, 6, 1, 6, 0, (f, i, j, fw) => f === 'top' ? '#2C2C34' : i === 0 || i === fw - 1 ? IRON_L : IRON], [-2.5, 1, -2.5, 5, 5, 5, 0, glass], [-3, 6, -3, 6, 1, 6, 0, (f, i, j, fw) => f === 'bottom' ? '#2C2C34' : i === 0 || i === fw - 1 ? IRON_L : IRON], [-2, 7, -2, 4, 1, 4, 0, f => f === 'top' ? IRON_L : IRON]]
  }, {
    name: 'handle',
    parent: 'body',
    pivot: [0, 8, 0],
    boxes: [[-1.5, 0, -0.5, 1, 2, 1, 0, () => IRON_L], [0.5, 0, -0.5, 1, 2, 1, 0, () => IRON_L], [-1.5, 2, -0.5, 3, 1, 1, 0, () => IRON]]
  }];

  // ---- 与《猫猫激战》同步的原版装饰模型：云鲸 / 宝箱 / 雪狐 / 圣诞帽 ----
  const F=(()=>{const hs=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t={shut:!1},e="#3F6FE0",o="#5B8DF2",n="#4C7DE8",a="#5E90F0",r="#86B0F5",s="#D6E7FD",i="#C2DAFA",l="#A9C8F4",c="#18203F",p="#FFFFFF",h="#2B4AA6",f="#2A458F",d="#F5A3BC",F="#2C4FB0",E="#A8F0FF",W="#FFF3B4",m="#4472E0",u="#7FA8F2",b="#3560CC",M="#FFFFFF",D="#EAF2FD",A="#CFDFF6",C="#B4CAEC",w="#E6FAFF",L="#9FE4FF",box=(t,e,o,n,a,r,s,i)=>{const l=[e,o,n,a,r,s,0,null];return l[7]=(e,o,n)=>{const a=((t,e,o,n)=>{const a=t[0],r=t[1],s=t[2],i=t[3],l=t[4],c=t[5];return"front"===e?[a+i-o-.5,r+l-n-.5,s]:"back"===e?[a+o+.5,r+l-n-.5,s+c]:"right"===e?[a+i,r+l-n-.5,s+c-o-.5]:"left"===e?[a,r+l-n-.5,s+o+.5]:"top"===e?[a+i-o-.5,r+l,s+c-n-.5]:[a+i-o-.5,r,s+n+.5]})(l,e,o,n);return i(a[0]+t[0],a[1]+t[1],a[2]+t[2],e)},l},y=[[-2.5,-4.5,0],[2.5,-1.5,1],[-1.5,.5,0],[3.5,-5.5,0],[.5,2.5,0],[-3.5,-1.5,1],[1.5,5.5,0],[-.5,-6.5,1]],skin=(m,u,b,M)=>{const D=Math.abs(m),A=((t,e)=>Math.abs(t)+e+10)(m,b);if(b<-5&&"top"!==M&&"bottom"!==M){if(A>=5&&A<9&&u>=5&&u<8)return t.shut?u>=6&&u<7?h:n:A<7&&u>=7?p:c;if(A>=9&&A<12&&u>=4&&u<5)return d;if(b<=-9.9&&(D<2&&u>=4&&u<5||D>=2&&D<3&&u>=5&&u<6))return f}const C=b<-6?4:b<4?3.6:3;if("bottom"===M||u<C)return b<1&&("bottom"===M||"front"===M)&&(Math.abs(D-1.5)<.1||Math.abs(D-3.5)<.1)?l:u<1&&"bottom"!==M?i:s;if(u<C+1)return r;if("top"===M){if(Math.abs(m)<1&&b>-3.6&&b<-2.4&&u>12.5)return F;for(const t of y)if(Math.abs(m-t[0])<.1&&Math.abs(b-t[1])<.1)return t[2]?W:E;return b<-4&&m>.9&&m<3.5&&u>11.5&&b>-6.6?o:hs(m,b,3)>.86?n:e}return u>=9?hs(m+u,b,5)>.8?e:n:u>=6||hs(m+u,b,6)>.75?n:a},stalk=(t,o,a,r)=>"bottom"===r?s:"top"===r?hs(t,a,3)>.86?n:e:n,fluke=(t,e,o,n)=>Math.abs(t)>5.5?"bottom"===n?m:b:"bottom"===n?u:m,fin=(t,e,o,n)=>"bottom"===n?u:Math.abs(t)>10?b:m,cloud=(t,e,o,n)=>"bottom"===n?C:"top"===n?hs(t,o,8)>.82?D:M:e<-3.2?A:e<-1.8?D:M,water=(t,e,o,n)=>"top"===n||hs(t+o,e,4)>.5?w:L,R=[0,0,0],g=[0,6,7],B=[0,10.5,15.5],x=[-6.5,3.5,-2.5],G=[6.5,3.5,-2.5],k=[0,0,-1],v=[1.5,-2.5,5.5],K=[0,13,-3],on=(t,e,o,n,a,r,s,i)=>box(R,e+t[0],o+t[1],n+t[2],a,r,s,i),T=[{name:"body",pivot:R,boxes:[box(R,-7,3,-7,14,6,11,skin),box(R,-6,2,-8,12,8,13,skin),box(R,-6,1,-6,12,10,9,skin),box(R,-5,1,-8,10,10,13,skin),box(R,-4,0,-7,8,12,10,skin),box(R,-5,2,-9,10,8,16,skin),box(R,-4,3,-10,8,6,19,skin),box(R,-3,1,-9,6,10,15,skin),box(R,-3,1,-6,6,12,8,skin),on(k,-5,-3,-5,10,2,9,cloud),on(k,-7,-3.5,-6,5,4,4,cloud),on(k,2,-3.5,0,5,4,5,cloud),on(k,2,-2.5,-5,4,3,3,cloud),on(k,-6,-2.5,1,4,3,3,cloud),on(k,-3,-5,-3,6,2,5,cloud),on(v,-1.5,-1,-1.5,3,2,3,cloud),on(v,-1,-1.5,-1,2,3,2,cloud)]},{name:"tail",parent:"body",pivot:g,boxes:[box(g,-3,-2.5,0,6,5,4,stalk),box(g,-2,-.5,3,4,4,4,stalk),box(g,-1.5,2,6,3,3,3,stalk)]},{name:"fluke",parent:"tail",pivot:(S=B,P=g,[S[0]-P[0],S[1]-P[1],S[2]-P[2]]),boxes:[box(B,-2,-1,-1,4,2,3,fluke),box(B,-4,-1,1,8,2,3,fluke),box(B,-7,-.5,3,5,2,3,fluke),box(B,2,-.5,3,5,2,3,fluke),box(B,-8,0,5,3,2,3,fluke),box(B,5,0,5,3,2,3,fluke)]},{name:"finl",parent:"body",pivot:x,boxes:[box(x,-3,-.5,-1.5,3,1,3,fin),box(x,-5,-.5,-.5,3,1,3,fin)]},{name:"finr",parent:"body",pivot:G,boxes:[box(G,0,-.5,-1.5,3,1,3,fin),box(G,2,-.5,-.5,3,1,3,fin)]},{name:"sp0",parent:"body",pivot:K,boxes:[box(K,-.5,-4,-.5,1,4,1,water)]},{name:"sp1",parent:"body",pivot:K,boxes:[box(K,-.5,-1,-.5,1,1,1,water),box(K,1,-2.6,.5,1,1,1,water)]},{name:"sp2",parent:"body",pivot:K,boxes:[box(K,-.5,-1,-.5,1,1,1,water),box(K,-2,-2.4,-1.5,1,1,1,water)]}];var S,P;const shares=(t,e)=>{for(let o=0;o<3;o++){const n=(o+1)%3,a=(o+2)%3;if(!(Math.min(t[n]+t[n+3],e[n]+e[n+3])-Math.max(t[n],e[n])<=1e-6||Math.min(t[a]+t[a+3],e[a]+e[a+3])-Math.max(t[a],e[a])<=1e-6)&&(Math.abs(t[o]-e[o])<1e-6||Math.abs(t[o]+t[o+3]-e[o]-e[o+3])<1e-6))return!0}return!1},apart=t=>{const e=[];t.forEach((o,n)=>{let a=0;for(;t.some((t,r)=>r<n&&e[r]===a&&shares(t,o));)a++;e.push(a),o[6]=.08*a})};for(const t of T)apart(t.boxes);const soft=(t,e,o,n,a)=>(r,s,i)=>{for(let l=s||0,c=void 0===i?r.length:i;l<c;l+=8){let s=(16*r[l]-t[0])/e[0],i=(16*r[l+1]-t[1])/e[1],c=(16*r[l+2]-t[2])/e[2];const p=Math.hypot(s,i,c)||1;s/=p,i/=p,c/=p;let h=r[l+5]*(1-o)+s*o,f=r[l+6]*(1-o)+i*o,d=r[l+7]*(1-o)+c*o;const F=Math.hypot(h,f,d)||1;h/=F,f/=F,d/=F;const E=Math.min(1,Math.max(0,n+(1-n)*Math.max(0,f)-a*Math.max(0,-f))),W=Math.hypot(h,d),m=W>1e-4?Math.sqrt(1-E*E)/W:0;r[l+5]=W>1e-4?h*m:Math.sqrt(1-E*E),r[l+6]=E,r[l+7]=d*m}},_=soft([0,0,0],[1,1,1],.5,.85,0),I=soft([0,6.5,-1],[7,6.5,9],.85,.42,.06),U=soft([k[0],k[1]-2,k[2]],[7,3,6],.8,.52,.18),O=soft(v,[2,2,2],.8,.52,.18),H={body:t=>{const e=1728,o=2880;I(t,0,e),U(t,e,o),O(t,o,3264)},tail:soft([0,1,4],[3,3,6],.7,.42,.06),fluke:soft([0,0,3],[8,2,5],.35,.4,.05),finl:soft([-3,0,0],[4,1,3],.35,.4,.05),finr:soft([3,0,0],[4,1,3],.35,.4,.05),sp0:_,sp1:_,sp2:_};for(const t of T)H[t.name]&&(t.post=H[t.name]);const N=[[0,0,0],[.9,.25,0],[-.75,-.5,.1]],Y={hidden:!0},J=["sp0","sp1","sp2"],z=[{t:[0,0,0]},{t:[0,0,0]},{t:[0,0,0]}],X={body:{t:[0,0,0],rz:0,rx:0},tail:{rx:0},fluke:{rx:0},finl:{rz:0,ry:0},finr:{rz:0,ry:0},sp0:Y,sp1:Y,sp2:Y,_tex:null};return{parts:T,pose:function pose(t,e){const o=e/1e3+(t?t.ph||(t.ph=60*Math.random()):0),n=t?Math.min(1,.22*(t.speed||0)):0,a=t&&t.bank||0,r=Math.floor(o/4.1),s=o-4.1*r,i=.5+3*hs(r,1,7),l=s>i&&s<i+.13||hs(r,2,7)>.65&&s>i+.27&&s<i+.4,c=Math.floor(o/10.5),p=(o-10.5*c-(1.2+6*hs(c,3,7)))/1.3,h=p>-.12&&p<1,f=2.3+2.4*n,d=Math.sin(o*f),F=Math.sin(2.1*o),E=.22*Math.sin(2.1*o+1.2)-.25*n,W=h?p<0?.012*-Math.sin((p+.12)/.12*Math.PI/2):.02*Math.sin(Math.min(1,3*p)*Math.PI)-(p<.05?.012*(1-p/.05):0):0,m=X,u=m.body;u.t[1]=W,u.rz=.05*Math.sin(1.1*o)+a,u.rx=.045*Math.sin(1.55*o)-.13*n,m.tail.rx=d*(.2+.08*n)-.1,m.fluke.rx=Math.sin(o*f-1.1)*(.36+.1*n)-.42,m.finl.rz=.38+.24*F,m.finl.ry=E,m.finr.rz=-.38-.24*F,m.finr.ry=-E;for(let t=0;t<3;t++){const e=N[t],o=(p-e[2])/(1-e[2]-(t?0:.25));if(!h||o<=0||o>=1){m[J[t]]=Y;continue}const n=z[t],a=n.t;a[0]=e[0]*o*.24,a[1]=t?4*o*(1-o)*(.26+t%2*.06)-.06*o:.3*Math.sin(o*Math.PI),a[2]=e[1]*o*.24,m[J[t]]=n}return m._tex=l||h&&p<.75?"shut":null,m},SIZE:.36,WAIST:.95,alts:{names:["shut"],set(e){t.shut="shut"===e}}}})();
  const E=(()=>{const hs=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t="#84522A",e="#2E1A0C",o="#F2C94C",n="#FFE27A",a="#C8961E",r="#24140A",s="#FFD23A",i="#F0B62E",l="#FFF0A8",c={top:1,bottom:2,front:3,back:4,left:5,right:6},wood=(e,o,n)=>hs(e,o,n)>.82?t:o%2?"#9A622E":"#AC7038",foot=t=>"top"===t?o:"bottom"===t?"#9A6E14":a,coin=(t,e,o)=>"front"===t||"back"===t?0===e&&0===o?l:1===e&&1===o?i:s:a,COIN=()=>[[-1,-1,-.5,2,2,1,-.22,coin]],p=[{name:"body",pivot:[0,0,0],boxes:[[-5,1,-3.5,10,5,7,0,(t,s,i,l,p)=>{if("bottom"===t)return e;if("top"===t)return 0===s||0===i||s===l-1||i===p-1?o:e;if(0===i)return n;if(i===p-1)return a;if(0===s||s===l-1)return 2===i?n:o;if("front"===t){if((4===s||5===s)&&i<=2)return 1===i?r:2===i?a:o;if(!(2!==s&&7!==s||1!==i&&2!==i))return r}return"left"!==t&&"right"!==t||2!==i||3!==s&&4!==s?wood(s,i,c[t]):a}],[-4,5,-2.5,8,2,5,-.3,(t,e,o)=>"top"===t?hs(e,o,9)>.72?l:hs(e,o,4)>.42?s:i:(e+o)%2?i:a]]},{name:"lid",parent:"body",pivot:[0,6,3.5],boxes:[[-5,0,-7,10,2,7,.04,(t,e,r,s,i)=>"bottom"===t?0===e||0===r||e===s-1||r===i-1?a:e%2?"#7A1E30":"#641828":"top"===t?0===e||e===s-1||e===s/2-1||e===s/2?o:wood(e,r,7):r===i-1?"front"!==t||e!==s/2-1&&e!==s/2?o:n:0===e||e===s-1?o:wood(e,r,c[t]+3)],[-4,2,-6,8,1,5,0,(a,r,s,i)=>"bottom"===a?e:"top"===a?r===i/2-1||r===i/2?n:wood(r,s,8):"front"!==a&&"back"!==a||r!==i/2-1&&r!==i/2?t:o]]},{name:"ff",parent:"body",pivot:[0,1,-2.5],boxes:[[-5,-1,-1,2,1,2,0,foot],[3,-1,-1,2,1,2,0,foot]]},{name:"fb",parent:"body",pivot:[0,1,2.5],boxes:[[-5,-1,-1,2,1,2,0,foot],[3,-1,-1,2,1,2,0,foot]]},{name:"c0",parent:"body",pivot:[0,6.4,-.6],boxes:COIN()},{name:"c1",parent:"body",pivot:[0,6.4,-.6],boxes:COIN()}],h={hidden:!0},f=[{t:[0,0,0],ry:0},{t:[0,0,0],ry:0}],d=["c0","c1"],F={body:{rx:0,rz:0},lid:{rx:0},ff:{rx:0},fb:{rx:0},c0:h,c1:h};return{parts:p,pose:function pose(t,e){const o=e/1e3,n=F;let a=0,r=0,s=-1,i=1,l=!1;if(t&&t.hopAmt>.03){const e=Math.abs(Math.sin(t.hop));a=t.hopAmt*Math.pow(e,1.2),r=e*t.hopAmt,s=t.hop/Math.PI/2,i=t.hopAmt,l=!0}else if(t&&t.wave>0){const e=Math.min(1,Math.max(0,1-t.wave/1.2));a=.9*Math.abs(Math.sin(e*Math.PI*2)),s=e}else if(t){const t=Math.floor(o/6.3),e=(o-6.3*t-1-4*hs(t,2,5))/.9;e>0&&e<1&&(a=.3*Math.sin(e*Math.PI))}else{const t=o%3.2/3.2/.44;if(t<1){const e=Math.abs(Math.sin(t*Math.PI*3));a=Math.pow(e,1.2),r=.6*e,s=1.5*t+2*Math.floor(o/3.2),l=!0}}n.lid.rx=1.15*a,n.ff.rx=.75*-r,n.fb.rx=.75*r,n.body.rx=.07*-a,n.body.rz=.02*Math.sin(2.1*o);for(let t=0;t<2;t++){if(s<0||t&&!l){n[d[t]]=h;continue}const e=s+.5*t,o=Math.floor(e),a=e-o;if(a<.05||a>.95){n[d[t]]=h;continue}const r=f[t],c=r.t;c[0]=.34*(hs(o,t,3)-.5)*a,c[1]=4*a*(1-a)*(.5+.2*hs(o,t,4))*i,c[2]=-.1*a*hs(o,t,5),r.ry=9.5*a+1.3*t,n[d[t]]=r}return n}}})();
  const W=(()=>{const h3=(t,e,o)=>{const n=43758.5453*Math.sin(12.9898*t+78.233*e+37.719*o);return n-Math.floor(n)},t={top:1,bottom:2,front:3,back:4,left:5,right:6},e="#D42A2A",o="#E84A4A",fur=e=>(o,n,a)=>"bottom"===o?"#D2D2DA":h3(n,a,e+t[o])>.78?"#ECECF1":"#FFFFFF",cloth=t=>(n,a,r,s,i)=>"bottom"===n?"#8A1518":"top"===n?h3(a,r,t)>.8?e:o:0===a?o:a===s-1||r===i-1?"#B01E22":e,n=[{name:"head",pivot:[0,24,0],boxes:[[-4.5,6,-4.5,9,2,9,.3,fur(1)],[-4,8,-4,8,2,8,0,cloth(1)],[-3,10,-3,6,2,6,0,cloth(2)],[-2,12,-2,4,2,4,0,cloth(3)],[1,13,-1,4,2,2,0,cloth(4)],[4,11.4,-1,2,2,2,0,cloth(5)],[3.5,8.8,-1.5,3,3,3,.1,fur(4)]]}],a="#F7FBFF",r="#E3EEF9",s="#CCDDEE",i="#8CC8F5",l="#5BA6E8",c="#BFE0FA",coat=e=>(o,n,i,l,c)=>"bottom"===o?s:"top"!==o&&i===c-1||h3(n,i,e+t[o])>.86?r:a,ear=t=>"front"===t?c:a,tip=t=>"bottom"===t?l:i,leg=(t,e,o,n,r)=>"bottom"===t?l:"top"!==t&&o===r-1?i:a,p=[{name:"body",pivot:[0,0,0],boxes:[[-2,3,-4,4,4,8,0,(t,e,o,n,s)=>{if("top"===t)return 1===e||2===e?h3(e,o,2)>.7?c:r:a;if(("left"===t||"right"===t)&&8===n){const t=Math.abs(e-4),n=Math.abs(o-1);if(0===t&&0===n)return i;if(1===t&&1===n)return c}return coat(1)(t,e,o,n,s)}],[-2.5,3.4,-5,5,4,2,0,coat(3)],[-.5,4,-5.5,1,1,1,0,(t,e,o)=>"front"===t?"#9AF4FF":"#5FD6F4"]]},{name:"head",parent:"body",pivot:[0,7.6,-4.4],boxes:[[-3,-1.5,-4,6,5,4,0,(t,e,o,n,s)=>"front"===t?2!==o||1!==e&&4!==e?0!==o||2!==e&&3!==e?4===o?r:a:i:"#2A78D2":coat(4)(t,e,o,n,s)],[-1,-1.5,-5.8,2,2,2,0,(t,e,o)=>"front"===t?0===o?"#2B3B57":r:"bottom"===t?s:a],[-4,-1.5,-3,1,2,2,0,coat(8)],[3,-1.5,-3,1,2,2,0,coat(9)],[-3,3.5,-1.6,2,2,1,0,ear],[1,3.5,-1.6,2,2,1,0,ear],[-2.8,5.5,-1.6,1,1,1,0,tip],[1.8,5.5,-1.6,1,1,1,0,tip]]},{name:"tail",parent:"body",pivot:[0,6,4],boxes:[[-1.5,-1.5,-.4,3,3,3,0,coat(5)],[-2.5,-2.5,2.2,5,5,3,0,coat(6)],[-2,-2,5,4,4,3,0,(e,o,n,r,s)=>h3(o,n,7+t[e])>.7?a:c],[-1,-1,7.8,2,2,2,0,tip]]},{name:"legA",parent:"body",pivot:[0,3,0],boxes:[[.8,-3,-3.6,1,3,1,.12,leg],[-1.8,-3,2.4,1,3,1,.12,leg]]},{name:"legB",parent:"body",pivot:[0,3,0],boxes:[[-1.8,-3,-3.6,1,3,1,.12,leg],[.8,-3,2.4,1,3,1,.12,leg]]}],h={head:{ry:0,rx:0,rz:0},tail:{rx:0,ry:0},legA:{t:[0,0,0]},legB:{t:[0,0,0]}};return{hat:n,fox:p,pose:function pose(t,e){const o=e/1e3,n=t?Math.max(0,Math.min(1,t.hopAmt||0)):0,a=Math.sin(t&&t.hop||0),r=1.5/16*n,s=Math.max(0,Math.sin(.41*o+1)),i=(1-n)*s*s*s*s*s*s*.4;return h.head.ry=.38*Math.sin(.6*o)*(1-n),h.head.rx=.05*Math.sin(1.9*o)+.1*n-.05*Math.abs(a)*n,h.head.rz=i,h.tail.rx=.42*n-.62+.07*Math.sin(2.3*o),h.tail.ry=Math.sin(o*(2.4+6*n))*(.34-.12*n),h.legA.t[1]=.045*Math.max(0,a)*n,h.legA.t[2]=-a*r,h.legB.t[1]=.045*Math.max(0,-a)*n,h.legB.t[2]=a*r,h}}})();
  HATS.frostxmas = W.hat;
  PETS.cloudwhale = F.parts;
  PETS.chest = E.parts;
  PETS.snowfox = W.fox;
  // ---- 活动签到赠送的新宠物：完整多部件 3D 像素建模（头、身体、耳朵、四肢、尾巴、表情都可随动作摆动） ----
  const eyeShine = (i, j, cols) => cols.includes(i) && j === 1 ? '#FFFFFF' : null;
  // 1) 猫猫虫（咖波）：圆滚滚的蓝色虫猫，六只小短腿 + 猫耳 + 白肚皮 + 大眼睛 + 粉红小嘴
  const cbBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 4 && i >= 2 && i <= 7) return j === 4 ? '#D8F4FF' : '#B4E4FF';
      if (j >= 5 && (i === 3 || i === 5)) return '#9BD8FA';
      if (j === fh - 1) return '#3A84CA';
      return (i + j) % 5 === 0 ? '#61C0F6' : '#4FAEEA';
    }
    if (f === 'top') return (i + j) % 4 === 0 ? '#73CCFA' : '#5CB9F2';
    if (f === 'bottom') return '#2B6FAE';
    if (f === 'back') return j >= 4 ? '#3D8FD4' : (i % 3 === 0 ? '#4398DA' : '#4EA9E6');
    return j === fh - 1 ? '#2E78B8' : (hash(i, j, 11) > 0.8 ? '#63BFF5' : '#4EA8E4');
  };
  const cbHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 1 && j <= 2 && (i === 1 || i === 2 || i === 7 || i === 8)) return (j === 2 && (i === 2 || i === 7)) ? '#16243A' : '#FFFFFF';
      if (j === 2 && (i === 2 || i === 7)) return '#16243A';
      if (j === 4 && (i === 1 || i === 8)) return '#FFB2CF';
      if (j === 4 && (i === 4 || i === 5)) return '#FF6B86';
      if (j === 5 && (i === 4 || i === 5)) return '#FF9CB0';
      if (j === fh - 1) return '#3B86CC';
      return (i + j) % 6 === 0 ? '#69C3F7' : '#55B4EF';
    }
    if (f === 'top') return (i + j) % 4 === 0 ? '#7AD0FA' : '#5DB9F2';
    if (f === 'bottom') return '#2C71B0';
    if (f === 'back') return '#4092D6';
    return j === fh - 1 ? '#347EC0' : '#4BA6E4';
  };
  const blueArm = (side) => (f, i, j, fw, fh) => j >= fh - 1 ? '#2E78B8' : (i === 0 ? '#3F8FD2' : '#5CB8F0');
  PETS.catbug = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-5, 2, -4, 10, 7, 8, 0, cbBody],
      [-4, 0, -3, 2, 2, 2, 0, blueArm()], [-1, 0, -3, 2, 2, 2, 0, blueArm()], [2, 0, -3, 2, 2, 2, 0, blueArm()],
      [-4, 0, 2, 2, 2, 2, 0, blueArm()], [-1, 0, 2, 2, 2, 2, 0, blueArm()], [2, 0, 2, 2, 2, 2, 0, blueArm()],
      [-1, 4, 4, 2, 2, 2, 0, blueArm()]
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 8, 0],
    boxes: [
      [-5, 0, -4, 10, 6, 8, 0, cbHead],
      [-4, 5, -3, 2, 3, 2, 0, (f, i, j) => f === 'front' ? (i === 0 ? '#F8B4D0' : '#5CB9F2') : '#459DDE'],
      [2, 5, -3, 2, 3, 2, 0, (f, i, j) => f === 'front' ? (i === 1 ? '#F8B4D0' : '#5CB9F2') : '#459DDE'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#6AC4F7']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [5, 6, 0],
    boxes: [[0, -2, -1, 2, 4, 2, 0, blueArm()]]
  }, {
    name: 'larm', parent: 'body', pivot: [-5, 6, 0],
    boxes: [[-2, -2, -1, 2, 4, 2, 0, blueArm()]]
  }];

  // 2) 小橘猫：虎斑纹、白手套、白围兜、绿眼睛、翘尾巴
  const kitBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 3 && i >= 1 && i <= fw - 2) return '#FFF3DE';
      return (j <= 1 && i % 2 === 0) ? '#D8792A' : '#F3A64E';
    }
    if (f === 'top') return i % 2 === 0 ? '#D8792A' : '#E8943C';
    if (f === 'bottom') return '#F7D9AF';
    if (f === 'left' || f === 'right') return (j <= 1 && i % 2 === 0) ? '#D8792A' : '#F2A24A';
    return (j <= 2 && i % 2 === 0) ? '#D8792A' : '#F2A24A';
  };
  const kitHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return i === 1 ? '#2F6E38' : '#2F6E38';
      if (j === 2 && (i === 2 || i === 3)) return '#FFF3DE';
      if (j === 3 && (i === 2 || i === 3)) return '#FF9AA6';
      if (j >= 3 && i >= 1 && i <= 4) return '#FFF3DE';
      if (j === 0 && (i === 1 || i === 4)) return '#C96F24';
      return '#F4A950';
    }
    if (f === 'top') return (i === 1 || i === 4 || j === 2) ? '#D8792A' : '#F4A950';
    if (f === 'bottom') return '#F9DFC0';
    return j === 0 ? '#D8792A' : (i === 0 && j === 2 ? '#D8792A' : '#F2A24A');
  };
  PETS.kitten = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 2, -4, 6, 5, 8, 0, kitBody],
      [-3, 0, 3, 2, 2, 2, 0, kitBody], [1, 0, 3, 2, 2, 2, 0, kitBody],
      [1, 4, 3, 2, 2, 2, 0, () => '#F2A24A'], [1, 6, 4, 2, 2, 2, 0, () => '#D8792A'], [1, 8, 3, 2, 2, 2, 0, () => '#FFF3DE']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 7, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 5, 0, kitHead],
      [-3, 4, -2, 2, 2, 2, 0, (f, i, j) => f === 'front' ? (i === 1 ? '#FFB7C4' : '#F4A950') : '#F2A24A'],
      [1, 4, -2, 2, 2, 2, 0, (f, i, j) => f === 'front' ? (i === 0 ? '#FFB7C4' : '#F4A950') : '#F2A24A']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 5, -2],
    boxes: [[0, -4, -1, 2, 4, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#FFF8EC' : '#F2A24A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 5, -2],
    boxes: [[-2, -4, -1, 2, 4, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#FFF8EC' : '#F2A24A']]
  }];

  // 3) 雪团兔：长耳朵（粉色内耳）、红宝石眼、粉鼻子、白绒球尾巴
  const bunnyFur = (f, i, j, fw, fh) => {
    if (f === 'front' && j === fh - 1) return '#DDE6F3';
    if (f === 'top') return '#FFFFFF';
    return hash(i, j, 31) > 0.8 ? '#EAF1FA' : '#F8FAFF';
  };
  const bunnyHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return '#B72A54';
      if (j === 2 && (i === 1 || i === 4)) return '#B72A54';
      if (j === 2 && (i === 2 || i === 3)) return '#FFFFFF';
      if (j === 4 && (i === 2 || i === 3)) return '#FF9DB8';
      if (j === 3 && (i === 2 || i === 3)) return '#F3B7CA';
      if (j >= 4) return '#F0F4FB';
      return '#F8FAFF';
    }
    return f === 'bottom' ? '#DCE5F2' : '#F8FAFF';
  };
  const earOuter = (side) => (f, i, j, fw, fh) => f === 'front' ? (i === 0 || i === 1 ? '#FFC0D4' : '#F8FAFF') : (j === fh - 1 ? '#F2C6D6' : '#F8FAFF');
  PETS.bunny = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -3, 6, 5, 7, 0, bunnyFur],
      [-3, 0, -2, 2, 2, 4, 0, bunnyFur], [1, 0, -2, 2, 2, 4, 0, bunnyFur],
      [-1, 2, 4, 2, 2, 2, 0, () => '#FFFFFF'], [0, 1, 5, 2, 2, 1, 0, () => '#EEF3FA']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 6, 0],
    boxes: [
      [-3, 0, -3, 6, 6, 6, 0, bunnyHead],
      [-3, 5, -2, 2, 6, 2, 0, earOuter()], [1, 5, -2, 2, 6, 2, 0, earOuter()],
      [-3, 10, -2, 2, 2, 2, 0, () => '#F8FAFF'], [1, 10, -2, 2, 2, 2, 0, () => '#F8FAFF'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#FFFFFF']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => f === 'front' ? '#FFD4E0' : '#F8FAFF']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => f === 'front' ? '#FFD4E0' : '#F8FAFF']]
  }];

  // 4) 小黄鸭：橘色大扁嘴、会扇的翅膀、橘脚蹼、翘尾羽
  const duckBody = (f, i, j, fw, fh) => {
    if (f === 'front') return j >= 2 ? '#FFE884' : '#FFD84A';
    if (f === 'top') return '#FFE98C';
    if (f === 'bottom') return '#F2BE30';
    if (f === 'back') return j >= 3 ? '#FFE884' : '#F9CB36';
    return j >= 3 ? '#FFE884' : '#FFD84A';
  };
  const duckHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 3 && (i === 1 || i === 4)) return '#1B1B1B';
      if (j === 3 && (i === 2 || i === 3)) return '#FFE884';
      if (j === 1 && (i === 1 || i === 4)) return '#FFF4B8';
      return '#FFDA4E';
    }
    if (f === 'top') return '#FFE98C';
    return '#F9CF3A';
  };
  PETS.duck = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 4, 7, 0, duckBody],
      [-2, 0, -3, 2, 1, 3, 0, (f, i, j) => f === 'top' ? '#FFB23E' : '#F08A1E'],
      [0, 0, -3, 2, 1, 3, 0, (f, i, j) => f === 'top' ? '#FFB23E' : '#F08A1E'],
      [0, 3, 3, 2, 2, 3, 0, (f, i, j) => j >= 1 ? '#FFE884' : '#F6C23A'],
      [-2, 2, 3, 2, 1, 2, 0, () => '#F6C23A']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, 0],
    boxes: [
      [-3, 0, -3, 6, 6, 6, 0, duckHead],
      [-2, 1, -5, 4, 2, 2, 0, (f, i, j, fw, fh) => j === fh - 1 ? '#D97014' : '#F79524'],
      [-2, 0, -5, 4, 1, 2, 0, () => '#E07A18'],
      [-1, 6, -1, 2, 1, 2, 0, () => '#FFE27A']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -2, 2, 4, 4, 0, (f, i, j) => j >= 2 ? '#FFE884' : '#F6C23A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -2, 2, 4, 4, 0, (f, i, j) => j >= 2 ? '#FFE884' : '#F6C23A']]
  }];

  // 5) 小狐狸：尖耳朵、白围脖、黑鼻头、大尾巴（白色尾尖）
  const foxBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 2 && i >= 1 && i <= fw - 2) return '#FFF4E6';
      return j >= 3 ? '#E87432' : '#F2842B';
    }
    if (f === 'top') return '#D9662A';
    if (f === 'bottom') return '#FFF1DE';
    return j >= 3 ? '#FFF1DE' : '#E87432';
  };
  const foxHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 2 && (i === 1 || i === 4)) return '#2A1A12';
      if (j >= 3) return '#FFF4E6';
      if (j === 0) return '#D9662A';
      return '#F2842B';
    }
    if (f === 'top') return '#D9662A';
    if (f === 'bottom') return '#FFF4E6';
    return '#E87432';
  };
  const foxEar = (f, i, j, fw, fh) => f === 'front' ? (i === 0 ? '#FFD9C2' : '#F2842B') : (j >= fh - 1 ? '#3A2418' : '#E87432');
  const foxTail = (f, i, j, fw, fh) => j >= fh - 2 || i >= fw - 2 ? '#FFF6EA' : (f === 'top' ? '#E87432' : '#F2842B');
  PETS.fox = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 4, 7, 0, foxBody],
      [-3, 0, -3, 2, 2, 2, 0, () => '#3A2A22'], [1, 0, -3, 2, 2, 2, 0, () => '#3A2A22'],
      [-3, 0, 2, 2, 2, 2, 0, () => '#3A2A22'], [1, 0, 2, 2, 2, 2, 0, () => '#3A2A22'],
      [0, 1, 3, 4, 3, 4, 0, foxTail], [1, 3, 6, 3, 3, 4, 0, foxTail], [2, 5, 8, 2, 2, 2, 0, () => '#FFF6EA']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 5, 0, foxHead],
      [-2, 0, -5, 4, 2, 3, 0, (f, i, j) => f === 'front' ? (j === 0 ? '#2A1A12' : (i === 0 || i === 3 ? '#E87432' : '#FFF4E6')) : '#E87432'],
      [-3, 4, -2, 2, 3, 2, 0, foxEar], [1, 4, -2, 2, 3, 2, 0, foxEar],
      [-2, 4, -3, 4, 1, 1, 0, () => '#FFF4E6']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -1],
    boxes: [[0, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#3A2A22' : '#F2842B']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -1],
    boxes: [[-2, -2, -1, 2, 3, 2, 0, (f, i, j, fw, fh) => j >= fh - 1 ? '#3A2A22' : '#F2842B']]
  }];

  // 6) 熊猫团子：黑眼圈、黑耳朵、黑手臂、白肚皮
  const pandaWhite = (f, i, j, fw, fh) => f === 'bottom' ? '#D9DDE6' : (hash(i, j, 41) > 0.85 ? '#F0F2F7' : '#FAFBFD');
  const pandaHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (((i === 1 || i === 2) || (i === 5 || i === 6)) && j >= 1 && j <= 3) {
        if (j === 2 && (i === 2 || i === 5)) return '#FFFFFF';
        return '#151515';
      }
      if (j === 4 && (i === 3 || i === 4)) return '#151515';
      if (j === 5 && (i === 3 || i === 4)) return '#D9A0A8';
      return '#FAFBFD';
    }
    if (f === 'top') return (i < 2 || i > fw - 3) ? '#1E1E1E' : '#FAFBFD';
    return f === 'bottom' ? '#DBDEE7' : '#F5F6FA';
  };
  const pandaBlack = (f, i, j) => j >= 4 && hash(i, j, 43) > 0.8 ? '#2C2C34' : '#1B1B20';
  PETS.panda = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -3, 6, 5, 6, 0, (f, i, j, fw, fh) => {
        if (f === 'front' && j >= 1 && i >= 1 && i <= 4) return '#FAFBFD';
        if ((f === 'left' || f === 'right') && j <= 1) return '#1B1B20';
        if (f === 'top') return (i < 2 || i > 3) ? '#1B1B20' : '#FAFBFD';
        return '#F2F4F8';
      }],
      [-3, 0, -2, 2, 2, 2, 0, pandaBlack], [1, 0, -2, 2, 2, 2, 0, pandaBlack],
      [-3, 0, 2, 2, 2, 2, 0, pandaBlack], [1, 0, 2, 2, 2, 2, 0, pandaBlack],
      [-1, 3, 3, 2, 2, 2, 0, () => '#FAFBFD']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 5, 0],
    boxes: [
      [-4, 0, -3, 8, 6, 6, 0, pandaHead],
      [-4, 5, -2, 2, 2, 2, 0, pandaBlack], [2, 5, -2, 2, 2, 2, 0, pandaBlack]
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 5, 0],
    boxes: [[0, -3, -1, 2, 5, 2, 0, pandaBlack]]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 5, 0],
    boxes: [[-2, -3, -1, 2, 5, 2, 0, pandaBlack]]
  }];

  // 7) 小恐龙：绿色小霸王龙，奶油肚皮、背刺、长尾巴、小短手
  const dinoBody = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j >= 1 && i >= 1 && i <= 4) return '#D6F2A8';
      return j >= 3 ? '#6FC96F' : '#58B85A';
    }
    if (f === 'top') return '#4CA64E';
    if (f === 'bottom') return '#C9EFA0';
    if (f === 'back') return j >= 2 ? '#C9EAA0' : '#4FA851';
    return j >= 3 ? '#C9EAA0' : '#58B85A';
  };
  const dinoHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 3 && (i === 1 || i === 4)) return '#162416';
      if (j === 3 && (i === 2 || i === 3)) return '#BFEF8E';
      if (i === 1 || i === 4) return '#58B85A';
      return '#6FC96F';
    }
    if (f === 'top') return '#4CA64E';
    return f === 'bottom' ? '#C9EAA0' : '#58B85A';
  };
  PETS.dino = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 1, -4, 6, 5, 7, 0, dinoBody],
      [-3, 0, -3, 2, 2, 3, 0, (f, i, j) => j === 1 && f === 'front' ? '#F6F6E8' : '#4FA851'],
      [1, 0, -3, 2, 2, 3, 0, (f, i, j) => j === 1 && f === 'front' ? '#F6F6E8' : '#4FA851'],
      [-1, 2, 3, 2, 3, 3, 0, () => '#58B85A'], [-1, 3, 6, 2, 3, 3, 0, () => '#58B85A'], [-1, 5, 8, 2, 2, 3, 0, () => '#6FC96F'],
      [-1, 6, -2, 2, 2, 2, 0, () => '#FFB347'], [-1, 6, 1, 2, 2, 2, 0, () => '#FFB347'], [-1, 7, 4, 2, 2, 2, 0, () => '#FFB347']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 6, -2],
    boxes: [
      [-3, 0, -3, 6, 5, 6, 0, dinoHead],
      [-2, 0, -5, 4, 2, 3, 0, (f, i, j) => f === 'front' ? (j === 0 ? '#F6F6E8' : '#8AD76E') : '#7CCB6A'],
      [-1, 4, -3, 2, 1, 2, 0, () => '#FFB347'],
      [-3, 1, -2, 1, 1, 1, 0, () => '#F6F6E8'], [2, 1, -2, 1, 1, 1, 0, () => '#F6F6E8']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 4, -2],
    boxes: [[0, -1, -1, 2, 2, 2, 0, () => '#6FC96F']]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 4, -2],
    boxes: [[-2, -1, -1, 2, 2, 2, 0, () => '#6FC96F']]
  }];

  // 8) 果冻史莱姆：半透明果冻质感、高光气泡、Q 弹大眼睛
  const jellyBody = (f, i, j, fw, fh) => {
    const h = hash(i, j, 51);
    if (f === 'top') return h > 0.7 ? '#E6FFFF' : '#A5EEFF';
    if (f === 'front') {
      if (j >= 3 && j <= 4 && (i === 2 || i === 3 || i === 6 || i === 7)) return (j === 3 && (i === 2 || i === 6)) ? '#F2FFFF' : '#16384A';
      if (j === 5 && (i === 4 || i === 5)) return '#2E8AB0';
      if (j === 5 && (i === 1 || i === 8)) return '#FF9BC8';
      if (h > 0.9) return '#D8FBFF';
    }
    if (f === 'bottom') return '#3A9EC4';
    return h > 0.88 ? '#BDF7FF' : (h > 0.5 ? '#7FE0F8' : '#6AD4F4');
  };
  const jellyCap = (f, i, j, fw, fh) => f === 'top' ? (hash(i, j, 53) > 0.65 ? '#F0FFFF' : '#C4F8FF') : (j === fh - 1 ? '#8FE8FF' : '#B3F4FF');
  PETS.jelly = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-5, 0, -5, 10, 6, 10, 0, jellyBody],
      [-4, 6, -4, 8, 1, 8, 0, jellyCap],
      [-3, 7, -3, 2, 1, 2, 0, () => '#E8FFFF'], [1, 7, 2, 2, 1, 2, 0, () => '#E8FFFF'],
      [-4, 2, -6, 2, 2, 1, 0, () => '#7FE0F8'], [2, 3, -6, 2, 2, 1, 0, () => '#7FE0F8']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [5, 3, 0],
    boxes: [[0, -1, -1, 1, 2, 2, 0, () => '#7FE0F8']]
  }, {
    name: 'larm', parent: 'body', pivot: [-5, 3, 0],
    boxes: [[-1, -1, -1, 1, 2, 2, 0, () => '#7FE0F8']]
  }];

  // 9) 小水母：粉紫渐变伞盖、花边裙、六条摆动触手、腮红
  const jfDome = (f, i, j, fw, fh) => {
    const h = hash(i, j, 61);
    if (f === 'front') {
      if (j === 2 && (i === 2 || i === 3 || i === 6 || i === 7)) return (j === 2 && (i === 2 || i === 6)) ? '#FFFFFF' : '#2A2350';
      if (j === 4 && (i === 1 || i === 8)) return '#FFB7DA';
      if (j === 4 && (i === 4 || i === 5)) return '#B552C8';
      if (j === 0) return '#FFD4F4';
      return h > 0.8 ? '#F7C2F2' : '#E2A2F0';
    }
    if (f === 'top') return h > 0.75 ? '#FFE6FA' : '#EFC0F8';
    if (f === 'bottom') return '#C488DC';
    return h > 0.82 ? '#F6CBF7' : (h > 0.4 ? '#D894EE' : '#C985E6');
  };
  const jfTent = (f, i, j, fw, fh) => j >= fh - 1 ? '#8FE8FF' : (j % 2 ? '#E8A8F4' : '#F5C6FA');
  PETS.jellyfish = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-4, 0, -3, 1, 3, 1, 0, jfTent], [-2, 0, -4, 1, 4, 1, 0, jfTent], [0, 0, -3, 1, 3, 1, 0, jfTent],
      [1, 0, -4, 1, 4, 1, 0, jfTent], [3, 0, -3, 1, 3, 1, 0, jfTent],
      [-3, 0, 1, 1, 2, 1, 0, jfTent], [0, 0, 2, 1, 5, 1, 0, jfTent], [2, 0, 1, 1, 3, 1, 0, jfTent],
      [-5, 2, -5, 10, 1, 10, 0, (f, i, j) => (i + j) % 2 ? '#F8C8FA' : '#E6A2F2']
    ]
  }, {
    name: 'head', parent: 'body', pivot: [0, 3, 0],
    boxes: [
      [-5, 0, -5, 10, 6, 10, 0, jfDome],
      [-4, 6, -4, 8, 1, 8, 0, (f, i, j) => hash(i, j, 63) > 0.6 ? '#FFE8FC' : '#F3C4FA'],
      [-6, 2, -1, 1, 2, 2, 0, () => '#EEB4F6'], [5, 2, -1, 1, 2, 2, 0, () => '#EEB4F6']
    ]
  }];

  // 10) 星星精灵：五角星立体造型、发光金色渐变、腮红和小小的手臂
  const starPaint = (f, i, j, fw, fh) => {
    if (f === 'front' && j === 2 && (i === 1 || i === 4)) return '#4A3200';
    if (f === 'front' && j === 3 && (i === 0 || i === 5)) return '#FF9DB8';
    if (f === 'front' && j === 4 && (i === 2 || i === 3)) return '#C97B00';
    if (f === 'top' || f === 'front') return hash(i, j, 71) > 0.8 ? '#FFF6B8' : '#FFE45A';
    return '#F6C934';
  };
  PETS.star = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 3, -2, 6, 6, 4, 0, starPaint],
      [-1, 9, -1, 2, 4, 2, 0, () => '#FFE45A'],
      [-6, 3, -1, 3, 4, 2, 0, () => '#FFD84A'], [3, 3, -1, 3, 4, 2, 0, () => '#FFD84A'],
      [-4, 0, -1, 3, 3, 2, 0, () => '#FFD24A'], [1, 0, -1, 3, 3, 2, 0, () => '#FFD24A'],
      [-5, 8, -1, 1, 1, 1, 0, () => '#FFF6C4'], [5, 5, 0, 1, 1, 1, 0, () => '#FFF6C4']
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [6, 5, 0],
    boxes: [[0, -1, -1, 2, 2, 2, 0, () => '#FFE45A']]
  }, {
    name: 'larm', parent: 'body', pivot: [-6, 5, 0],
    boxes: [[-2, -1, -1, 2, 2, 2, 0, () => '#FFE45A']]
  }];
  // 11) 大肥鱼（DeepSeek 鲸鱼娘）：网上流传的蓝发女仆鲸鱼娘造型——蓝色长发、呆毛、白女仆头饰、
  // 鲸鱼耳鳍、深蓝女仆裙 + 白围裙、背后的鲸鱼尾；走路/挥手/摇尾巴
  const bfHair = (f, i, j, fw, fh) => j === 0 ? ((i % 3 === 0) ? '#6FA8EE' : '#4B82D4') : (j === fh - 1 ? '#2F5CAE' : (hash(i, j, 77) > 0.86 ? '#6BA4EC' : '#4578CC'));
  const bfHairLong = (f, i, j, fw, fh) => {
    if (j >= fh - 3) return (i + j) % 2 ? '#7FB8F2' : '#6AA4E8';
    if (j >= fh - 6) return '#4E86D8';
    return hash(i, j, 88) > 0.8 ? '#5B94E0' : '#3F70C4';
  };
  const bfHead = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 0) return (i % 2 === 0) ? '#5B94E0' : '#4477CC';
      if (j === 1) return (i === 3 || i === 4) ? '#FFE3CA' : '#4B82D4';
      if ((i === 0 || i === 7) && j >= 2 && j <= 4) return '#4477CC';
      if (j >= 2 && j <= 4 && (i === 1 || i === 2 || i === 5 || i === 6)) {
        if (j === 2) return '#1B356E';
        if (j === 4) return '#4A8CE0';
        if ((i === 2 || i === 6) && j === 3) return '#C6ECFF';
        return '#2550A0';
      }
      if (j === 5 && (i === 0 || i === 7)) return '#FFA6BD';
      if (j === 5 && (i === 3 || i === 4)) return '#D47A86';
      return '#FFE3CA';
    }
    if (f === 'bottom') return '#FFE3CA';
    return bfHair(f, i, j, fw, fh);
  };
  const bfHairCap = (f, i, j, fw, fh) => f === 'bottom' ? '#2F5CAE' : (hash(i, j, 55) > 0.75 ? '#6BA4EC' : '#4B82D4');
  const bfFrill = (f, i, j, fw, fh) => f === 'bottom' ? '#DCE9FF' : (j === 0 ? '#FFFFFF' : '#F4F8FF');
  const bfTorso = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === 0) return (i === 1 || i === 4) ? '#F8FBFF' : '#1D2B56';
      if (i >= 1 && i <= fw - 2) {
        if (j === 1 && (i === 2 || i === 3)) return '#3B76D0';
        if (j === 2 && i >= 2 && i <= 3) return '#7FB8F2';
        return '#F8FBFF';
      }
      return '#22325F';
    }
    if (f === 'top') return '#DCE9FF';
    if (f === 'bottom') return '#1A254B';
    return j === 0 ? '#1D2B56' : (j === fh - 1 ? '#2F4A82' : '#22325F');
  };
  const bfSkirt = (f, i, j, fw, fh) => {
    if (f === 'top') return '#1D2B56';
    if (f === 'bottom') return '#E9F2FF';
    if (j === fh - 1) return '#F8FBFF';
    if (j === fh - 2) return '#37579A';
    return hash(i, j, 44) > 0.86 ? '#2B4078' : '#22325F';
  };
  const bfApron = (f, i, j, fw, fh) => {
    if (f === 'front') {
      if (j === fh - 1) return '#D6ECFF';
      if (j === 1 && i === 4) return '#3B6BC4';
      if (j === 1 && i >= 1 && i <= 3) return '#4A86DC';
      if (j === 2 && i >= 1 && i <= 4) return '#3B6BC4';
      if (j === 2 && i === 1) return '#D6F2FF';
      return '#F8FBFF';
    }
    return '#EDF5FF';
  };
  const bfTail = (f, i, j, fw, fh) => f === 'bottom' ? '#D6ECFF' : (f === 'top' ? '#7FB8F2' : (hash(i, j, 64) > 0.75 ? '#5B94E0' : '#3E73C8'));
  const bfFluke = (f, i, j, fw, fh) => f === 'bottom' ? '#BFDFFF' : (i === 0 || i === fw - 1 || j === 0 ? '#7FB8F2' : '#3E73C8');
  const bfEar = (f, i, j, fw, fh) => f === 'bottom' ? '#BFDFFF' : (f === 'front' && i === 0 ? '#9FD0FF' : (j === 0 ? '#5B94E0' : (f === 'back' ? '#2F5CAE' : '#3E73C8')));
  const bfSleeve = (f, i, j, fw, fh) => j === fh - 1 ? '#F8FBFF' : (j === 0 ? '#1D2B56' : '#22325F');
  const bfHand = (f, i, j) => f === 'bottom' ? '#F5CDB2' : '#FFE3CA';
  const bfLeg = (f, i, j, fw, fh) => j >= fh - 2 ? '#1A2142' : '#F8FBFF';
  const bfBow = (f, i, j, fw, fh) => (i === 0 || i === fw - 1) ? '#4A86DC' : (j === 0 ? '#7FB8F2' : '#3B6BC4');
  PETS.deepseek = [{
    name: 'body', pivot: [0, 0, 0],
    boxes: [
      [-3, 0, -1, 2, 4, 2, 0, bfLeg], [1, 0, -1, 2, 4, 2, 0, bfLeg],
      [-5, 3, -4, 10, 5, 8, 0, bfSkirt],
      [-3, 3, -5, 6, 5, 1, 0, bfApron],
      [-3, 8, -2, 6, 4, 4, 0, bfTorso],
      [-2, 8, 2, 4, 3, 1, 0, bfBow], [-1, 7, 3, 2, 2, 1, 0, () => '#7FB8F2']
    ]
  }, {
    name: 'tail', parent: 'body', pivot: [0, 6, 4],
    boxes: [
      [-1, 0, 0, 2, 4, 3, 0, bfTail],
      [0, 4, 2, 2, 3, 2, 0, bfTail],
      [-4, 6, 3, 8, 3, 2, 0, bfFluke]
    ]
  }, {
    name: 'rarm', parent: 'body', pivot: [3, 11, 0],
    boxes: [[0, -4, -1, 2, 4, 2, 0, bfSleeve], [0, -6, -1, 2, 2, 2, 0, bfHand]]
  }, {
    name: 'larm', parent: 'body', pivot: [-3, 11, 0],
    boxes: [[-2, -4, -1, 2, 4, 2, 0, bfSleeve], [-2, -6, -1, 2, 2, 2, 0, bfHand]]
  }, {
    name: 'head', parent: 'body', pivot: [0, 12, 0],
    boxes: [
      [-4, 0, -4, 8, 7, 8, 0, bfHead],
      [-5, 6, -4, 10, 2, 9, 0, bfHairCap],
      [-6, -4, 1, 2, 11, 3, 0, bfHairLong], [4, -4, 1, 2, 11, 3, 0, bfHairLong],
      [-4, -5, 3, 8, 9, 2, 0, bfHairLong],
      [-6, 1, -2, 2, 3, 4, 0, bfEar], [4, 1, -2, 2, 3, 4, 0, bfEar],
      [-5, 8, -3, 10, 1, 7, 0, bfFrill],
      [-5, 9, -2, 2, 1, 5, 0, bfFrill], [-3, 9, -2, 2, 1, 5, 0, bfFrill], [-1, 9, -2, 2, 1, 5, 0, bfFrill],
      [1, 9, -2, 2, 1, 5, 0, bfFrill], [3, 9, -2, 2, 1, 5, 0, bfFrill],
      [4, 5, -5, 2, 2, 1, 0, bfBow], [4, 3, -5, 1, 2, 1, 0, () => '#4A86DC'], [5, 3, -5, 1, 2, 1, 0, () => '#4A86DC'],
      [0, 8, 0, 1, 3, 1, 0, () => '#7FB8F2'], [0, 11, -1, 2, 1, 2, 0, () => '#6AA4E8']
    ]
  }];
  // (每只新宠物都有 5-16 个立体方块：头/身体/耳朵/四肢/尾巴/触手独立建模，不是平面贴图)
  // pets that float by the shoulder all the time; pets that light themselves (block light 0-1, flickering)
  const PET_FLOAT = {
      lantern: true,
      jellyfish: true,
      star: true
    },
    PET_GLOW = {
      lantern: true,
      star: true
    };
  const PET_SCALE = 0.85,
    PET_MAX = 20,
    PET_FAR = 32;
  const model = (r, kind, id) => buildModel(r, 'cos_' + kind + '_' + id, (kind === 'hat' ? HATS : PETS)[id]);

  // ---- name prefixes: a character of their own in the text, drawn as the icon (Font.render below) ----
  const PRES = {
    potato: {
      ch: ''
    }
 ,
    cat: { ch: '\uE10B' }
  };  // vanilla's potato item, copied out of the block / item texture strip once it is loaded
  let potCv = null;
  // 猫猫前缀：纯代码画的 16×16 橘猫脸像素图（原先借用原版土豆贴图，现改为猫）
  function potato() {
    if (potCv) return potCv;
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const x = cv.getContext('2d');
    const M = ['................','..OO........OO..','.OPPO......OPPO.','.OOOO......OOOO.','.OOOOOOOOOOOOOO.','.OOOOOOOOOOOOOO.','.OODDOOOOOODDOO.','.OOKKOOOOOOKKOO.','.OODDOOOOOODDOO.','.OOOOOOOOOOOOOO.','.OOOOWWWWWWOOOO.','.OOOOWWKKWWOOOO.','.OOOOWWPPWWOOOO.','.OODOOWWWWOODOO.','..OOOOOOOOOOOO..','...OOOOOOOOOO...'];
    const C = { O: '#F0A143', D: '#C9752A', P: '#F4A6B8', W: '#FFF6E4', K: '#2A1A12' };
    for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const ch = M[r][c]; if (C[ch]) { x.fillStyle = C[ch]; x.fillRect(c, r, 1, 1); } }
    return potCv = cv;
  }
  // 猫猫头衔：原版猫刷怪蛋的样子（橘色蛋壳 + 深色猫斑 + 猫耳猫脸），纯代码画的 16×16 像素图
  let catEggCv = null;
  function catEgg() {
    if (catEggCv) return catEggCv;
    const cv = document.createElement('canvas'); cv.width = cv.height = 16; const x = cv.getContext('2d');
    const M = ['................','.....OOOOOO.....','...OOOODDOOO....','..OOODDDDOOOO...','..OODODOOODDO...','.OOODDOOODOOOO..','.OOOOOOOWKOOO...','.OODDOOWKWKOO...','.OODDOOOWKOOOO..','.OOOOOOOOOOODD..','.OOOODDOOODDDO..','..OOODDOODDDDO..','..OOOOOOOOOOO...','...OOOOOOOOO....','.....OOOOOO.....','................'];
    const C = { O: '#E9A23B', D: '#6B4423', W: '#FFFFFF', K: '#2A2018' };
    for (let r = 0; r < 16; r++) for (let c = 0; c < 16; c++) { const ch = M[r][c]; if (C[ch]) { x.fillStyle = C[ch]; x.fillRect(c, r, 1, 1); } }
    return catEggCv = cv;
  }
  const PRE_IMG = {
    '': potato
    ,'\uE10B': catEgg
  };
  // the name as shown (name tags, the room's player list, chat): with the icon in front when the player wears one
  function prefixed(g, e, nm, look) {
    const s = String(nm),
      l = look || lookOf(g, e),
      p = l && hasKey(PRES, l.pre) && PRES[l.pre];
    return p && !s.startsWith(p.ch) ? p.ch + s : s;
  }
  function tagName(g, e, nm) {
    if (!g || !e || e !== g.player && e.type !== 'player' || !shown(g, e)) return nm;
    return prefixed(g, e, nm);
  }
  // by name alone (chat lines, the room's list): this player's own, or another's from what the room said
  function preName(g, nm) {
    if (!g || !nm) return nm;
    const me = g.net && g.net.name || typeof Account !== 'undefined' && Account.loggedIn && Account.name;
    if (nm === me) return shown(g, g.player) ? prefixed(g, g.player, nm) : nm;
    if (!shown(g, null)) return nm;
    const e = (g.entities || []).find(x => x.type === 'player' && x.name === nm);
    const l = e && e.look || g.net && g.net.looks && g.net.looks.get(nm) || null;
    return l ? prefixed(g, e, nm, l) : nm;
  }
  // the font draws a prefix character as its icon: the text either side as usual, the icon (untinted, like the
  // emoji; not in the shadow) in the 9-pixel space it takes
  (() => {
    const R0 = Font.render,
      cache = new Map(),
      CH = Object.keys(PRE_IMG),
      RE = new RegExp('([' + CH.join('') + '])');
    Font.render = function (str, color) {
      const s = String(str);
      if (!CH.some(c => s.includes(c))) return R0.call(this, s, color);
      const key = color + (this.noEmo ? '\u0001' : '\u0000') + s;
      let cv = cache.get(key);
      if (cv) return cv;
      const cell = window.FONT_MC.cell;
      cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.ceil(this.width(s) * 2) + 2);
      cv.height = cell;
      const x = cv.getContext('2d');
      x.imageSmoothingEnabled = false;
      let px = 0,
        ready = true;
      for (const part of s.split(RE)) {
        if (!part) continue;
        if (PRE_IMG[part]) {
          const im = PRE_IMG[part]();
          if (!im) ready = false;else if (!this.noEmo) x.drawImage(im, 0, 0, 16, 16, px + 1, 0, cell - 1, cell - 1);
          px += this.charW(part) * 2;
        } else {
          x.drawImage(R0.call(this, part, color), px, 0);
          px += this.width(part) * 2;
        }
      }
      // (kept once the icon could be drawn)
      if (ready) {
        cache.set(key, cv);
        if (cache.size > 200) cache.delete(cache.keys().next().value);
      }
      return cv;
    };
  })();

  // ---- drawn with the player model (capes.js Capes.draw: game.js drawMob, the inventory and wardrobe previews) ----
  function drawOn(g, e, m, poses, lt, env, opts) {
    if (!shown(g, e, opts)) return;
    const r = g.renderer,
      gl = r.gl,
      cull = gl.isEnabled(gl.CULL_FACE);
    gl.disable(gl.CULL_FACE);
    try {
      const hat = worn(g, e, 'hat'),
        helmet = e.inv ? e.inv.slots[36] : (e.armorItems || [])[0];
      if (hat && !helmet) {
        const k = model(r, 'hat', hat);
        r.drawModel(k, k, m, {
          head: poses && poses.head
        }, lt, env, opts || {});
      }
      // the wardrobe's turning preview: the pet standing by the feet
      const pet = opts && opts.inv && e === g.player && typeof Skins !== 'undefined' && Skins.preview() && worn(g, e, 'pet');
      if (pet) {
        const k = model(r, 'pet', pet),
          mm = M4.copy(m),
          now = performance.now();
        if (PET_FLOAT[pet]) M4.translate(mm, 0.5, 1.15 + Math.sin(now / 500) * 0.05, -0.1);else M4.translate(mm, 0.45, Math.abs(Math.sin(now / 300)) * 0.05, -0.1);
        M4.scale(mm, PET_SCALE, PET_SCALE, PET_SCALE);
        r.drawModel(k, k, mm, petPose(null, now, pet), PET_GLOW[pet] ? glowLight(lt, now) : lt, env, opts);
      }
    } catch (err) {
      if (g.reportError) g.reportError('decoration', err, true);
    } finally {
      if (cull) gl.enable(gl.CULL_FACE);
    }
  }

  // ---- pets following their owners ----
  // A pet's state lives on its owner (e.cosPet), eased each frame: on the ground it keeps behind and to one side,
  // a block or so away, hopping while it moves, standing still it bobs and now and then waves; with the owner in the
  // air (flying, gliding, swimming, or no floor within 3 blocks) it floats by the shoulder. Left far behind (a
  // teleport) it is simply put there
  const solidAt = (w, x, y, z) => {
    const b = BLOCKS[w.getBlock(Math.floor(x), Math.floor(y), Math.floor(z))];
    return !!(b && b.solid);
  };
  // the floor under (x, z) from a block above y to 3 below: a solid block with room above it
  function floorAt(w, x, y, z) {
    for (let yy = Math.floor(y + 1); yy >= Math.floor(y) - 3; yy--) if (!solidAt(w, x, yy, z) && solidAt(w, x, yy - 1, z)) return yy;
    return null;
  }
  // (lit by itself: block light near full, a slow flicker in it; the sky's light as it is)
  const glowLight = (lt, now) => [lt ? lt[0] : 1, 0.88 + 0.08 * Math.sin(now / 130) * Math.sin(now / 370) + 0.04 * Math.sin(now / 53)];
  function petPose(S, now, id) {
    const t = now / 1000,
      wave = S && S.wave > 0 ? Math.sin(S.wave * 12) * 0.5 + 0.9 : 0;
    // the lantern: swaying a little, leaning back as it hurries after its owner; the handle swinging the other way
    if (id === 'lantern') {
      const sway = Math.sin(t * 1.7) * 0.07,
        lean = S ? Math.min(0.4, (S.speed || 0) * 0.09) : 0;
      return {
        body: {
          rx: lean,
          rz: sway
        },
        handle: {
          rz: -sway * 0.8
        }
      };
    }
    if (id === 'deepseek') {
      return {
        head: { ry: Math.sin(t * 0.8) * 0.16, rz: Math.sin(t * 1.5) * 0.04 },
        rarm: { rz: 0.25 + wave + Math.sin(t * 2) * 0.06 },
        larm: { rz: -0.25 - Math.sin(t * 2 + 1) * 0.06 },
        tail: { ry: Math.sin(t * 2.4) * 0.35, rx: -0.12 + Math.sin(t * 1.7) * 0.08 }
      };
    }
    return {
      head: {
        ry: Math.sin(t * 0.7) * 0.25,
        rz: Math.sin(t * 1.3) * 0.06
      },
      rarm: {
        rz: 0.35 + wave + Math.sin(t * 2) * 0.05
      },
      larm: {
        rz: -0.35 - Math.sin(t * 2 + 1) * 0.05
      }
    };
  }
  function drawPet(g, e, a, env, now, id) {
    var _ref, _e$bodyYaw;
    const r = g.renderer,
      w = g.world,
      ip = e.ipos(a),
      me = e === g.player;
    const S = e.cosPet || (e.cosPet = {
      pos: null,
      t: now,
      yaw: 0,
      hop: 0,
      hopAmt: 0,
      idle: 0,
      wave: 0,
      side: Math.random() < 0.5 ? -1 : 1
    });
    const dt = Math.min(0.1, Math.max(0, (now - S.t) / 1000));
    S.t = now;
    const by = me && g.playerBodyYaw ? g.playerBodyYaw(a) : (_ref = (_e$bodyYaw = e.bodyYaw) !== null && _e$bodyYaw !== void 0 ? _e$bodyYaw : e.yaw) !== null && _ref !== void 0 ? _ref : 0;
    const fw = [-Math.sin(by), -Math.cos(by)],
      rt = [Math.cos(by), -Math.sin(by)];
    const below = floorAt(w, ip[0], ip[1], ip[2]);
    const air = !!PET_FLOAT[id] || !!(e.flying || e.gliding || e.swimming || e.netSwim || me && e.inWater) || below === null;
    let tx, ty, tz;
    if (air) {
      // (by the left shoulder - the right is where the AI companion floats, companion.js place(); in first person
      // further back, out of the way of the view)
      const back = me && g.perspective === 0 ? 0.6 : 0.15,
        low = e.gliding || e.swimming || e.netSwim;
      tx = ip[0] - rt[0] * 0.8 - fw[0] * back;
      tz = ip[2] - rt[1] * 0.8 - fw[1] * back;
      ty = ip[1] + (low ? 0.3 : 1.3);
    } else {
      let fy = null;
      for (const [b, s] of [[0.9, 0.6 * S.side], [0.9, 0], [0, 0]]) {
        tx = ip[0] - fw[0] * b + rt[0] * s;
        tz = ip[2] - fw[1] * b + rt[1] * s;
        fy = floorAt(w, tx, ip[1], tz);
        if (fy !== null) break;
      }
      // (on the owner's level - a slab, a path - it stands where the owner stands)
      ty = fy === null ? ip[1] : Math.abs(fy - ip[1]) < 0.6 ? ip[1] : fy;
    }
    if (!S.pos || S.world !== w || Math.hypot(tx - S.pos[0], ty - S.pos[1], tz - S.pos[2]) > 12) {
      S.pos = [tx, ty, tz];
      S.world = w;
    }
    const P = S.pos,
      ox = P[0],
      oz = P[2],
      d = Math.hypot(tx - ox, tz - oz);
    // on the ground it sets off once more than half a block from its place and goes all the way (no creeping)
    if (air || d > 0.5) S.going = true;else if (d < 0.08) S.going = false;
    if (S.going) {
      const k = 1 - Math.exp(-dt * (air ? 4 : 5));
      P[0] += (tx - P[0]) * k;
      P[2] += (tz - P[2]) * k;
    }
    P[1] += (ty - P[1]) * (1 - Math.exp(-dt * (air ? 4 : 12)));
    const sp = dt > 0 ? Math.hypot(P[0] - ox, P[2] - oz) / dt : 0,
      moving = sp > 0.3;
    S.speed = (S.speed || 0) + (sp - (S.speed || 0)) * (1 - Math.exp(-dt * 6));
    // facing where it goes, else its owner
    const want = moving ? Math.atan2(-(P[0] - ox), -(P[2] - oz)) : Math.atan2(-(ip[0] - P[0]), -(ip[2] - P[2]));
    let dy = want - S.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    S.yaw += dy * (1 - Math.exp(-dt * 8));
    S.hopAmt += ((moving && !air ? 1 : 0) - S.hopAmt) * (1 - Math.exp(-dt * 8));
    if (S.hopAmt > 0.01) S.hop += dt * 8;
    S.idle = moving ? 0 : S.idle + dt;
    if (S.wave > 0) S.wave -= dt;else if (!air && S.idle > 3 && Math.random() < dt * 0.15) S.wave = 1.2;
    const t = now / 1000,
      hopY = Math.abs(Math.sin(S.hop)) * 0.2 * S.hopAmt;
    const y = P[1] + hopY + (air ? Math.sin(t * 2.5) * 0.06 : 0);
    // (too close to the camera to be anything but in the way)
    if (me && g.perspective === 0 && Math.hypot(P[0] - r.camPos[0], y + 0.3 - r.camPos[1], P[2] - r.camPos[2]) < 0.6) return;
    if (!aabbInFrustum(r.planes, P[0] - 0.4, y, P[2] - 0.4, P[0] + 0.4, y + 0.7, P[2] + 0.4)) return;
    const sq = air ? 1 : 1 + Math.sin(t * 3) * 0.025 * (1 - S.hopAmt) - Math.cos(S.hop * 2) * 0.05 * S.hopAmt;
    const m = M4.create();
    M4.translate(m, P[0], y, P[2]);
    M4.rotY(m, S.yaw);
    M4.scale(m, PET_SCALE / Math.sqrt(sq), PET_SCALE * sq, PET_SCALE / Math.sqrt(sq));
    const L = w.getLight(Math.floor(P[0]), Math.floor(y + 0.3), Math.floor(P[2]));
    let lt = L ? [(L >> 4) / 15, (L & 15) / 15] : e.lightAt();
    if (PET_GLOW[id]) lt = glowLight(lt, now);
    // (where it is, for its light - Cosmetics.lights)
    S.glow = PET_GLOW[id] ? [P[0], y + 0.3, P[2]] : null;
    S.glowT = now;
    const k = model(r, 'pet', id);
    r.drawModel(k, k, m, petPose(S, now, id), lt, env, {});
    if (!air && hopY < 0.5) r.drawShadow(P[0], P[1], P[2], 0.28, 0.45 * (1 - hopY * 2));
  }
  // (an invisible owner's pet would give them away - the potion, or a server's flag, as game.js drawMob reads it)
  const hidden = e => !!(e.invisible || e.hasEffect && e.hasEffect('invisibility'));
  function drawPets(g, a, env) {
    const p = g.player,
      now = performance.now(),
      list = [];
    if (p && !p.dead && !(p.deathTime > 0) && g.mode !== 'spectator' && !hidden(p) && shown(g, p)) {
      const id = worn(g, p, 'pet');
      if (id) list.push([p, id]);
    }
    if (p && othersPets(g)) {
      const near = [];
      for (const e of g.entities) {
        if (e.type !== 'player' || e === p || e.dead || e.deathTime > 0 || hidden(e)) continue;
        const id = worn(g, e, 'pet');
        if (!id) continue;
        const dd = Math.hypot(e.pos[0] - p.pos[0], e.pos[1] - p.pos[1], e.pos[2] - p.pos[2]);
        if (dd <= PET_FAR) near.push([dd, e, id]);
      }
      near.sort((x, y) => x[0] - y[0]);
      for (const [, e, id] of near.slice(0, PET_MAX)) list.push([e, id]);
    }
    if (!list.length) return;
    const gl = g.renderer.gl;
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    for (const [e, id] of list) try {
      drawPet(g, e, a, env, now, id);
    } catch (err) {
      g.reportError('pet', err, true);
    }
    gl.enable(gl.CULL_FACE);
  }
  // (with the entities, before the companion and the name tags: the tags don't write depth, so a pet drawn after
  // them would paint over one in front of it; and still recording, so the shader pack's shadow map has the pets.
  // Once a frame - the first-person shadow pass calls drawMob itself)
  (() => {
    const de = Game.prototype.drawEntityList;
    Game.prototype.drawEntityList = function (list, a, env, cam) {
      de.call(this, list, a, env, cam);
      if (this.state === 'play' && this.world && this.player) try {
        drawPets(this, a, env);
      } catch (err) {
        this.reportError('pets', err, true);
      }
    };
  })();

  // ---- icons on menus (the wardrobe, the sign-in card): any decoration id, size pixels square ----
  const ICONS = {
    straw: {
      pal: {
        L: SL,
        D: SD,
        R: '#8A1E1E',
        r: '#701515',
        b: '#A8873F'
      },
      rows: ['................', '................', '................', '................', '.....LDLDLD.....', '....LDLDLDLD....', '....DLDLDLDL....', '....LDLDLDLD....', '....RrRRrRRr....', '....DLDLDLDL....', '.LDLDLDLDLDLDLD.', 'LDLDLDLDLDLDLDLD', '.bbbbbbbbbbbbbb.', '................', '................', '................']
    },
    tophat: {
      pal: {
        K: BLACK,
        k: '#4A4A58',
        g: '#5A5A68',
        R: '#9A1A2C',
        r: '#7A1020',
        s: '#0E0E12'
      },
      rows: ['................', '.....gggggg.....', '.....KkKKKK.....', '.....KkKKKK.....', '.....KkKKKK.....', '.....KkKKKK.....', '.....KkKKKK.....', '.....KkKKKK.....', '.....RRRRRR.....', '.....rrrrrr.....', '..gggggggggggg..', '.KKKKKKKKKKKKKK.', '..ssssssssssss..', '................', '................', '................']
    },
    crown: {
      pal: {
        y: '#FFF2A0',
        G: GOLD,
        L: GOLD_L,
        d: GOLD_D,
        R: '#E0303A',
        B: '#3A6AE0',
        E: '#2FC46A'
      },
      rows: ['................', '................', '................', '..y....yy....y..', '..G...GGGG...G..', '..GG..GRRG..GG..', '..GGGGGGGGGGGG..', '..LLLLLLLLLLLL..', '..GBGGGRRGGGEG..', '..GBGGGRRGGGEG..', '..GGGGGGGGGGGG..', '..dddddddddddd..', '................', '................', '................', '................']
    },
    snowman: {
      pal: {
        W: '#F4F8FF',
        S: '#C5D0DE',
        k: COAL,
        o: '#F08A24',
        R: '#D23A3A',
        t: '#6B4A2B'
      },
      rows: ['................', '......WWWW......', '.....WWWWWW.....', '.....WkWWkW.....', '.....WWWWooo....', '.....WkWkWW.....', '......WkWW......', '....RRRRRRRR....', '..t.WWWWWRWW.t..', '...tWWWkWRWWt...', '....WWWWWRWW....', '....WWWkWWWW....', '....WWWWWWWW....', '.....SSSSSS.....', '................', '................']
    },
    // (11-13) the chef's hat, the lantern spirit
    chef: {
      pal: {
        W: '#FFFFFF',
        s: '#D8D8E2',
        p: '#E6E6EE',
        d: '#B8B8C4',
        g: '#5DAA3C',
        G: '#3E8A2A'
      },
      rows: ['................', '.....WW..WW.....', '...WWWWWWWWWW...', '..WWWWWWWWWWWW..', '..WWWWWWWWWWWW..', '..WsWWWWWWWWsW..', '...ssWWWWWWss...', '....ssssssss....', '....WgWWWWWW....', '....WGgWpWpW....', '....WWpWpWpW....', '....pWpWpWpW....', '....dddddddd....', '................', '................', '................']
    },
    lantern: {
      pal: {
        k: '#55555F',
        K: '#33333B',
        y: '#FFC24A',
        Y: '#FFE08A',
        W: '#FFF6D0',
        e: '#5A3A10',
        m: '#B0601A',
        b: '#FFB08A'
      },
      rows: ['................', '......kkkk......', '......k..k......', '....KKKKKKKK....', '.....KKKKKK.....', '....kyyyyyyk....', '....kYYYYYYk....', '....kYeYYeYk....', '....kbYWWYbk....', '....kYYmmYYk....', '....kyYWWYyk....', '....kyyyyyyk....', '....KKKKKKKK....', '.....KKKKKK.....', '................', '................']
    },
    // 活动中心 14 天签到奖励的新宠物图标（8×8 像素画放大铺满格子）
    catbug: {
      pal: { B: '#4FB7F0', D: '#2477B8', W: '#FFFFFF', K: '#1B1B24', m: '#123A5A', P: '#F59AC0' },
      rows: ['..B..B..', '.BBBBBB.', 'BBWBBWBB', 'BBKBBKBB', 'BBBBBBBB', 'BPBmmBPB', '.BBBBBB.', '.D.DD.D.']
    },
    kitten: {
      pal: { O: '#F4A340', W: '#FFF6E8', K: '#2B2018', P: '#F28BA8' },
      rows: ['.O....O.', '.OO..OO.', 'OOOOOOOO', 'OWKOOKWO', 'OOOPPOOO', 'OOWWWWOO', '.OOOOOO.', '.O.OO.O.']
    },
    bunny: {
      pal: { W: '#F8F8FF', P: '#FFB7D0', K: '#2B2030' },
      rows: ['.PW..WP.', '.PW..WP.', '.WW..WW.', 'WWWWWWWW', 'WKWWWWKW', 'WWWPPWWW', '.WWWWWW.', '.W.WW.W.']
    },
    duck: {
      pal: { Y: '#FFD23E', O: '#F08A1E', W: '#FFFFFF', K: '#2B2018' },
      rows: ['...YY...', '..YYYY..', '.YYYYYY.', '.WKYYKW.', 'YYYOOYYY', '.YYYYYY.', '.YY..YY.', '.O....O.']
    },
    fox: {
      pal: { O: '#F2842B', W: '#FFF5E6', K: '#2B2018' },
      rows: ['O......O', 'OO....OO', 'OOOOOOOO', 'OWKOOKWO', 'OOOOOOOO', 'OOWWWWOO', '.OWWWWO.', '.O.OO.O.']
    },
    panda: {
      pal: { W: '#FFFFFF', K: '#22222A', P: '#F28BA8' },
      rows: ['KK....KK', '.KWWWWK.', 'KWWWWWWK', 'KWKWWKWK', 'KWWKKWWK', 'KWWPPWWK', '.KWWWWK.', '.K.KK.K.']
    },
    dino: {
      pal: { G: '#5FC65A', g: '#2E8B3A', W: '#FFFFFF', K: '#1B2B1B', Y: '#FFE36A' },
      rows: ['..GGGG..', '.GGGGGG.', 'GWKGGKWG', 'GGGGGGGG', 'GYYYYYYG', '.GGGGGG.', '..G..G..', '.gg..gg.']
    },
    jelly: {
      pal: { J: '#7CD65A', L: '#BDFF8A', D: '#3E9A3A', W: '#FFFFFF', K: '#1F3B1F' },
      rows: ['........', '..JJJJ..', '.JLLJJJ.', 'JJLLJJJJ', 'JWKJJKWJ', 'JJJJJJJJ', '.JDDDDJ.', '..JJJJ..']
    },
    jellyfish: {
      pal: { C: '#58C8F0', L: '#AEEBFF', W: '#FFFFFF', K: '#18324A' },
      rows: ['..CCCC..', '.CLCCLC.', 'CCCCCCCC', 'CWKCCKWC', 'CCCCCCCC', 'CCCCCCCC', '.C.CC.C.', 'C.C..C.C']
    },
    star: {
      pal: { Y: '#FFD84A', K: '#4A3A10', P: '#FFB0B0' },
      rows: ['...YY...', '...YY...', '..YYYY..', 'YYKYYKYY', 'YYYYYYYY', 'YYYKKYYY', '.YYYYYY.', '.YY..YY.']
    },
    deepseek: {
      pal: { B: '#4798EE', L: '#63B8FF', W: '#FFFFFF', K: '#15243E', P: '#FF9FC2', D: '#2E72C8' },
      rows: ['..D..D..', '..DDDD..', '.BBBBBB.', 'BBWBBWBB', 'BBKBBKBB', 'BPBBBBPB', 'BLLLLLLB', '.BBBBBB.']
    },
    // ---- 与《猫猫激战》同步装饰的物品栏图标（原版像素图）----
    cloudwhale: {
      pal: { D:'#3F6FE0',C:'#4C7DE8',G:'#5E90F0',H:'#86B0F5',J:'#D6E7FD',K:'#C2DAFA',F:'#18203F',E:'#FFFFFF',I:'#F5A3BC',A:'#3560CC',B:'#4472E0',L:'#EAF2FD',M:'#CFDFF6',s:'#A8F0FF',y:'#FFF3B4',w:'#9FE4FF',m:'#2A458F' },
      rows: ['................................','................................','................................','................................','.......................AA....AA.','........w...w..........AAB..BAA.','.......w..E..w..........BBBBBB..','.........wEw.............BBBB...','..........w..............CBB....','..........E.............CCBB....','........DDDDDDDD.......CCCB.....','......DDDsDDDDDyDDD...CCCC......','.....CDDDDDDsDDDDDDDCCCCC.......','....CCCDDDyDDDDDsDCCCCCC........','...CCEFCCCCCCCCCCCCCCCC.........','...CCFFCCCCCCCCCCCCCCCG.........','...CCFFGCGGCGGCGGGCGGG..........','...GGGGIIGGGGGGGGGGGG...........','...mmmHHHHBBHHHHHHHH............','....JJJJJJBBBBJJJJJ.............','.....JJJJJJJAAAKKK..............','.....EEKKKKKKKKEEE..............','...EEEEEEEEEEEEEEEEEE...........','..EEEEEEEEEEEEEEEEEEEE..........','..LEEEEEEELLEEEEEEEELL..........','...LLLLLLLLLLLLLLLLLL...........','....MMMMLLLLLLLLMMMM............','.........MMMMMM.................','................................','................................','................................','................................'],small:['................','................','....w.......A.A.','...wEw......BBB.','....E.......BB..','...DDDDD...CB...','..DDsDDyDD.CC...','.CDDDDDDsDCCC...','.CFCCCCCCCCC....','.CFCGGGGGGCG....','.GGIHHBBHHH.....','..JJJJJAKK......','.EEEEEEEEEE.....','EEEEEEEEEEEE....','.LLMMLLLLMM.....','................']
    },
    chest: {
      pal: { W:'#AC7038',w:'#84522A',G:'#F2C94C',L:'#FFE27A',d:'#C8961E',k:'#24140A',c:'#FFD23A',s:'#FFF0A8',R:'#7A1E30' },
      rows: ['.......cc.......','......cscc......','.......cc.......','................','...dGGGGGGGGd...','..dWWGwWWwGWWd..','..GWwGWWWWGwWG..','..LLLLLLLLLLLL..','..RcscccsccscR..','..LLLLLGGLLLLL..','..GWkWWGkGWkWG..','..GwkWwGdGwkwG..','..GWWwWWWWWwWG..','..dddddddddddd..','..dd........dd..','................']
    },
    frostxmas: {
      pal: { W:'#FFFFFF',w:'#DCDCE4',R:'#D42A2A',r:'#B01E22',L:'#E84A4A' },
      rows: ['................','................','.......LR.......','......LRRr......','.....LRRRRr.WW..','.....LRRRRrrWWw.','....LRRRRRRrrWw.','....LRRRRRRRr...','...LRRRRRRRRRr..','...LRRRRRRRRRr..','..WWWWWWWWWWWWW.','..WWWWWWWWWWWWw.','..wWWWWWWWWWWww.','...wwwwwwwwwww..','................','................']
    },
    snowfox: {
      pal: { W:'#F7FBFF',w:'#E3EEF9',s:'#CCDDEE',B:'#8CC8F5',b:'#5BA6E8',L:'#BFE0FA',e:'#2A78D2',n:'#2B3B57',c:'#9AF4FF' },
      rows: ['................','..b...b.........','..BW.WB.........','..WWWWW.....LB..','.WWWBWWW...LBBb.','.WeWWWeW...WLBb.','.WWWWWWW..WWWL..','..wWnWw..WWWW...','...WWWWWWWWWW...','..WWWWLWWWWW....','..WWcWLLLWWW....','..wWWWWLWWWw....','..wWWwwwwWWw....','..WW......WW....','..BB......BB....','................']
    }
  };
  const grey = c => {
    const n = parseInt(c.slice(1), 16),
      l = Math.round(((n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) * 0.5 + 20);
    return 'rgb(' + l + ',' + l + ',' + l + ')';
  };
  function drawPix(c, art, x, y, size, locked) {
    const n = art.rows.length,
      s = size / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < art.rows[j].length; i++) {
      const col = art.pal[art.rows[j][i]];
      if (!col) continue;
      const x0 = Math.floor(x + i * s),
        y0 = Math.floor(y + j * s);
      c.fillStyle = locked ? grey(col) : col;
      c.fillRect(x0, y0, Math.floor(x + (i + 1) * s) - x0, Math.floor(y + (j + 1) * s) - y0);
    }
  }
  function drawIcon(c, id, x, y, size, locked) {
    const [kind, v] = String(id || '').split(':');
    c.save();
    c.imageSmoothingEnabled = false;
    try {
      if (kind === 'cape' && typeof Capes !== 'undefined') {
        const s = size / 16;
        Capes.drawFlat(c, v, Math.round(x + (size - 10 * s) / 2), y, s, locked);
      } else if (kind === 'pre') {
        const im = hasKey(PRES, v) && PRE_IMG[PRES[v].ch]();
        if (im) {
          if (locked) c.globalAlpha = 0.35;
          c.drawImage(im, 0, 0, 16, 16, x, y, size, size);
        }
      } else if (hasKey(ICONS, v)) drawPix(c, ICONS[v], x, y, size, locked);
    } finally {
      c.restore();
    }
  }

  // ---- 大肥鱼宠物：B站 Toy SDK 包月充电解锁（12 元档）；获得宠物后自动解锁 AI 大肥鱼 ----
  const BIGFISH_ID = 'pet:deepseek';
  let bigFishCharged = false,
    bigFishWatchArmed = false,
    bigFishClaiming = null;
  function mergeBigFishOwned(ids) {
    if (typeof Account === 'undefined' || !Account.data) return;
    const cur = Array.isArray(Account.data.owned) ? Account.data.owned : (Account.data.owned = []);
    let ch = false;
    for (const id of ids || [BIGFISH_ID]) {
      if (typeof id === 'string' && id && !cur.includes(id)) { cur.push(id); ch = true; }
    }
    if (!cur.includes(BIGFISH_ID)) { cur.push(BIGFISH_ID); ch = true; }
    if (ch) { try { Account.save(); } catch (e) {} }
    try { window.dispatchEvent(new CustomEvent('tmc-account-synced', { detail: { name: Account.name, owned: cur.slice() } })); } catch (e) {}
  }
  function claimBigFishPet() {
    if (bigFishClaiming) return bigFishClaiming;
    bigFishClaiming = (async () => {
      const tok = typeof Account !== 'undefined' ? Account.token : '';
      if (!tok) throw new Error('请先登录账号再领取大肥鱼宠物');
      let base = '';
      try { base = typeof CloudService !== 'undefined' && CloudService.base ? CloudService.base() : ''; } catch (e) {}
      const r = await fetch((base || '') + '/api/charge/pet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ _t: tok, unlocked: true })
      });
      const j = await r.json().catch(() => null);
      if (!j || !j.ok) throw new Error(j && j.error || '领取大肥鱼宠物失败');
      const owned = j.account && Array.isArray(j.account.owned) ? j.account.owned.slice() : [];
      if (!owned.includes(BIGFISH_ID)) owned.push(BIGFISH_ID);
      mergeBigFishOwned(owned);
      try { window.dispatchEvent(new CustomEvent('tmc-bigfish-unlocked', { detail: { pet: BIGFISH_ID } })); } catch (e) {}
      return j;
    })().finally(() => { bigFishClaiming = null; });
    return bigFishClaiming;
  }
  let bigFishPollT = null;
  function stopBigFishPoll() {
    if (bigFishPollT) { clearInterval(bigFishPollT); bigFishPollT = null; }
  }
  function startBigFishPoll() {
    if (bigFishPollT) clearInterval(bigFishPollT);
    let tries = 0;
    bigFishPollT = setInterval(() => {
      if (has(BIGFISH_ID) || ++tries > 30) { stopBigFishPoll(); return; }
      syncBigFish().catch(() => {});
    }, 2000);
  }
  function bigFishWatch() { return; }
  async function syncBigFish() {
    const localOwned = has(BIGFISH_ID);
    if (localOwned) return { ok: true, owned: true, unlocked: true };
    let r = null;
    try { r = await Account.checkUnlocks(true); } catch (e) { r = null; }
    if (!r || r.ok === false) return { ok: false, error: (r && r.error) || '连不上服务器，稍后再试' };
    bigFishCharged = !!(r.charge || (Account.data && Account.data.charge));
    if (!bigFishCharged) return { ok: true, owned: localOwned, unlocked: false, status: 'not_charged' };
    try {
      const j = await claimBigFishPet();
      return { ok: true, owned: true, unlocked: true, justClaimed: !localOwned, account: j && j.account };
    } catch (e) {
      return { ok: false, error: e && e.message || '领取大肥鱼宠物失败' };
    }
  }
  // 网页版不再直接调用 Toy SDK 充电面板：打开「TinyMC 通行证」Toy，在里面完成充电后回来检查
  function openBigFishCharge() {
    bigFishWatch();
    if (has(BIGFISH_ID)) return Promise.resolve({ ok: true, owned: true, unlocked: true });
    const url = window.TMC_PASS_TOY_URL || 'https://www.bilibili.com/toy/tinymc-pass/index.html';
    try {
      const w = window.open(url, '_blank', 'noopener');
      if (!w) { try { (window.top || window).location.href = url; return Promise.resolve({ ok: true, opened: true }); } catch (e) {} }
    } catch (e) {}
    startBigFishPoll();
    return Promise.resolve({ ok: true, opened: true });
  }

  // the wardrobe (skins.js WardrobeScreen) on a tab: 'skin' 'cape' 'hat' 'pet' 'pre' (or a decoration's id)
  function openWardrobe(game, parent, kind) {
    const s = new WardrobeScreen(game, parent);
    const k = String(kind || '').split(':')[0];
    if (['skin', 'cape', 'hat', 'pet', 'pre'].includes(k)) s.tab = k;
    game.ui.open(s);
    return s;
  }

  // the lights pets give (the lantern spirit): this player's, drawn within the last second - for the 移动光源 mod
  // (game/mods/dynlights: a light of its own while 移动光源 is on in the world)
  function lights(g) {
    const p = g && g.player,
      S = p && p.cosPet;
    if (!S || !S.glow || performance.now() - (S.glowT || 0) > 1000) return [];
    return [{
      key: S,
      x: S.glow[0],
      y: S.glow[1],
      z: S.glow[2],
      L: 12
    }];
  }
  return {
    LIST,
    KIND,
    info,
    name,
    lights,
    owned,
    has,
    shown,
    lookOf,
    worn,
    mine,
    drawOn,
    drawIcon,
    openBigFishCharge,
    syncBigFish,
    BIGFISH_ID,
    openWardrobe,
    tagName,
    preName,
    PRE_CHAR: PRES.potato.ch,
    preChar: v => hasKey(PRES, v) ? PRES[v].ch : ''
  };
})();