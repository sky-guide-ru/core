// Вики, этап 2: главная, разделы, мобы, NPC, острова — на маленьком справочнике.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wikiHome, pathUnits, itemSection, sectionOf, mobList, mobPage, npcList, npcPage, islandList, islandPage } from '../src/wiki/index.js';

const cat = {
  items: {
    AOTD: { id: 'AOTD', name: 'Aspect of the Dragons', kind: 'weapon', category: 'SWORD', rarity: 'LEGENDARY', stats: { damage: 225, strength: 100 }, labels: { stage: { from: 'mid' }, branch: ['combat'] }, sources: ['drop:AOTD'] },
    SUMMONING_EYE: { id: 'SUMMONING_EYE', name: 'Summoning Eye', kind: 'material', rarity: 'EPIC', sources: ['drop:EYE'] },
    FRAG: { id: 'FRAG', name: 'Superior Dragon Fragment', kind: 'material', rarity: 'EPIC', sources: ['drop:FRAG'] },
    SQ_H: { id: 'SQ_H', name: 'Squire Helmet', kind: 'armor', rarity: 'UNCOMMON', sources: ['npc_shop:SQ_H'] },
    SQ_B: { id: 'SQ_B', name: 'Squire Boots', kind: 'armor', rarity: 'UNCOMMON', sources: ['npc_shop:SQ_B'] },
    BREAD: { id: 'BREAD', name: 'Bread', kind: 'consumable', rarity: 'COMMON', sources: ['npc_shop:BREAD'] },
    DIV: { id: 'DIV', name: 'Old Divine Thing', kind: 'weapon', category: 'SWORD', rarity: 'SUPREME', labels: { stage: { from: 'late' }, branch: ['combat'] }, sources: ['npc_shop:BREAD'] },
  },
  sources: {
    'drop:AOTD': { kind: 'drop', output: 'AOTD', by: 'SUPERIOR_ENDER_DRAGON_BOSS', chanceText: '3% per Summoning Eye' },
    'drop:EYE': { kind: 'drop', output: 'SUMMONING_EYE', by: 'ZEALOT_SPECIAL_MONSTER', chance: 1 },
    'drop:FRAG': { kind: 'drop', output: 'FRAG', by: 'SUPERIOR_ENDER_DRAGON_BOSS', chance: 1 },
    'drop:FRAG#2': { kind: 'drop', output: 'FRAG', by: 'SUPERIOR_ENDER_DRAGON_BOSS', chance: 1 },
    'npc_shop:SQ_H': { kind: 'npc_shop', output: 'SQ_H', by: 'ROSETTA_NPC', coins: 5000 },
    'npc_shop:SQ_B': { kind: 'npc_shop', output: 'SQ_B', by: 'ROSETTA_NPC', coins: 4000 },
    'npc_shop:BREAD': { kind: 'npc_shop', output: 'BREAD', by: 'ROSETTA_NPC', coins: 10 },
  },
  nodes: {
    'island:combat_3': { id: 'island:combat_3', kind: 'island', island: 'combat_3', title: 'The End' },
    'island:combat_1': { id: 'island:combat_1', kind: 'island', island: 'combat_1', title: "Spider's Den" },
    'island:hub': { id: 'island:hub', kind: 'island', island: 'hub', title: 'Hub' },
    'mob:SUPERIOR_ENDER_DRAGON_BOSS': { id: 'mob:SUPERIOR_ENDER_DRAGON_BOSS', kind: 'mob', name: 'Superior Ender Dragon', level: 367, coins: 917, combatXp: 2752, panorama: 'combat_3' },
    'mob:YOUNG_ENDER_DRAGON_BOSS': { id: 'mob:YOUNG_ENDER_DRAGON_BOSS', kind: 'mob', name: 'Young Ender Dragon', level: 325, panorama: 'combat_3' },
    'mob:ZEALOT_SPECIAL_MONSTER': { id: 'mob:ZEALOT_SPECIAL_MONSTER', kind: 'mob', name: 'Special Zealot', level: 73, panorama: 'combat_3' },
    'npc:ROSETTA_NPC': { id: 'npc:ROSETTA_NPC', kind: 'npc', title: 'Rosetta (NPC)', island: 'hub', x: -54, y: 69, z: -89 },
    'warp:hub': { id: 'warp:hub', kind: 'warp', warp: 'hub', island: 'hub', x: -3, y: 70, z: -70 },
    'warp:stonks': { id: 'warp:stonks', kind: 'warp', warp: 'stonks', island: 'hub', x: -52, y: 70, z: -50 },
    'warp:drag': { id: 'warp:drag', kind: 'warp', warp: 'drag', island: 'combat_3' },
    'fairy_souls:combat_3': { id: 'fairy_souls:combat_3', kind: 'fairy_souls', island: 'combat_3', count: 12 },
  },
  edges: [{ from: 'island:combat_1', to: 'island:combat_3', type: 'travel', via: 'portal', x: -378, y: 121, z: -261 }],
};

test('разделы: всё раскладывается, «Остальное» ловит прочее, Supreme — это Divine', () => {
  assert.equal(sectionOf(cat.items.BREAD), 'other');
  const w = itemSection(cat, 'weapon');
  assert.deepEqual(w.cols.slice(-2), ['damage', 'strength']);
  assert.deepEqual(w.rows.map(r => r[0]), ['AOTD', 'DIV'], 'по этапу');
  assert.equal(w.rows[1][2], 'DIVINE');
  assert.equal(itemSection(cat, 'nope'), null);
  const h = wikiHome(cat);
  assert.equal(h.sections.reduce((a, s) => a + s.count, 0), Object.keys(cat.items).length, 'ни одна вещь не теряется');
  assert.equal(h.path.weapon.combat.mid.items[0].id, 'AOTD');
  assert.deepEqual(h.world, { mobs: 3, npcs: 1, islands: 3 });
  assert.ok(h.rarities.includes('DIVINE') && h.rarities.includes('VERY_SPECIAL'));
});

test('моб: шаги вызова, варианты, дроп группами без повторов', () => {
  const m = mobPage('SUPERIOR_ENDER_DRAGON_BOSS', cat);
  assert.deepEqual(m.steps.map(s => s.kind), ['get', 'summon', 'random']);
  assert.equal(m.steps[0].from.id, 'ZEALOT_SPECIAL_MONSTER');
  assert.equal(m.steps[0].oneIn, 420);
  assert.deepEqual(m.variants.map(v => v.id), ['YOUNG_ENDER_DRAGON_BOSS', 'SUPERIOR_ENDER_DRAGON_BOSS']);
  assert.equal(m.drops.filter(d => d.item.id === 'FRAG').length, 1);
  assert.deepEqual(m.dropGroups, ['always', 'rare']);
  assert.equal(m.drops.find(d => d.item.id === 'AOTD').per, 'SUMMONING_EYE');
  assert.equal(m.reward.combatXp, 2752);
  assert.deepEqual(mobPage('ZEALOT_SPECIAL_MONSTER', cat).steps[0].oneIn, 420);
  assert.equal(mobPage('NOPE', cat), null);
  assert.equal(mobList(cat)[0][0], 'SUPERIOR_ENDER_DRAGON_BOSS');
});

test('NPC: магазин наборами, ближайший warp', () => {
  const n = npcPage('ROSETTA_NPC', cat);
  assert.equal(n.name, 'Rosetta');
  assert.equal(n.warp.warp, 'stonks');
  assert.deepEqual(n.shop.map(g => g.group), ['Squire', null]);
  assert.equal(n.shopCount, 3);
  assert.deepEqual(npcList(cat)[0].slice(0, 5), ['ROSETTA_NPC', 'Rosetta', 'hub', 'Hub', 3]);
});

test('остров: как попасть, Fairy Souls, мобы группами, главное', () => {
  const i = islandPage('combat_3', cat);
  assert.equal(i.souls, 12);
  assert.equal(i.travel[0].from.name, "Spider's Den");
  assert.deepEqual(i.warps.map(w => w.warp), ['drag']);
  assert.deepEqual(i.mobGroups.map(g => g.group), ['boss', 'mob']);
  assert.ok(i.highlights.some(h => h.item.id === 'AOTD'));
  assert.equal(islandList(cat).find(x => x.id === 'combat_3').mobs, 3);
});

test('путь по этапам: питомец один на все редкости, броня комплектом, «Все ветки», служебные ветки — в «Разном»', () => {
  const L = (stage, branch) => ({ stage: { from: stage }, branch });
  const c2 = { items: {
    'BEE;0': { id: 'BEE;0', name: 'Bee', kind: 'pet', rarity: 'COMMON', labels: L('novice', ['farming', 'pets']), sources: ['x'] },
    'BEE;4': { id: 'BEE;4', name: 'Bee', kind: 'pet', rarity: 'LEGENDARY', labels: L('late', ['farming', 'pets']), sources: ['x'] },
    'SHEEP;2': { id: 'SHEEP;2', name: 'Sheep', kind: 'pet', rarity: 'RARE', labels: L('early', ['pets']), sources: ['x'] },
    SD_H: { id: 'SD_H', name: 'Helmet', kind: 'armor', category: 'HELMET', set: 'SD', rarity: 'LEGENDARY', labels: L('late', ['combat']), sources: ['x'] },
    SD_C: { id: 'SD_C', name: 'Chestplate', kind: 'armor', category: 'CHESTPLATE', set: 'SD', rarity: 'LEGENDARY', labels: L('late', ['combat']), sources: ['x'] },
    TAL: { id: 'TAL', name: 'Talisman', kind: 'accessory', rarity: 'COMMON', labels: L('novice', ['accessories']), sources: ['x'] },
  }, sources: {}, nodes: {} };
  const p = wikiHome(c2).path;
  assert.equal(p.pet.all.novice.count, 1, 'Bee — один раз, на этапе самой ранней редкости');
  assert.equal(p.pet.all.late.count, 0);
  assert.equal(p.pet.misc.early.items[0].id, 'SHEEP;2', 'питомец без ветки игры — в «Разном»');
  assert.ok(!p.pet.pets, 'служебной ветки нет');
  assert.equal(p.armor.combat.late.count, 1, 'комплект — одна вещь');
  assert.equal(p.armor.combat.late.items[0].id, 'SD_C', 'комплект показан нагрудником');
  assert.equal(p.accessory.misc.novice.count, 1);
  assert.equal(itemSection(c2, 'accessory').rows[0][5][0], 'misc');
  // юниты для отметок «есть»: комплект — все части, вне пути — null
  assert.deepEqual(pathUnits(c2, 'armor').combat.late, [['SD_H', 'SD_C']]);
  assert.equal(pathUnits(c2, 'nope'), null);
});

test('страница босса этажа: лут сундука награды в дропе, вещь F7 и M7 — одной строкой с шансом F7', () => {
  const c = {
    items: { NH: { id: 'NH', name: "Necron's Handle", rarity: 'LEGENDARY', sources: [] }, STAR: { id: 'STAR', name: 'Fifth Master Star', rarity: 'SPECIAL', sources: [] } },
    sources: {
      'dungeon_chest:NH#2': { kind: 'dungeon_chest', output: 'NH', by: 'NECRON_BOSS', where: 'floor:M7', chance: 0.0013 },
      'dungeon_chest:NH': { kind: 'dungeon_chest', output: 'NH', by: 'NECRON_BOSS', where: 'floor:F7', chance: 0.001 },
      'dungeon_chest:STAR': { kind: 'dungeon_chest', output: 'STAR', by: 'NECRON_BOSS', where: 'floor:M7', chance: 0.0033 },
    },
    nodes: { 'mob:NECRON_BOSS': { id: 'mob:NECRON_BOSS', kind: 'mob', name: 'Necron', panorama: 'dungeon' } },
    edges: [{ from: 'floor:F7', to: 'mob:NECRON_BOSS', type: 'spawns' }],
  };
  const p = mobPage('NECRON_BOSS', c);
  assert.deepEqual(p.drops.map(d => [d.item.id, d.chance]), [['STAR', 0.0033], ['NH', 0.001]]);
});

test('схема острова: NPC и остров отдают место для карты только там, где у острова есть схема', () => {
  const withMap = { ...cat, maps: { hub: { box: [0, 0, 1, 1], grid: 6, zones: [], warps: [] } } };
  const n = npcPage('ROSETTA_NPC', withMap);
  assert.equal(n.map, 'hub');
  assert.equal(npcPage('ROSETTA_NPC', cat).map, null);
  const hub = islandPage('hub', withMap);
  assert.equal(hub.map, 'hub');
  const ros = hub.npcs.find(x => x.id === 'ROSETTA_NPC');
  assert.deepEqual(ros.pos, n.pos);
  assert.equal(islandPage('combat_3', withMap).map, null);
});
