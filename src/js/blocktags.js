'use strict';
// ---------------------------------------------------------------------------
// Block tags (vanilla data/minecraft/tags/block). features.js and worldgen.js read self.BLOCK_TAGS, but nothing ever
// defined it: every tag came back empty, so every rule test that went through a tag matched nothing. Ore veins all use
// tag tests (stone_ore_replaceables / deepslate_ore_replaceables), which is why caves had no ore at all and only copper
// (a mod's own) ever showed up. The tags below are the ones the generator and the features actually ask for.
// (块名就是 BID 里的键名；表里写了但游戏里没有的方块会被自动忽略)
// ---------------------------------------------------------------------------
self.BLOCK_TAGS = (function () {
  const overworldStone = ['stone', 'granite', 'diorite', 'andesite', 'tuff'];
  const deepslateStone = ['deepslate', 'tuff'];
  return {
    // ---- 矿石能被替换的方块：所有原版矿脉的 target 都走这两个（加铜）-------------------------------
    stone_ore_replaceables: overworldStone,
    deepslate_ore_replaceables: deepslateStone,
    copper_ore_replaceables: [...overworldStone, 'deepslate'],
    iron_ore_replaceables: [...overworldStone, 'deepslate'],
    // ---- 基础岩石：凝灰岩团、晶洞、某些特征的落脚点 ------------------------------------------------
    base_stone_overworld: [...overworldStone, 'deepslate'],
    base_stone_nether: ['netherrack', 'basalt', 'blackstone'],
    // ---- 特征不能破坏的方块（箱子、刷怪笼这些）----------------------------------------------------
    features_cannot_replace: ['bedrock', 'spawner', 'chest', 'end_portal_frame', 'reinforced_deepslate'],
    lava_pool_stone_cannot_replace: ['bedrock', 'spawner', 'chest', 'end_portal_frame'],
    geode_invalid_blocks: ['bedrock', 'water', 'lava', 'ice', 'packed_ice', 'blue_ice'],
    sculk_replaceable_world_gen: ['stone', 'deepslate', 'dirt', 'grass_block', 'sand', 'gravel', 'tuff', 'calcite', 'clay', 'mud'],
    nylium: ['crimson_nylium', 'warped_nylium'],
    soul_fire_base_blocks: ['soul_sand', 'soul_soil'],
    // ---- 结构 / 特征的落脚点 ----------------------------------------------------------------------
    ice_spike_replaceable: ['dirt', 'grass_block', 'snow_block', 'packed_ice', 'stone'],
    azalea_grows_on: ['dirt', 'grass_block', 'podzol', 'coarse_dirt', 'moss_block', 'clay', 'rooted_dirt', 'mud'],
    forest_rock_can_place_on: ['grass_block', 'dirt', 'podzol', 'coarse_dirt', 'moss_block'],
    huge_brown_mushroom_can_place_on: ['grass_block', 'dirt', 'podzol', 'coarse_dirt', 'mycelium', 'moss_block'],
    huge_red_mushroom_can_place_on: ['grass_block', 'dirt', 'podzol', 'coarse_dirt', 'mycelium', 'moss_block'],
    // ---- 装饰特征（草、花、树）要用的标签 ---------------------------------------------------------
    // 少了这些标签，所有「要落在空气上」「要长在泥土/草方块上」「可以替换成树」的判断都恒为 false，
    // 于是平原/森林只有裸草方块：草、花、树、蘑菇一个都长不出来（放植物前先查 #air 的 91 个 placed_feature 全被挡掉）
    air: ['air', 'cave_air', 'void_air'],
    dirt: ['dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'muddy_mangrove_roots', 'farmland'],
    substrate_overworld: ['dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'muddy_mangrove_roots', 'farmland', 'sand', 'red_sand', 'gravel', 'clay', 'stone', 'deepslate', 'andesite', 'diorite', 'granite', 'tuff', 'netherrack', 'soul_soil'],
    replaceable_by_trees: ['air', 'cave_air', 'void_air', 'water', 'short_grass', 'fern', 'tall_grass', 'large_fern', 'bush', 'firefly_bush', 'snow', 'moss_carpet', 'vine', 'leaf_litter', 'dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'farmland'],
    cannot_replace_below_tree_trunk: ['air', 'cave_air', 'void_air', 'water', 'short_grass', 'fern', 'tall_grass', 'large_fern', 'bush', 'firefly_bush', 'snow', 'moss_carpet', 'vine', 'leaf_litter'],
    beneath_tree_podzol_replaceable: ['dirt', 'grass_block', 'podzol', 'coarse_dirt', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'farmland'],
    supports_vegetation: ['dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'muddy_mangrove_roots', 'farmland'],
    supports_dry_vegetation: ['sand', 'red_sand', 'dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'farmland'],
    supports_sugar_cane: ['grass_block', 'dirt', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'farmland', 'sand', 'red_sand'],
    supports_sugar_cane_adjacently: ['grass_block', 'dirt', 'coarse_dirt', 'podzol', 'mycelium', 'sand', 'red_sand', 'water', 'frosted_ice'],
    supports_cactus: ['sand', 'red_sand', 'cactus_flower'],
    supports_bamboo: ['grass_block', 'dirt', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'sand', 'red_sand', 'gravel', 'bamboo_sapling'],
    supports_cocoa: ['jungle_log', 'jungle_wood', 'stripped_jungle_log', 'stripped_jungle_wood'],
    supports_lily_pad: ['water', 'ice', 'frosted_ice'],
    supports_crops: ['farmland'],
    supports_melon_stem: ['farmland'],
    supports_pumpkin_stem: ['farmland'],
    supports_big_dripleaf: ['clay', 'mud', 'dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'farmland'],
    supports_small_dripleaf: ['clay', 'mud', 'dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'farmland'],
    supports_mangrove_propagule: ['mangrove_roots', 'muddy_mangrove_roots'],
    supports_azalea: ['clay', 'dirt', 'grass_block', 'coarse_dirt', 'podzol', 'mycelium', 'rooted_dirt', 'moss_block', 'mud', 'farmland'],
    supports_crimson_fungus: ['crimson_nylium', 'soul_soil', 'netherrack'],
    supports_warped_fungus: ['warped_nylium', 'soul_soil', 'netherrack'],
    supports_crimson_roots: ['crimson_nylium', 'netherrack', 'soul_soil'],
    supports_warped_roots: ['warped_nylium', 'netherrack', 'soul_soil'],
    supports_nether_sprouts: ['crimson_nylium', 'warped_nylium', 'netherrack', 'soul_soil'],
    cannot_support_snow_layer: ['ice', 'packed_ice', 'blue_ice', 'barrier'],
    support_override_snow_layer: ['snow', 'snow_block'],
    support_override_cactus_flower: ['sand', 'red_sand'],
  };
})();