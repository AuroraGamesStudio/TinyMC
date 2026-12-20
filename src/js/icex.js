// 冰系扩展（26.4 之后）：
//   1) 水一碰到蓝冰就结冰 —— 不管水是流过去的还是倒上去的，碰到的那一瞬间就变成脆冰（不再等随机刻）
//   2) 身体里吞了蓝冰的硫方怪碰到水，水会冻成霜冰（和冰霜行者靴子踩出来的那种冰一模一样，过一会儿自己化掉）
(() => {
  const WATER = 7, BLUE_ICE = 1072, BRITTLE = 2133;
  const D6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  let busy = 0;

  // ---- 1) 蓝冰瞬间冻水 -------------------------------------------------------------
  const _setBlock = World.prototype.setBlock;
  World.prototype.setBlock = function (x, y, z, id, meta = 0, flags = 1) {
    // 脆冰融化出来的水不许被“瞬间冻水”规则又冻回脆冰（不然玩家看到的就是脆冰裂到底也不出水）
    const melted = id === WATER && this.getBlock(x, y, z) === BRITTLE;
    const r = _setBlock.call(this, x, y, z, id, meta, flags);
    if (!r || busy || melted) return r;           // 只在真的放下水/蓝冰时看邻居，别的方块不额外花钱
    const now = this.getBlock(x, y, z);
    if (now !== WATER && now !== BLUE_ICE) return r;
    busy++;
    try {
      if (now === WATER) {
        for (const d of D6) {
          if (this.getBlock(x + d[0], y + d[1], z + d[2]) === BLUE_ICE) { _setBlock.call(this, x, y, z, BRITTLE, 0, 3); break; }
        }
      } else {
        for (const d of D6) {
          if (this.getBlock(x + d[0], y + d[1], z + d[2]) === WATER) _setBlock.call(this, x + d[0], y + d[1], z + d[2], BRITTLE, 0, 3);
        }
      }
    } finally { busy--; }
    return r;
  };


  // ---- 霜冰的贴图（blockdata 里 frost 冰的 tex 是 0，画出来是空白，这里接上图集里的 frosted_ice_0~3，按开裂档位换图）
  const FB = BLOCKS[BID.frosted_ice];
  if (FB && typeof T === 'function') FB.texFn = (face, meta) => T('frosted_ice_' + Math.min(3, meta & 3));

  // ---- 2) 装着蓝冰的硫方怪把水冻成霜冰 ---------------------------------------------
  const _tick = Game.prototype.tick;
  Game.prototype.tick = function (...a) {
    const r = _tick.apply(this, a);
    if (this.state !== 'play' || this.net || !this.world) return r;
    if (this.tickCount % 5) return r;            // 每 0.25 秒扫一次：够"碰到就冻"，也不费性能
    const ice = BID.frosted_ice;
    if (ice === undefined) return r;
    const w = this.world;
    let changed = 0;
    for (const e of this.entities) {
      if (!e || e.dead || e.type !== 'sulfur_cube' || !e.block) continue;
      const blk = ITEMS[e.block.id] && ITEMS[e.block.id].block;
      if (blk !== BLUE_ICE) continue;            // 只有吞进去的是蓝冰才冻
      const cx = Math.floor(e.pos[0]), cy = Math.floor(e.pos[1]), cz = Math.floor(e.pos[2]);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 0; dy++) {
        const x = cx + dx, y = cy + dy, z = cz + dz;
        if (w.getBlock(x, y, z) !== WATER || w.getMeta(x, y, z) !== 0 || w.isWaterlogged(x, y, z)) continue;
        w.setBlock(x, y, z, ice, 0, 3);
        (this.frostedIce || (this.frostedIce = new Map())).set(x + ',' + y + ',' + z, this.tickCount + 60 + Math.floor(Math.random() * 60));
        Sound.custom('sounds/custom/ice_break.ogg', [x + 0.5, y + 0.5, z + 0.5], 0.55, 1.35);
        changed++;
      }
    }
    if (changed && this.flushMesh) this.flushMesh();
    return r;
  };

  // ---- 3) 冰球击杀冻尸 →「还掷其身」成就 ---------------------------------------------
  // 冻尸是 VMob 子类，死亡走 VMob.die → Living.prototype.die，绕过了 Mob.die 里的成就判定，所以冰球打死一直不给成就。挂到 Living.die 上兜住两条链路。
  const _die = Living.prototype.die;
  Living.prototype.die = function (src) {
    try {
      const g = this.game;
      if (g && typeof g.grant === 'function' && this.type === 'frostbite' && src && src.snowball) {
        const it = ITEMS[src.snowball];
        if (it && it.key === 'ice_ball') g.grant('ice_ball_kill');
      }
    } catch (e) {}
    return _die.apply(this, arguments);
  };
})();
