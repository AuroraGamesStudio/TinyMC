'use strict';
// World generation core: the vanilla stage-1 generator (noise, aquifers, surface, carvers) and the
// structures. Runs as a Web Worker; when the page cannot start workers (opened from file://, where
// Chrome / Edge refuse them) the same core runs inside the page (see GenPool in terrain2.js).
// Messages:
//   {type:'init', seed, palette, smap}        -> builds the generator
//   {type:'gen', cx, cz, dim, height, id}     -> {type:'chunk', cx, cz, id, blocks, qb, hm, sb, [meta, sx]}
//   {type:'locate', name, cx, cz, dim, id}    -> {type:'locate', id, r}
//   {type:'spawn', id}                        -> {type:'spawn', id, x, z}
//   {type:'biomes', list: [[cx, cz]...], dim, id} -> {type:'biomes', id, qy, data} (3D biomes, 16 * qy a chunk)
(function () {
  const inWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
  if (inWorker) {
    // 导入的模组 data.js 用 page 传来的 blob URL（见 chunk_worker.js 的说明）
    let urls = {};
    try { urls = JSON.parse((new URLSearchParams(self.location.search).get('packurls') || '{}')); } catch (e) { }
    importScripts('worldgen_data.js', 'blocktags.js', 'blockdata.js', 'modapi.js', ...(new URLSearchParams(self.location.search).get('mods') || '').split(',').filter((m) => /^[a-z0-9_]{1,32}$/.test(m)).map((m) => urls[m] || '../mods/' + m + '/data.js'), 'worldgen.js', 'structures_data.js', 'structgen.js', 'structtypes.js');
  }

  function makeGenCore() {
    let gen = null, seed = null, palette = null, initErr = null;
    const gens = {};
    // one generator per dimension; chunks are padded to the world's full height. (A generator that could not be built
    // says why in every answer: the jobs used to fail with "G is null", and the page's error log never showed the cause)
    const genFor = (dim) => {
      if (!gen) throw new Error('generator not built' + (initErr ? ': ' + initErr : ''));
      return gens[dim] || (gens[dim] = dim === 'overworld' ? gen : new WG.Generator(BigInt(seed), self.WG_DATA, palette, dim));
    };
    return async function handle(m, post) {
      try {
        if (m.type === 'init') {
          // (again for another world - GenPool.reseed: the other dimensions' generators were the last world's)
          for (const k in gens) delete gens[k];
          gen = null; initErr = null;
          seed = m.seed; palette = m.palette;
          if (m.smap && self.SG) { SG.setStateMap(m.smap, m.swl); SG.setPalette(m.palette); }
          gen = new WG.Generator(BigInt(m.seed), self.WG_DATA, m.palette);
          gens.overworld = gen;
          post({ type: 'ready' });
        } else if (m.type === 'gen') {
          const G = genFor(m.dim || 'overworld'), t0 = performance.now();
          // structures reaching this chunk: their terrain adaptation goes into the noise, their pieces
          // are placed right after the carvers (vanilla places them in the feature steps)
          // (structures that fail - their templates not unpacked, a browser without DecompressionStream - leave the chunk
          // without them and say so in msg.warn, instead of failing the chunk. Firefox before 113 runs the game but has no
          // DecompressionStream: SG.ready was rejected once and for all, every chunk of the session came back as an error,
          // and the page took the errors for chunks - telemetry 11-02/03, all Firefox devices, the world never loaded)
          let sc = null, warn = null;
          const noStructs = (e) => { sc = null; G.beard = null; warn = 'structures: ' + String(e && e.stack || e); };
          if (m.structures !== false && self.SG && G.dim !== 'end') {
            try { await SG.ready; sc = SG.forChunk(G, m.cx, m.cz); G.beard = sc.beard; }
            catch (e) { noStructs(e); }
          }
          const t1 = performance.now();
          let c;
          // (terrain that fails with a structure's adaptation in it is made again without)
          try { c = G.generate(m.cx, m.cz); }
          catch (e) { if (!G.beard) throw e; noStructs(e); c = G.generate(m.cx, m.cz); }
          finally { G.beard = null; }
          const t2 = performance.now();
          let sx = null;
          if (sc && sc.starts.length) {
            // (pieces that fail half placed: the terrain once more, without them)
            try { sx = SG.place(G, m.cx, m.cz, c.blocks, c.meta, c.heightmap, sc.starts); }
            catch (e) { noStructs(e); sx = null; c = G.generate(m.cx, m.cz); }
          }
          // surface biome per column (zoomed at the top block), for tints, weather and spawning; in the Nether
          // there is no "surface", so use the floor below y 64
          const sb = new Uint8Array(256);
          for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
            const wx = m.cx * 16 + x, wz = m.cz * 16 + z;
            const y = G.dim === 'nether' ? 40 : c.heightmap[z * 16 + x] + 1;
            sb[z * 16 + x] = G.biomeIdx.get(G.biomeAt(wx, y, wz));
          }
          // ---- 斑驳森林（自定义群系，原枫叶树林） ------------------------------------------------------------------
          // 一片片的枫林：这些列的表面群系改成 biome_order.length（页面按 VB_BASE + 这个下标取，terrain2 里注册了
          // 草色为橙的 VBIOME），草方块靠群系着色变橙，不用换贴图；树干/树叶在这里直接种下（越界部分按本区块裁剪，
          // 相邻区块用同一套确定性哈希/噪声各画自己那一半）
          if (G.dim === 'overworld') {
            const MSB = self.WG_DATA.biome_order.length;
            const HH = G.height, mY = G.minY, B = c.blocks, QB = c.quartBiomes, H2 = HH >> 2, qy0 = mY >> 2;
            const GRASS = palette.grass_block, x0 = m.cx * 16, z0 = m.cz * 16;
            // 三种杨树树叶（橙为主，红/黄点缀）和红色灌木：方块 id 一律问 page 传进来的调色板，
            // 不能写死数字——旧的 2113/2115 是上一版杨木的 id，现在页面里没有这两个方块，
            // 生成出来的树干/树叶成了「未知方块」（BLOCKS[id] 为 null：看不到，还会让生物的逻辑报错）
            const LOG = palette.poplar_log ?? 2107, LEAF = palette.poplar_leaves ?? 2123;
            const LEAF_RED = palette.poplar_leaves_red ?? 2126, LEAF_YEL = palette.poplar_leaves_yellow ?? 2127, BUSH = palette.red_bush ?? 2129;
            const isLeaf = (id) => id === LEAF || id === LEAF_RED || id === LEAF_YEL;
            const MN = WG.infoNoise();
            // 32 位确定性哈希（同一坐标在任何设备上都一样）
            const hs = (x, z, k) => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2545f491); h ^= h >>> 13; return h >>> 0; };
            const isMaple = (wx, wz) => MN.get(wx * 0.0035, wz * 0.0035) > 0.52;
            const idx = (lx, lz, y) => (y < mY || y >= mY + HH) ? -1 : (((y - mY) << 8) | (lz << 4 | lx));
            const put = (wx, wz, y, id) => {
              const lx = wx - x0, lz = wz - z0, i = idx(lx, lz, y);
              if (i < 0 || lx < 0 || lx > 15 || lz < 0 || lz > 15) return;
              if (B[i] === 0 || isLeaf(B[i])) B[i] = id;
            };
            const solid = (wx, wz, y) => { const lx = wx - x0, lz = wz - z0; if (lx < 0 || lx > 15 || lz < 0 || lz > 15) return -1; const i = idx(lx, lz, y); return i < 0 ? -1 : B[i]; };
            // 1) 表面群系：草地列 = 斑驳森林（草方块随之变橙）
            for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
              const i = lz << 4 | lx, hmy = c.heightmap[i], wx = x0 + lx, wz = z0 + lz;
              if (solid(wx, wz, hmy) !== GRASS) continue;
              if (!isMaple(wx, wz)) continue;
              sb[i] = MSB;
              // 3D 群系也一起改，免得之后按竖直方向的群系查询（特性/雪线/生物群系名）还报原来的群系
              for (let qy = 0; qy < H2; qy++) QB[(qy * 4 + (lz >> 2)) * 4 + (lx >> 2)] = MSB;
            }
            // 2) 枫树：每 12 格左右一株，树干 4~6 格，树冠 5 宽 3 高（左右各 2 格）
            for (let wz = z0 - 2; wz <= z0 + 17; wz++) for (let wx = x0 - 2; wx <= x0 + 17; wx++) {
              if (!isMaple(wx, wz) || hs(wx, wz, 1) % 12 !== 0) continue;
              // 树干在区块外时用最近一列的地表高度估一个，保证边上的树冠接得上
              const lx = Math.min(15, Math.max(0, wx - x0)), lz = Math.min(15, Math.max(0, wz - z0));
              const sy = c.heightmap[lz << 4 | lx];
              if (solid(wx, wz, sy) !== GRASS) continue;
              const th = 4 + (hs(wx, wz, 2) % 3);
              for (let y = sy + 1; y <= sy + th; y++) {
                const i = idx(wx - x0, wz - z0, y);
                if (i >= 0 && (B[i] === 0 || isLeaf(B[i]))) B[i] = LOG;
              }
              const top = sy + th;
              const hv = hs(wx, wz, 4) % 100, LF = hv < 70 ? LEAF : hv < 86 ? LEAF_RED : LEAF_YEL;
              for (let ly = top - 2; ly <= top + 1; ly++) {
                const r = ly <= top - 1 ? 2 : 1;
                for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
                  if (Math.abs(dx) === r && Math.abs(dz) === r) {
                    if (ly === top + 1) continue;
                    if (hs(wx + dx, wz + dz, 3) & 1) continue;
                  }
                  put(wx + dx, wz + dz, ly, LF);
                }
              }
            }
            // 3) 红色灌木：杨树林草地上零星一丛（同一套确定性哈希，各区块自己画自己那片）
            for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
              const wx = x0 + lx, wz = z0 + lz, hmy = c.heightmap[lz << 4 | lx];
              if (!isMaple(wx, wz) || solid(wx, wz, hmy) !== GRASS) continue;
              if (hs(wx, wz, 9) % 19 !== 0) continue;
              const i = idx(lx, lz, hmy + 1);
              if (i >= 0 && B[i] === 0) B[i] = BUSH;
            }
          }
          // ---- 冰封冻雪（自定义洞穴群系）：地下冰洞，洞里是冰、方解石、脆冰 ------------------------------
          // 群系下标 = biome_order.length + 1（页面按 VB_BASE + 这个下标取 terrain2.registerIceCaveBiome 注册的群系）
          if (G.dim === 'overworld') {
            const P = palette, HH3 = G.height, MY3 = G.minY, B3 = c.blocks, M3 = c.meta, QB3 = c.quartBiomes, H23 = HH3 >> 2;
            const X0 = m.cx * 16, Z0 = m.cz * 16;
            const ICB = self.WG_DATA.biome_order.length + 1;
            const h3 = (x, z, k) => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2545f491); h ^= h >>> 13; return h >>> 0; };
            const gi3 = (lx, lz, y) => (y < MY3 || y >= MY3 + HH3) ? -1 : (((y - MY3) << 8) | (lz << 4 | lx));
            const ICE = P.ice !== undefined ? P.ice : 0, CAL = P.calcite !== undefined ? P.calcite : 0, BIC = 2133;
            const BIDX3 = sb[7 * 16 + 7], nm3 = self.WG_DATA.biome_order[BIDX3] || '';
            const cold = /snow|frozen|ice|grove|taiga/.test(nm3);
            if (ICE && CAL && (cold ? h3(m.cx, m.cz, 31) % 5 === 0 : h3(m.cx, m.cz, 31) % 36 === 0)) {
              const cx = X0 + 8, cz = Z0 + 8, surfH3 = c.heightmap[7 * 16 + 7];
              // 洞有大小之分：小洞半径 4~5、高度 2~3（冰锥只挂十来根）；大洞半径 9~11、高度 4~5（冰锥近 200 根）
              const big = h3(m.cx, m.cz, 36) % 100 < 70;
              const rx = big ? 9 + (h3(m.cx, m.cz, 33) % 3) : 4 + (h3(m.cx, m.cz, 33) % 2);
              const rz = big ? 9 + (h3(m.cx, m.cz, 34) % 3) : 4 + (h3(m.cx, m.cz, 34) % 2);
              const ry = big ? 4 + (h3(m.cx, m.cz, 35) % 2) : 2 + (h3(m.cx, m.cz, 35) % 2);
              const budget = big ? 60 + (h3(m.cx, m.cz, 37) % 15) : 4 + (h3(m.cx, m.cz, 37) % 3);
              const cy = Math.max(MY3 + 6, surfH3 - 12 - (h3(m.cx, m.cz, 32) % 6));
              for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
                const wx = X0 + lx, wz = Z0 + lz;
                const nx = (wx - cx) / rx, nz = (wz - cz) / rz;
                if (nx * nx + nz * nz > 1.3) continue;
                for (let y = Math.max(MY3 + 3, cy - ry - 3); y <= cy + ry + 3; y++) {
                  const ny = (y - cy) / ry, d2 = nx * nx + ny * ny + nz * nz;
                  const i = gi3(lx, lz, y); if (i < 0) continue;
                  if (y > surfH3 - 3) continue; // 别把地表挖穿
                  if (d2 < 0.62) { B3[i] = 0; if (M3) M3[i] = 0; } // 洞体：挖空
                  else if (d2 < 1.12) { // 洞壁：脆冰 / 冰 / 方解石 掺着来
                    const r = h3(wx * 3, wz * 5, y) % 100;
                    B3[i] = r < 28 ? BIC : (r < 62 ? CAL : ICE);
                    if (M3) M3[i] = B3[i] === BIC ? (h3(wx, wz, y + 7) % 3) : 0;
                  }
                }
                // 洞底铺一层脆冰，踩上去会一路裂开
                const fy = cy - ry;
                for (let y = fy - 2; y <= fy; y++) {
                  const i = gi3(lx, lz, y); if (i < 0) continue;
                  if (B3[i] === 0) continue;
                  if ((nx * nx + nz * nz) < 0.95 && h3(wx, wz, y + 41) % 100 < 55) { B3[i] = BIC; if (M3) M3[i] = 0; }
                }
              }
              // 洞里挂上和地上的冰锥（冻尸之外，冰锥也生成在这里）—— 小洞不放，避免小小一个洞挂满
              // （玩家反馈「冰霜洞穴石锥太多了」：总数降到原来的三分之一，挂满一列改成稀疏几根）
              let icCnt = 0;
              if (big) for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
                if (icCnt >= budget) break;
                const wx = X0 + lx, wz = Z0 + lz;
                if ((wx - cx) ** 2 / (rx * rx) + (wz - cz) ** 2 / (rz * rz) > 0.8) continue;
                for (let y = Math.max(MY3 + 4, cy - ry); y <= cy + ry; y++) {
                  const i = gi3(lx, lz, y); if (i < 0 || B3[i] !== 0) continue;
                  const up = gi3(lx, lz, y + 1), dn = gi3(lx, lz, y - 1);
                  if (up >= 0 && B3[up] !== 0 && h3(wx, wz, y + 91) % 100 < 6) { B3[i] = 2134; if (M3) M3[i] = 6; icCnt++; }       // 垂下来的锥尖
                  else if (dn >= 0 && B3[dn] !== 0 && h3(wx, wz, y + 92) % 100 < 6) { B3[i] = 2134; if (M3) M3[i] = 7; icCnt++; }  // 地上一根朝上的
                }
              }
              // 洞顶挂冰锥（冰锥方块 id 2134，meta 6 = 尖头朝下的 tip，滴水石锥的代码会自己接成锥簇）
              const cxr2 = (rx * rx), czr2 = (rz * rz);
              for (let lz = 0; lz < 16 && icCnt < budget; lz++) for (let lx = 0; lx < 16 && icCnt < budget; lx++) {
                const wx = X0 + lx, wz = Z0 + lz;
                if ((wx - cx) ** 2 / cxr2 + (wz - cz) ** 2 / czr2 > 0.85) continue;
                for (let y = Math.min(cy + ry + 2, surfH3 - 4); y >= cy - ry - 2; y--) {
                  const i = gi3(lx, lz, y), j = gi3(lx, lz, y + 1);
                  if (i < 0 || j < 0) continue;
                  if (B3[i] !== 0 || B3[j] === 0) continue;       // 只挂在洞顶实心块下面的一格空气
                  if (icCnt < budget && h3(wx * 13, wz * 17, y + 5) % 100 < 28) {
                    // 长短不一：大多 1~2 格短锥，偶尔垂到 4 格；按 base -> frustum -> middle -> tip 上大下小地排
                    const len = 1 + (h3(wx * 7, wz * 11, y + 3) % 3);
                    let placed = 0;
                    for (let k2 = 0; k2 < len; k2++) {
                      const yy = y - k2, ii = gi3(lx, lz, yy);
                      if (ii < 0 || B3[ii] !== 0) break;
                      const meta = len === 1 ? 2 : (k2 === 0 ? 0 : (k2 === len - 1 ? 6 : (k2 === 1 ? 2 : 4)));
                      B3[ii] = 2134; if (M3) M3[ii] = meta; placed++;
                    }
                    if (placed) icCnt++;   // 一根冰锥算一根，锥体本身多长不占预算
                  }
                  break;
                }
              }
              // 冰晶：洞底散落的水晶簇（方块 2135，只放在「下面实心、上面空着」的一格）
              let crc = 0;
              const crBudget = big ? 3 + (h3(m.cx, m.cz, 38) % 2) : 1;
              for (let lz = 0; lz < 16 && crc < crBudget; lz++) for (let lx = 0; lx < 16 && crc < crBudget; lx++) {
                const wx = X0 + lx, wz = Z0 + lz;
                if ((wx - cx) ** 2 / (rx * rx) + (wz - cz) ** 2 / (rz * rz) > 0.72) continue;
                if (h3(wx, wz, 61) % 100 >= 15) continue;
                for (let y = Math.max(MY3 + 4, cy - ry - 1); y <= cy + ry + 1; y++) {
                  const i = gi3(lx, lz, y); if (i < 0 || B3[i] !== 0) continue;
                  const dn = gi3(lx, lz, y - 1), up2 = gi3(lx, lz, y + 1);
                  if (dn < 0 || B3[dn] === 0 || B3[dn] === 2134) continue;
                  if (up2 >= 0 && B3[up2] !== 0) continue;
                  B3[i] = 2135; if (M3) M3[i] = 0; crc++; break;
                }
              }
              // 洞穴里的 3D 群系打上「冰封冻雪」（F3 的群系名、洞穴标签都靠它）
              for (let qy = 0; qy < H23; qy++) {
                const cyy = MY3 + qy * 4 + 2;
                if (cyy > surfH3 - 2 || cyy < cy - ry - 4 || cyy > cy + ry + 4) continue;
                for (let qz = 0; qz < 4; qz++) for (let qx = 0; qx < 4; qx++) {
                  const wx = X0 + qx * 4 + 2, wz = Z0 + qz * 4 + 2;
                  const nx = (wx - cx) / rx, nz = (wz - cz) / rz, ny = (cyy - cy) / ry;
                  if (nx * nx + ny * ny + nz * nz < 1.25) QB3[(qy * 4 + qz) * 4 + qx] = ICB;
                }
              }
            }
          }
// ---- 废弃营地（26.3 Wilderness Bound；按原版：18 个群系，37×37 区块的区域只尝试一次）
          if (G.dim === 'overworld') {
            const P = palette, HH2 = G.height, MY2 = G.minY, B2 = c.blocks, M2 = c.meta, X0 = m.cx * 16, Z0 = m.cz * 16;
            const hsh = (x, z, k) => { let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(k, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x2545f491); h ^= h >>> 13; return h >>> 0; };
            const id = (k, fb) => (P[k] !== undefined ? P[k] : (P[fb] !== undefined ? P[fb] : 0));
            const gi = (lx, lz, y) => (y < MY2 || y >= MY2 + HH2) ? -1 : (((y - MY2) << 8) | (lz << 4 | lx));
            const raw = (lx, lz, y) => { const i = gi(lx, lz, y); return i < 0 ? -1 : B2[i]; };
            const setb = (wx, wz, y, bid, mt) => {
              const lx = wx - X0, lz = wz - Z0;
              if (lx < 0 || lx > 15 || lz < 0 || lz > 15) return;
              const i = gi(lx, lz, y);
              if (i < 0 || bid === undefined) return;
              B2[i] = bid; if (M2) M2[i] = mt || 0;
            };
            const at = (wx, wz) => { const lx = wx - X0, lz = wz - Z0; return (lx < 0 || lx > 15 || lz < 0 || lz > 15) ? -1 : c.heightmap[lz << 4 | lx]; };
            const BIDX = sb[7 * 16 + 7], MSB2 = self.WG_DATA.biome_order.length;
            const nm = (BIDX === MSB2) ? 'maple_forest' : (self.WG_DATA.biome_order[BIDX] || '');
            // 原版那 18 个群系（斑驳/樱花/草甸/沼泽/热带草原/疏林恶地/苍白之园都在里面，以前只认 forest|taiga 一类的名字）
            const CAMP_BIOMES = { forest: 1, birch_forest: 1, old_growth_birch_forest: 1, flower_forest: 1, windswept_forest: 1, dappled_forest: 1, maple_forest: 1, taiga: 1, snowy_taiga: 1, old_growth_spruce_taiga: 1, old_growth_pine_taiga: 1, sparse_jungle: 1, bamboo_jungle: 1, swamp: 1, savanna: 1, wooded_badlands: 1, pale_garden: 1, meadow: 1, cherry_grove: 1, grove: 1 };
            const REG = 37;   // 一个 37×37 区块的区域只尝试一次；落点不在上面那些群系，这块区域就空着
            const CAMP_TEST = 0; // 本地看形状时改成 1（到处都放），正常为 0
            const rgx = Math.floor(m.cx / REG), rgz = Math.floor(m.cz / REG);
            const isSpot = CAMP_TEST || (m.cx === rgx * REG + hsh(rgx, rgz, 921) % REG && m.cz === rgz * REG + hsh(rgx, rgz, 922) % REG);
            if (CAMP_BIOMES[nm] && isSpot) {
              const ox = X0 + 5 + (hsh(m.cx, m.cz, 912) % 6), oz = Z0 + 5 + (hsh(m.cx, m.cz, 913) % 6);
              const GRASSC = id('grass_block', 'dirt'), DIRT = id('dirt', 'coarse_dirt'), POD = id('podzol', 'coarse_dirt');
              let ok = !!GRASSC, gmin = 1e9, gmax = -1;
              for (let dz = -5; dz <= 5 && ok; dz++) for (let dx = -5; dx <= 5; dx++) {
                if (Math.abs(dx) + Math.abs(dz) > 7) continue;
                const h = at(ox + dx, oz + dz);
                if (h <= 0 || raw(ox + dx - X0, oz + dz - Z0, h) !== GRASSC) { ok = false; break; }
                if (h < gmin) gmin = h;
                if (h > gmax) gmax = h;
              }
              if (ok && gmax - gmin <= 2) {
                const gh = gmax, UP = gh + 1;
                // 地面：把那 11×11 踩平（高的削掉、洼的垫上），营地才能贴着地放，不会浮在半空或者埋进土里
                for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
                  if (Math.abs(dx) + Math.abs(dz) > 7) continue;
                  const wx = ox + dx, wz = oz + dz, h = at(wx, wz);
                  if (h <= 0) continue;
                  for (let y = h + 1; y <= gh + 10; y++) setb(wx, wz, y, 0);
                  for (let y = h; y < gh; y++) setb(wx, wz, y, y === gh - 1 ? GRASSC : DIRT);
                }
                // 群系对应的木材（栅栏、支撑柱、长凳、倒木都用它）
                const wood = /birch/.test(nm) ? 'birch'
                  : /taiga|spruce|pine/.test(nm) ? 'spruce'
                    : /cherry|grove/.test(nm) ? 'cherry'
                      : /bamboo/.test(nm) ? 'bamboo'
                        : /jungle/.test(nm) ? 'jungle'
                          : /savanna|badlands/.test(nm) ? 'acacia'
                            : /swamp/.test(nm) ? 'mangrove'
                              : /pale/.test(nm) ? 'pale_oak'
                                : /dappled|maple|poplar/.test(nm) ? 'poplar' : 'oak';
                const FNC = id(wood + '_fence', 'oak_fence'), LOG = id('stripped_' + wood + '_log', 'stripped_oak_log');
                const LEAF = id(wood + '_leaves', 'oak_leaves');
                const WST = id('white_wool_stairs', 'oak_stairs'), WSL = id('white_wool_slab', 'oak_slab'), WW = id('white_wool');
                const CW = id('cobweb'), CHEST = id('chest'), CAMP = id('campfire'), BARREL = id('barrel');
                const CT = id('crafting_table'), CAUL = id('cauldron'), HB = id('hay_bed'), CUSH = id('yellow_cushion', 'white_cushion');
                const LANT = id('oxidized_copper_lantern', 'lantern'), LITTER = id('leaf_litter'), TG = id('tall_grass');
                const POP = id('poppy'), ROSE = id('rose_bush'), BF = id('bracket_fungus'), OXC = id('oxidized_copper_chest');
                // ---- 帐篷：7 格宽（x −3..3）、5 格深（z −2..2），白羊毛楼梯两坡，屋脊压台阶；+z 那面敞开当门
                for (let dz = -2; dz <= 2; dz++) {
                  setb(ox - 3, oz + dz, UP, WW); setb(ox + 3, oz + dz, UP, WW);
                  setb(ox - 3, oz + dz, UP + 1, WST, 0); setb(ox + 3, oz + dz, UP + 1, WST, 1);
                  setb(ox - 2, oz + dz, UP + 2, WST, 0); setb(ox + 2, oz + dz, UP + 2, WST, 1);
                  setb(ox - 1, oz + dz, UP + 3, WST, 0); setb(ox + 1, oz + dz, UP + 3, WST, 1);
                  setb(ox, oz + dz, UP + 3, WSL);
                }
                // 帐尾（-z）封口：一列列填到屋顶下面，中间最高
                for (let dx = -3; dx <= 3; dx++) {
                  const top = UP + 3 - Math.min(3, Math.abs(dx) + 0);
                  for (let y = UP; y < Math.max(UP + 1, top); y++) setb(ox + dx, oz - 2, y, WW);
                }
                // 门口的栅栏柱子（原版用当地方木的栅栏撑着帐篷前沿）
                if (FNC) { setb(ox - 2, oz + 2, UP, FNC); setb(ox - 2, oz + 2, UP + 1, FNC); setb(ox + 2, oz + 2, UP, FNC); setb(ox + 2, oz + 2, UP + 1, FNC); }
                // 帐内：两张麦秆床（枕头朝里，meta 0 是床尾朝北、4 是床头）＋ 坐垫 ＋ 挂在屋顶下的氧化铜灯笼
                if (HB) {
                  setb(ox - 1, oz + 1, UP, HB, 0); setb(ox - 1, oz, UP, HB, 4);
                  setb(ox + 1, oz + 1, UP, HB, 0); setb(ox + 1, oz, UP, HB, 4);
                }
                if (CUSH) setb(ox, oz + 1, UP, CUSH);
                if (LANT) setb(ox, oz - 1, UP + 2, LANT);
                // 帐外（门口 +z）：熄灭的营火＋原木长凳＋箱子/木桶/工作台/炼药锅
                setb(ox, oz + 4, UP, CAMP, 4);                       // 朝南、未点燃
                setb(ox - 2, oz + 4, UP, LOG); setb(ox + 2, oz + 4, UP, LOG);
                if (CHEST) setb(ox - 2, oz + 3, UP, CHEST, 8);
                if (BARREL) setb(ox + 2, oz + 3, UP, BARREL);
                if (CT) setb(ox - 3, oz + 3, UP, CT);
                if (CAUL) setb(ox + 3, oz + 3, UP, CAUL);
                // 藏起来的氧化铜箱子（原版那个「秘密箱」，有时压在落叶下面）
                if (OXC && hsh(ox, oz, 64) % 3 === 0) {
                  setb(ox - 1, oz - 4, UP, OXC, 8);
                  if (LITTER) { setb(ox - 1, oz - 4, UP + 1, LITTER, 1); setb(ox - 2, oz - 4, UP, LITTER, 2); }
                }
                // 斑驳森林/白杨林/枫林：倒木上长层孔菇＋落叶堆
                if (BF && /dappled|maple|poplar/.test(nm)) {
                  setb(ox + 4, oz - 1, UP, LOG); setb(ox + 4, oz - 2, UP, LOG);
                  setb(ox + 4, oz - 2, UP + 1, BF, 0);
                  if (LITTER) { setb(ox + 4, oz, UP, LITTER, 3); setb(ox + 3, oz + 1, UP, LITTER, 5); }
                }
                // 约十分之一的营地：屋顶和四周长蜘蛛网、落满叶子（原版那种荒废感）
                const ruin = hsh(ox, oz, 61) % 10 === 0;
                if (ruin && CW) {
                  for (let dz = -2; dz <= 2; dz++) for (let dx = -3; dx <= 3; dx++) {
                    if (hsh(ox + dx, oz + dz, 71) % 6) continue;
                    const h = at(ox + dx, oz + dz);
                    if (h > 0 && raw(ox + dx - X0, oz + dz - Z0, h + 1) === 0) setb(ox + dx, oz + dz, h + 1, CW);
                  }
                }
                // 地面装饰：只铺在空格上，不覆盖道具
                for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
                  if (Math.abs(dx) + Math.abs(dz) > 6) continue;
                  if (Math.abs(dx) <= 3 && dz >= -2 && dz <= 2) continue;   // 帐篷下面
                  if (Math.abs(dx) <= 3 && dz >= 3 && dz <= 4) continue;    // 道具区
                  const wx = ox + dx, wz = oz + dz, h = gh;
                  if (raw(wx - X0, wz - Z0, h) !== GRASSC || raw(wx - X0, wz - Z0, h + 1) !== 0) continue;
                  const r4 = hsh(wx, wz, 31) % 100;
                  if (r4 < 20) setb(wx, wz, h, POD);
                  else if (r4 < 38) setb(wx, wz, h + 1, POP);
                  else if (r4 < 44) setb(wx, wz, h + 1, ROSE);
                  else if (r4 < 58 && TG) setb(wx, wz, h + 1, TG);
                  else if (r4 < 70 && LITTER) setb(wx, wz, h + 1, LITTER, hsh(wx, wz, 53) % 16);
                  else if (r4 < 76 && LEAF) setb(wx, wz, h + 1, LEAF);
                }
              }
            }
          }
          if (m.height && m.height > G.height) {
            const b = new Uint16Array(256 * m.height); b.set(c.blocks); c.blocks = b;
            const mt = new Uint8Array(256 * m.height); mt.set(c.meta); c.meta = mt;
            const q = new Uint8Array(16 * (m.height >> 2)); q.set(c.quartBiomes);
            for (let i = c.quartBiomes.length; i < q.length; i++) q[i] = q[i - 16];
            c.quartBiomes = q;
          }
          const msg = { type: 'chunk', cx: m.cx, cz: m.cz, id: m.id, blocks: c.blocks, qb: c.quartBiomes, hm: c.heightmap, sb, ms: [t1 - t0, t2 - t1, performance.now() - t2] };
          if (warn) msg.warn = warn;
          const tr = [c.blocks.buffer, c.quartBiomes.buffer, c.heightmap.buffer, sb.buffer];
          if (sx) { msg.meta = c.meta; msg.sx = sx; tr.push(c.meta.buffer); }
          post(msg, tr);
        } else if (m.type === 'locate') {
          await SG.ready;
          post({ type: 'locate', id: m.id, r: SG.locate(genFor(m.dim || 'overworld'), m.name, m.cx, m.cz) });
        } else if (m.type === 'biomes') {
          // vanilla's 3D biomes (one per 4 x 4 x 4 cell, indices into biome_order) of some chunks, for turning a save
          // into a vanilla world (export.js)
          const G = genFor(m.dim || 'overworld'), QY = G.height >> 2, n = 16 * QY, out = new Uint8Array(m.list.length * n);
          G.rs.endChunk();
          m.list.forEach(([cx, cz], k) => {
            for (let qy = 0; qy < QY; qy++) for (let qz = 0; qz < 4; qz++) for (let qx = 0; qx < 4; qx++)
              out[k * n + (qy * 4 + qz) * 4 + qx] = G.biomeIdx.get(G.biomes.at(cx * 4 + qx, (G.minY >> 2) + qy, cz * 4 + qz));
          });
          post({ type: 'biomes', id: m.id, qy: QY, data: out }, [out.buffer]);
        } else if (m.type === 'spawn') {
          const r = WG.findSpawn(genFor('overworld'));
          post({ type: 'spawn', id: m.id, x: r[0], z: r[1] });
        }
      } catch (err) {
        if (m.type === 'init' && !initErr) initErr = String(err && err.message || err);
        post({ type: 'error', id: m.id, message: String(err && err.stack || err) });
      }
    };
  }

  if (inWorker) {
    const handle = makeGenCore();
    self.onmessage = (e) => handle(e.data, (msg, tr) => self.postMessage(msg, tr || []));
  } else self.makeGenCore = makeGenCore;
})();
