// 楼梯拐角（26.4.8）：老式楼梯（橡木/圆石/石砖/砖/混凝土/羊毛/方解石…）原来只有直梯，两截拼 L 会互相穿模。
// 形状不写死在方块里，而是放/拆楼梯时按邻居现算，存进 meta 第 3~5 位（0 直、1 内左、2 内右、3 外左、4 外右）。
// 判定和原版 StairBlock.getStairShape 一致：身后（朝向上）有垂直楼梯→外角，身前有垂直楼梯→内角，再检查转弯方向。
// 数据方块楼梯（铜楼梯、凝灰岩楼梯等）本身带 shape 状态，这里不碰。
(() => {
  const F4 = ['east', 'west', 'south', 'north'];
  const DV = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
  const CCW = { north: 'west', west: 'south', south: 'east', east: 'north' };
  const OPP = { north: 'south', south: 'north', east: 'west', west: 'east' };
  const CODE = { straight: 0, inner_left: 1, inner_right: 2, outer_left: 3, outer_right: 4 };

  function shapeOf(w, x, y, z, m) {
    const facing = F4[m & 3], half = (m & 4) ? 'top' : 'bottom', fv = DV[facing];
    const st = (dx, dz) => {
      const id = w.getBlock(x + dx, y, z + dz), b = BLOCKS[id];
      if (!b || !b.stairs) return null;
      const nm = w.getMeta(x + dx, y, z + dz);
      return { facing: F4[nm & 3], half: (nm & 4) ? 'top' : 'bottom' };
    };
    const canTake = (face) => { const v = DV[face], o = st(v[0], v[1]); return !o || o.facing !== facing || o.half !== half; };
    let shape = 'straight';
    const back = st(fv[0], fv[1]);      // 朝向上那格
    if (back && back.half === half && (DV[back.facing][0] !== 0) !== (fv[0] !== 0) && canTake(OPP[back.facing])) {
      shape = back.facing === CCW[facing] ? 'outer_left' : 'outer_right';
    } else {
      const front = st(-fv[0], -fv[1]); // 背向那格
      if (front && front.half === half && (DV[front.facing][0] !== 0) !== (fv[0] !== 0) && canTake(front.facing)) {
        shape = front.facing === CCW[facing] ? 'inner_left' : 'inner_right';
      }
    }
    return CODE[shape] << 3;
  }
  function fix(w, x, y, z) {
    const id = w.getBlock(x, y, z), b = BLOCKS[id];
    if (!b || !b.stairs || b.states) return;
    const m = w.getMeta(x, y, z), nm = (m & 7) | shapeOf(w, x, y, z, m);
    if (nm !== m) w.setMeta(x, y, z, nm);
  }

  const _setBlock = World.prototype.setBlock;
  World.prototype.setBlock = function (x, y, z, id, meta = 0, flags = 1) {
    const old = this.getBlock(x, y, z);
    const r = _setBlock.call(this, x, y, z, id, meta, flags);
    if (!r) return r;
    if (typeof game === 'undefined' || !game || game.state !== 'play') return r; // 生成世界时不结算
    const nb = BLOCKS[id], ob = BLOCKS[old];
    if (!(nb && nb.stairs) && !(ob && ob.stairs)) return r; // 只有楼梯被放/拆才重算，普通方块不额外查邻居
    fix(this, x, y, z);
    fix(this, x + 1, y, z); fix(this, x - 1, y, z); fix(this, x, y, z + 1); fix(this, x, y, z - 1);
    return r;
  };
})();
