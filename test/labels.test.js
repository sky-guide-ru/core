import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyLabels, nodeLabel, rolesFromStats, GAME_STAGE } from '../src/catalog/index.js';

const card = (id, extra = {}) => [id, { id, name: id, kind: 'material', sources: [], ...extra }];

test('этап из требований и узлов графа', () => {
  assert.deepEqual(nodeLabel('skill:mining:12'), { stage: 'early', branch: 'mining' });
  assert.deepEqual(nodeLabel('floor:F7'), { stage: 'late', branch: 'dungeons' });
  assert.deepEqual(nodeLabel('floor:M6'), { stage: 'endgame', branch: 'dungeons' });
  assert.deepEqual(nodeLabel('slayer:zombie:4'), { stage: 'mid', branch: 'slayer' });
  assert.equal(nodeLabel('kuudra:infernal').stage, 'endgame');
  assert.equal(GAME_STAGE.MASTER, 'endgame');
});

test('роль по статам: Health и Defense не делают броню танковой', () => {
  assert.deepEqual(rolesFromStats({ defense: 140, health: 260, strength: 40, critical_damage: 30, intelligence: 10 }), ['melee']);
  assert.deepEqual(rolesFromStats({ defense: 120, health: 260, intelligence: 250 }), ['mage']);
  assert.deepEqual(rolesFromStats({ defense: 275, health: 310, intelligence: 20 }), ['tank']);
  assert.deepEqual(rolesFromStats({ mining_speed: 200, mining_fortune: 50 }), ['miner']);
  assert.deepEqual(rolesFromStats({}), []);
});

test('ярлыки вещей: ветка, этап, роль, «не продавать», что открывает и ручные поверх', () => {
  const cards = new Map([
    card('HYPERION', { kind: 'weapon', category: 'SWORD', stats: { damage: 260, strength: 150, intelligence: 350 }, gameStage: 'MASTER', dungeon: { item: true },
      requires: [{ type: 'floor', node: 'floor:F7' }], museum: { category: 'DUNGEONEERING' }, sources: ['craft:HYPERION'] }),
    card('GIANTS_SWORD', { kind: 'weapon', category: 'SWORD', stats: { damage: 500, strength: 100, intelligence: 0 }, sources: ['drop:GIANTS_SWORD'] }),
    card('DRILL_A', { kind: 'tool', category: 'DRILL', stats: { mining_speed: 500 }, requires: [{ type: 'hotm', node: 'hotm:3' }], sources: ['forge:DRILL_A'] }),
    card('DRILL_B', { kind: 'tool', category: 'DRILL', stats: { mining_speed: 900 }, requires: [{ type: 'hotm', node: 'hotm:7' }] }),
    card('ENCHANTED_DIAMOND', { sources: ['craft:ENCHANTED_DIAMOND'] }),
    card('SOUL_RING', { kind: 'accessory', category: 'ACCESSORY', rarity: 'EPIC', flags: { soulbound: true } }),
    card('ODD_BOOTS', { kind: 'armor', category: 'BOOTS', stats: { defense: 10, strength: 5 } }),
  ]);
  const edges = [
    { from: 'item:DRILL_A', to: 'item:DRILL_B', type: 'upgrades_to' },
    { from: 'item:ENCHANTED_DIAMOND', to: 'item:DRILL_A', type: 'ingredient_of' },
    { from: 'item:ENCHANTED_DIAMOND', to: 'collection:DIAMOND:1', type: 'collect' },
    { from: 'collection:DIAMOND:5', to: 'item:ENCHANTED_DIAMOND', type: 'unlocks' },
  ];
  const nodes = {
    'collection:DIAMOND:1': { id: 'collection:DIAMOND:1', kind: 'collection_tier', item: 'DIAMOND', tier: 1, category: 'mining' },
    'collection:DIAMOND:5': { id: 'collection:DIAMOND:5', kind: 'collection_tier', item: 'DIAMOND', tier: 5, category: 'mining' },
  };
  const r = applyLabels(cards, edges, nodes, { ODD_BOOTS: { stage: 'early', role: ['tank'], why: 'Пример' } });
  const L = id => cards.get(id).labels;

  assert.deepEqual(L('HYPERION').branch, ['dungeons']);
  assert.deepEqual(L('HYPERION').stage, { from: 'endgame', to: null });
  assert.deepEqual(L('HYPERION').role, ['mage']);
  assert.equal(L('HYPERION').prov.stage, 'hypixel');
  assert.equal(L('HYPERION').keep, 'museum');
  assert.equal(L('HYPERION').modes, undefined, 'режим — свойство профиля, не вещи');

  assert.deepEqual(L('GIANTS_SWORD').role, ['melee'], 'урон от Strength — melee, даже если способность тратит ману');
  assert.deepEqual(L('GIANTS_SWORD').branch, ['combat']);
  assert.equal(L('GIANTS_SWORD').prov.branch, 'fallback');

  assert.deepEqual(L('DRILL_A').branch, ['mining']);
  assert.deepEqual(L('DRILL_A').role, ['miner']);
  assert.deepEqual(L('DRILL_A').stage, { from: 'early', to: 'late' }, 'своя до этапа улучшения');

  assert.deepEqual(L('ENCHANTED_DIAMOND').branch, ['mining']);
  assert.equal(L('ENCHANTED_DIAMOND').stage.from, 'early');
  assert.equal(L('ENCHANTED_DIAMOND').prov.stage, 'source');
  assert.ok(L('ENCHANTED_DIAMOND').unlocks.includes('item:DRILL_A'));
  assert.equal(L('ENCHANTED_DIAMOND').crafts, 1);

  assert.equal(L('SOUL_RING').keep, 'soulbound');
  assert.equal(L('SOUL_RING').stage.from, 'mid');
  assert.equal(L('SOUL_RING').prov.stage, 'rarity');

  assert.deepEqual(L('ODD_BOOTS').stage, { from: 'early', to: null });
  assert.equal(L('ODD_BOOTS').prov.stage, 'manual');
  assert.equal(L('ODD_BOOTS').conf, 1);

  assert.equal(r.manual.applied, 1);
  assert.equal(r.fields.stage.n, 6);
  assert.equal(r.fields.role.gear, 5);
  assert.equal(r.manual.todo, 2, 'у Giant Sword нет этапа, Soul Ring — только по редкости');
  assert.equal(r.stage.endgame, 1);
});

test('снаряжение без подсказок попадает в «разметить вручную»', () => {
  const cards = new Map([card('MYSTERY_SWORD', { kind: 'weapon', category: 'SWORD', stats: { damage: 10 } })]);
  const r = applyLabels(cards, [], {}, {});
  assert.equal(r.manual.todo, 1);
  assert.deepEqual(r.manual.sample[0].lack, ['stage']);
  assert.equal(r.manual.missing.stage, 1);
});

test('не снаряжение: крафт передаёт ветку и этап, книги чар, Trophy Fish, обычные мобы', () => {
  const cards = new Map([
    card('DIAMOND', { sources: [] }),
    card('ENCHANTED_DIAMOND', { sources: ['craft:ENCHANTED_DIAMOND'] }),
    card('SHARPNESS;6', { kind: 'enchant_book', sources: [] }),
    card('BLOBFISH_GOLD', { kind: 'trophy', sources: ['fishing:BLOBFISH_GOLD'] }),
    card('ROTTEN_FLESH', { sources: ['drop:ROTTEN_FLESH', 'drop:ROTTEN_FLESH#2'] }),
    card('ODD_SHARD;1', { kind: 'shard', rarity: 'RARE', sources: [] }),
  ]);
  const edges = [
    { from: 'item:DIAMOND', to: 'collection:DIAMOND:1', type: 'collect' },
    { from: 'collection:DIAMOND:3', to: 'item:DIAMOND', type: 'unlocks' },
    { from: 'item:DIAMOND', to: 'item:ENCHANTED_DIAMOND', type: 'ingredient_of' },
    { from: 'item:SHARPNESS;6', to: 'enchant:sharpness', type: 'applies' },
    { from: 'mob:ZOMBIE', to: 'item:ROTTEN_FLESH', type: 'drops' },
    { from: 'mob:BIG_ZOMBIE', to: 'item:ROTTEN_FLESH', type: 'drops' },
  ];
  const nodes = {
    'collection:DIAMOND:1': { kind: 'collection_tier', item: 'DIAMOND', tier: 1, category: 'mining' },
    'collection:DIAMOND:3': { kind: 'collection_tier', item: 'DIAMOND', tier: 3, category: 'mining' },
    'enchant:sharpness': { kind: 'enchant', appliesTo: ['SWORD', 'FISHING WEAPON'] },
    'mob:ZOMBIE': { kind: 'mob', level: 1 },
    'mob:BIG_ZOMBIE': { kind: 'mob', level: 400 },
  };
  applyLabels(cards, edges, nodes, {});
  const L = id => cards.get(id).labels;
  assert.deepEqual(L('ENCHANTED_DIAMOND').branch, ['mining']);
  assert.equal(L('ENCHANTED_DIAMOND').prov.branch, 'craft');
  assert.equal(L('ENCHANTED_DIAMOND').stage.from, 'novice');
  assert.deepEqual(L('SHARPNESS;6').branch, ['combat']);
  assert.equal(L('SHARPNESS;6').stage.from, 'mid');
  assert.equal(L('BLOBFISH_GOLD').stage.from, 'late');
  assert.deepEqual(L('ROTTEN_FLESH').branch, ['combat']);
  assert.equal(L('ROTTEN_FLESH').stage.from, 'novice', 'этап — по самому слабому мобу');
  assert.deepEqual(L('ODD_SHARD;1').branch, ['hunting']);
  assert.equal(L('ODD_SHARD;1').stage.from, 'early');
});

test('инструмент: ветка по типу, а не по коллекции рецепта; лопаты Diana — ветка события', () => {
  const cards = new Map([
    card('IRON_SPADE', { kind: 'tool', category: 'SPADE', rarity: 'COMMON' }),
    card('ZOMBIE_PICKAXE', { kind: 'tool', category: 'PICKAXE', rarity: 'COMMON' }),
    card('DEIFIC_SPADE', { kind: 'tool', category: 'SPADE', rarity: 'LEGENDARY' }),
  ]);
  applyLabels(cards, [], {}, {});
  assert.deepEqual(cards.get('IRON_SPADE').labels.branch, ['mining']);
  assert.deepEqual(cards.get('ZOMBIE_PICKAXE').labels.branch, ['mining']);
  assert.deepEqual(cards.get('DEIFIC_SPADE').labels.branch, ['combat']);
});

test('тир слеера — по своей лестнице: Voidgloom I ждёт Sven IV, Sven V ждёт Wolf Slayer 7', () => {
  assert.equal(nodeLabel('slayer_boss:enderman:1').stage, 'mid');   // требует Sven Packmaster IV (mid)
  assert.equal(nodeLabel('slayer_boss:wolf:5').stage, 'late');      // Combat 25 + Wolf Slayer 7 (вики Sven_Packmaster)
  assert.equal(nodeLabel('slayer_boss:zombie:1').stage, 'early');
});

test('Blaze Slayer не раньше late: Inferno Demonlord I ждёт Voidgloom III', () => {
  assert.equal(nodeLabel('slayer_boss:blaze:1').stage, 'late');
  assert.equal(nodeLabel('slayer:blaze:1').stage, 'late');
  assert.equal(nodeLabel('slayer_boss:enderman:3').stage, 'late');
});
